-- Miejscowość lokalu, wydarzenia, atrakcji i konta; waluta i strefa kraju; logo lokalu; „Daj znać, gdy tu będziecie”.
--
-- Miejscowość nigdy nie przychodzi z telefonu: liczy ją pinezka (`town_at`), tą samą regułą co `Atlas.nearest` w
-- src/view/api/towns/atlas.ts. Wyjątkiem jest miejscowość, którą ktoś wybrał dla siebie (konto, pytanie o listę).
-- Położenie gościa tu nie trafia: najbliższą miejscowość telefon liczy sam.
--
-- Nowa metoda z polem `town`:
--   here text := private.a_town(p);        -- null = bez miejscowości, nieznana = `invalid`
--   … where here is null or v.town = here

insert into public.app_config (key, value) values
  ('countries', $cfg${"PL":{"name":{"pl":"Polska","en":"Poland","it":"Polonia"},"language":"pl","currency":"PLN","timezone":"Europe/Warsaw","bounds":[48.9,14,55,24.3]},"IT":{"name":{"pl":"Włochy","en":"Italy","it":"Italia"},"language":"it","currency":"EUR","timezone":"Europe/Rome","bounds":[35.3,6.5,47.2,18.7]}}$cfg$),
  ('town', $cfg${"first":"pl-krakow","pullKm":0.007,"reachKm":25,"nearest":6,"recent":5,"found":8}$cfg$),
  ('logo', $cfg${"px":512,"maxBytes":524288}$cfg$)
on conflict (key) do update set value = excluded.value, updated_at = now();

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

/* ─────────────────────────────────────────────────────── miejscowość z pinezki ── */

/**
 * Miejscowość punktu: ta, dla której `odległość − pullKm × √(ludzie)` jest najmniejsza. Duże miasto sięga dalej, ale w środku
 * podmiejskiej miejscowości wygrywa ona. null = dalej niż `reachKm` od każdej z naszych, czyli za granicą albo na morzu.
 */
create function private.town_at(lat double precision, lng double precision) returns text
language sql stable security definer set search_path = '' as $$
  with n as (select (private.cfg('town', 'pullKm') #>> '{}')::double precision as pull, private.cfg_int('town', 'reachKm') as reach),
  best as (
    select t.id, k.km from n cross join public.towns t
     cross join lateral (select 12742 * asin(least(1, sqrt(sin(radians(t.lat - town_at.lat) / 2) ^ 2
       + cos(radians(town_at.lat)) * cos(radians(t.lat)) * sin(radians(t.lng - town_at.lng) / 2) ^ 2))) as km offset 0) k
     -- dalsza niż zasięg i największe przyciąganie (Rzym, 11 km) nie może ani wygrać, ani zmienić odpowiedzi
     where t.lat between town_at.lat - 0.4 and town_at.lat + 0.4 and t.lng between town_at.lng - 0.7 and town_at.lng + 0.7
     order by k.km - n.pull * sqrt(1000 * power(2, t.size / 4.0)), t.people desc, t.id limit 1)
  select b.id from best b cross join n where b.km <= n.reach;
$$;

create function private.town_ref(town text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'country', t.country) from public.towns t where t.id = town_ref.town;
$$;
/** Ludzie z grubsza, dwie cyfry i zera, tak samo jak `peopleOf` w telefonie. */
create function private.town_view(town text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.town_ref(t.id) || jsonb_build_object('region', r.name, 'lat', t.lat, 'lng', t.lng, 'timezone', t.timezone, 'people', (round(a.about / s.step) * s.step)::integer)
    from public.towns t join public.town_regions r on r.code = t.region
   cross join lateral (select 1000 * power(2, t.size / 4.0) as about) a
   cross join lateral (select power(10, floor(log(a.about)) - 1) as step) s
   where t.id = town_view.town;
$$;
create function private.zone_in(town text) returns text
language sql stable security definer set search_path = '' as $$
  select private.cfg_text('countries', upper(left(coalesce(zone_in.town, private.cfg_text('town', 'first')), 2)), 'timezone');
$$;
create function private.currency_in(town text) returns text
language sql stable security definer set search_path = '' as $$
  select private.cfg_text('countries', upper(left(coalesce(currency_in.town, private.cfg_text('town', 'first')), 2)), 'currency');
$$;

/** Miejscowość z argumentów. null = nie podano. */
create function private.a_town(p jsonb, k text default 'town', field text default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare town text;
begin
  if p -> k is null or p -> k = 'null' then
    return null;
  end if;
  select t.id into town from public.towns t where jsonb_typeof(p -> k) = 'string' and t.id = p ->> k;
  if town is null then
    perform private.bad(coalesce(field, k), 'unknown');
  end if;
  return town;
end $$;

/** Czy z tej pinezki da się prowadzić lokal: w jednym z naszych krajów i niedaleko którejś z miejscowości. Inaczej `lat: unknown`. */
create function private.check_pin(lat jsonb, lng jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  k text;
  v jsonb;
  whole boolean := true;
begin
  foreach k in array array['lat', 'lng'] loop
    v := case k when 'lat' then check_pin.lat else check_pin.lng end;
    if jsonb_typeof(v) is distinct from 'number' or length(v #>> '{}') > 40 then
      perform private.bad(k, case when v is null or v = 'null' then 'required' else 'format' end);
      whole := false;
    end if;
  end loop;
  if whole and (not exists (select 1 from jsonb_each(private.cfg('countries')) c
        where (check_pin.lat #>> '{}')::numeric between (c.value #>> '{bounds,0}')::numeric and (c.value #>> '{bounds,2}')::numeric
          and (check_pin.lng #>> '{}')::numeric between (c.value #>> '{bounds,1}')::numeric and (c.value #>> '{bounds,3}')::numeric)
      or private.town_at((check_pin.lat #>> '{}')::double precision, (check_pin.lng #>> '{}')::double precision) is null) then
    perform private.bad('lat', 'unknown');
  end if;
end $$;
create or replace function private.fd_pin(p jsonb) returns void
language sql stable security definer set search_path = '' as $$ select private.check_pin(p -> 'lat', p -> 'lng') $$;
create or replace function private.adm_pin(p jsonb, out lat double precision, out lng double precision)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_pin(p -> 'lat', p -> 'lng');
  lat := case when jsonb_typeof(p -> 'lat') = 'number' then (p ->> 'lat')::double precision end;
  lng := case when jsonb_typeof(p -> 'lng') = 'number' then (p ->> 'lng')::double precision end;
end $$;

/* ─────────────────────────────────────────────────────────── gdzie co stoi ── */

alter table public.venues
  add column town text not null default 'pl-krakow' references public.towns,
  -- Znak lokalu, kwadrat. Puste: telefon rysuje pierwszą literę nazwy.
  add column logo jsonb check (logo is null or (private.is_photo(logo) and logo -> 'width' = logo -> 'height'));
create index venues_town on public.venues (town);
/** Tylko dla wydarzeń miasta. Wydarzenie lokalu stoi tam, gdzie lokal, więc tu jest puste. */
alter table public.events add column town text references public.towns;
create index events_town on public.events (town) where town is not null;
alter table public.spots add column town text not null default 'pl-krakow' references public.towns;
/** Wybrana na którymkolwiek telefonie. Widzi ją tylko ta osoba. */
alter table public.profiles add column town text references public.towns;
update public.profiles p set town = private.cfg_text('town', 'first') where p.city = 'krakow';

/** Miejscowość i strefa idą za pinezką, którąkolwiek drogą ją zmieniono. Bez pinezki albo za granicą (stare wiersze) zostaje pierwsza. */
create function private.place_venue() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.town := coalesce(private.town_at(new.lat, new.lng), private.cfg_text('town', 'first'));
  new.timezone := private.zone_in(new.town);
  return new;
end $$;
create trigger venues_place before insert or update of lat, lng on public.venues for each row execute function private.place_venue();
create function private.place_spot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.town := coalesce(private.town_at(new.lat, new.lng), private.cfg_text('town', 'first'));
  return new;
end $$;
create trigger spots_place before insert or update of lat, lng on public.spots for each row execute function private.place_spot();
create function private.place_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.town := case when new.venue_id is null then
    coalesce(private.town_at((new.spot ->> 'lat')::double precision, (new.spot ->> 'lng')::double precision), private.cfg_text('town', 'first')) end;
  return new;
end $$;
create trigger events_place before insert or update of spot, venue_id on public.events for each row execute function private.place_event();

update public.venues x set lat = x.lat;
update public.spots x set lat = x.lat;
update public.events x set spot = x.spot where x.venue_id is null;

/** Prośba o miejscowość wybraną z listy. Puste: wpisana słowami, liczy się nazwa. */
alter table public.wishes add column town text references public.towns;
create function private.wish_is_for(w public.wishes, x public.towns) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when w.town is not null then w.town = x.id
    else exists (select 1 from jsonb_each_text(x.name) n where n.value <> '' and private.bare(n.value) = w.key) end;
$$;

/* ─────────────────────────────────────────────────────────────────── wizytówki ── */

create or replace function private.venue_ref(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object('id', x.id, 'slug', coalesce(x.slug, x.id), 'name', x.name, 'kind', coalesce(x.kind, 'other'),
    'cover', c.photo, 'hue', coalesce(to_jsonb(x.hue), c.photo -> 'hue'), 'logo', x.logo, 'currency', private.currency_in(x.town))
    from public.venues x
    left join lateral (select f.photo from public.venue_photos f where f.venue_id = x.id order by f.pos, f.created_at, f.id limit 1) c on true
   where x.id = v);
end $$;
select pg_temp.patch('private.venue_card(text, uuid, double precision, double precision)', '''district'', x.district,', '''district'', x.district, ''town'', private.town_ref(x.town),');
select pg_temp.patch('private.contact_card(text, uuid, jsonb)', '''district'', x.district,', '''district'', x.district, ''town'', private.town_ref(x.town),');
select pg_temp.patch('private.biz_venue(text, text)', '''district'', x.district,', '''district'', x.district, ''town'', private.town_ref(x.town),');
select pg_temp.patch('private.adm_spot(public.spots)', '''district'', x.district,', '''district'', x.district, ''town'', private.town_ref(x.town),');
select pg_temp.patch('private.event_card(uuid, uuid, double precision, double precision)', '''district'', v.district,',
  '''district'', v.district, ''town'', private.town_ref(coalesce(v.town, x.town)), ''timezone'', coalesce(v.timezone, private.zone_in(x.town)), ''currency'', private.currency_in(coalesce(v.town, x.town)),');

-- Przypomnienia i wiadomości o wydarzeniu miasta: w strefie miejsca, w którym się odbywa.
select pg_temp.patch('private.remind_of(uuid, uuid)', 'coalesce(v.timezone, private.cfg_text(''city'', ''timezone''))', 'coalesce(v.timezone, private.zone_in(x.town))');
select pg_temp.patch('private.event_vars(uuid)', 'coalesce(v.timezone, private.cfg_text(''city'', ''timezone''))', 'coalesce(v.timezone, private.zone_in(x.town))');
select pg_temp.patch('private.remind_events()', 'coalesce(v.timezone, private.cfg_text(''city'', ''timezone''))', 'coalesce(v.timezone, private.zone_in(x.town))');
select pg_temp.patch('public.api_admin_events_cancel(jsonb)', 'private.cfg_text(''city'', ''timezone'')', 'private.zone_in(x.town)');

/* ──────────────────────────────────────────────── nowy lokal i zmiana pinezki ── */

select pg_temp.patch('public.api_biz_venue_update(jsonb)', '  box jsonb := private.cfg(''city'', ''bounds'');
', '');
select pg_temp.patch('public.api_biz_venue_update(jsonb)', '    n.lat := private.lok_coord(coalesce(nullif(t -> ''lat'', ''null''), to_jsonb(x.lat)), ''lat'', (box ->> 0)::numeric, (box ->> 2)::numeric);
    n.lng := private.lok_coord(coalesce(nullif(t -> ''lng'', ''null''), to_jsonb(x.lng)), ''lng'', (box ->> 1)::numeric, (box ->> 3)::numeric);',
  '    perform private.check_pin(coalesce(nullif(t -> ''lat'', ''null''), to_jsonb(x.lat)), coalesce(nullif(t -> ''lng'', ''null''), to_jsonb(x.lng)));
    n.lat := case when jsonb_typeof(coalesce(t -> ''lat'', ''null'')) = ''number'' then (t ->> ''lat'')::double precision else x.lat end;
    n.lng := case when jsonb_typeof(coalesce(t -> ''lng'', ''null'')) = ''number'' then (t ->> ''lng'')::double precision else x.lng end;');
drop function private.lok_coord(jsonb, text, numeric, numeric);
-- Strefę i miejscowość wpisuje wyzwalacz.
select pg_temp.patch('private.new_venue(text, text, text, double precision, double precision, text, jsonb, text)', 'private.cfg_text(''city'', ''timezone'')', 'private.zone_in(null)');
select pg_temp.patch('public.api_admin_venues_create(jsonb)', 'private.cfg_text(''city'', ''timezone'')', 'private.zone_in(null)');

/* ═══════════════════════════════════════════════════ pytania o miejscowość ═══ */

select pg_temp.patch('public.api_venues_list(jsonb)', '  liked text[];', '  here text := private.a_town(p);
  liked text[];');
select pg_temp.patch('public.api_venues_list(jsonb)', 'where x.status = ''verified'' and not x.hidden and x.removed_at is null',
  'where x.status = ''verified'' and not x.hidden and x.removed_at is null and (here is null or x.town = here)');

select pg_temp.patch('public.api_venues_pins(jsonb)', 'declare me uuid := private.viewer();
begin
', 'declare
  me uuid := private.viewer();
  here text := private.a_town(p);
begin
  perform private.ok();
');
select pg_temp.patch('public.api_venues_pins(jsonb)', 'z.removed_at is null order by', 'z.removed_at is null and (here is null or z.town = here) order by');
select pg_temp.patch('public.api_venues_pins(jsonb)', '''isNew'', private.is_fresh(x.public_since)',
  '''isNew'', private.is_fresh(x.public_since), ''logo'', x.logo, ''hue'', coalesce(to_jsonb(x.hue), (select h.photo -> ''hue'' from public.venue_photos h where h.venue_id = x.id order by h.pos, h.created_at, h.id limit 1))');

select pg_temp.patch('public.api_venues_cards(jsonb)', '  day text := to_char(now() at time zone private.cfg_text(''city'', ''timezone''), ''YYYY-MM-DD'');', '  here text := private.a_town(p);
  day text := to_char(now() at time zone private.zone_in(here), ''YYYY-MM-DD'');');
select pg_temp.patch('public.api_venues_cards(jsonb)', 'where x.status = ''verified'' and not x.hidden and x.removed_at is null',
  'where x.status = ''verified'' and not x.hidden and x.removed_at is null and (here is null or x.town = here)');

select pg_temp.patch('public.api_venues_surprise(jsonb)', '  drawn text;', '  here text := private.a_town(p);
  drawn text;');
select pg_temp.patch('public.api_venues_surprise(jsonb)', 'where x.id in (select private.open_now())', 'where x.id in (select private.open_now()) and (here is null or x.town = here)');

select pg_temp.patch('public.api_events_list(jsonb)', '  tz text := private.cfg_text(''city'', ''timezone'');', '  here text := private.a_town(p);
  tz text := private.zone_in(here);');
select pg_temp.patch('public.api_events_list(jsonb)', '     and (kinds is null or e.kind = any (kinds))', '     and (here is null or coalesce(v.town, e.town) = here)
     and (kinds is null or e.kind = any (kinds))');

select pg_temp.patch('public.api_stories_list(jsonb)', '  near jsonb := private.a_place(p, ''near'');', '  near jsonb := private.a_place(p, ''near'');
  here text := private.a_town(p);');
select pg_temp.patch('public.api_stories_list(jsonb)', 'z.removed_at is null', 'z.removed_at is null and (here is null or z.town = here)');

select pg_temp.patch('public.api_coupons_list(jsonb)', '  near jsonb := private.a_place(p, ''near'');', '  near jsonb := private.a_place(p, ''near'');
  here text := private.a_town(p);');
select pg_temp.patch('public.api_coupons_list(jsonb)', 'and (only_venue is null or v.id = only_venue)', 'and (only_venue is null or v.id = only_venue) and (here is null or v.town = here)');

select pg_temp.patch('public.api_search_suggest(jsonb)', 'declare q text := private.plain_words(left(coalesce(p ->> ''q'', ''''), 100));
begin
', 'declare
  q text := private.plain_words(left(coalesce(p ->> ''q'', ''''), 100));
  here text := private.a_town(p);
begin
  perform private.ok();
');
select pg_temp.patch('public.api_search_suggest(jsonb)', 'where x.status = ''verified'' and not x.hidden and x.removed_at is null',
  'where x.status = ''verified'' and not x.hidden and x.removed_at is null and (here is null or x.town = here)');
select pg_temp.patch('public.api_search_suggest(jsonb)', 'where e.cancelled_at is null and e.removed_at is null
',
  'where e.cancelled_at is null and e.removed_at is null and (here is null or coalesce((select v.town from public.venues v where v.id = e.venue_id), e.town) = here)
');

create or replace function public.api_map_stats(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  here text := private.a_town(p);
  tz text := private.zone_in(here);
  guests integer;
begin
  perform private.ok();
  select count(distinct t.user_id) into guests from public.taps t
   where not t.test and t.at >= private.wall(private.work_day(now(), tz), private.cfg_text('day_starts'), tz)
     and (here is null or t.venue_id in (select v.id from public.venues v where v.town = here));
  return jsonb_build_object(
    'city', jsonb_build_object(
      'venues', (select count(*) from public.venues x where x.status = 'verified' and not x.hidden and x.removed_at is null and (here is null or x.town = here)),
      'openNow', (select count(*) from private.open_now() o(id) where here is null or o.id in (select v.id from public.venues v where v.town = here)),
      -- przy kilku osobach w mieście liczba mówiłaby o konkretnych ludziach
      'guestsToday', case when guests >= private.cfg_int('popular', 'minGuests') then guests end),
    'my', case when me is not null then (
      with mine as materialized (
        select t.* from public.taps t where t.user_id = me and (here is null or t.venue_id in (select v.id from public.venues v where v.town = here))
      ), cells as (select distinct t.cell from mine t where t.cell <> '-')
      select jsonb_build_object(
        'quarters', jsonb_build_object('seen', (select count(*) from cells), 'all', (select count(*) from (
          select private.fog_cell(v.lat, v.lng) from public.venues v
           where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null and (here is null or v.town = here)
          union select c.cell from cells c) z)),
        'venues', (select count(distinct t.venue_id) from mine t where not t.test),
        'visits', (select count(*) from mine t where not t.test),
        'saved', (select count(*) from public.saved_venues s join public.venues v on v.id = s.venue_id where s.user_id = me and private.is_public(v.id) and (here is null or v.town = here)),
        'followed', (select count(*) from public.follows f join public.venues v on v.id = f.venue_id where f.user_id = me and private.is_public(v.id) and (here is null or v.town = here)),
        'discoveryPoints', (select coalesce(sum(l.points), 0) from public.points_ledger l where l.user_id = me and l.reason = 'first_visit'
          and (here is null or l.venue_id in (select v.id from public.venues v where v.town = here))))) end);
end $$;

create or replace function public.api_tap_fog(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  here text := private.a_town(p);
  spots text[] := array(select v.id from public.venues v where v.town = here);
  cells text[];
begin
  perform private.ok();
  cells := array(select distinct t.cell from public.taps t where t.user_id = me and t.cell <> '-' and (here is null or t.venue_id = any (spots)) order by 1);
  return jsonb_build_object('cells', to_jsonb(cells),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('venueId', v.id, 'lat', v.lat, 'lng', v.lng, 'visits', q.n, 'lastAt', private.iso(q.last)) order by q.last desc, v.id), '[]')
      from (select t.venue_id, count(*) as n, max(t.at) as last from public.taps t where t.user_id = me group by 1) q
      join public.venues v on v.id = q.venue_id where v.removed_at is null and v.lat is not null and v.lng is not null and (here is null or v.town = here)),
    'total', (select count(*) from (
      select private.fog_cell(v.lat, v.lng) from public.venues v
       where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null and (here is null or v.town = here)
      union select unnest(cells)) z));
end $$;

/** Punkty ze stuknięć i różne miejsca, w jednej miejscowości. Tytuł zostaje wspólny dla wszystkich miejsc. */
create function private.earned_in(who uuid, since timestamptz, here text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.points), 0)::integer from public.points_ledger l join public.venues v on v.id = l.venue_id
   where l.user_id = who and l.reason in ('visit', 'first_visit', 'streak') and (since is null or l.at >= since) and v.town = here;
$$;
create function private.places_in_town(who uuid, here text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct t.venue_id)::integer from public.taps t join public.venues v on v.id = t.venue_id where t.user_id = who and not t.test and v.town = here;
$$;
select pg_temp.patch('public.api_friends_ranking(jsonb)', '  tz text := private.cfg_text(''city'', ''timezone'');', '  here text := private.a_town(p);
  tz text := private.zone_in(here);');
select pg_temp.patch('public.api_friends_ranking(jsonb)', '''places'', private.places_of(x.id)', '''places'', case when here is null then private.places_of(x.id) else private.places_in_town(x.id, here) end');
select pg_temp.patch('public.api_friends_ranking(jsonb)', 'private.earned(o.id, since) as points', 'case when here is null then private.earned(o.id, since) else private.earned_in(o.id, since, here) end as points');

/** Nagłówek ekranu miejscowości: co tu jest, a gdy nic, to co najbliżej jej środka. */
create function public.api_towns_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  here text := private.a_town(p);
  x public.towns;
  n integer;
begin
  if p -> 'town' is null or p -> 'town' = 'null' then perform private.bad('town', 'required'); end if;
  perform private.ok();
  select * into x from public.towns t where t.id = here;
  select count(*) into n from public.venues v where v.town = here and v.status = 'verified' and not v.hidden and v.removed_at is null;
  return jsonb_build_object('town', private.town_view(here), 'venues', n,
    'events', (select count(*) from private.coming_events() c join public.events e on e.id = c.id left join public.venues v on v.id = e.venue_id where coalesce(v.town, e.town) = here),
    'nearest', case when n > 0 then '[]' else coalesce((
      select jsonb_agg(jsonb_build_object('venue', private.venue_card(f.id, me), 'fromM', f.m) order by f.m, f.id)
        from (select v.id, private.dist(x.lat, x.lng, v.lat, v.lng) as m from public.venues v
               where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null
               order by 2, 1 limit private.cfg_int('town', 'nearest')) f), '[]') end,
    'wished', exists (select 1 from public.wishes w where w.user_id = me and w.kind = 'city' and private.wish_is_for(w, x)));
end $$;

/* ───────────────────────────────────────────────────────────────── plan dnia ── */

/** Gdzie układamy: środek, strefa, waluta i jak daleko wolno. Plan bez miejscowości to plan po Krakowie, jak dotąd. */
create function private.plan_ground(q jsonb, out lat double precision, out lng double precision, out tz text, out currency text, out reach integer)
language plpgsql stable security definer set search_path = '' as $$
declare town text := coalesce(q ->> 'town', private.cfg_text('town', 'first'));
begin
  if town = private.cfg_text('town', 'first') then
    lat := (private.cfg('city', 'center', 'lat') #>> '{}')::double precision;
    lng := (private.cfg('city', 'center', 'lng') #>> '{}')::double precision;
  else
    select t.lat, t.lng into lat, lng from public.towns t where t.id = town;
  end if;
  tz := private.zone_in(town);
  currency := private.currency_in(town);
  reach := private.cfg_int('planner', 'ride', 'maxM');
end $$;

select pg_temp.patch('private.plan_nums(jsonb)', 'k.tz := private.cfg_text(''city'', ''timezone'');', 'k.tz := private.zone_in(q ->> ''town'');');
select pg_temp.patch('private.plan_days(jsonb)', 'select private.cfg_text(''city'', ''timezone'') as tz', 'select private.zone_in(q ->> ''town'') as tz');
select pg_temp.patch('private.plan_stop(private.plan_place, integer, timestamptz, timestamptz, integer, integer, boolean, integer, jsonb, text)',
  'private.cfg_text(''city'', ''timezone'') as tz', 'private.zone_in(q ->> ''town'') as tz');
select pg_temp.patch('private.plan_draft(jsonb, jsonb[], jsonb)', 'jsonb_build_object(''request'', q,', 'jsonb_build_object(''request'', q, ''currency'', private.currency_in(q ->> ''town''),');
select pg_temp.patch('private.plan_request(jsonb, text, boolean)', '  ahead integer := d - (now() at time zone private.cfg_text(''city'', ''timezone''))::date;', '  here text := private.a_town(q, ''town'', prefix || ''town'');
  ahead integer := d - (now() at time zone private.zone_in(here))::date;');
select pg_temp.patch('private.plan_request(jsonb, text, boolean)', '  return jsonb_build_object(''date'', d,', '  -- planowane z innego miasta: droga stamtąd nie należy do dnia
  if start is not null and exists (select 1 from private.plan_ground(jsonb_strip_nulls(jsonb_build_object(''town'', here))) g
       where private.dist(g.lat, g.lng, private.lat(start), private.lng(start)) > g.reach) then
    start := null;
  end if;
  return jsonb_build_object(''date'', d,');
select pg_temp.patch('private.plan_request(jsonb, text, boolean)', 'jsonb_strip_nulls(jsonb_build_object(''days'', days,', 'jsonb_strip_nulls(jsonb_build_object(''town'', here, ''days'', days,');

select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '  tz text := private.cfg_text(''city'', ''timezone'');', '  ground record := private.plan_ground(q);
  tz text := ground.tz;');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '(private.cfg(''city'', ''center'', ''lat'') #>> ''{}'')::double precision', 'ground.lat');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '(private.cfg(''city'', ''center'', ''lng'') #>> ''{}'')::double precision', 'ground.lng');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'v.lng is not null and (keys is null or ''venue:'' || v.id = any (keys))',
  'v.lng is not null and (keys is null or ''venue:'' || v.id = any (keys))
       and private.dist(mid_lat, mid_lng, v.lat, v.lng) <= ground.reach');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '(c -> ''spendGrosze'' ->> v.price_level::text)::integer',
  '(c -> ''spendIn'' -> private.currency_in(v.town) ->> v.price_level::text)::integer');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 's.lng is not null and (keys is null or ''spot:'' || s.id = any (keys))',
  's.lng is not null and (keys is null or ''spot:'' || s.id = any (keys))
       and private.dist(mid_lat, mid_lng, s.lat, s.lng) <= ground.reach');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'and private.event_visible(e.id, null)',
  'and private.event_visible(e.id, null)
       and private.dist(mid_lat, mid_lng, (x.place ->> ''lat'')::double precision, (x.place ->> ''lng'')::double precision) <= ground.reach');

/* ──────────────────────────────────────────────────────────────────── konto ── */

select pg_temp.patch('private.me_view(uuid)', '''city'', p.city,', '''city'', p.city, ''town'', private.town_view(p.town),');
select pg_temp.patch('public.api_profile_update(jsonb)', '  town text := private.a_enum(p, ''city'',', '  here text := private.a_town(p);
  known_city text := private.a_enum(p, ''city'',');
select pg_temp.patch('public.api_profile_update(jsonb)', 'city = case when p ? ''city'' then town else x.city end,',
  'town = case when p ? ''town'' then here when p ? ''city'' then case when known_city is not null then private.cfg_text(''town'', ''first'') end else x.town end,
    -- starszy sposób na to samo
    city = case when p ? ''town'' then case when here = private.cfg_text(''town'', ''first'') then ''krakow'' end when p ? ''city'' then known_city else x.city end,');

/* ───────────────────────────────────────────────────────────────── logo ── */

create or replace function private.bucket_of(purpose text) returns text
language sql immutable set search_path = '' as $$
  select case when purpose in ('room', 'document', 'menu_scan', 'talk', 'talk_picture') then 'private'
              when purpose in ('avatar', 'venue', 'menu', 'offer', 'story', 'event', 'spot', 'cut', 'logo') then 'public' end;
$$;
do $$ begin
  execute 'create or replace view private.media_refs as ' || rtrim(btrim(pg_get_viewdef('private.media_refs'::regclass)), ';')
    || ' union all select x.logo ->> ''ref'' from public.venues x where x.logo is not null';
end $$;
select pg_temp.patch('private.lok_write(text, jsonb, boolean, boolean)', '''biz.hours.save'')', '''biz.hours.save'', ''biz.logo.set'')');

/** Znak lokalu: kwadrat z telefonu właściciela (`upload` z celem `logo`). null zdejmuje. Ten sam plik drugi raz nic nie zmienia. */
create function public.api_biz_logo_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.logo.set', p);
  old jsonb;
  mark jsonb;
begin
  if not p ? 'logo' then perform private.invalid('logo', 'required'); end if;
  select x.logo into old from public.venues x where x.id = c.v;
  if old is null or p #>> '{logo,ref}' is distinct from old ->> 'ref' then
    mark := private.a_photo(p, 'logo', 'logo', c.me);
    perform private.ok();
    if mark is not null and (mark -> 'width' <> mark -> 'height' or (mark ->> 'width')::numeric > private.cfg_int('logo', 'px')) then
      perform private.invalid('logo.ref', 'format');
    end if;
    update public.venues x set logo = mark, updated_at = now() where x.id = c.v;
  end if;
  return private.lok_end(c, private.biz_venue(c.v, 'owner'));
end $$;


/* ─────────────────────────────────────────────────────── „Daj znać, gdy tu będziecie” ── */

select pg_temp.patch('public.api_profile_wish(jsonb)', '  most integer;', '  here text := case when what = ''city'' then private.a_town(p) end;
  most integer;');
select pg_temp.patch('public.api_profile_wish(jsonb)', '    insert into public.wishes (user_id, kind, key, value) values (me, what, private.bare(said), said);
  end if;', '    insert into public.wishes (user_id, kind, key, value, town) values (me, what, private.bare(said), said, here);
  elsif here is not null then
    update public.wishes w set town = here where w.user_id = me and w.kind = what and w.key = private.bare(said);
  end if;');

/** Pierwszy lokal w miejscowości, o którą ktoś prosił. Raz: potem prośba jest spełniona i znika. */
create function private.tell_towns() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    with firsts as materialized (
      select distinct on (x.town) x.town, x.id, x.name from public.venues x
       where x.status = 'verified' and not x.hidden and x.removed_at is null order by x.town, x.public_since, x.id)
    select distinct on (w.user_id, w.key) w.user_id, w.key, f.id as venue_id, f.name as venue, t.name as town
      from public.wishes w
      join public.profiles u on u.id = w.user_id and u.blocked_at is null and u.deletion_at is null
      cross join firsts f join public.towns t on t.id = f.town
     where w.kind = 'city' and private.wish_is_for(w, t) order by w.user_id, w.key, t.people desc, t.id limit 2000
  loop
    delete from public.wishes w where w.user_id = r.user_id and w.kind = 'city' and w.key = r.key;
    perform private.notify(r.user_id, 'town_open', jsonb_build_object('town', r.town, 'venue', r.venue), jsonb_build_object('to', 'venue', 'venueId', r.venue_id));
  end loop;
end $$;
select pg_temp.patch('private.tick_news()', '    perform private.tell_curious();', '    perform private.tell_towns();
    perform private.tell_curious();');

-- Nowe w guście: tylko z miejscowości, którą ta osoba wybrała.
select pg_temp.patch('private.tell_curious()', 'select x.id, x.kind, x.public_since from public.venues x', 'select x.id, x.kind, x.public_since, x.town from public.venues x');
select pg_temp.patch('private.tell_curious()', 'select e.id, e.kind, e.venue_id, e.starts_at from public.events e',
  'select e.id, e.kind, e.venue_id, e.starts_at, coalesce((select v.town from public.venues v where v.id = e.venue_id), e.town) as town from public.events e');
select pg_temp.patch('private.tell_curious()', '      select u.id, array(select', '      select u.id, u.town, array(select');
select pg_temp.patch('private.tell_curious()', 'from places x where x.kind = any (u.kinds)', 'from places x where x.kind = any (u.kinds) and (u.town is null or x.town = u.town)');
select pg_temp.patch('private.tell_curious()', 'from evenings e where e.kind = any (u.evenings)', 'from evenings e where e.kind = any (u.evenings) and (u.town is null or e.town = u.town)');

/* ──────────────────────────────────────────────────────── zamek na nowym ── */

select private.expose('towns.get', 'public');
select private.expose('biz.logo.set', 'user');

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in (
    'town_at', 'town_ref', 'town_view', 'zone_in', 'currency_in', 'a_town', 'check_pin', 'place_venue', 'place_spot', 'place_event', 'earned_in', 'places_in_town',
    'plan_ground', 'wish_is_for', 'tell_towns') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

drop function pg_temp.patch(regprocedure, text, text);
