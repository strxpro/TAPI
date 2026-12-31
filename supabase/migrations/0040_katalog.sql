-- Katalog: prawdziwe lokale z naszej listy, opisane z tego, co same podają publicznie, zanim ktoś z nich wejdzie do TAPI.
-- Zachowanie: docs/KONTRAKT.md („Lokal z listy”). Pokaz robi to samo w src/view/api/demo (`VenueRow.listing`).
--
-- Taki lokal nie ma zespołu, stojaka, punktów, nagród, relacji, stolików ani opinii i nic ich nie udaje. Gdy właściciel przejmie
-- wizytówkę („To mój lokal”, decyzja admina), `listing` znika i lokal jest zwykłym lokalem.

/** Zmienia jedno zdanie w funkcji, która jest już w bazie, i zatrzymuje migrację, gdy tego zdania nie ma. Znika razem z plikiem. */
create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────────────────────────────────── tabele ── */

alter table public.venues
  -- skąd to wiemy i kiedy sprawdzone; null = zwykły lokal
  add column listing   jsonb check (listing is null or coalesce(jsonb_typeof(listing) = 'object' and listing ->> 'checkedOn' ~ '^\d{4}-\d{2}-\d{2}$'
    and jsonb_typeof(listing -> 'sources') = 'array', false)),
  -- jak lokal sam się nazywa: „Restauracja i pizzeria”; null = nazwa rodzaju
  add column kind_name jsonb check (kind_name is null or private.is_l10n(kind_name)),
  -- żyje ze sprzedaży alkoholu: jest na liście, na mapie i w szukaniu, ale nic go nie poleca, nie losuje i nie układa w plan
  add column alcohol   boolean not null default false;

alter table public.wishes drop constraint wishes_kind_check;
alter table public.wishes add constraint wishes_kind_check check (kind in ('city', 'language', 'venue'));
alter table public.wishes add column venue_id text references public.venues on delete cascade;
alter table public.wishes add constraint wishes_venue check ((kind = 'venue') = (venue_id is not null));
create index wishes_venue on public.wishes (venue_id) where venue_id is not null;

alter table public.reports drop constraint reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in
  ('wrong_info', 'closed_for_good', 'take_down', 'coupon_refused', 'wrong_photos', 'offensive', 'spam', 'fake', 'alcohol', 'privacy', 'illegal', 'other'));

/* ─────────────────────────────────────────────────────────────── wizytówki ── */

select pg_temp.patch('private.venue_ref(text)', '''currency'', private.currency_in(x.town))',
  '''currency'', private.currency_in(x.town), ''listed'', x.listing is not null, ''sample'', false, ''kindName'', x.kind_name)');
select pg_temp.patch('private.venue_card(text, uuid, double precision, double precision)', '''isNew'', private.is_fresh(x.public_since)',
  '''alcohol'', x.alcohol, ''isNew'', x.listing is null and private.is_fresh(x.public_since)');
select pg_temp.patch('private.contact_card(text, uuid, jsonb)', '''updatedAt'', private.iso(x.edited_at)', '''updatedAt'', private.iso(x.edited_at), ''checkedOn'', x.listing -> ''checkedOn''');
select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', '''preview'', not private.is_public(v),', '''listing'', x.listing - ''months'', ''preview'', not private.is_public(v),');
-- Zdjęcia dobraliśmy my, więc limit planu ich nie dotyczy.
select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', 'limit (lim ->> ''photos'')::integer', 'limit case when x.listing is null then (lim ->> ''photos'')::integer end');
select pg_temp.patch('public.api_venues_pins(jsonb)', '''isNew'', private.is_fresh(x.public_since)',
  '''listed'', x.listing is not null, ''sample'', false, ''isNew'', x.listing is null and private.is_fresh(x.public_since)');

select pg_temp.patch('private.search_words(public.venues)', 'concat_ws('' · '', x.name, ',
  'concat_ws('' · '', x.name, x.listing ->> ''fullName'', x.kind_name ->> ''pl'', x.kind_name ->> ''en'', x.kind_name ->> ''it'', ');
drop trigger venues_search on public.venues;
create trigger venues_search before insert or update of name, kind, district, tagline, traits, kind_name, listing on public.venues
  for each row execute function private.keep_search();

/* ────────────────────────────────────────────────── kolejność i polecanie ── */

/** Lokal z listy nie ma ofert, po których dałoby się go ocenić: wyżej stoi ten, o którym wiemy więcej. */
create function private.known_of(v text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when x.logo is not null then 2 else 0 end + case when exists (select 1 from public.menu_sections s where s.venue_id = x.id) then 1 else 0 end
    from public.venues x where x.id = v and x.listing is not null), 0);
$$;
select pg_temp.patch('public.api_venues_list(jsonb)', '+ case when f.offers then 5 else 0 end', '+ case when f.offers then 5 else 0 end + private.known_of(f.id)');

select pg_temp.patch('public.api_venues_surprise(jsonb)', 'where x.id in (select private.open_now())', 'where not x.alcohol and x.id in (select private.open_now())');
select pg_temp.patch('public.api_venues_cards(jsonb)', 'where x.status = ''verified'' and not x.hidden', 'where not x.alcohol and x.status = ''verified'' and not x.hidden');
select pg_temp.patch('public.api_venues_nearby(jsonb)', 'where x.status = ''verified'' and not x.hidden', 'where not x.alcohol and x.status = ''verified'' and not x.hidden');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'and private.takes_bookings(v.id), false) as room',
  'and private.takes_bookings(v.id), false) and not (v.alcohol and keys is null) as room');

-- „Jesteśmy w Twoim mieście” i „nowe w Twoim guście” mówią o lokalu, który jest w TAPI, a nie o tym, że dopisaliśmy adres.
select pg_temp.patch('private.tell_towns()', 'where x.status = ''verified'' and not x.hidden', 'where x.listing is null and x.status = ''verified'' and not x.hidden');
select pg_temp.patch('private.tell_curious()', 'where x.status = ''verified'' and not x.hidden', 'where x.listing is null and x.status = ''verified'' and not x.hidden');

/* ────────────────────────────────────────────────── „Zaproś ten lokal” ── */

/** Głos na lokal, który już przejął właściciel, jest spełniony: znika od razu, a po „Cofnij” admina wraca. */
create or replace function private.wishes_of(me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', w.kind, 'value', w.value, 'at', private.iso(w.at))
      || case when w.venue_id is not null then jsonb_build_object('venueId', w.venue_id) else '{}' end order by w.at desc, w.kind desc, w.key desc), '[]')
    from public.wishes w left join public.venues v on v.id = w.venue_id
   where w.user_id = $1 and (w.venue_id is null or v.listing is not null);
$$;
create function private.wish_venue(me uuid, v text, yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  x public.venues;
  most integer := private.cfg_int('wish', 'venues');
begin
  perform private.lock_person(me);
  -- cofnąć głos można też wtedy, gdy lokal już przeszedł do TAPI albo zniknął z listy
  if not yes then
    delete from public.wishes w where w.user_id = me and w.kind = 'venue' and w.key = v;
    return private.wishes_of(me);
  end if;
  select * into x from public.venues z where z.id = v;
  if x.id is null or x.listing is null or not private.is_public(v) then
    perform private.not_found();
  end if;
  if not exists (select 1 from public.wishes w where w.user_id = me and w.kind = 'venue' and w.key = v) then
    if (select count(*) from public.wishes w where w.user_id = me and w.kind = 'venue') >= most then
      perform private.over_limit('wishes', most);
    end if;
    -- nazwa z naszej listy, nigdy z telefonu
    insert into public.wishes (user_id, kind, key, value, venue_id) values (me, 'venue', v, x.name, v);
  end if;
  return private.wishes_of(me);
end $$;
select pg_temp.patch('public.api_profile_wish(jsonb)', 'array[''city'', ''language'']', 'array[''city'', ''language'', ''venue'']');
select pg_temp.patch('public.api_profile_wish(jsonb)', 'private.cfg_int(''wish'', ''cityName''), true)', 'private.cfg_int(''wish'', ''cityName''), what is distinct from ''venue'')');
select pg_temp.patch('public.api_profile_wish(jsonb)', '  perform private.throttle(me);', '  perform private.throttle(me);
  if what = ''venue'' then
    perform private.ok();
    return private.wish_venue(me, left(coalesce(p ->> ''venueId'', ''''), 100), yes);
  end if;');

/* ──────────────────────────────────────── „Usuń ten lokal” i „To mój lokal” ── */

select pg_temp.patch('public.api_reports_create(jsonb)', '''closed_for_good'', ''coupon_refused''', '''closed_for_good'', ''take_down'', ''coupon_refused''');
select pg_temp.patch('public.api_reports_create(jsonb)', '  if done is not null then return done; end if;', $new$  if done is not null then return done; end if;
  if why = 'take_down' and what is distinct from 'venue' then perform private.bad('reason', 'unknown'); end if;$new$);

-- Przez `adm_set`, więc „Cofnij” oddaje też datę sprawdzenia i źródła.
select pg_temp.patch('private.adm_decide(public.queue_items, boolean, text, text, timestamptz)', '-- Właściciel się znalazł, więc pozostałe prośby o ten lokal też dostają odpowiedź.', $new$if v.listing is not null then
        perform private.adm_set(d, 'venues', v.id, jsonb_build_object('listing', null, 'public_since', now(), 'edited_at', now()));
      end if;
      -- Właściciel się znalazł, więc pozostałe prośby o ten lokal też dostają odpowiedź.$new$);

/* ─────────────────────────────────────────── panel: dopisz lokal do listy ── */

/** Lista tekstów albo cen z pliku: czego nie rozumiemy, to mówimy przy którym polu, zamiast zgadywać. */
create function private.a_list(p jsonb, k text, most integer, field text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb := p -> k; f text := coalesce(field, k);
begin
  if v is null or jsonb_typeof(v) = 'null' then return '[]'; end if;
  if jsonb_typeof(v) <> 'array' then perform private.bad(f, 'format'); return '[]'; end if;
  if jsonb_array_length(v) > most then perform private.bad(f, 'too_long'); return '[]'; end if;
  return v;
end $$;
/** Tekst w trzech językach albo nic: dopisek, którego nie ma, nie zostawia pustej linijki na karcie. */
create function private.a_words(p jsonb, k text, max integer) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb := private.a_l10n(p, k, max);
begin
  return case when v ->> 'pl' <> '' then v end;
end $$;

/**
 * Jeden lokal z listy: nowy albo ten sam jeszcze raz, z nową datą sprawdzenia. Rozpoznaje go po `key` (to też jego adres w linku).
 * Kształt jak w plikach src/view/assets/lokale. Zdjęć tędy nie ma: idą osobno, z autorem i podpisem.
 */
create function public.api_admin_venues_save_listed(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.venues.saveListed', p);
  t jsonb := case when jsonb_typeof(p -> 'place') = 'object' then p -> 'place' else '{}' end;
  sure boolean := coalesce(private.a_bool(p, 'notDuplicate'), false);
  line constant integer := private.cfg_int('text', 'menuNote');
  x public.venues;
  pin record;
  book jsonb;
  src jsonb := '[]';
  months jsonb;
  sections jsonb := '[]';
  items jsonb;
  s jsonb;
  i jsonb;
  n integer := 0;
  total integer := 0;
  same text;
  squeezed text;
  sec uuid;
  key text := private.a_line(t, 'key', 60, true);
begin
  if done is not null then
    return done;
  end if;
  if key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then perform private.bad('key', 'format'); end if;
  x.name := private.a_line(t, 'name', private.cfg_int('text', 'venueName'), true);
  x.kind := private.a_enum(t, 'kind', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']);
  x.kind_name := private.a_words(t, 'kindName', 40);
  x.tagline := private.a_l10n(t, 'tagline', private.cfg_int('text', 'tagline'));
  x.about := private.a_l10n(t, 'about', private.cfg_int('text', 'about'));
  x.address := private.a_line(t, 'address', private.cfg_int('text', 'address'), true);
  x.district := private.a_line(t, 'district', private.cfg_int('text', 'personName'));
  x.phone := private.a_phone(t, 'phone');
  x.website := private.a_link(t, 'website');
  x.instagram := private.a_link(t, 'instagram', 'instagram');
  x.facebook := private.a_link(t, 'facebook', 'facebook');
  x.traits := private.in_trait_order(coalesce(private.a_enums(t, 'traits', private.trait_keys()), '{}'));
  x.hue := private.a_int(t, 'hue', 0, 359, false);
  x.alcohol := coalesce(private.a_bool(t, 'alcohol'), false);
  -- w pliku zakres to para ["10:00", "22:00"], w bazie {open, close}; brak tygodnia = lokal nie podaje godzin
  if jsonb_typeof(t -> 'week') = 'object' then
    x.week := private.a_week(jsonb_build_object('week', (select jsonb_object_agg(d.key, case when jsonb_typeof(d.value) = 'array' then coalesce((
      select jsonb_agg(case when jsonb_typeof(r) = 'array' then jsonb_build_object('open', r -> 0, 'close', r -> 1) else r end) from jsonb_array_elements(d.value) r), '[]') else d.value end)
      from jsonb_each(t -> 'week') d)), 'week');
  elsif jsonb_typeof(t -> 'week') not in ('null') then
    perform private.bad('week', 'format');
  end if;
  book := case when jsonb_typeof(t -> 'booking') = 'object' then t -> 'booking' else '{}' end;
  book := jsonb_build_object('url', private.a_link(book, 'url', null, 'booking.url'), 'note', private.a_words(book, 'note', line));
  for s in select e from jsonb_array_elements(private.a_list(t, 'sources', 8)) e loop
    -- część stron nie ma https: adres wolno podać jako źródło, ale aplikacja go nie otwiera
    perform private.a_link(jsonb_build_object('url', regexp_replace(s ->> 'url', '^\s*http:', 'https:')), 'url', null, 'sources');
    src := src || jsonb_build_object('name', private.a_line(s, 'name', 80, true, 0, 'sources'), 'url', btrim(s ->> 'url'));
    if s ->> 'url' is null then perform private.bad('sources', 'required'); end if;
  end loop;
  -- bez źródła nie ma „skąd to wiemy”
  if src = '[]' then perform private.bad('sources', 'required'); end if;
  months := case when jsonb_typeof(t -> 'months') = 'array' then private.a_list(t, 'months', 12) end;
  if exists (select 1 from jsonb_array_elements(months) m where jsonb_typeof(m) <> 'number' or m::text !~ '^([1-9]|1[0-2])$') then perform private.bad('months', 'format'); end if;
  x.listing := jsonb_build_object(
    'checkedOn', to_char(private.a_date(t, 'checkedOn'), 'YYYY-MM-DD'), 'sources', src, 'fullName', private.a_line(t, 'fullName', private.cfg_int('text', 'about')),
    'hoursNote', private.a_words(t, 'hoursNote', line), 'seasonNote', private.a_words(t, 'season', line), 'menuNote', private.a_words(t, 'menuNote', line),
    'booking', case when num_nonnulls(book ->> 'url', book ->> 'note') > 0 then book end, 'phone2', private.a_phone(t, 'phone2'),
    'approx', coalesce(private.a_bool(t, 'approx'), false), 'months', months);
  if (x.listing ->> 'checkedOn')::date > (now() at time zone 'Europe/Warsaw')::date + 1 then perform private.bad('checkedOn', 'too_big'); end if;
  for s in select e from jsonb_array_elements(private.a_list(t, 'menu', 40)) e loop
    items := '[]';
    for i in select e from jsonb_array_elements(private.a_list(s, 'items', 100, 'menu')) e loop
      total := total + 1;
      if jsonb_typeof(i -> 'price') not in ('number', 'null') then perform private.bad('menu', 'format'); end if;
      items := items || jsonb_build_object('name', private.a_l10n(i, 'name', private.cfg_int('text', 'menuItem'), true, 'menu'), 'note', private.a_l10n(i, 'note', line, false, 'menu'),
        'price', private.a_int(jsonb_build_object('price', case when jsonb_typeof(i -> 'price') = 'number' then to_jsonb(round((i ->> 'price')::numeric * 100)) end), 'price', 0, 10000000, false, 'menu'),
        'diet', to_jsonb(coalesce(private.a_enums(i, 'diet', array['vegetarian', 'vegan', 'gluten_free', 'spicy'], 'menu'), '{}')), 'alcohol', coalesce(private.a_bool(i, 'alcohol', false, 'menu'), false));
    end loop;
    sections := sections || jsonb_build_object('name', private.a_l10n(s, 'section', private.cfg_int('text', 'menuSection'), true, 'menu'), 'items', items);
  end loop;
  if total > 300 then perform private.bad('menu', 'too_long'); end if;
  select * into pin from private.adm_pin(t);
  -- lokal z brzegu miasta bywa bliżej środka sąsiedniej wsi: wtedy plik mówi, dokąd należy
  x.town := private.a_town(t);
  if x.town is not null and not exists (select 1 from public.towns w where w.id = x.town and private.dist(w.lat, w.lng, pin.lat, pin.lng) <= private.cfg_int('town', 'reachKm') * 1000) then
    perform private.bad('town', 'unknown');
  end if;
  perform private.ok();

  perform pg_advisory_xact_lock(hashtextextended('tapi.venue_names', 0));
  select y.id into same from public.venues y where y.slug = key or y.id = key order by y.slug = key desc limit 1 for update;
  if same is not null and not exists (select 1 from public.venues y where y.id = same and y.listing is not null and y.removed_at is null
       and not exists (select 1 from public.venue_members m where m.venue_id = y.id)) then
    -- ma już zespół albo nigdy nie był z listy: takiego lokalu plik nie nadpisze
    perform private.conflict('duplicate_venue', same);
  end if;
  x.id := same;
  if x.id is null then
    squeezed := regexp_replace(private.bare(x.name), '[^a-z0-9]+', '', 'g');
    select y.id into same from public.venues y where not sure and y.status = 'verified' and not y.hidden and y.removed_at is null
       and regexp_replace(private.bare(y.name), '[^a-z0-9]+', '', 'g') = squeezed and private.dist(y.lat, y.lng, pin.lat, pin.lng) <= 300 limit 1;
    if same is not null then perform private.conflict('duplicate_venue', same); end if;
    x.id := gen_random_uuid()::text;
    insert into public.venues (id, slug, name, kind, cat, cat_label, address, lat, lng, timezone, status, public_since, verification_status, listing)
    values (x.id, key, x.name, x.kind, (case when x.kind in ('cafe', 'sweets') then 'kawa' when x.kind in ('bar', 'club') then 'noc' when x.kind = 'restaurant' then 'gastro' else 'event' end)::public.venue_cat,
      x.kind, x.address, pin.lat, pin.lng, private.zone_in(null), 'verified', now(), 'VERIFIED', x.listing);
    insert into public.booking_settings (venue_id) values (x.id) on conflict do nothing;
  end if;
  update public.venues y set name = x.name, kind = x.kind, kind_name = x.kind_name, tagline = x.tagline, about = x.about, address = x.address, district = x.district,
      lat = pin.lat, lng = pin.lng, phone = x.phone, website = x.website, instagram = x.instagram, facebook = x.facebook, traits = x.traits, hue = x.hue, alcohol = x.alcohol,
      week = coalesce(x.week, '{"1":[],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}'), listing = x.listing, updated_at = now()
   where y.id = x.id;
  if x.town is not null then update public.venues y set town = x.town, timezone = private.zone_in(x.town) where y.id = x.id; end if;
  -- po co się tam idzie i ile to mniej więcej kosztuje: z rodzaju i ze środkowej ceny menu, jak w pokazie
  update public.venues y set
      moods = case when x.kind = 'restaurant' then array['foodie'] when x.kind = 'sweets' then array['foodie', 'calm'] when x.kind = 'cafe' then array['calm']
        when x.kind in ('bar', 'club') then array['party'] when x.kind = 'culture' then array['culture'] else '{}' end,
      price_level = (select case when count(*) < 5 or x.kind in ('culture', 'shop') then null
          when (array_agg(c.price order by c.price))[count(*) / 2 + 1] <= (min(w.one) + min(w.two)) / 2 then 1
          when (array_agg(c.price order by c.price))[count(*) / 2 + 1] <= (min(w.two) + min(w.three)) / 2 then 2 else 3 end
        from (select (d ->> 'price')::numeric as price from jsonb_array_elements(sections) c1 cross join lateral jsonb_array_elements(c1 -> 'items') d where d -> 'price' <> 'null') c
       cross join lateral (select (z ->> '1')::numeric as one, (z ->> '2')::numeric as two, (z ->> '3')::numeric as three from (select private.cfg('planner', 'spendIn', private.currency_in(y.town)) as z) z1) w)
   where y.id = x.id;
  delete from public.menu_sections z where z.venue_id = x.id;
  for s in select e from jsonb_array_elements(sections) e loop
    n := n + 1;
    insert into public.menu_sections (venue_id, name, pos) values (x.id, s -> 'name', n) returning id into sec;
    insert into public.menu_items (venue_id, section_id, name, note, price_grosze, diet, alcohol, pos)
      select x.id, sec, e.v -> 'name', e.v -> 'note', (e.v ->> 'price')::integer, array(select jsonb_array_elements_text(e.v -> 'diet')), (e.v ->> 'alcohol')::boolean, e.i
        from jsonb_array_elements(s -> 'items') with ordinality e(v, i);
  end loop;
  perform private.adm_log_venue(me, 'admin.venues.saveListed', x.id);
  return private.once_done(me, 'admin.venues.saveListed', p, private.adm_venue_view(x.id));
end $$;
select private.expose('admin.venues.saveListed', 'user');

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%'
             and not coalesce(p.proconfig, '{}') @> array['jit=off'] loop
    execute format('alter function %s set jit = off', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
