-- Plik z lokalami przynosi też zdjęcia, zdjęcia dań i logo: adres, autora, licencję i podpis. Pokaz robi to samo w
-- src/view/api/demo/methods/admin.listed.ts, kształt opisuje `ListedPicture` w kontrakcie.
--
-- Nic się tu nie pobiera. Zdjęcie leży na naszej stronie (`foto/<miasto>/<plik>`, src/view/config/foto.ts) i tylko taki adres
-- przechodzi: aplikacja nie pyta cudzych serwerów, a zdjęć ze stron lokali nie bierzemy. Zdjęcie, które nie pokazuje tego miejsca,
-- zawsze ma podpis „zdjęcie poglądowe”, cokolwiek mówi plik.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/** Plik w magazynie Supabase (`public/`, `private/`), w aplikacji (`asset/`) albo na naszej stronie (`foto/`). */
create or replace function private.is_photo(v jsonb) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'object' and v ->> 'ref' ~ '^(public|private|asset|foto)/' and jsonb_typeof(v -> 'id') = 'string'
    and jsonb_typeof(v -> 'width') = 'number' and jsonb_typeof(v -> 'height') = 'number'
    and v ->> 'color' ~ '^#[0-9a-f]{6}$' and jsonb_typeof(v #> '{focal,x}') = 'number' and jsonb_typeof(v #> '{focal,y}') = 'number', false);
$$;

/** Tekst, który musi pasować do wzoru: numer zdjęcia, adres na naszej stronie, barwa. */
create function private.a_match(p jsonb, k text, shape text, field text) returns text
language plpgsql set search_path = '' as $$
begin
  if coalesce(jsonb_typeof(p -> k), 'null') = 'null' then perform private.bad(field, 'required'); return null; end if;
  if jsonb_typeof(p -> k) <> 'string' or length(p ->> k) > 200 or p ->> k !~ shape then perform private.bad(field, 'format'); return null; end if;
  return p ->> k;
end $$;
/** Plik na naszej stronie z wymiarami i barwą, w kształcie `Photo`. */
create function private.a_foto(p jsonb, field text) returns jsonb
language sql set search_path = '' as $$
  select jsonb_build_object('id', private.a_match(p, 'id', '^[a-z0-9][a-z0-9-]{0,79}$', field), 'ref', private.a_match(p, 'ref', '^foto/[a-z0-9-]+/[a-z0-9-]+\.(avif|webp|jpg|png)$', field),
    'width', private.a_int(p, 'w', 1, 8000, true, field), 'height', private.a_int(p, 'h', 1, 8000, true, field), 'color', private.a_match(p, 'color', '^#[0-9a-f]{6}$', field),
    'focal', '{"x":0.5,"y":0.5}'::jsonb);
$$;

/** `photos` albo `dishPhotos` z pliku jako lista `Photo`. Każde mówi, czyje jest i skąd; wolna licencja także, jak się nazywa. */
create function private.a_fotos(t jsonb, k text, most integer, hue integer) returns jsonb
language plpgsql set search_path = '' as $$
declare
  s jsonb;
  kind text;
  label jsonb;
  about jsonb;
  author text;
  license text;
  url text;
  line constant integer := private.cfg_int('text', 'menuNote');
  found jsonb := '[]';
begin
  for s in select case when jsonb_typeof(e) = 'object' then e else '{}' end from jsonb_array_elements(private.a_list(t, k, most)) e loop
    kind := coalesce(private.a_enum(s, 'kind', array['mood', 'place', 'render'], false, k), 'mood');
    label := private.a_l10n(s, 'label', line, false, k);
    about := private.a_l10n(s, 'about', line, false, k);
    label := case when label ->> 'pl' <> '' then label end;
    about := case when about ->> 'pl' <> '' then about end;
    author := private.a_line(s, 'author', 80, false, 0, k);
    license := private.a_line(s, 'license', 40, false, 0, k);
    url := private.a_link(s, 'url', null, k);
    if kind = 'render' and label is null or kind <> 'render' and (author is null or url is null) or kind = 'place' and (license is null or coalesce(label, about) is null) then
      perform private.bad(k, 'required');
    end if;
    if jsonb_typeof(s -> 'focal') = 'object' and (private.a_part(s #> '{focal,x}', 0, 1) is null or private.a_part(s #> '{focal,y}', 0, 1) is null) then perform private.bad(k, 'format'); end if;
    found := found || (private.a_foto(s, k) || jsonb_build_object('id', 'photo-' || (s ->> 'id'), 'hue', hue, 'about', about, 'cut', null,
        'source', jsonb_build_object('kind', kind, 'author', author, 'url', url,
          'label', case when kind = 'mood' then '{"pl":"zdjęcie poglądowe","en":"illustrative photo","it":"foto indicativa"}'::jsonb else coalesce(label, about) end)
          || case when license is null then '{}' else jsonb_build_object('license', license) end)
      || case when jsonb_typeof(s -> 'focal') = 'object' then jsonb_build_object('focal', jsonb_build_object('x', s #> '{focal,x}', 'y', s #> '{focal,y}')) else '{}' end);
  end loop;
  return found;
end $$;

select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '  months jsonb;', '  months jsonb;
  shots jsonb;
  dishes jsonb;
  sign jsonb;');
select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '  for s in select e from jsonb_array_elements(private.a_list(t, ''menu'', 40)) e loop', $new$  if private.a_bool(t, 'menuWhole') then x.listing := x.listing || '{"menuWhole":true}'; end if;
  shots := private.a_fotos(t, 'photos', 20, x.hue);
  dishes := private.a_fotos(t, 'dishPhotos', 100, x.hue);
  if exists (select 1 from jsonb_array_elements(shots || dishes) w group by w -> 'id' having count(*) > 1) then perform private.bad('photos', 'format'); end if;
  if coalesce(jsonb_typeof(t -> 'logo'), 'null') <> 'null' then
    sign := private.a_foto(case when jsonb_typeof(t -> 'logo') = 'object' then t -> 'logo' else '{}' end, 'logo');
    if sign -> 'width' <> sign -> 'height' then perform private.bad('logo', 'format'); end if;
  end if;
  for s in select e from jsonb_array_elements(private.a_list(t, 'menu', 40)) e loop$new$);
select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '      items := items || jsonb_build_object(''name'',', $new$      if coalesce(jsonb_typeof(i -> 'photo'), 'null') <> 'null' and not exists (select 1 from jsonb_array_elements(shots || dishes) w where w ->> 'id' = 'photo-' || (i ->> 'photo')) then
        perform private.bad('menu', 'unknown');
      end if;
      items := items || jsonb_build_object('photo', i -> 'photo', 'name',$new$);
select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '(venue_id, section_id, name, note, price_grosze, diet, alcohol, pos)', '(venue_id, section_id, name, note, price_grosze, diet, alcohol, photo, pos)');
select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '(e.v ->> ''alcohol'')::boolean, e.i', '(e.v ->> ''alcohol'')::boolean,
             (select w from jsonb_array_elements(shots || dishes) w where w ->> ''id'' = ''photo-'' || (e.v ->> ''photo'')), e.i');
select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '  delete from public.menu_sections z where z.venue_id = x.id;', $new$  -- plik bez zdjęć żadnych nie zabiera
  if shots <> '[]' then
    delete from public.venue_photos z where z.venue_id = x.id;
    insert into public.venue_photos (venue_id, photo, pos) select x.id, w.v, w.i from jsonb_array_elements(shots) with ordinality w(v, i);
  end if;
  if sign is not null then update public.venues y set logo = sign where y.id = x.id; end if;
  delete from public.menu_sections z where z.venue_id = x.id;$new$);

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
