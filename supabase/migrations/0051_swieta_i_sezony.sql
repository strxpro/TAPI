-- Święta i pory roku lokali z naszej listy. Pokaz liczy to samo w src/view/api/holiday.ts i src/view/api/demo/rules/hours.ts,
-- a tests/backend/godziny-zgodnosc.test.mjs trzyma jedno przy drugim.
--
-- Święto: taki lokal podał swój zwykły tydzień, a nie to, co wisi na drzwiach w święto. Nie udajemy, że wie o tym baza: w dzień wolny
-- jest „Święto, zadzwoń” (`why: holiday`), a dzień wcześniej po zamknięciu `eve`. Dzień, o którym lokal sam coś mówi, ma swój wyjątek.
-- Pora roku: `listing.seasons` = [{from, to: MM-DD, week}], pierwsza pasująca wygrywa z tygodniem. `week: null`, cały albo dla jednego
-- dnia, znaczy „tego nikt nam nie powiedział” (`why: no_hours`), a pusty dzień znaczy „zamknięte”.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────────────────────────────────── święta ── */

-- O święta pytamy przy każdym dniu każdego lokalu na liście. `is_day_off` wkleja się w zapytanie (bez `set search_path`, jak `day_ranges`),
-- a dwie pozostałe są w plpgsql, bo funkcja SQL, której wkleić się nie da, planuje się od nowa w każdym zapytaniu.

/** Niedziela wielkanocna, kalendarz gregoriański: wzór Meeusa, Jonesa i Butchera, jak w holiday.ts. */
create function private.easter(y integer) returns date
language plpgsql immutable strict parallel safe set search_path = '' as $$
declare
  a constant integer := y % 19;
  b constant integer := y / 100;
  c constant integer := y % 100;
  h constant integer := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
  l constant integer := (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
  n constant integer := h + l - 7 * ((a + 11 * h + 22 * l) / 451) + 114;
begin
  return make_date(y, n / 31, n % 31 + 1);
end $$;

/** Dzień wolny z ustawy w kraju tej strefy. Sylwester nim nie jest, a Wigilia tylko w Polsce. Wielkanoc i Boże Ciało wypadają od 22 marca do 24 czerwca. */
create function private.is_day_off(d date, tz text) returns boolean
language sql immutable parallel safe as $$
  select case when extract(month from d) * 100 + extract(day from d) = any (case when tz = 'Europe/Rome'
           then '{101,106,425,501,602,815,1101,1208,1225,1226}'::numeric[] else '{101,106,501,503,815,1101,1111,1224,1225,1226}'::numeric[] end) then true
         when extract(month from d) between 3 and 6 then d - private.easter(extract(year from d)::integer) = any (case when tz = 'Europe/Rome' then '{0,1}'::integer[] else '{0,1,60}'::integer[] end)
         else false end;
$$;

/** Dzień wolny, o którym lokal z listy sam nic nie powiedział. */
create function private.unsure_day(v text, listed boolean, tz text, d date) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not listed or not private.is_day_off(d, tz) then return false; end if;
  return not exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.date = d);
end $$;

/* ─────────────────────────────────────────────────────────── pory roku ── */

/** Tydzień, który zna też swoje pory roku. Taki podajemy do `day_ranges`; zwykły lokal dostaje swój tydzień bez zmian. */
create function private.with_seasons(w jsonb, listing jsonb) returns jsonb
language sql immutable parallel safe as $$
  select case when listing ? 'seasons' then w || jsonb_build_object('seasons', listing -> 'seasons') else w end;
$$;

/** Czy w tym tygodniu jest choć jedna godzina. */
create function private.any_hours(w jsonb) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select exists (select 1 from generate_series(1, 7) d where jsonb_typeof(w -> d::text) = 'array' and w -> d::text <> '[]');
$$;

/** Co wiemy o tym dniu z tygodnia z porami roku: zakresy, `[]` = zamknięte, null = nikt nam nie powiedział. */
create function private.week_day(w jsonb, d date) returns jsonb
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  day constant text := extract(isodow from d)::integer::text;
  md constant text := lpad(extract(month from d)::text, 2, '0') || '-' || lpad(extract(day from d)::text, 2, '0');
  season jsonb;
begin
  select s.v into season from jsonb_array_elements(w -> 'seasons') with ordinality s(v, i)
   where case when s.v ->> 'from' <= s.v ->> 'to' then md between s.v ->> 'from' and s.v ->> 'to' else md >= s.v ->> 'from' or md <= s.v ->> 'to' end
   order by s.i limit 1;
  if season is null then
    -- pusty zwykły tydzień obok godzin jednej pory roku to tydzień, którego nikt nie podał
    return case when private.any_hours(w) then w -> day end;
  elsif jsonb_typeof(season -> 'week') is distinct from 'object' then
    return null;
  end if;
  return case when season -> 'week' ? day then nullif(season -> 'week' -> day, 'null') else '[]' end;
end $$;

-- Dalej wkleja się w zapytanie: pytanie o pory roku kosztuje tylko te lokale, które je mają.
create or replace function private.day_ranges(v text, w jsonb, closed date, tz text, d date) returns table (s timestamptz, e timestamptz)
language sql stable as $$
  select o.s, o.e
    from (select 1) one
    left join public.venue_exceptions ex on ex.venue_id = v and ex.date = d
   cross join lateral jsonb_array_elements(case when ex.venue_id is not null then ex.ranges when w ? 'seasons' then private.week_day(w, d) else w -> extract(isodow from d)::integer::text end) r
   cross join lateral (select private.wall(d, r ->> 'open', tz) as s,
     private.wall(case when r ->> 'close' <= r ->> 'open' then d + 1 else d end, r ->> 'close', tz) as e) o
   where case when closed is null then true else private.work_day(o.s, tz) <> closed end;
$$;

create or replace function private.has_hours(v text, w jsonb default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select exists (select 1 from public.venues x cross join lateral jsonb_each(coalesce(w, x.week)) d where x.id = v and d.value <> '[]')
      or exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.ranges <> '[]')
      or exists (select 1 from public.venues x cross join lateral jsonb_array_elements(x.listing -> 'seasons') s where w is null and x.id = v and private.any_hours(s -> 'week')));
end $$;

/** Tydzień dla gościa: każdy dzień taki, jaki będzie najbliższym razem, więc ostatnie dni pory roku pokazują już pierwsze dni następnej. */
create function private.week_ahead(w jsonb, listing jsonb, tz text) returns jsonb
language sql stable set search_path = '' as $$
  select case when not coalesce(listing ? 'seasons', false) then w else (
    select jsonb_object_agg(extract(isodow from t.d)::integer::text, coalesce(private.week_day(private.with_seasons(w, listing), t.d), '[]'))
      from (select (now() at time zone tz)::date + i as d from generate_series(0, 6) i) t) end;
$$;

/* ─────────────────────────────────────────────────────── otwarte czy nie ── */

-- `sure`: bez dni, których nikt nie potwierdził. Nowy parametr to nowa sygnatura, więc stara wersja musi zniknąć.
drop function private.open_spans(text, date, integer, jsonb, boolean);
/**
 * Otwarcia, które zaczynają się w podanych dniach, złączone tam, gdzie się stykają. `w` zastępuje tydzień (godziny rezerwacji),
 * `ignore_closed`: jakby nikt nie wcisnął „Zamknięte dziś”, `sure`: bez świąt, o których lokal z listy nic nie powiedział.
 */
create function private.open_spans(v text, day_from date, days integer, w jsonb default null, ignore_closed boolean default false, sure boolean default false)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  tz text;
  hours jsonb;
  closed date;
  listed boolean;
begin
  -- wizytówkę czytamy raz, a nie dla każdego dnia: `listing` bywa długie
  select z.timezone, coalesce(open_spans.w, private.with_seasons(z.week, z.listing)), case when not ignore_closed then z.closed_on end, z.listing is not null
    into tz, hours, closed, listed from public.venues z where z.id = v;
  if tz is null then return; end if;
  return query
  with raw as (
    select o.s, o.e from generate_series(0, days - 1) i cross join lateral private.day_ranges(v, hours, closed, tz, day_from + i) o
     where not (sure and private.unsure_day(v, listed, tz, day_from + i))
  ), kept as (
    select s, e, coalesce(s > max(e) over (order by s, e rows between unbounded preceding and 1 preceding), true) as fresh from raw
  ), runs as (select s, e, count(*) filter (where fresh) over (order by s, e rows unbounded preceding) g from kept)
  select min(s), max(e) from runs group by g order by 1;
end $$;

create or replace function private.open_state(v text, at timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x record;
  today date;
  running timestamptz;
  next timestamptz;
  why text;
begin
  select z.timezone, z.closed_on, private.with_seasons(z.week, z.listing) as week, z.listing is not null as listed, coalesce(z.listing ? 'seasons', false) as seasonal
    into x from public.venues z where z.id = v;
  if x.timezone is null or not private.has_hours(v) then
    return '{"open":false,"closesAt":null,"opensAt":null,"why":"no_hours"}';
  end if;
  today := (open_state.at at time zone x.timezone)::date;
  select max(o.ends_at) filter (where o.starts_at <= open_state.at and open_state.at < o.ends_at),
         min(o.starts_at) filter (where o.starts_at > open_state.at and o.starts_at <= open_state.at + interval '7 days')
    into running, next from private.open_spans(v, today - 1, 9, sure => true) o;
  if running is null and x.listed then
    -- żadnej godziny: ani takiej, której nikt nie podał, ani takiej z tygodnia, który w święto pewnie nie obowiązuje
    why := case
      when x.seasonal and private.week_day(x.week, today) is null
       and not exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.date = today) then 'no_hours'
      when private.usually_open(v, x.week, x.listed, x.timezone, today) then 'holiday'
      when private.usually_open(v, x.week, x.listed, x.timezone, today + 1) and coalesce((next at time zone x.timezone)::date > today + 1, true) then 'eve' end;
    if why is not null then
      return jsonb_build_object('open', false, 'closesAt', null, 'opensAt', null, 'why', why);
    end if;
  end if;
  why := case when running is null and x.closed_on is not null and x.closed_on = private.work_day(open_state.at, x.timezone) then 'closed_today'
    when exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.date = today) then 'exception' else 'hours' end;
  return jsonb_build_object('open', running is not null, 'why', why,
    'closesAt', case when running <= open_state.at + interval '7 days' then private.iso(running) end,
    'opensAt', case when running is null then private.iso(next) end);
end $$;

/** `w`: z porami roku. Święto, w które zwykły tydzień mówi „otwarte”, a lokal nic. Gdy i tak jest wtedy nieczynny, nie ma o czym uprzedzać. */
create function private.usually_open(v text, w jsonb, listed boolean, tz text, d date) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.unsure_day(v, listed, tz, d) and exists (select 1 from private.day_ranges(v, w, null, tz, d));
end $$;

create or replace function private.open_now() returns setof text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select distinct x.id
    from public.venues x cross join lateral generate_series(0, 1) i
   cross join lateral private.day_ranges(x.id, private.with_seasons(x.week, x.listing), x.closed_on, x.timezone, (now() at time zone x.timezone)::date - i) o
   where x.status = 'verified' and not x.hidden and x.removed_at is null and o.s <= now() and now() < o.e
     and not (x.listing is not null and private.unsure_day(x.id, true, x.timezone, (now() at time zone x.timezone)::date - i));
end $$;

/** To samo co `private.open_state(…) ->> 'why'`. Mapa pyta o całe miasto naraz, więc godziny liczymy tylko tam, gdzie zmieniają słowo. */
create or replace function private.open_why(x public.venues, is_open boolean) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when x.timezone is null or not private.has_hours(x.id) then 'no_hours'
    when not is_open and x.closed_on is not null and x.closed_on = private.work_day(now(), x.timezone) then 'closed_today'
    when not is_open and x.listing is not null and (x.listing ? 'seasons' or private.is_day_off((now() at time zone x.timezone)::date, x.timezone)
      or private.is_day_off((now() at time zone x.timezone)::date + 1, x.timezone)) then private.open_state(x.id) ->> 'why'
    when exists (select 1 from public.venue_exceptions e where e.venue_id = x.id and e.date = (now() at time zone x.timezone)::date) then 'exception'
    else 'hours' end;
$$;

/* ─────────────────────────────────────────────────────────── karta i plan ── */

select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', '''week'', x.week,', '''week'', private.week_ahead(x.week, x.listing, x.timezone),');
select pg_temp.patch('private.venue_detail(text, uuid, jsonb)', 'x.listing - ''months''', 'x.listing - ''months'' - ''seasons''');

-- Planer liczy godziny ze zwykłego tygodnia (święta nie są „nie”), a przy lokalu, o którym w ten dzień nic nie wiadomo, mówi „zadzwoń”.
select pg_temp.patch('private.plan_open(private.plan_place, timestamptz, timestamptz, text)', 'private.day_ranges(v.id, v.week,', 'private.day_ranges(v.id, private.with_seasons(v.week, v.listing),');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)',
  'from town t cross join lateral jsonb_each(t.week) x cross join lateral jsonb_array_elements(x.value) o(r) where keys is null',
  'from town t cross join lateral jsonb_each(t.week) x cross join lateral jsonb_array_elements(x.value) o(r) where keys is null and not coalesce(t.listing ? ''seasons'', false)');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '  ), hours as (
    select o.id, range_agg', '    union all
    -- lokal z porami roku: co dzień inny tydzień, wyjątki ma już w środku, ale te wyżej znaczą to samo
    select t.id, t.timezone, t.closed_on, o.s, o.e
      from town t join cal k on k.tz = t.timezone cross join lateral private.day_ranges(t.id, private.with_seasons(t.week, t.listing), null, t.timezone, k.d) o
     where keys is null and t.listing ? ''seasons''
  ), hours as (
    select o.id, range_agg');
/** Dopisek „Święto, zadzwoń” przy przystanku, w dniu wejścia, licząc po zegarze lokalu. */
create function private.plan_holiday(v text, arrive timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce((select private.usually_open(x.id, private.with_seasons(x.week, x.listing), true, x.timezone, (arrive at time zone x.timezone)::date) from public.venues x where x.id = v and x.listing is not null), false);
end $$;
select pg_temp.patch('private.plan_stop(private.plan_place, integer, timestamptz, timestamptz, integer, integer, boolean, integer, jsonb, text)',
  '|| case when chosen is not null then jsonb_build_object(''stayMin'', chosen) else ''{}'' end',
  '|| case when chosen is not null then jsonb_build_object(''stayMin'', chosen) else ''{}'' end
      || case when s.type = ''venue'' and private.plan_holiday(s.id, arrive) then ''{"holiday":true}''::jsonb else ''{}'' end');

/* ──────────────────────────────────────────────── plik z lokalami: `seasons` ── */

/** Pory roku z pliku. Dzień z `null` zostaje `null`, brakujący i pusty to `[]`. Błąd zawsze przy polu `seasons`. */
create function private.a_seasons(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  s jsonb;
  k text;
  md text;
  found jsonb := '[]';
begin
  for s in select e from jsonb_array_elements(private.a_list(p, 'seasons', 12)) e loop
    foreach k in array array['from', 'to'] loop
      md := s ->> k;
      if md is null then perform private.bad('seasons', 'required');
      -- rok przestępny, więc pora roku może kończyć się 29 lutego
      elsif md !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then perform private.bad('seasons', 'format');
      elsif right(md, 2)::integer > extract(day from make_date(2028, left(md, 2)::integer, 1) + interval '1 month - 1 day') then perform private.bad('seasons', 'format');
      end if;
    end loop;
    if coalesce(jsonb_typeof(s -> 'week'), 'null') = 'object' then
      found := found || jsonb_build_object('from', s -> 'from', 'to', s -> 'to', 'week', (select jsonb_object_agg(d::text, case
        when jsonb_typeof(s -> 'week' -> d::text) = 'null' then 'null'::jsonb when s -> 'week' ? d::text then private.a_ranges(private.a_pairs(s -> 'week' -> d::text), 'seasons') else '[]' end)
        from generate_series(1, 7) d));
    else
      if coalesce(jsonb_typeof(s -> 'week'), 'null') <> 'null' then perform private.bad('seasons', 'format'); end if;
      found := found || jsonb_build_object('from', s -> 'from', 'to', s -> 'to', 'week', null);
    end if;
  end loop;
  return found;
end $$;
/** W pliku zakres to para ["10:00", "22:00"], w bazie {open, close}. */
create function private.a_pairs(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'array' then coalesce((select jsonb_agg(case when jsonb_typeof(r) = 'array' then jsonb_build_object('open', r -> 0, 'close', r -> 1) else r end) from jsonb_array_elements(v) r), '[]') else v end;
$$;
select pg_temp.patch('public.api_admin_venues_save_listed(jsonb)', '''months'', months);', '''months'', months)
    || (select case when ss.list = ''[]'' then ''{}'' else jsonb_build_object(''seasons'', ss.list) end from (select private.a_seasons(t) as list) ss);');

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
