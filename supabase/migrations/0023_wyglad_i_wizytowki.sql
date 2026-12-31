-- Wygląd zdjęcia w oknie (kadr, odcień, wycinek), odcień lokalu i e-wizytówki.
-- Poczta dla gości i data ostatniej zmiany (`venues.email`, `edited_at`) powstają w 0024 i 0029: funkcje niżej czytają je dopiero przy wywołaniu.
-- Wszystko, co jest na e-wizytówce, wpisał sam lokal. Z Google nie bierzemy nic: `google_profile` to tylko link, który podał właściciel.

insert into public.app_config (key, value) values
  ('link_hosts', $cfg${"instagram":["instagram.com"],"facebook":["facebook.com","fb.com"],"googleReview":["g.page","google.com","google.pl","maps.app.goo.gl"],"googleProfile":["g.page","google.com","google.pl","maps.app.goo.gl"]}$cfg$),
  ('cards', $cfg${"shown":12,"max":30}$cfg$)
on conflict (key) do update set value = excluded.value, updated_at = now();

alter table public.venues
  add column google_profile text,
  -- Odcień okna wybrany przez lokal. Puste: bierzemy go z pierwszego zdjęcia.
  add column hue smallint check (hue between 0 and 359);

/** Zmienia jedno zdanie w funkcji, która jest już w bazie, i zatrzymuje migrację, gdy tego zdania nie ma. Znika razem z plikiem. */
create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────────────────────────── wycinki w magazynie ── */

create or replace function private.bucket_of(purpose text) returns text
language sql immutable set search_path = '' as $$
  select case when purpose in ('room', 'document', 'menu_scan', 'talk', 'talk_picture') then 'private'
              when purpose in ('avatar', 'venue', 'menu', 'offer', 'story', 'event', 'spot', 'cut') then 'public' end;
$$;

/** Każdy plik, którego ktoś używa. Czego tu nie ma, to `clean-files` kasuje po dobie. Wycinek żyje tak długo jak zdjęcie, przed którym stoi. */
create or replace view private.media_refs as
  select p.avatar as ref from public.profiles p where p.avatar is not null
  union all select x.photo ->> 'ref' from public.venue_photos x
  union all select x.photo ->> 'ref' from public.menu_items x where x.photo is not null
  union all select x.photo ->> 'ref' from public.offers x where x.photo is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.photo ->> 'ref' from public.stories x where x.photo is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover ->> 'ref' from public.events x where x.cover is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover ->> 'ref' from public.spots x where x.cover is not null
  union all select x.photo ->> 'ref' from public.room_photos x
  union all select x.document from public.venue_applications x where x.document is not null
  -- po usunięciu przez autora `file` jest puste, po usunięciu przez admina po godzinie
  union all select x.file from public.room_messages x where x.file is not null
  union all select x.picture ->> 'ref' from public.rooms x where x.picture is not null
  union all select x.photo #>> '{cut,ref}' from public.venue_photos x where x.photo #>> '{cut,ref}' is not null
  union all select x.photo #>> '{cut,ref}' from public.menu_items x where x.photo #>> '{cut,ref}' is not null
  union all select x.photo #>> '{cut,ref}' from public.offers x where x.photo #>> '{cut,ref}' is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.photo #>> '{cut,ref}' from public.stories x where x.photo #>> '{cut,ref}' is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour')
  union all select x.cover #>> '{cut,ref}' from public.events x where x.cover #>> '{cut,ref}' is not null and (x.removed_at is null or x.removed_at > now() - interval '1 hour');

/* ─────────────────────────────────────────────────────────── zdjęcie w oknie ── */

/** Liczba z podanego przedziału, najwyżej cztery miejsca po przecinku. Cokolwiek innego = null. */
create function private.a_part(v jsonb, low numeric, high numeric) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  -- ułamek może mieć piętnaście tysięcy cyfr, a oglądałby je każdy, komu pokażemy zdjęcie
  if jsonb_typeof(v) is distinct from 'number' or length(v #>> '{}') > 40 or not (v #>> '{}')::numeric between low and high then
    return null;
  end if;
  return trim_scale(round((v #>> '{}')::numeric, 4));
end $$;

/** [środek w poziomie, w pionie, szerokość] w ułamkach okna: wycinek może wystawać poza jego krawędź. */
create function private.a_pose(v jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  x numeric := private.a_part(v -> 0, -0.5, 1.5);
  y numeric := private.a_part(v -> 1, -0.5, 1.5);
  w numeric := private.a_part(v -> 2, 0.1, 3);
begin
  if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v) <> 3 or num_nulls(x, y, w) > 0 then
    return null;
  end if;
  return jsonb_build_array(x, y, w);
end $$;

/** Rzecz bez tła, która stoi przed zdjęciem. Ten sam plik co dotąd (`old`) zostaje, nowy musi być wysłany przez tę osobę jako wycinek. */
create function private.a_cut(v jsonb, old jsonb, who uuid, f text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  at jsonb := nullif(v -> 'at', 'null');
  pose jsonb := nullif(v -> 'pose', 'null');
  behind numeric := private.a_part(v -> 'behind', 0, 1);
  x numeric := private.a_part(at -> 'x', 0, 1);
  y numeric := private.a_part(at -> 'y', 0, 1);
  w numeric := private.a_part(at -> 'w', 0.02, 1);
  same boolean := coalesce(old ->> 'ref' = v ->> 'ref', false);
  wide numeric := private.a_part(case when same then old else v end -> 'width', 1, 10000);
  high numeric := private.a_part(case when same then old else v end -> 'height', 1, 10000);
begin
  if jsonb_typeof(v) <> 'object' or jsonb_typeof(v -> 'ref') is distinct from 'string' then
    perform private.bad(f || '.ref', 'required');
    return null;
  end if;
  if at is not null and num_nulls(x, y, w) > 0 then perform private.bad(f || '.at', 'format'); end if;
  if v ? 'behind' and behind is null then perform private.bad(f || '.behind', 'format'); end if;
  if pose is not null and num_nulls(private.a_pose(pose -> 'pin'), private.a_pose(pose -> 'full')) > 0 then perform private.bad(f || '.pose', 'format'); end if;
  if num_nulls(wide, high) > 0 then perform private.bad(f, 'format'); end if;
  -- JPEG nie ma przezroczystości, więc taki plik nie jest wycinkiem
  if not same and not (v ->> 'ref' ~ '\.(png|webp)$' and coalesce(private.owns_file(v ->> 'ref', 'cut', who), false)) then
    perform private.bad(f || '.ref', 'unknown');
  end if;
  return jsonb_build_object('ref', v ->> 'ref', 'width', round(wide), 'height', round(high))
    || case when at is null then '{}' else jsonb_build_object('at', jsonb_build_object('x', x, 'y', y, 'w', w)) end
    || case when behind is null then '{}' else jsonb_build_object('behind', behind) end
    || case when pose is null then '{}' else jsonb_build_object('pose', jsonb_build_object('pin', private.a_pose(pose -> 'pin'), 'full', private.a_pose(pose -> 'full'))) end;
end $$;

/** Jak zdjęcie leży w oknie: `focal`, `zoom`, `cut` z argumentów. Czego nie podano, to zostaje; `f` stoi przed nazwą tego, co się nie zgadza. */
create function private.with_look(photo jsonb, p jsonb, who uuid, f text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  look jsonb := photo;
  x numeric := private.a_part(p #> '{focal,x}', 0, 1);
  y numeric := private.a_part(p #> '{focal,y}', 0, 1);
  zoom numeric := private.a_part(p -> 'zoom', 1, 3);
begin
  if p ? 'focal' then
    if num_nulls(x, y) > 0 then perform private.bad(f || 'focal', 'format'); end if;
    look := look || jsonb_build_object('focal', jsonb_build_object('x', x, 'y', y));
  end if;
  if p ? 'zoom' then
    if zoom is null then perform private.bad(f || 'zoom', 'format'); end if;
    look := look || jsonb_build_object('zoom', zoom);
  end if;
  if p ? 'cut' then
    look := look || jsonb_build_object('cut', case when p -> 'cut' <> 'null' then private.a_cut(p -> 'cut', photo -> 'cut', who, f || 'cut') end);
  end if;
  return look;
end $$;

-- Nowe zdjęcie: razem z rozmiarem i kolorem przychodzi odcień i przybliżenie, a do okna lokalu także wycinek.
select pg_temp.patch('private.a_photo(jsonb, text, text, uuid, boolean, text)',
  '  if not coalesce(private.owns_file(v ->> ''ref'', purpose, who), false) then',
  $new$  if nullif(v -> 'hue', 'null') is not null and private.a_part(v -> 'hue', 0, 360) is null then
    perform private.bad(f || '.hue', 'format');
    return null;
  end if;
  if not coalesce(private.owns_file(v ->> 'ref', purpose, who), false) then$new$);
select pg_temp.patch('private.a_photo(jsonb, text, text, uuid, boolean, text)',
  $was$  return jsonb_build_object('id', gen_random_uuid(), 'ref', v ->> 'ref', 'width', round((v ->> 'width')::numeric), 'height', round((v ->> 'height')::numeric),
    'color', lower(v ->> 'color'), 'focal', jsonb_build_object('x', v #> '{focal,x}', 'y', v #> '{focal,y}'));$was$,
  $new$  return private.with_look(jsonb_build_object('id', gen_random_uuid(), 'ref', v ->> 'ref', 'width', round((v ->> 'width')::numeric), 'height', round((v ->> 'height')::numeric),
      'color', lower(v ->> 'color')) || case when v ? 'hue' then jsonb_build_object('hue', round(private.a_part(v -> 'hue', 0, 360)) % 360) else '{}' end,
    case when purpose in ('venue', 'offer', 'event', 'menu', 'story') then v else v - 'cut' end, who, f || '.');$new$);

create function public.api_biz_photos_set_look(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.photos.setLook', p);
  x public.venue_photos;
begin
  select * into x from public.venue_photos z where z.venue_id = c.v and z.photo ->> 'id' = p ->> 'photoId';
  if x.id is null then
    perform private.not_found();
  end if;
  x.photo := private.with_look(x.photo, p, c.me);
  perform private.ok();
  update public.venue_photos z set photo = x.photo where z.id = x.id;
  return private.lok_end(c, private.lok_photos(c.v));
end $$;
select private.expose('biz.photos.setLook', 'user');

/* ─────────────────────────────────────────────── odcień i link w wizytówce ── */

create or replace function private.venue_ref(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object('id', x.id, 'slug', coalesce(x.slug, x.id), 'name', x.name, 'kind', coalesce(x.kind, 'other'),
    'cover', c.photo, 'hue', coalesce(to_jsonb(x.hue), c.photo -> 'hue'))
    from public.venues x
    left join lateral (select f.photo from public.venue_photos f where f.venue_id = x.id order by f.pos, f.created_at, f.id limit 1) c on true
   where x.id = v);
end $$;

select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', '''googleReview'', x.google_review)', '''googleReview'', x.google_review, ''googleProfile'', x.google_profile)');
select pg_temp.patch('private.biz_venue(text, text)', '''googleReview'', x.google_review)', '''googleReview'', x.google_review, ''googleProfile'', x.google_profile)');
select pg_temp.patch('private.biz_venue(text, text)', '''hidden'', x.hidden,', '''hidden'', x.hidden, ''hueChosen'', x.hue is not null, ''updatedAt'', private.iso(x.edited_at),');
select pg_temp.patch('public.api_biz_venue_update(jsonb)', '  if t ? ''priceLevel'' then', '  if t ? ''hue'' then n.hue := private.a_int(t, ''hue'', 0, 359, false); end if;
  if t ? ''priceLevel'' then');
select pg_temp.patch('public.api_biz_venue_update(jsonb)', '      if links ? ''googleReview'' then',
  '      if links ? ''googleProfile'' then n.google_profile := private.a_link(links, ''googleProfile'', ''googleProfile'', ''links.googleProfile''); end if;
      if links ? ''googleReview'' then');
select pg_temp.patch('public.api_biz_venue_update(jsonb)', 'google_review = n.google_review,', 'google_review = n.google_review, google_profile = n.google_profile, hue = n.hue,');

/* ─────────────────────────────────────────────────────────────── e-wizytówki ── */

create function private.contact_card(v text, me uuid, near jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.venues;
begin
  select * into x from public.venues z where z.id = v;
  return private.venue_contact(v) || jsonb_build_object('tagline', x.tagline, 'district', x.district, 'open', private.open_state(v),
    'distanceM', private.dist(private.lat(near), private.lng(near), x.lat, x.lng),
    'email', case when x.email_public then x.email end,
    'links', jsonb_build_object('website', x.website, 'instagram', x.instagram, 'facebook', x.facebook, 'googleReview', x.google_review, 'googleProfile', x.google_profile),
    'saved', exists (select 1 from public.saved_venues s where s.user_id = me and s.venue_id = v),
    'updatedAt', private.iso(x.edited_at));
end $$;

/**
 * Kolejność jest dla wszystkich taka sama i nie da się jej kupić: najpierw otwarte teraz, dalej los z daty i numeru lokalu, codziennie nowy.
 * Lokal bez telefonu, poczty dla gości i choćby jednego linku nie ma czego pokazać na wizytówce, więc nie bierze udziału.
 */
create function public.api_venues_cards(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  top integer := case when p ? 'limit' then private.a_int(p, 'limit', 1, private.cfg_int('cards', 'max')) else private.cfg_int('cards', 'shown') end;
  day text := to_char(now() at time zone private.cfg_text('city', 'timezone'), 'YYYY-MM-DD');
  ids text[];
begin
  perform private.ok();
  ids := array(
    select x.id from public.venues x left join (select private.open_now() as id) o on o.id = x.id
     where x.status = 'verified' and not x.hidden and x.removed_at is null
       and num_nonnulls(x.phone, x.website, x.instagram, x.facebook, x.google_profile, case when x.email_public then x.email end) > 0
     order by o.id is null, md5(day || ':' || x.id), x.id limit top);
  return jsonb_build_object('date', day, 'cards', coalesce((
    select jsonb_agg(private.contact_card(u.id, me, near) order by u.i) from unnest(ids) with ordinality u(id, i)), '[]'));
end $$;
select private.expose('venues.cards', 'public');

/* ──────────────────────────────────────────────────────── zamek na nowym ── */

revoke all on function private.a_part(jsonb, numeric, numeric), private.a_pose(jsonb), private.a_cut(jsonb, jsonb, uuid, text),
  private.with_look(jsonb, jsonb, uuid, text), private.contact_card(text, uuid, jsonb) from public, anon, authenticated;

drop function pg_temp.patch(regprocedure, text, text);
