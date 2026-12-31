-- Plan dnia: od kilku godzin do 60 dni, z kim, za ile, po czym i czym się dojeżdża. Miejsce stoi w planie raz; gdy miejsc
-- brakuje, dzień jest krótszy i mówi dlaczego. Do tego atrakcje miasta bez lokalu: 60 prawdziwych miejsc bez zmyślonych godzin
-- i cen (`checks` = „sprawdź u nich”), dokładanie przystanku, jeden dzień od nowa, nowa nazwa i plan na dziś.
--
-- Te same zasady co src/view/api/demo/rules/planner.ts, sprawdzone razem w tests/backend/plan-zgodnosc.test.mjs.
-- Liczby `planner` i `spot_kinds` są z business.ts; późniejsza migracja *_liczby.sql może je nadpisać tym samym.

insert into public.app_config (key, value) values
  ('planner', $cfg${"stops":{"slow":3,"normal":4,"fast":5},"longDay":{"overMin":480,"everyMin":120},"maxStops":8,"maxDays":60,"quickDays":[1,2,3,5,7,10,14,21,30],"stay":{"slow":100,"normal":75,"fast":50},"stayMin":15,"stayMax":720,"parts":{"morning":{"from":"09:00","to":"13:00"},"afternoon":{"from":"13:00","to":"18:00"},"evening":{"from":"18:00","to":"23:00"},"day":{"from":"10:00","to":"20:00"}},"spendGrosze":{"1":2500,"2":5000,"3":10000},"walkMPerMin":75,"streetFactor":1.3,"maxHopM":2500,"ride":{"mPerMin":300,"waitMin":10,"maxM":14000,"perDay":3,"farM":3500},"wait":{"maxMin":60},"outdoors":{"from":"06:00","to":"23:00"},"unsure":{"from":"10:00","to":"16:00","notOn":[1]},"who":{"solo":{"people":1,"moods":["calm"],"kinds":["cafe","museum"],"avoid":[],"maxHopM":2500},"pair":{"people":2,"moods":["romantic"],"kinds":["view"],"avoid":[],"maxHopM":2500},"crew":{"people":4,"moods":["party","foodie"],"kinds":[],"avoid":[],"maxHopM":2500},"kids":{"people":3,"moods":["outdoors"],"kinds":["park","fun","sweets"],"avoid":["bar","club","party"],"maxHopM":1500}},"maxPeople":30,"goodHours":{"cafe":[["07:00","18:00"]],"sweets":[["08:00","18:00"]],"restaurant":[["12:00","15:30"],["18:00","22:00"]],"bar":[["18:00","03:00"]],"club":[["21:00","05:00"]],"shop":[["10:00","19:00"]],"museum":[["09:00","17:00"]],"church":[["09:00","18:00"]],"park":[["08:00","20:00"]],"fun":[["09:00","17:00"]],"market":[["08:00","15:00"]],"view":[["08:00","21:00"]],"walk":[["08:00","22:00"]],"landmark":[["08:00","21:00"]]},"meals":{"kinds":["restaurant","cafe","sweets"],"hours":[["08:00","10:30"],["12:00","15:00"],["18:00","21:00"]],"afterMin":150},"weights":{"mood":3,"interest":2,"offer":1,"event":2,"rating":0.5,"perKm":1.5,"who":1.5,"hours":2,"meal":3,"full":2.5,"again":1.5,"ride":2.5,"luck":2},"options":12,"pool":250,"savedPerPerson":50}$cfg$),
  ('spot_kinds', $cfg${"landmark":{"pl":"Zabytek","en":"Landmark","it":"Monumento"},"museum":{"pl":"Muzeum","en":"Museum","it":"Museo"},"church":{"pl":"Świątynia","en":"Church or synagogue","it":"Chiesa o sinagoga"},"park":{"pl":"Park","en":"Park","it":"Parco"},"view":{"pl":"Widok","en":"Viewpoint","it":"Panorama"},"walk":{"pl":"Spacer","en":"Walk","it":"Passeggiata"},"market":{"pl":"Targ","en":"Market","it":"Mercato"},"fun":{"pl":"Frajda","en":"Fun","it":"Divertimento"}}$cfg$)
on conflict (key) do update set value = excluded.value, updated_at = now()
 where public.app_config.value is distinct from excluded.value;

/* ────────────────────────────────────────────── atrakcje miasta ── */

/** Rodzaj, dzielnica, strona miejsca i to, czego nikt jeszcze nie sprawdził („sprawdź godziny”, „sprawdź cenę”). */
alter table public.spots
  add column kind     text not null default 'landmark' check (kind in ('landmark', 'museum', 'church', 'park', 'view', 'walk', 'market', 'fun')),
  add column district text check (char_length(district) <= 60),
  add column checks   text[] not null default '{}' check (checks <@ array['hours', 'price']),
  add column link     text check (link ~ '^https://' and char_length(link) <= 500);

/** Nowe pola tylko wtedy, gdy coś mówią: panel, który ich nie zna, dostaje to co dotąd. */
create or replace function private.adm_spot(x public.spots) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'name', coalesce(x.name, jsonb_build_object('pl', x.pl, 'en', coalesce(x.en, ''), 'it', coalesce(x.it, ''))), 'note', x.note,
    'lat', coalesce(x.lat, (private.cfg('city', 'center', 'lat') #>> '{}')::double precision), 'lng', coalesce(x.lng, (private.cfg('city', 'center', 'lng') #>> '{}')::double precision),
    'address', x.address, 'priceGrosze', x.price_grosze, 'stayMin', coalesce(x.stay_min, x.dur), 'moods', to_jsonb(x.moods), 'interests', to_jsonb(x.interests),
    'week', x.week, 'cover', x.cover, 'active', x.active, 'kind', x.kind, 'district', x.district, 'check', to_jsonb(x.checks), 'link', x.link);
$$;

create or replace function public.api_admin_spots_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.spots.save', p);
  s jsonb := case when jsonb_typeof(p -> 'spot') = 'object' then p -> 'spot' else '{}' end;
  old public.spots;
  x public.spots;
  pin record;
begin
  if done is not null then
    return done;
  end if;
  if p ->> 'spotId' is not null then
    select * into old from public.spots y where y.id = p ->> 'spotId' for update;
    if old.id is null then
      perform private.not_found();
    end if;
  end if;
  x.name := private.a_l10n(s, 'name', private.cfg_int('text', 'venueName'), true);
  x.note := private.a_l10n(s, 'note', private.cfg_int('text', 'menuNote'));
  select * into pin from private.adm_pin(s);
  x.address := private.a_line(s, 'address', private.cfg_int('text', 'address'));
  x.price_grosze := private.a_int(s, 'priceGrosze', 0, 1000000);
  x.stay_min := private.a_int(s, 'stayMin', 5, 480);
  x.moods := private.a_enums(s, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']);
  x.interests := private.a_enums(s, 'interests', array(select jsonb_object_keys(private.cfg('interests'))));
  if x.moods is null then perform private.bad('moods', 'required'); end if;
  if x.interests is null then perform private.bad('interests', 'required'); end if;
  x.active := private.a_bool(s, 'active', true);
  x.week := private.a_week(s, 'week', false);
  -- panel, który tych pól jeszcze nie zna, zostawia je, jak były
  x.kind := coalesce(private.a_enum(s, 'kind', array['landmark', 'museum', 'church', 'park', 'view', 'walk', 'market', 'fun'], false), old.kind, 'landmark');
  x.checks := coalesce(private.a_enums(s, 'check', array['hours', 'price']), old.checks, '{}');
  x.district := private.a_line(s, 'district', private.cfg_int('text', 'venueName'));
  x.link := private.a_link(s, 'link');
  if not s ? 'district' then x.district := old.district; end if;
  if not s ? 'link' then x.link := old.link; end if;
  x.cover := private.adm_cover(s, 'spot', me, old.cover);
  perform private.ok();
  x.id := coalesce(old.id, gen_random_uuid()::text);
  insert into public.spots as y (id, name, note, lat, lng, address, price_grosze, stay_min, moods, interests, week, cover, active, kind, district, checks, link, pl, en, it, slot, dur)
  values (x.id, x.name, x.note, pin.lat, pin.lng, x.address, x.price_grosze, x.stay_min, x.moods, x.interests, x.week, x.cover, x.active, x.kind, x.district, x.checks, x.link,
    x.name ->> 'pl', x.name ->> 'en', x.name ->> 'it', 'am', x.stay_min)
  on conflict (id) do update set name = excluded.name, note = excluded.note, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
    price_grosze = excluded.price_grosze, stay_min = excluded.stay_min, moods = excluded.moods, interests = excluded.interests, week = excluded.week,
    cover = excluded.cover, active = excluded.active, kind = excluded.kind, district = excluded.district, checks = excluded.checks, link = excluded.link,
    pl = excluded.pl, en = excluded.en, it = excluded.it, dur = excluded.dur
  returning y.* into x;
  perform private.audit(me, 'admin.spots.save', 'spot', x.id, x.name ->> 'pl');
  return private.once_done(me, 'admin.spots.save', p, private.adm_spot(x));
end $$;

/* ─────────────────────────────────────────── planer od nowa: dni, z kim, dojazdy ── */

drop function private.plan_view(uuid, uuid);
drop function private.plan_card(uuid);
drop function private.plan_swaps(uuid, jsonb, jsonb, integer);
drop function private.plan_fit(uuid, jsonb, jsonb);
drop function private.plan_follow(uuid, jsonb, jsonb);
drop function private.plan_generate(uuid, jsonb);
drop function private.plan_draft(jsonb, jsonb[]);
drop function private.plan_stop(private.plan_place, timestamptz, timestamptz, integer, jsonb, text);
drop function private.plan_score(private.plan_place, jsonb, integer, jsonb);
drop function private.plan_visit(private.plan_place, double precision, double precision, timestamptz, text, jsonb);
drop function private.plan_places(uuid, timestamptz, timestamptz, text[], boolean);
drop function private.plan_day(jsonb);
drop function private.plan_stops(jsonb, boolean);
drop type private.plan_place;

/** Miejsce, które może trafić do planu. Godziny liczymy raz na lokal, nie przy każdym przystanku. */
create type private.plan_place as (
  key       text,
  type      text,
  id        text,
  -- rodzaj lokalu, wydarzenia albo atrakcji
  kind      text,
  -- dwa takie same z rzędu wystarczą; każde wydarzenie to „event”
  sort      text,
  -- wydarzenie i lokal, w którym się odbywa, to jedno miejsce
  grp       text,
  name      jsonb,
  note      jsonb,
  lat       double precision,
  lng       double precision,
  address   text,
  district  text,
  cover     jsonb,
  cost      integer,
  moods     text[],
  interests integer,
  offer     boolean,
  stay_min  integer,
  -- otwarte zawsze; `spans` null = nikt nie podał godzin, więc nie planujemy
  always    boolean,
  spans     tstzmultirange,
  -- wydarzenie ma swoją porę
  starts    timestamptz,
  ends      timestamptz,
  -- czego nikt jeszcze nie sprawdził, i strona, na której to widać
  checks    text[],
  link      text,
  -- dla tego towarzystwa i tylu osób
  suits     boolean,
  -- poza miastem: na plan jednego dnia za daleko
  far       boolean,
  -- ocena bez godziny i drogi
  charm     double precision,
  -- jedzenie; dobre pory tego rodzaju w minutach doby, null = każda
  food      boolean,
  good      int4multirange
);

/** Liczby `planner` z ustawień jako kolumny: szukanie w jsonb przy każdym miejscu i przystanku kosztowałoby sekundy. */
create type private.plan_num as (
  tz        text,
  trips     boolean,
  -- ile miejsc w tym tempie, ile najwyżej, od ilu minut to cały dzień i co ile minut wtedy o jedno więcej
  usual     integer,
  most      integer,
  long_min  integer,
  more_min  integer,
  -- droga
  street    double precision,
  walk      double precision,
  ride      double precision,
  ride_wait integer,
  hop       integer,
  reach     integer,
  ride_max  integer,
  ride_day  integer,
  stay      integer,
  -- pory w minutach doby
  out_from  integer,
  out_to    integer,
  ask_from  integer,
  ask_to    integer,
  ask_not   integer[],
  meals     int4multirange,
  bench     interval,
  fast      interval,
  -- wagi
  w_hours   double precision,
  w_meal    double precision,
  w_full    double precision,
  w_again   double precision,
  w_km      double precision,
  w_ride    double precision
);

create function private.minute_of(t text) returns integer
language sql immutable strict parallel safe as $$ select left(t, 2)::integer * 60 + right(t, 2)::integer $$;

/** Zakresy godzin jako minuty doby. Zakres przez północ to dwa kawałki. */
create function private.minutes_in(ranges jsonb) returns int4multirange
language sql immutable strict set search_path = '' as $$
  select range_agg(x.r) from jsonb_array_elements(ranges) u(r)
   cross join lateral (select private.minute_of(u.r ->> 0) as a, private.minute_of(u.r ->> 1) as b) m
   cross join lateral (select int4range(m.a, m.b) as r where m.a < m.b union all select int4range(m.a, 1440) where m.a >= m.b union all select int4range(0, m.b) where m.a >= m.b) x;
$$;

/** Szczęście 0–1: to samo dla tego samego `seed` i miejsca, także w pokazie. Mnożenia mieszczą się w 64 bitach, `&` ucina do 32. */
create function private.plan_luck(seed bigint, key text) returns double precision
language plpgsql immutable strict parallel safe set search_path = '' as $$
declare h bigint := (seed # 2654435769) & 4294967295;
begin
  for i in 1 .. length(key) loop
    h := ((h # ascii(substr(key, i, 1))) * 16777619) & 4294967295;
  end loop;
  h := ((h # (h >> 16)) * 73244475) & 4294967295;
  h := ((h # (h >> 16)) * 73244475) & 4294967295;
  return (h # (h >> 16)) / 4294967296.0;
end $$;

create function private.plan_nums(q jsonb) returns private.plan_num
language plpgsql stable security definer set search_path = '' as $$
declare
  c jsonb := private.cfg('planner');
  w jsonb := c -> 'weights';
  k private.plan_num;
begin
  k.tz := private.cfg_text('city', 'timezone');
  k.trips := coalesce((q ->> 'days')::integer, 1) > 1;
  k.usual := c -> 'stops' ->> (q ->> 'pace');
  k.most := c ->> 'maxStops';
  k.long_min := c #>> '{longDay,overMin}';
  k.more_min := c #>> '{longDay,everyMin}';
  k.street := c ->> 'streetFactor';
  k.walk := c ->> 'walkMPerMin';
  k.ride := c #>> '{ride,mPerMin}';
  k.ride_wait := c #>> '{ride,waitMin}';
  k.hop := c ->> 'maxHopM';
  k.reach := coalesce(c -> 'who' -> (q ->> 'who') ->> 'maxHopM', c ->> 'maxHopM');
  k.ride_max := c #>> '{ride,maxM}';
  k.ride_day := c #>> '{ride,perDay}';
  k.stay := c -> 'stay' ->> (q ->> 'pace');
  k.out_from := private.minute_of(c #>> '{outdoors,from}');
  k.out_to := private.minute_of(c #>> '{outdoors,to}');
  k.ask_from := private.minute_of(c #>> '{unsure,from}');
  k.ask_to := private.minute_of(c #>> '{unsure,to}');
  k.ask_not := array(select jsonb_array_elements_text(c #> '{unsure,notOn}')::integer);
  k.meals := private.minutes_in(c #> '{meals,hours}');
  k.bench := make_interval(mins => (c #>> '{wait,maxMin}')::integer);
  k.fast := make_interval(mins => (c #>> '{meals,afterMin}')::integer);
  k.w_hours := w ->> 'hours';
  k.w_meal := w ->> 'meal';
  k.w_full := w ->> 'full';
  k.w_again := w ->> 'again';
  k.w_km := w ->> 'perKm';
  k.w_ride := w ->> 'ride';
  return k;
end $$;

/** Dni planu: każdy ze swoimi godzinami. `to` nie później niż `from` = następnego dnia. */
create function private.plan_days(q jsonb) returns table (n integer, d date, t_from text, t_to text, a timestamptz, b timestamptz)
language sql stable set search_path = '' as $$
  select x.n, x.d, x.t_from, x.t_to, private.wall(x.d, x.t_from, c.tz),
         -- ostatni dzień nocnego wyjazdu może się skończyć tego samego dnia (13:00) albo też po północy (00:30)
         private.wall(case when q ->> 'to' <= q ->> 'from' and x.t_to <= q ->> 'to' then x.d + 1 else x.d end, x.t_to, c.tz)
    from (select private.cfg_text('city', 'timezone') as tz, coalesce((q ->> 'days')::integer, 1) as days) c
   cross join lateral (select i as n, (q ->> 'date')::date + i as d,
           case when c.days > 1 and i = 0 then coalesce(q ->> 'firstFrom', q ->> 'from') else q ->> 'from' end as t_from,
           case when c.days > 1 and i = c.days - 1 then coalesce(q ->> 'lastTo', q ->> 'to') else q ->> 'to' end as t_to
      from generate_series(0, c.days - 1) i) x
   order by x.n;
$$;

/** Od kiedy do kiedy trwa całość. */
create function private.plan_day(q jsonb, out a timestamptz, out b timestamptz)
language sql stable set search_path = '' as $$
  select (array_agg(x.a order by x.n))[1], (array_agg(x.b order by x.n desc))[1] from private.plan_days(q) x;
$$;

/** Pytanie o plan, sprawdzone. `prefix`: w `plans.generate` pola nie mają przedrostka. Pola nieobowiązkowe tylko, gdy je podano. */
create or replace function private.plan_request(v jsonb, prefix text, from_today boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := private.cfg('planner');
  q jsonb := case when jsonb_typeof(v) = 'object' then v else '{}' end;
  d date := private.a_date(q, 'date', true, prefix || 'date');
  ahead integer := d - (now() at time zone private.cfg_text('city', 'timezone'))::date;
  days integer := private.a_int(q, 'days', 1, (c ->> 'maxDays')::integer, false, prefix || 'days');
  t_from text := private.a_time(q, 'from', true, prefix || 'from');
  t_to text := private.a_time(q, 'to', true, prefix || 'to');
  first_from text := private.a_time(q, 'firstFrom', false, prefix || 'firstFrom');
  last_to text := private.a_time(q, 'lastTo', false, prefix || 'lastTo');
  who text := private.a_enum(q, 'who', array(select jsonb_object_keys(c -> 'who')), false, prefix || 'who');
  people integer := private.a_int(q, 'people', 1, (c ->> 'maxPeople')::integer, false, prefix || 'people');
  moods text[] := private.a_enums(q, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors'], prefix || 'moods');
  interests text[] := private.a_enums(q, 'interests', array(select jsonb_object_keys(private.cfg('interests'))), prefix || 'interests');
  pace text := private.a_enum(q, 'pace', array['slow', 'normal', 'fast'], true, prefix || 'pace');
  budget integer := private.a_int(q, 'budgetGrosze', 0, 10000000, false, prefix || 'budgetGrosze');
  start jsonb := private.a_place(jsonb_build_object(prefix || 'start', q -> 'start'), prefix || 'start');
begin
  -- wyjazd, który trwa, zaczął się w przeszłości
  if from_today and ahead + coalesce(days, 1) - 1 < 0 then
    perform private.bad(prefix || 'date', 'in_past');
  elsif ahead > 365 then
    perform private.bad(prefix || 'date', 'too_far_ahead');
  end if;
  -- gdy dni wchodzą w noc, przyjazd nad ranem mógłby znaczyć dwie różne noce
  if t_to <= t_from and first_from <= t_to then
    perform private.bad(prefix || 'firstFrom', 'format');
  end if;
  if moods is null then
    perform private.bad(prefix || 'moods', 'unknown');
  end if;
  -- liczba może mieć sto tysięcy cyfr, a liczymy z niej skrót dla każdego miejsca
  if jsonb_typeof(q -> 'seed') is distinct from 'number' or length(q ->> 'seed') > 40 then
    perform private.bad(prefix || 'seed', 'format');
  end if;
  return jsonb_build_object('date', d, 'from', t_from, 'to', t_to, 'moods', to_jsonb(moods), 'pace', pace, 'budgetGrosze', budget, 'start', start, 'seed', q -> 'seed')
    || jsonb_strip_nulls(jsonb_build_object('days', days, 'firstFrom', first_from, 'lastTo', last_to, 'who', who, 'people', people, 'interests', to_jsonb(interests)));
end $$;

/** Przystanki od gościa: dzień po dniu, każde miejsce raz, najwyżej `maxStops` na dzień. */
create function private.plan_stops(p jsonb, days integer, required boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := p -> 'stops';
  n integer;
  c jsonb := private.cfg('planner');
  most integer := (c ->> 'maxStops')::integer;
  out jsonb;
begin
  if jsonb_typeof(v) is distinct from 'array' then
    perform private.bad('stops', 'required');
    return '[]';
  end if;
  n := jsonb_array_length(v);
  if n > most * days then
    perform private.bad('stops', 'too_big');
  elsif required and n = 0 then
    perform private.bad('stops', 'required');
  elsif exists (select 1 from jsonb_array_elements(v) x where coalesce(x ->> 'type' not in ('venue', 'spot', 'event'), true)
             or jsonb_typeof(x -> 'id') is distinct from 'string'
             -- ile tam posiedzieć, gdy gość ustawił to sam
             or (x ? 'stayMin' and case when jsonb_typeof(x -> 'stayMin') = 'number' then (x ->> 'stayMin')::numeric not between (c ->> 'stayMin')::integer and (c ->> 'stayMax')::integer
                  or (x ->> 'stayMin')::numeric % 1 <> 0 else true end)
             or (x ? 'day' and case when jsonb_typeof(x -> 'day') = 'number' then (x ->> 'day')::numeric not between 0 and days - 1 or (x ->> 'day')::numeric % 1 <> 0 else true end))
     or (select count(distinct (x ->> 'type', x ->> 'id')) from jsonb_array_elements(v) x) <> n then
    perform private.bad('stops', 'format');
  else
    select coalesce(jsonb_agg(jsonb_build_object('type', x ->> 'type', 'id', x ->> 'id')
              || case when x ? 'stayMin' and x ->> 'type' <> 'event' then jsonb_build_object('stayMin', (x ->> 'stayMin')::numeric::integer) else '{}' end
              || case when (x ->> 'day')::numeric > 0 then jsonb_build_object('day', (x ->> 'day')::numeric::integer) else '{}' end order by i), '[]') into out
      from jsonb_array_elements(v) with ordinality u(x, i);
    if exists (select 1 from (select coalesce((x ->> 'day')::integer, 0) as d, lag(coalesce((x ->> 'day')::integer, 0)) over (order by i) as before
                 from jsonb_array_elements(out) with ordinality u(x, i)) y where y.d < y.before) then
      perform private.bad('stops', 'format');
    elsif exists (select 1 from jsonb_array_elements(out) x group by coalesce((x ->> 'day')::integer, 0) having count(*) > most) then
      perform private.bad('stops', 'too_big');
    end if;
    return out;
  end if;
  return '[]';
end $$;

/**
 * Lokale, atrakcje i wydarzenia dla planu `q`. Bez `keys`: wszystkie, z godzinami między `a` i `b`. Z `keys` („venue:id”):
 * tylko te i bez godzin, bo o wybrane pytamy przy każdym z osobna (plan_open). `lite`: tylko czy istnieją i jak wyglądają.
 * `jit = off`: baza przecenia liczbę godzin otwarcia i przez dwie sekundy kompiluje zapytanie, które trwa dwadzieścia milisekund.
 */
create function private.plan_places(me uuid, q jsonb, a timestamptz, b timestamptz, keys text[] default null, lite boolean default false)
returns setof private.plan_place language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  tz text := private.cfg_text('city', 'timezone');
  c jsonb := private.cfg('planner');
  w jsonb := c -> 'weights';
  who jsonb := c -> 'who' -> (q ->> 'who');
  guests integer := coalesce((q ->> 'people')::integer, (who ->> 'people')::integer, 1);
  avoid text[] := array(select jsonb_array_elements_text(who -> 'avoid'));
  kinds text[] := array(select jsonb_array_elements_text(who -> 'kinds'));
  fits text[] := array(select jsonb_array_elements_text(who -> 'moods'));
  asked text[] := array(select jsonb_array_elements_text(q -> 'moods'));
  mid_lat double precision := (private.cfg('city', 'center', 'lat') #>> '{}')::double precision;
  mid_lng double precision := (private.cfg('city', 'center', 'lng') #>> '{}')::double precision;
  first date := (a at time zone tz)::date - 1;
  days integer := (b at time zone tz)::date - first;
  likes text[] := case when q ? 'interests' then array(select jsonb_array_elements_text(q -> 'interests')) else array(select unnest(p.interests) from public.profiles p where p.id = me) end;
  loved text[] := array(select k from unnest(likes) i cross join lateral jsonb_array_elements_text(private.cfg('interests', i, 'kinds')) k);
  shows text[] := array(select k from unnest(likes) i cross join lateral jsonb_array_elements_text(private.cfg('interests', i, 'events')) k);
  meals text[] := array(select jsonb_array_elements_text(c #> '{meals,kinds}'));
  deals text[];
begin
  -- Oferty, oceny i godziny całego miasta po jednym zapytaniu. Pytane po kolei o tysiąc lokali trwały ponad sekundę.
  if keys is null or (not lite and cardinality(keys) > 8) then
    deals := array(select o.venue_id from private.first_offers() o);
  elsif not lite then
    deals := array(select v.id from public.venues v where 'venue:' || v.id = any (keys) and private.first_offer(v.id, me) is not null);
  end if;
  return query
  with town as materialized (
    select v.* from public.venues v
     where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null and (keys is null or 'venue:' || v.id = any (keys))
  ), cal as materialized (
    -- północ każdego dnia raz. W dniu bez zmiany czasu godzina to północ plus tyle; liczona dla tysiąca lokali na 60 dni z osobna trwała dwie sekundy
    select z.tz, x.d, extract(isodow from x.d)::integer as dow, private.wall(x.d, '00:00', z.tz) as midnight,
           private.wall(x.d + 1, '00:00', z.tz) - private.wall(x.d, '00:00', z.tz) = interval '24 hours'
             and private.wall(x.d + 2, '00:00', z.tz) - private.wall(x.d + 1, '00:00', z.tz) = interval '24 hours' as even
      from (select distinct t.timezone as tz from town t) z cross join (select first + i as d from generate_series(0, days) i) x
     where keys is null
  ), usual as materialized (
    select t.id, t.timezone as tz, t.closed_on, x.key::integer as dow, o.r ->> 'open' as o, o.r ->> 'close' as e, (o.r ->> 'open')::interval as opens,
           (o.r ->> 'close')::interval + case when o.r ->> 'close' <= o.r ->> 'open' then interval '24 hours' else interval '0' end as closes
      from town t cross join lateral jsonb_each(t.week) x cross join lateral jsonb_array_elements(x.value) o(r) where keys is null
  ), ranges as (
    select u.id, u.tz, u.closed_on, case when k.even then k.midnight + u.opens else private.wall(k.d, u.o, u.tz) end as s,
           case when k.even then k.midnight + u.closes else private.wall(case when u.e <= u.o then k.d + 1 else k.d end, u.e, u.tz) end as e
      from usual u join cal k on k.tz = u.tz and k.dow = u.dow
     where not exists (select 1 from public.venue_exceptions x where x.venue_id = u.id and x.date = k.d)
    union all
    select t.id, t.timezone, t.closed_on, private.wall(x.date, o.r ->> 'open', t.timezone),
           private.wall(case when o.r ->> 'close' <= o.r ->> 'open' then x.date + 1 else x.date end, o.r ->> 'close', t.timezone)
      from town t join public.venue_exceptions x on x.venue_id = t.id and x.date between first and first + days cross join lateral jsonb_array_elements(x.ranges) o(r) where keys is null
  ), hours as (
    select o.id, range_agg(tstzrange(o.s, o.e, '[]')) as spans from ranges o
     where case when o.closed_on is null then true else private.work_day(o.s, o.tz) <> o.closed_on end group by o.id
  ), stars as (
    select r.venue_id, round(avg(r.stars), 1)::double precision as average from public.reviews r
     where keys is null and private.flag('reviews') and r.removed_at is null group by r.venue_id
  ), rows as (
    select 'venue:' || v.id as key, 'venue' as type, v.id, v.kind, v.kind as sort, v.id as grp, jsonb_build_object('pl', v.name, 'en', v.name, 'it', v.name) as name, v.tagline as note,
           v.lat, v.lng, coalesce(v.address, '') as address, v.district, (select f.photo from public.venue_photos f where f.venue_id = v.id order by f.pos, f.id limit 1) as cover,
           (c -> 'spendGrosze' ->> v.price_level::text)::integer as cost, v.moods, cardinality(array_positions(loved, v.kind)) as interests,
           d.id is not null as offer, coalesce(r.average, 0) as rating, null::integer as stay_min, false as always, h.spans, null::timestamptz as starts, null::timestamptz as ends,
           '{}'::text[] as checks, null::text as link, not coalesce(m.max_party < guests and private.takes_bookings(v.id), false) as room
      from town v left join hours h on h.id = v.id left join stars r on r.venue_id = v.id left join unnest(deals) d(id) on d.id = v.id
      left join public.booking_settings m on m.venue_id = v.id
    union all
    select 'spot:' || s.id, 'spot', s.id, s.kind, s.kind, s.id, s.name, s.note, s.lat, s.lng, s.address, s.district, s.cover,
           case when 'price' = any (s.checks) then null else s.price_grosze end, s.moods, (select count(*)::integer from unnest(likes) i where i = any (s.interests)),
           false, 0, s.stay_min, s.week is null, case when s.week is not null and keys is null then private.week_spans(s.week, first, days + 1, tz) end, null, null, s.checks, s.link, true
      from public.spots s
     where s.active and s.name is not null and s.lat is not null and s.lng is not null and (keys is null or 'spot:' || s.id = any (keys))
    union all
    select 'event:' || e.id, 'event', e.id::text, coalesce(e.kind, 'other'), 'event', coalesce(e.venue_id, e.id::text),
           coalesce(e.title, jsonb_build_object('pl', e.title_pl, 'en', e.title_en, 'it', e.title_it)),
           jsonb_build_object('pl', x.place ->> 'name', 'en', x.place ->> 'name', 'it', x.place ->> 'name'),
           (x.place ->> 'lat')::double precision, (x.place ->> 'lng')::double precision, x.place ->> 'address', (select v.district from public.venues v where v.id = e.venue_id), e.cover, e.price_grosze,
           private.event_moods(e.kind), cardinality(array_positions(shows, e.kind)), false, 0, null, false, null,
           e.starts_at, private.event_end(e.starts_at, e.ends_at), '{}', null, true
      from public.events e
     -- `offset 0`: karta liczona raz, a nie przy każdym polu z osobna
     cross join lateral (select private.event_card(e.id, null) -> 'place' as place offset 0) x
     where e.starts_at between a - interval '1 day' and b + case when keys is null then interval '0' else interval '1 day' end
       and e.cancelled_at is null
       and (e.venue_id is not null or e.spot is not null)
       and (keys is null or 'event:' || e.id = any (keys)) and private.event_visible(e.id, null)
  )
  select r.key, r.type, r.id, r.kind, r.sort, r.grp, r.name, r.note, r.lat, r.lng, r.address, r.district, r.cover, r.cost, r.moods, r.interests, r.offer, r.stay_min,
         r.always, r.spans, r.starts, r.ends, r.checks, r.link, r.room and not r.kind = any (avoid),
         private.dist(mid_lat, mid_lng, r.lat, r.lng) > (c #>> '{ride,farM}')::integer,
         -- ostatni składnik to szczęście: to samo dla tego samego `seed`, inne po „ułóż inaczej”
         case when keys is null then
           (w ->> 'mood')::double precision * (r.moods && asked)::integer + (w ->> 'interest')::double precision * least(2, r.interests)
             + (w ->> 'offer')::double precision * r.offer::integer + (w ->> 'event')::double precision * (r.type = 'event')::integer
             + (w ->> 'rating')::double precision * r.rating + (w ->> 'who')::double precision * (r.kind = any (kinds) or r.moods && fits)::integer
             + (w ->> 'luck')::double precision * private.plan_luck(mod(floor((q ->> 'seed')::numeric), 4294967296)::bigint, r.key) end,
         r.sort = any (meals), g.hours
    from rows r left join (select x.key as sort, private.minutes_in(x.value) as hours from jsonb_each(c -> 'goodHours') x) g on g.sort = r.sort;
end $$;

-- Cztery następne są wołane dla każdego miejsca przy każdym przystanku. Bez `set search_path` i (poza pierwszą) bez `from`,
-- żeby dały się wkleić, a `offset 0` pilnuje, żeby droga i godzina policzyły się raz, a nie przy każdym warunku.

/** Ile miejsc dostaje dzień. Wyjazd trzyma się tempa, jeden długi dzień dostaje więcej. */
create function private.plan_target(k private.plan_num, a timestamptz, b timestamptz) returns integer
language sql immutable as $$
  select least(k.most, k.usual + case when k.trips then 0 else greatest(0, floor((extract(epoch from b - a) / 60 - k.long_min) / k.more_min))::integer end);
$$;

/**
 * Najwcześniejsza godzina `nth` przystanku z `n`. Kilka godzin idzie jedno po drugim; cały dzień rozkłada się od rana do
 * wieczora, z wolnym czasem pośrodku, bo inaczej skończyłby się o czternastej.
 */
create function private.plan_early(k private.plan_num, a timestamptz, b timestamptz, nth integer, n integer) returns timestamptz
language sql immutable as $$
  select case when not k.trips and b - a <= make_interval(mins => k.long_min) then a
              else to_timestamp((floor((extract(epoch from a) + extract(epoch from b - a) * nth / greatest(n, private.plan_target(k, a, b))) / 300) * 300)::double precision) end;
$$;

/**
 * Kiedy można tam być, idąc z poprzedniego przystanku, nie wcześniej niż `early`, chyba że coś się zaczyna. `a` = początek
 * dnia. Minuty drogi to zawsze przybliżenie: linia prosta wydłużona o ulice.
 * `idle` = ile się czeka na początek, `m`, `til` = wejście i wyjście w minutach doby, `dow` = dzień tygodnia, `late` = wychodzi się po północy.
 */
create function private.plan_visit(s private.plan_place, lat double precision, lng double precision, free timestamptz, early timestamptz, a timestamptz, k private.plan_num)
returns table (arrive timestamptz, leave timestamptz, metres integer, minutes integer, ride boolean, idle interval, m integer, til integer, dow integer, late boolean)
language sql stable as $$
  select y.arrive, z.leave, w.metres, w.minutes, w.ride, y.arrive - greatest(t.there, early), (extract(hour from l.a) * 60 + extract(minute from l.a))::integer, (extract(hour from l.b) * 60 + extract(minute from l.b))::integer,
         extract(isodow from l.a)::integer, l.a::date <> l.b::date
    from (select private.dist(lat, lng, s.lat, s.lng) as metres offset 0) x
   cross join lateral (select x.metres, coalesce(x.metres > k.hop, false) as ride,
       case when x.metres > k.hop then k.ride_wait + ceil(x.metres * k.street / k.ride - 1e-9)::integer else ceil(x.metres * k.street / k.walk - 1e-9)::integer end as minutes,
       -- wydarzenie z zupełnie innego dnia nie ma tu swojej godziny
       coalesce(s.ends > a and s.starts < a + interval '1 day', false) as show offset 0) w
   cross join lateral (select case when w.metres is null then free
       else to_timestamp(ceil(extract(epoch from free + make_interval(mins => w.minutes)) / 300)::double precision * 300) end as there offset 0) t
   cross join lateral (select greatest(t.there, case when w.show then s.starts else early end) as arrive offset 0) y
   cross join lateral (select case when w.show then greatest(y.arrive, least(s.ends, y.arrive + interval '3 hours'))
       else y.arrive + make_interval(mins => coalesce(s.stay_min, k.stay)) end as leave offset 0) z
   cross join lateral (select y.arrive at time zone k.tz as a, z.leave at time zone k.tz as b offset 0) l;
$$;

/** Otwarte od wejścia do wyjścia, według tego, co wiadomo. Niesprawdzone godziny to nie „zamknięte”. */
create function private.plan_works(s private.plan_place, arrive timestamptz, leave timestamptz) returns boolean
language sql stable as $$
  select case when s.starts is not null then arrive between s.starts and s.starts + interval '15 minutes'
              else s.always or coalesce(s.spans @> tstzrange(arrive, leave, '[]'), false) end;
$$;

/** Co planer proponuje sam: nie park w nocy i nie muzeum, które pewnie jest zamknięte. */
create function private.plan_sensible(s private.plan_place, m integer, til integer, dow integer, late boolean, k private.plan_num) returns boolean
language sql stable as $$
  select not s.always or (not late and case when 'hours' = any (s.checks) then m >= k.ask_from and til <= k.ask_to and dow <> all (k.ask_not) else m >= k.out_from and til <= k.out_to end);
$$;

/** Ocena miejsca o tej godzinie i po tej drodze. `sorts` = co już dziś było, `ate` = koniec ostatniego przystanku z jedzeniem. */
create function private.plan_score(s private.plan_place, arrive timestamptz, m integer, metres integer, ride boolean, sorts text[], ate timestamptz, k private.plan_num) returns double precision
language sql stable as $$
  select s.charm + case when s.good is null or s.good @> m then k.w_hours else 0 end
       + case when not s.food then 0 when arrive - ate < k.fast then - k.w_full when k.meals @> m then k.w_meal else 0 end
       - k.w_again * cardinality(array_positions(sorts, s.sort))
       - case when ride then k.w_ride + k.w_km * metres / 10000 else k.w_km * coalesce(metres, 0) / 1000 end;
$$;

/** Zaokrąglone, żeby ta sama suma liczona w innej kolejności była tą samą sumą, tu i w pokazie. */
create function private.exact(x double precision) returns double precision
language sql immutable parallel safe as $$ select floor(x * 1000000 + 0.5) $$;

create function private.plan_stop(s private.plan_place, day integer, arrive timestamptz, leave timestamptz, metres integer, minutes integer, ride boolean, chosen integer, q jsonb, warning text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'place', jsonb_build_object('type', s.type, 'id', s.id, 'day', day, 'name', s.name, 'note', s.note, 'lat', s.lat, 'lng', s.lng, 'address', s.address, 'cover', s.cover,
        'kind', s.kind, 'district', s.district, 'check', to_jsonb(s.checks), 'link', s.link)
      || case when chosen is not null then jsonb_build_object('stayMin', chosen) else '{}' end,
    'arrive', private.hhmm(arrive, c.tz), 'leave', private.hhmm(leave, c.tz), 'costGrosze', s.cost, 'fromPreviousM', metres,
    'by', case when ride then 'ride' else 'walk' end, 'travelMin', minutes,
    'why', (select coalesce(jsonb_agg(w.k order by w.i), '[]') from (values
        (1, 'event', s.type = 'event'), (2, 'mood', q -> 'moods' ?| s.moods), (3, 'interest', s.interests > 0), (4, 'offer', s.offer),
        (5, 'near', metres <= 600), (6, 'budget', s.cost <= (q ->> 'budgetGrosze')::numeric / coalesce((q ->> 'days')::integer, 1) / private.cfg_int('planner', 'stops', q ->> 'pace'))) w(i, k, ok) where w.ok),
    'warning', warning)
    from (select private.cfg_text('city', 'timezone') as tz) c;
$$;

/** Plan w odpowiedzi. `shorts`: dlaczego dzień ma mniej przystanków, niż prosi tempo, pod numerem dnia. */
create function private.plan_draft(q jsonb, stops jsonb[], shorts jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
  with list as (
    select s, i, coalesce((s #>> '{place,day}')::integer, 0) as day, coalesce((s ->> 'costGrosze')::integer, 0) as cost,
           case when s ->> 'by' = 'ride' then 0 else coalesce((s ->> 'fromPreviousM')::integer, 0) end as walk
      from unnest(stops) with ordinality u(s, i)
  )
  select jsonb_build_object('request', q, 'stops', (select coalesce(jsonb_agg(l.s order by l.i), '[]') from list l),
    'costGrosze', (select coalesce(sum(l.cost), 0) from list l), 'walkM', (select coalesce(sum(l.walk), 0) from list l),
    'days', (select jsonb_agg(jsonb_build_object('day', d.n, 'date', d.d, 'from', d.t_from, 'to', d.t_to, 'stops', x.n, 'costGrosze', x.cost, 'walkM', x.walk,
        'short', shorts -> d.n::text) order by d.n)
      from private.plan_days(q) d cross join lateral (
        select count(*) as n, coalesce(sum(l.cost), 0) as cost, coalesce(sum(l.walk), 0) as walk from list l where l.day = d.n) x));
$$;

/** Wybrane miejsce o danej godzinie: tydzień, wyjątki i „Zamknięte dziś” z tych dni. */
create function private.plan_open(s private.plan_place, arrive timestamptz, leave timestamptz, tz text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if s.starts is not null then
    return arrive between s.starts and s.starts + interval '15 minutes';
  elsif s.always then
    return true;
  elsif s.type = 'spot' then
    return coalesce((select private.week_spans(x.week, (arrive at time zone tz)::date - 1, 3, tz) @> tstzrange(arrive, leave, '[]') from public.spots x where x.id = s.id), false);
  end if;
  return coalesce((select range_agg(tstzrange(o.s, o.e, '[]')) @> tstzrange(arrive, leave, '[]')
    from public.venues v cross join generate_series(-1, 1) i
   cross join lateral private.day_ranges(v.id, v.week, v.closed_on, v.timezone, (arrive at time zone v.timezone)::date + i) o where v.id = s.id), false);
end $$;

/** Kolejność gościa: niczego nie wyrzucamy, tylko liczymy godziny. Miejsc, których już nie ma, nie pokazujemy. */
create function private.plan_follow(me uuid, q jsonb, stops jsonb, asking boolean default true, plus integer default null)
returns table (idx integer, day integer, place private.plan_place, arrive timestamptz, leave timestamptz, metres integer, minutes integer, ride boolean, chosen integer, warning text)
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  k private.plan_num := private.plan_nums(q);
  starts timestamptz[] := array(select x.a from private.plan_days(q) x);
  finish timestamptz[] := array(select x.b from private.plan_days(q) x);
  r record;
  -- skąd i od której idzie się dalej
  free timestamptz;
  at_lat double precision;
  at_lng double precision;
  last_day integer := -1;
begin
  for r in
    select u.i::integer - 1 as idx, coalesce((u.x ->> 'day')::integer, 0) as day, s as place, case when u.x ->> 'type' <> 'event' then (u.x ->> 'stayMin')::integer end as chosen,
           row_number() over z::integer - 1 as nth, (count(*) over (partition by coalesce((u.x ->> 'day')::integer, 0)))::integer as n
      from jsonb_array_elements(stops) with ordinality u(x, i)
      join private.plan_places(me, q, starts[1], finish[cardinality(finish)], private.plan_keys(stops)) s on s.key = (u.x ->> 'type') || ':' || (u.x ->> 'id')
    window z as (partition by coalesce((u.x ->> 'day')::integer, 0) order by u.i)
     order by u.i
  loop
    continue when r.day >= cardinality(starts);
    idx := r.idx;
    day := r.day;
    place := r.place;
    chosen := r.chosen;
    if day <> last_day then
      last_day := day;
      free := starts[day + 1];
      at_lat := case when day = 0 then (q #>> '{start,lat}')::double precision end;
      at_lng := case when day = 0 then (q #>> '{start,lng}')::double precision end;
    end if;
    if chosen is not null then
      place.stay_min := chosen;
    end if;
    select v.arrive, v.leave, v.metres, v.minutes, v.ride into arrive, leave, metres, minutes, ride
      from private.plan_visit(place, at_lat, at_lng, free,
        private.plan_early(k, starts[day + 1], finish[day + 1], r.nth, r.n + (plus is not distinct from day)::integer), starts[day + 1], k) v;
    warning := case when asking then case when not private.plan_open(place, arrive, leave, k.tz) then 'closed' when leave > finish[day + 1] then 'late' end end;
    return next;
    free := leave;
    at_lat := (place).lat;
    at_lng := (place).lng;
  end loop;
end $$;

create function private.plan_fit(me uuid, q jsonb, stops jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.plan_draft(q, array(select private.plan_stop(f.place, f.day, f.arrive, f.leave, f.metres, f.minutes, f.ride, f.chosen, q, f.warning)
    from private.plan_follow(me, q, stops) f order by f.idx));
$$;

/** Najlepszy następny przystanek z puli dnia, null = nic już nie pasuje. */
create function private.plan_pick(pool private.plan_place[], k private.plan_num, a timestamptz, b timestamptz, at_lat double precision, at_lng double precision,
  free timestamptz, early timestamptz, groups text[], sorts text[], ate timestamptz, money integer, rides integer, was text[])
returns table (place private.plan_place, arrive timestamptz, leave timestamptz, metres integer, minutes integer, ride boolean, trip boolean)
language plpgsql stable set search_path = '' as $$
declare
  n constant integer := cardinality(sorts);
  more constant boolean := k.trips and rides < k.ride_day;
begin
  return query
  select s, v.arrive, v.leave, v.metres, v.minutes, v.ride, t.trip
    from unnest(pool) s
   cross join lateral private.plan_visit(s, at_lat, at_lng, free, early, a, k) v
   -- z domu na pierwszy przystanek można skądkolwiek, byle nie za miasto
   cross join lateral (select not coalesce(v.metres <= k.reach, false) and (n > 0 or s.far) as trip offset 0) t
   where not s.grp = any (groups)
     and (n < 2 or not (sorts[n] = s.sort and sorts[n - 1] = s.sort))
     and (money is null or coalesce(s.cost, 0) <= money)
     and (not t.trip or (more and coalesce(v.metres, 0) <= k.ride_max and (v.ride or v.metres is null)))
     and v.leave <= b
     -- godzina na ławce przed koncertem to nie plan
     and v.idle <= k.bench
     and private.plan_works(s, v.arrive, v.leave) and private.plan_sensible(s, v.m, v.til, v.dow, v.late, k)
   order by private.exact(private.plan_score(s, v.arrive, v.m, v.metres, v.ride, sorts, ate, k)
       - case when t.trip and not v.ride then k.w_ride else 0 end - case when s.key = any (was) then 2 * k.w_again else 0 end) desc,
     s.key collate "C"
   limit 1;
end $$;

/**
 * Dzień po dniu od najwcześniejszej godziny, zawsze najlepsze z tego, co jeszcze pasuje. Miejsce stoi w planie raz: gdy zabraknie,
 * dzień jest krótszy albo pusty i mówi dlaczego. `kept` z `only_day`: ten jeden dzień od nowa, reszta zostaje.
 */
create function private.plan_generate(me uuid, q jsonb, kept jsonb default '[]', only_day integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  c jsonb := private.cfg('planner');
  k private.plan_num := private.plan_nums(q);
  target integer;
  budget integer := (q ->> 'budgetGrosze')::integer;
  span record;
  day record;
  got record;
  places private.plan_place[];
  pool private.plan_place[];
  others jsonb[] := '{}';
  was text[] := '{}';
  groups text[] := '{}';
  spent integer := 0;
  todo integer;
  stops jsonb[] := '{}';
  shorts jsonb := '{}';
  -- jeden dzień
  from_now timestamptz;
  free timestamptz;
  early timestamptz;
  at_lat double precision;
  at_lng double precision;
  here text[];
  sorts text[];
  ate timestamptz;
  money integer;
  rides integer;
begin
  if only_day is null then
    select * into span from private.plan_day(q);
    select count(*) into todo from private.plan_days(q);
  else
    select x.a, x.b into span from private.plan_days(q) x where x.n = only_day;
    todo := 1;
    -- skoro gość prosi o ten dzień jeszcze raz, to, co w nim stało, idzie na koniec
    was := array(select (x ->> 'type') || ':' || (x ->> 'id') from jsonb_array_elements(kept) x where coalesce((x ->> 'day')::integer, 0) = only_day);
    select coalesce(array_agg(private.plan_stop(f.place, f.day, f.arrive, f.leave, f.metres, f.minutes, f.ride, f.chosen, q, f.warning) order by f.idx), '{}'),
           coalesce(array_agg((f.place).grp), '{}'), coalesce(sum((f.place).cost), 0)
      into others, groups, spent
      from private.plan_follow(me, q, (select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(kept) with ordinality u(x, i) where coalesce((x ->> 'day')::integer, 0) <> only_day)) f;
  end if;
  places := array(select x from private.plan_places(me, q, span.a, span.b) x where x.suits and (x.type = 'event' or x.always or x.spans is not null));

  for day in select * from private.plan_days(q) x where only_day is null or x.n = only_day order by x.n loop
    -- plan na dziś zaczyna się teraz, nie dziś rano
    from_now := to_timestamp(ceil(extract(epoch from greatest(day.a, now())) / 300)::double precision * 300);
    free := from_now;
    target := private.plan_target(k, from_now, day.b);
    at_lat := case when day.n = 0 then (q #>> '{start,lat}')::double precision end;
    at_lng := case when day.n = 0 then (q #>> '{start,lng}')::double precision end;
    here := '{}';
    sorts := '{}';
    ate := null;
    rides := 0;
    -- pieniądze mają starczyć do ostatniego dnia
    money := case when budget is not null then greatest(0, floor((budget - spent)::numeric / todo)) end;
    pool := array(select s from unnest(places) s
      where s.grp <> all (groups) and case when s.type = 'event' then s.ends > day.a and s.starts < day.b else s.always or s.spans && tstzrange(least(day.a, day.b), day.b, '[]') end
      order by private.exact(s.charm) desc, s.key collate "C" limit (c ->> 'pool')::integer);
    while cardinality(sorts) < target loop
      early := private.plan_early(k, from_now, day.b, cardinality(sorts), target);
      select * into got from private.plan_pick(pool, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, money, rides, was);
      if not found then
        if cardinality(sorts) < k.usual then
          shorts := shorts || jsonb_build_object(day.n, case
            when money is not null and exists (select 1 from private.plan_pick(pool, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, null, rides, was)) then 'budget'
            when day.b - greatest(free, early) >= make_interval(mins => k.stay) then 'places' else 'time' end);
        end if;
        exit;
      end if;
      stops := stops || private.plan_stop(got.place, day.n, got.arrive, got.leave, got.metres, got.minutes, got.ride, null, q, null);
      here := here || (got.place).grp;
      sorts := sorts || (got.place).sort;
      if (got.place).food then
        ate := got.leave;
      end if;
      rides := rides + got.trip::integer;
      free := got.leave;
      at_lat := (got.place).lat;
      at_lng := (got.place).lng;
      money := money - coalesce((got.place).cost, 0);
      spent := spent + coalesce((got.place).cost, 0);
    end loop;
    groups := groups || here;
    todo := todo - 1;
  end loop;
  return private.plan_draft(q, array(select s from unnest(others || stops) with ordinality u(s, i) order by coalesce((s #>> '{place,day}')::integer, 0), i), shorts);
end $$;

/** Wszystko, co mogłoby stanąć w tym miejscu dnia, z oceną. `instead`: w miejsce przystanku `at_idx`, inaczej przed nim. */
create function private.plan_between(me uuid, q jsonb, stops jsonb, on_day integer, at_idx integer, instead boolean)
returns table (place private.plan_place, arrive timestamptz, leave timestamptz, metres integer, minutes integer, ride boolean, near boolean, sensible boolean, score double precision, a timestamptz, b timestamptz, budget integer)
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  k private.plan_num := private.plan_nums(q);
  farthest integer := case when k.trips then k.ride_max else k.reach end;
  f record;
  money integer := (q ->> 'budgetGrosze')::integer;
  groups text[] := '{}';
  sorts text[] := '{}';
  ate timestamptz;
  free timestamptz;
  at_lat double precision := case when on_day = 0 then (q #>> '{start,lat}')::double precision end;
  at_lng double precision := case when on_day = 0 then (q #>> '{start,lng}')::double precision end;
  has_before boolean := false;
  nth integer := 0;
  next_lat double precision;
  next_lng double precision;
begin
  select x.a, x.b into a, b from private.plan_days(q) x where x.n = on_day;
  free := a;
  for f in select * from private.plan_follow(me, q, stops, false, case when not instead then on_day end) x order by x.idx loop
    groups := groups || (f.place).grp;
    continue when instead and f.idx = at_idx;
    money := money - coalesce((f.place).cost, 0);
    continue when f.day <> on_day;
    sorts := sorts || (f.place).sort;
    if f.idx < at_idx then
      has_before := true;
      nth := nth + 1;
      free := f.leave;
      at_lat := (f.place).lat;
      at_lng := (f.place).lng;
      if (f.place).food then
        ate := f.leave;
      end if;
    elsif next_lat is null then
      next_lat := (f.place).lat;
      next_lng := (f.place).lng;
    end if;
  end loop;
  budget := case when money is not null then greatest(0, money) end;
  return query
  select s, v.arrive, v.leave, v.metres, v.minutes, v.ride,
         case when has_before then coalesce(v.metres, 0) <= farthest else k.trips or not s.far or coalesce(v.metres <= farthest, false) end and o.metres <= farthest,
         private.plan_sensible(s, v.m, v.til, v.dow, v.late, k),
         private.exact(private.plan_score(s, v.arrive, v.m, v.metres, v.ride, sorts, ate, k) - case when o.metres > k.hop then k.w_ride else k.w_km * o.metres / 1000 end
           - case when v.metres is null and s.far then k.w_ride else 0 end),
         plan_between.a, plan_between.b, plan_between.budget
    -- przeciągnięty dzień sięga poza swój koniec, a godziny trzeba znać i tam
    from private.plan_places(me, q, plan_between.a, greatest(plan_between.b, free + interval '1 day')) s
   cross join lateral private.plan_visit(s, at_lat, at_lng, free, private.plan_early(k, plan_between.a, plan_between.b, nth, cardinality(sorts) + 1), plan_between.a, k) v
   cross join lateral (select case when next_lat is null then 0 else private.dist(s.lat, s.lng, next_lat, next_lng) end as metres offset 0) o
   where not s.grp = any (groups);
end $$;

/** Najwyżej pięć innych miejsc na ten przystanek. */
create function private.plan_swaps(me uuid, q jsonb, stops jsonb, idx integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.plan_stop(o.place, d.day, o.arrive, o.leave, o.metres, o.minutes, o.ride, null, q, null) order by o.score desc, (o.place).key collate "C"), '[]')
    from (select coalesce((stops -> idx ->> 'day')::integer, 0) as day) d
   cross join lateral (
    select * from private.plan_between(me, q, stops, d.day, idx, true) x
     where x.near and (x.place).suits and (x.budget is null or coalesce((x.place).cost, 0) <= x.budget) and x.leave <= x.b
       and private.plan_works(x.place, x.arrive, x.leave) and x.sensible
     order by x.score desc, (x.place).key collate "C" limit 5) o;
$$;

/** Co można dołożyć do dnia. Bez słowa: tylko to, co pasuje. Ze słowem: także zamknięte wtedy albo za późno, z ostrzeżeniem. */
create function private.plan_options(me uuid, q jsonb, stops jsonb, on_day integer, at_idx integer, words text[], types text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  with found as (
    select x.*, case when not private.plan_works(x.place, x.arrive, x.leave) then 'closed' when x.leave > x.b then 'late' end as warning
      from private.plan_between(me, q, stops, on_day, at_idx, false) x
     where types is null or (x.place).type = any (types)
  ), chosen as (
    select f.* from found f
     where case when cardinality(words) = 0 then
         f.near and (f.place).suits and (f.budget is null or coalesce((f.place).cost, 0) <= f.budget) and f.warning is null and f.sensible
       else
         -- wydarzenia z innego dnia nie da się przenieść na ten
         ((f.place).starts is null or ((f.place).ends > f.a and (f.place).starts < f.b))
           and not exists (select 1 from unnest(words) w cross join lateral (select private.bare(concat_ws(' ', (f.place).name ->> 'pl', (f.place).name ->> 'en', (f.place).name ->> 'it',
             (select string_agg(k.value, ' ') from jsonb_each_text(private.cfg((f.place).type || '_kinds', (f.place).kind)) k), (f.place).district)) as t) t where position(w in t.t) = 0) end
     order by f.warning is not null, f.score desc, (f.place).key collate "C" limit private.cfg_int('planner', 'options')
  )
  select coalesce(jsonb_agg(private.plan_stop(o.place, on_day, o.arrive, o.leave, o.metres, o.minutes, o.ride, null, q, o.warning) order by o.warning is not null, o.score desc, (o.place).key collate "C"), '[]')
    from chosen o;
$$;

create function private.plan_card(id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.plans;
  day record;
  alive integer;
  cover jsonb;
begin
  select * into x from public.plans z where z.id = plan_card.id;
  if x.id is null then
    return null;
  end if;
  select * into day from private.plan_day(x.request);
  select count(*), (array_agg(s.cover order by k.i) filter (where s.cover is not null))[1] into alive, cover
    from unnest(private.plan_keys(x.stops)) with ordinality k(k, i)
    join private.plan_places(null, x.request, day.a, day.b, private.plan_keys(x.stops), true) s on s.key = k.k;
  return jsonb_build_object('id', x.id, 'name', x.name, 'date', x.date, 'stops', alive, 'cover', cover, 'shareCode', x.share_code)
    || case when (x.request ->> 'days')::integer > 1 then jsonb_build_object('days', x.request -> 'days') else '{}' end;
end $$;

/** Cudzy plan nie mówi, kto jechał, co lubi i ile mógł wydać. */
create function private.plan_view(id uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.plans;
  mine boolean;
begin
  select * into x from public.plans z where z.id = plan_view.id;
  mine := x.user_id is not distinct from me;
  return private.plan_card(x.id) || jsonb_build_object('mine', mine, 'author', private.stranger_name(x.user_id),
    'draft', private.plan_fit(me, case when mine then x.request else x.request - '{who,people,interests}'::text[] || '{"budgetGrosze":null}' end, x.stops));
end $$;

/* ───────────────────────────────────────────────────────── metody ── */

create or replace function public.api_plans_swaps(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  stops jsonb;
  i integer;
begin
  perform private.plan_calls('plan_make', 120);
  perform private.need_flag('planner');
  q := private.plan_request(p -> 'request', 'request.', true);
  stops := private.plan_stops(p, coalesce((q ->> 'days')::integer, 1), true);
  i := private.a_int(p, 'index', 0, greatest(0, jsonb_array_length(stops) - 1));
  perform private.ok();
  return private.plan_swaps(private.viewer(), q, stops, i);
end $$;

/** Jeden dzień od nowa. Zaciąga też pusty. */
create function public.api_plans_refill(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  days integer;
  stops jsonb;
  day integer;
begin
  perform private.plan_calls('plan_make', 120);
  perform private.need_flag('planner');
  q := private.plan_request(p -> 'request', 'request.', true);
  days := coalesce((q ->> 'days')::integer, 1);
  stops := private.plan_stops(p, days);
  day := private.a_int(p, 'day', 0, days - 1);
  perform private.ok();
  return private.plan_generate(private.viewer(), q, stops, day);
end $$;
select private.expose('plans.refill', 'public');

create function public.api_plans_options(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  days integer;
  stops jsonb;
  day integer;
  i integer;
  text text := private.a_line(p, 'q', private.cfg_int('text', 'venueName'));
  types text[] := private.a_enums(p, 'types', array['venue', 'spot', 'event']);
begin
  perform private.plan_calls('plan_options', 300);
  perform private.need_flag('planner');
  q := private.plan_request(p -> 'request', 'request.', true);
  days := coalesce((q ->> 'days')::integer, 1);
  stops := private.plan_stops(p, days);
  day := private.a_int(p, 'day', 0, days - 1);
  i := private.a_int(p, 'index', 0, jsonb_array_length(stops), false);
  perform private.ok();
  -- bez miejsca: na koniec tego dnia
  i := coalesce(i, (select count(*)::integer from jsonb_array_elements(stops) x where coalesce((x ->> 'day')::integer, 0) <= day));
  return private.plan_options(private.viewer(), q, stops, day, i, array(select w from regexp_split_to_table(private.bare(coalesce(text, '')), '\s+') w where w <> ''), types);
end $$;
select private.expose('plans.options', 'public');

create or replace function public.api_plans_fit(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb := private.plan_request(p -> 'request', 'request.', false);
  stops jsonb := private.plan_stops(p, coalesce((q ->> 'days')::integer, 1));
begin
  perform private.plan_calls('plan_fit', 600);
  perform private.ok();
  return private.plan_fit(private.viewer(), q, stops);
end $$;

create or replace function public.api_plans_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'plans.save', p);
  plan uuid := private.a_id(p, 'planId', false);
  most integer := private.cfg_int('planner', 'savedPerPerson');
  q jsonb;
  refs jsonb;
  title text;
  day record;
begin
  if out is not null then return out; end if;
  perform private.need_flag('planner');
  q := private.plan_request(p -> 'request', 'request.', plan is null);
  refs := private.plan_stops(p, coalesce((q ->> 'days')::integer, 1), true);
  title := private.a_line(p, 'name', private.cfg_int('text', 'planName'), true);
  perform private.ok();
  perform private.lock_person(me);
  if plan is not null then
    perform 1 from public.plans x where x.id = plan and x.user_id = me for update;
    if not found then
      perform private.not_found();
    end if;
  elsif (select count(*) from public.plans x where x.user_id = me) >= most then
    perform private.over_limit('plans', most);
  end if;
  select * into day from private.plan_day(q);
  if (select count(*) from private.plan_places(null, q, day.a, day.b, private.plan_keys(refs), true)) < jsonb_array_length(refs) then
    perform private.not_found();
  end if;
  -- miejsce startu to czyjś dom: nigdy go nie zapisujemy
  q := q || '{"start":null}';
  if plan is null then
    insert into public.plans (user_id, name, date, request, stops) values (me, title, (q ->> 'date')::date, q, refs)
    returning plans.id into plan;
  else
    update public.plans x set name = title, date = (q ->> 'date')::date, request = q, stops = refs where x.id = plan;
  end if;
  return private.once_done(me, 'plans.save', p, private.plan_view(plan, me));
end $$;

create function public.api_plans_rename(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  plan uuid := private.a_id(p, 'planId');
  title text := private.a_line(p, 'name', private.cfg_int('text', 'planName'), true);
begin
  perform private.ok();
  perform private.throttle(me);
  update public.plans x set name = title where x.id = plan and x.user_id = me;
  if not found then
    perform private.not_found();
  end if;
  return private.plan_card(plan);
end $$;
select private.expose('plans.rename', 'user');

/** Mój plan, który trwa albo dopiero dziś się zacznie, zapisany najpóźniej. null = nie mam na dziś planu. */
create function public.api_plans_today(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  today date := (now() at time zone private.cfg_text('city', 'timezone'))::date;
  plan uuid;
begin
  select x.id into plan from public.plans x cross join lateral private.plan_day(x.request) d
   where x.user_id = me and x.date <= today and d.b > now()
   order by x.created_at desc, x.id desc limit 1;
  return case when plan is not null then private.plan_view(plan, me) end;
end $$;
select private.expose('plans.today', 'user');

/* ─────────────────────────────── atrakcje: supabase/tests/atrakcje.mjs ── */

insert into public.spots (id, kind, name, note, lat, lng, address, district, stay_min, moods, interests, checks, link, pl, en, it, slot, dur)
select v.id, v.kind, v.name::jsonb, v.note::jsonb, v.lat, v.lng, v.address, v.district, v.stay, v.moods::text[], v.interests::text[], v.checks::text[], v.link,
       v.name::jsonb ->> 'pl', v.name::jsonb ->> 'en', v.name::jsonb ->> 'it', 'am', v.stay
  from (values
  ('spot-planty', 'walk', '{"pl":"Planty","en":"Planty park ring","it":"I giardini Planty"}', '{"pl":"Zielony pierścień wokół Starego Miasta","en":"The green ring around the Old Town","it":"L’anello verde intorno alla Città Vecchia"}', 50.0594, 19.9331, 'Planty, Kraków', 'Stare Miasto', 30, '{calm,outdoors,romantic}', '{}', '{}', null),
  ('spot-rynek', 'landmark', '{"pl":"Rynek Główny","en":"Main Square","it":"Piazza del Mercato"}', '{"pl":"Usiądź pod pomnikiem i popatrz na ludzi","en":"Sit by the monument and watch people","it":"Siediti sotto il monumento e guarda la gente"}', 50.0617, 19.9373, 'Rynek Główny, Kraków', 'Stare Miasto', 40, '{culture,outdoors}', '{art}', '{}', null),
  ('spot-wawel', 'landmark', '{"pl":"Wzgórze Wawelskie","en":"Wawel Hill","it":"Collina del Wawel"}', '{"pl":"Dziedzińce i widok na zakole Wisły. Komnaty są z biletem","en":"Courtyards and a view of the river bend. The chambers need a ticket","it":"Cortili e vista sull’ansa della Vistola. Per le sale serve il biglietto"}', 50.0541, 19.9354, 'Wawel, Kraków', 'Stare Miasto', 60, '{culture,romantic,outdoors}', '{art}', '{hours}', 'https://wawel.krakow.pl'),
  ('spot-katedra', 'church', '{"pl":"Katedra na Wawelu","en":"Wawel Cathedral","it":"Cattedrale del Wawel"}', '{"pl":"Groby królów i dzwon Zygmunt","en":"Royal tombs and the Sigismund Bell","it":"Le tombe dei re e la campana di Sigismondo"}', 50.0547, 19.9354, 'Wawel 3, Kraków', 'Stare Miasto', 60, '{culture,calm}', '{art}', '{hours,price}', 'https://www.katedra-wawelska.pl'),
  ('spot-smok', 'fun', '{"pl":"Smok Wawelski","en":"The Wawel Dragon","it":"Il drago del Wawel"}', '{"pl":"Stoi nad Wisłą pod wzgórzem i zieje ogniem","en":"It stands by the river below the hill and breathes real fire","it":"È sul fiume sotto la collina e sputa fuoco vero"}', 50.053, 19.9337, 'Bulwar Czerwieński, Kraków', 'Stare Miasto', 20, '{outdoors}', '{}', '{}', null),
  ('spot-bulwary', 'walk', '{"pl":"Bulwary wiślane","en":"Vistula Boulevards","it":"Lungofiume della Vistola"}', '{"pl":"Ławki, barki i Wawel nad głową","en":"Benches, barges and Wawel overhead","it":"Panchine, chiatte e il Wawel sopra la testa"}', 50.0541, 19.9317, 'Bulwar Czerwieński, Kraków', 'Stare Miasto', 40, '{outdoors,romantic,calm}', '{}', '{}', null),
  ('spot-sukiennice', 'museum', '{"pl":"Galeria w Sukiennicach","en":"Gallery in the Cloth Hall","it":"Galleria nel Mercato dei Tessuti"}', '{"pl":"Polskie malarstwo XIX wieku nad kupieckimi kramami","en":"19th-century Polish painting above the market stalls","it":"Pittura polacca dell’Ottocento sopra le bancarelle"}', 50.0617, 19.9373, 'Rynek Główny 1, Kraków', 'Stare Miasto', 75, '{culture,calm}', '{art}', '{hours,price}', 'https://mnk.pl'),
  ('spot-mariacki', 'church', '{"pl":"Kościół Mariacki","en":"St Mary’s Basilica","it":"Basilica di Santa Maria"}', '{"pl":"Ołtarz Wita Stwosza i hejnał z wieży o każdej pełnej godzinie","en":"The altar by Veit Stoss and a bugle call from the tower every hour","it":"L’altare di Veit Stoss e lo squillo di tromba dalla torre a ogni ora"}', 50.0617, 19.9393, 'plac Mariacki 5, Kraków', 'Stare Miasto', 45, '{culture,calm}', '{art}', '{hours,price}', 'https://mariacki.com'),
  ('spot-ratusz', 'view', '{"pl":"Wieża Ratuszowa","en":"Town Hall Tower","it":"Torre del Municipio"}', '{"pl":"Strome schody i Rynek z góry","en":"Steep stairs and the square from above","it":"Scale ripide e la piazza dall’alto"}', 50.0614, 19.9363, 'Rynek Główny 1, Kraków', 'Stare Miasto', 40, '{culture,romantic}', '{}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-podziemia', 'museum', '{"pl":"Podziemia Rynku","en":"Rynek Underground","it":"Il sottosuolo della piazza"}', '{"pl":"Średniowieczne miasto pod płytą Rynku","en":"The medieval town under the square","it":"La città medievale sotto la piazza"}', 50.0619, 19.9377, 'Rynek Główny 1, Kraków', 'Stare Miasto', 90, '{culture}', '{art}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-barbakan', 'landmark', '{"pl":"Barbakan i Brama Floriańska","en":"Barbican and St Florian’s Gate","it":"Barbacane e Porta di San Floriano"}', '{"pl":"Stąd królowie wjeżdżali do miasta","en":"Where the kings rode into town","it":"Da qui i re entravano in città"}', 50.0655, 19.9417, 'ul. Basztowa, Kraków', 'Stare Miasto', 20, '{culture,outdoors}', '{}', '{}', null),
  ('spot-czartoryscy', 'museum', '{"pl":"Muzeum Czartoryskich","en":"Czartoryski Museum","it":"Museo Czartoryski"}', '{"pl":"Dom „Damy z gronostajem” Leonarda","en":"Home of Leonardo’s Lady with an Ermine","it":"La casa della Dama con l’ermellino di Leonardo"}', 50.0646, 19.94, 'ul. Pijarska 15, Kraków', 'Stare Miasto', 90, '{culture,romantic}', '{art}', '{hours,price}', 'https://mnk.pl'),
  ('spot-maius', 'museum', '{"pl":"Collegium Maius","en":"Collegium Maius","it":"Collegium Maius"}', '{"pl":"Najstarszy dom uniwersytetu i dziedziniec z krużgankami","en":"The oldest house of the university and its arcaded courtyard","it":"L’edificio più antico dell’università e il suo cortile porticato"}', 50.0617, 19.9338, 'ul. Jagiellońska 15, Kraków', 'Stare Miasto', 45, '{culture,calm}', '{art,books}', '{hours,price}', 'https://maius.uj.edu.pl'),
  ('spot-krzysztofory', 'museum', '{"pl":"Pałac Krzysztofory","en":"Krzysztofory Palace","it":"Palazzo Krzysztofory"}', '{"pl":"Historia Krakowa od początku, a zimą szopki","en":"The story of Kraków from the beginning, and nativity scenes in winter","it":"La storia di Cracovia dall’inizio e, d’inverno, i presepi"}', 50.0627, 19.9364, 'Rynek Główny 35, Kraków', 'Stare Miasto', 75, '{culture}', '{art}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-hipolici', 'museum', '{"pl":"Kamienica Hipolitów","en":"Hipolit House","it":"Casa Hipolit"}', '{"pl":"Mieszkania krakowskich mieszczan sprzed lat","en":"How townspeople lived centuries ago","it":"Come vivevano i borghesi di un tempo"}', 50.0613, 19.9397, 'plac Mariacki 3, Kraków', 'Stare Miasto', 45, '{culture,calm}', '{art}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-franciszkanie', 'church', '{"pl":"Bazylika Franciszkanów","en":"Franciscan Basilica","it":"Basilica dei Francescani"}', '{"pl":"Witraże i polichromie Wyspiańskiego","en":"Stained glass and murals by Wyspiański","it":"Vetrate e affreschi di Wyspiański"}', 50.0592, 19.9361, 'plac Wszystkich Świętych 5, Kraków', 'Stare Miasto', 30, '{culture,calm}', '{art}', '{hours}', null),
  ('spot-piotr-pawel', 'church', '{"pl":"Kościół św. Piotra i Pawła","en":"Church of Saints Peter and Paul","it":"Chiesa dei Santi Pietro e Paolo"}', '{"pl":"Dwunastu apostołów stoi przed wejściem","en":"Twelve apostles stand at the door","it":"Dodici apostoli davanti all’ingresso"}', 50.0569, 19.9389, 'ul. Grodzka 52a, Kraków', 'Stare Miasto', 25, '{culture,calm}', '{art}', '{hours}', null),
  ('spot-kanonicza', 'walk', '{"pl":"Ulica Kanonicza","en":"Kanonicza Street","it":"Via Kanonicza"}', '{"pl":"Najładniejsza droga na Wawel","en":"The prettiest way up to Wawel","it":"La via più bella verso il Wawel"}', 50.0563, 19.9376, 'ul. Kanonicza, Kraków', 'Stare Miasto', 20, '{calm,romantic,culture}', '{}', '{}', null),
  ('spot-teatr', 'landmark', '{"pl":"Teatr im. Słowackiego","en":"Słowacki Theatre","it":"Teatro Słowacki"}', '{"pl":"Fasada, przy której każdy robi zdjęcie","en":"The front everybody takes a picture of","it":"La facciata che tutti fotografano"}', 50.0639, 19.943, 'plac Świętego Ducha 1, Kraków', 'Stare Miasto', 15, '{culture,romantic}', '{}', '{}', null),
  ('spot-szczepanski', 'landmark', '{"pl":"Plac Szczepański","en":"Szczepański Square","it":"Piazza Szczepański"}', '{"pl":"Fontanna, secesja i Pałac Sztuki","en":"A fountain, Art Nouveau and the Palace of Art","it":"Una fontana, il liberty e il Palazzo delle Arti"}', 50.0636, 19.9355, 'plac Szczepański, Kraków', 'Stare Miasto', 20, '{calm,culture}', '{art}', '{}', null),
  ('spot-mehoffer', 'museum', '{"pl":"Dom Józefa Mehoffera","en":"Józef Mehoffer House","it":"Casa di Józef Mehoffer"}', '{"pl":"Mieszkanie malarza i cichy ogród za domem","en":"A painter’s home with a quiet garden behind it","it":"La casa di un pittore con un giardino tranquillo"}', 50.0633, 19.9284, 'ul. Krupnicza 26, Kraków', 'Stare Miasto', 50, '{culture,calm,romantic}', '{art}', '{hours,price}', 'https://mnk.pl'),
  ('spot-kleparz', 'market', '{"pl":"Stary Kleparz","en":"Stary Kleparz market","it":"Mercato Stary Kleparz"}', '{"pl":"Sery, warzywa i kwiaty na najstarszym targu w mieście","en":"Cheese, vegetables and flowers at the oldest market in town","it":"Formaggi, verdure e fiori nel mercato più antico della città"}', 50.0672, 19.9414, 'Rynek Kleparski, Kraków', 'Kleparz', 30, '{foodie,outdoors}', '{markets,breakfast}', '{hours}', null),
  ('spot-mnk', 'museum', '{"pl":"Muzeum Narodowe, Gmach Główny","en":"National Museum, Main Building","it":"Museo Nazionale, sede principale"}', '{"pl":"Polska sztuka XX i XXI wieku","en":"Polish art of the 20th and 21st centuries","it":"Arte polacca del XX e XXI secolo"}', 50.0603, 19.9239, 'al. 3 Maja 1, Kraków', 'Krowodrza', 100, '{culture,calm}', '{art}', '{hours,price}', 'https://mnk.pl'),
  ('spot-blonia', 'park', '{"pl":"Błonia","en":"Błonia Meadow","it":"Il prato Błonia"}', '{"pl":"Ogromna łąka prawie w środku miasta","en":"A huge meadow almost in the centre","it":"Un prato enorme quasi in centro"}', 50.0597, 19.9117, 'Błonia, Kraków', 'Zwierzyniec', 40, '{outdoors,calm}', '{}', '{}', null),
  ('spot-jordan', 'park', '{"pl":"Park Jordana","en":"Jordan Park","it":"Parco Jordan"}', '{"pl":"Place zabaw i cień pod starymi drzewami","en":"Playgrounds and shade under old trees","it":"Parchi giochi e ombra sotto vecchi alberi"}', 50.0626, 19.9171, 'al. 3 Maja, Kraków', 'Krowodrza', 45, '{outdoors,calm}', '{}', '{}', null),
  ('spot-park-krakowski', 'park', '{"pl":"Park Krakowski","en":"Krakowski Park","it":"Parco Krakowski"}', '{"pl":"Staw, leżaki i spokój przy Alejach","en":"A pond, deckchairs and peace beside a busy avenue","it":"Uno stagno, sdraio e quiete accanto al viale"}', 50.0669, 19.9236, 'ul. Czarnowiejska, Kraków', 'Krowodrza', 30, '{outdoors,calm}', '{}', '{}', null),
  ('spot-kosciuszko', 'view', '{"pl":"Kopiec Kościuszki","en":"Kościuszko Mound","it":"Tumulo di Kościuszko"}', '{"pl":"Kopiec z fortem i widokiem na całe miasto","en":"A mound with a fort and the whole city below","it":"Un tumulo con un forte e tutta la città ai piedi"}', 50.0549, 19.8934, 'al. Waszyngtona 1, Kraków', 'Zwierzyniec', 75, '{outdoors,romantic,culture}', '{}', '{hours,price}', 'https://kopieckosciuszki.pl'),
  ('spot-pilsudski', 'view', '{"pl":"Kopiec Piłsudskiego","en":"Piłsudski Mound","it":"Tumulo di Piłsudski"}', '{"pl":"Najwyższy z kopców, w środku Lasu Wolskiego","en":"The tallest of the mounds, deep in Wolski Forest","it":"Il più alto dei tumuli, nel bosco Wolski"}', 50.06, 19.8472, 'Las Wolski, Kraków', 'Zwierzyniec', 60, '{outdoors,calm,romantic}', '{}', '{}', null),
  ('spot-zoo', 'fun', '{"pl":"Zoo w Lesie Wolskim","en":"Kraków Zoo","it":"Zoo di Cracovia"}', '{"pl":"Zwierzęta w środku lasu","en":"Animals in the middle of a forest","it":"Animali in mezzo al bosco"}', 50.0538, 19.8507, 'al. Kasy Oszczędności Miasta Krakowa 14, Kraków', 'Zwierzyniec', 150, '{outdoors}', '{}', '{hours,price}', 'https://zoo-krakow.pl'),
  ('spot-decjusz', 'park', '{"pl":"Park Decjusza","en":"Decius Park","it":"Parco Decjusz"}', '{"pl":"Renesansowa willa, stare drzewa i plac zabaw","en":"A Renaissance villa, old trees and a playground","it":"Una villa rinascimentale, vecchi alberi e un parco giochi"}', 50.0653, 19.8722, 'ul. 28 Lipca 1943 17a, Kraków', 'Zwierzyniec', 45, '{outdoors,calm,romantic}', '{}', '{}', null),
  ('spot-szeroka', 'walk', '{"pl":"Ulica Szeroka","en":"Szeroka Street","it":"Via Szeroka"}', '{"pl":"Serce dawnego żydowskiego miasta","en":"The heart of the old Jewish town","it":"Il cuore dell’antica città ebraica"}', 50.052, 19.9479, 'ul. Szeroka, Kraków', 'Kazimierz', 30, '{culture,romantic,calm}', '{}', '{}', null),
  ('spot-stara-synagoga', 'museum', '{"pl":"Stara Synagoga","en":"Old Synagogue","it":"Sinagoga Vecchia"}', '{"pl":"Dziś muzeum o życiu krakowskich Żydów","en":"Now a museum of the life of Kraków’s Jews","it":"Oggi museo della vita degli ebrei di Cracovia"}', 50.0514, 19.9486, 'ul. Szeroka 24, Kraków', 'Kazimierz', 50, '{culture,calm}', '{art}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-remuh', 'church', '{"pl":"Synagoga Remuh i stary cmentarz","en":"Remuh Synagogue and the old cemetery","it":"Sinagoga Remuh e il vecchio cimitero"}', '{"pl":"Synagoga, w której wciąż ktoś się modli","en":"A synagogue where people still pray","it":"Una sinagoga dove si prega ancora"}', 50.0527, 19.9473, 'ul. Szeroka 40, Kraków', 'Kazimierz', 40, '{culture,calm}', '{}', '{hours,price}', null),
  ('spot-galicja', 'museum', '{"pl":"Żydowskie Muzeum Galicja","en":"Galicia Jewish Museum","it":"Museo Ebraico Galizia"}', '{"pl":"Fotografie śladów, które zostały","en":"Photographs of the traces that remain","it":"Fotografie delle tracce rimaste"}', 50.0509, 19.9497, 'ul. Dajwór 18, Kraków', 'Kazimierz', 60, '{culture,calm}', '{art,books}', '{hours,price}', 'https://galiciajewishmuseum.org'),
  ('spot-plac-nowy', 'market', '{"pl":"Plac Nowy","en":"Plac Nowy","it":"Plac Nowy"}', '{"pl":"Okrąglak, zapiekanki i stragany","en":"The round market hall, zapiekanka and stalls","it":"Il mercato rotondo, le zapiekanki e le bancarelle"}', 50.0517, 19.9449, 'plac Nowy, Kraków', 'Kazimierz', 30, '{foodie,outdoors,party}', '{street_food,markets}', '{}', null),
  ('spot-mit', 'museum', '{"pl":"Muzeum Inżynierii i Techniki","en":"Museum of Engineering and Technology","it":"Museo di Ingegneria e Tecnica"}', '{"pl":"Stare tramwaje w dawnej zajezdni","en":"Old trams in a former depot","it":"Vecchi tram in un ex deposito"}', 50.0497, 19.9461, 'ul. św. Wawrzyńca 15, Kraków', 'Kazimierz', 75, '{culture}', '{}', '{hours,price}', 'https://mit.krakow.pl'),
  ('spot-etno', 'museum', '{"pl":"Muzeum Etnograficzne","en":"Ethnographic Museum","it":"Museo Etnografico"}', '{"pl":"Stroje, szopki i izby w dawnym ratuszu Kazimierza","en":"Costumes, cribs and cottage rooms in the old town hall of Kazimierz","it":"Costumi, presepi e stanze contadine nel vecchio municipio di Kazimierz"}', 50.0485, 19.9436, 'plac Wolnica 1, Kraków', 'Kazimierz', 60, '{culture,calm}', '{art}', '{hours,price}', 'https://etnomuzeum.eu'),
  ('spot-skalka', 'church', '{"pl":"Kościół na Skałce","en":"Church on the Rock","it":"Chiesa sulla Roccia"}', '{"pl":"Sadzawka, krypta zasłużonych i cisza nad rzeką","en":"A pool, a crypt of great Poles and quiet by the river","it":"Una vasca, la cripta dei grandi polacchi e la quiete sul fiume"}', 50.0484, 19.9378, 'ul. Skałeczna 15, Kraków', 'Kazimierz', 35, '{calm,culture}', '{art}', '{hours}', null),
  ('spot-kladka', 'walk', '{"pl":"Kładka Bernatka","en":"Bernatka Footbridge","it":"Passerella Bernatka"}', '{"pl":"Akrobaci wiszący nad rzeką","en":"Acrobats hanging over the river","it":"Acrobati sospesi sul fiume"}', 50.0466, 19.9478, 'ul. Mostowa, Kraków', 'Kazimierz', 20, '{romantic,outdoors,calm}', '{}', '{}', null),
  ('spot-getto', 'landmark', '{"pl":"Plac Bohaterów Getta","en":"Ghetto Heroes Square","it":"Piazza degli Eroi del Ghetto"}', '{"pl":"Puste krzesła na pamiątkę mieszkańców getta","en":"Empty chairs in memory of the people of the ghetto","it":"Sedie vuote in memoria della gente del ghetto"}', 50.0467, 19.9542, 'plac Bohaterów Getta, Kraków', 'Podgórze', 20, '{culture,calm}', '{}', '{}', null),
  ('spot-apteka', 'museum', '{"pl":"Apteka pod Orłem","en":"Eagle Pharmacy","it":"Farmacia sotto l’Aquila"}', '{"pl":"Apteka, która działała w środku getta","en":"The pharmacy that stayed open inside the ghetto","it":"La farmacia rimasta aperta dentro il ghetto"}', 50.0463, 19.9541, 'plac Bohaterów Getta 18, Kraków', 'Podgórze', 45, '{culture}', '{}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-schindler', 'museum', '{"pl":"Fabryka Schindlera","en":"Schindler’s Factory","it":"La fabbrica di Schindler"}', '{"pl":"Kraków w czasie wojny. Bilety lepiej kupić wcześniej","en":"Kraków during the war. Better to buy tickets ahead","it":"Cracovia durante la guerra. Meglio prendere i biglietti prima"}', 50.0474, 19.9618, 'ul. Lipowa 4, Kraków', 'Zabłocie', 110, '{culture}', '{art}', '{hours,price}', 'https://muzeumkrakowa.pl'),
  ('spot-mocak', 'museum', '{"pl":"MOCAK","en":"MOCAK","it":"MOCAK"}', '{"pl":"Sztuka współczesna w halach dawnej fabryki","en":"Contemporary art in old factory halls","it":"Arte contemporanea negli spazi di una vecchia fabbrica"}', 50.0478, 19.9611, 'ul. Lipowa 4, Kraków', 'Zabłocie', 90, '{culture,calm}', '{art,books}', '{hours,price}', 'https://www.mocak.pl'),
  ('spot-cricoteka', 'museum', '{"pl":"Cricoteka","en":"Cricoteka","it":"Cricoteka"}', '{"pl":"Teatr Tadeusza Kantora w rdzawym moście nad elektrownią","en":"Tadeusz Kantor’s theatre in a rust-red bridge over a power plant","it":"Il teatro di Tadeusz Kantor in un ponte color ruggine sopra una centrale"}', 50.0474, 19.9513, 'ul. Nadwiślańska 2-4, Kraków', 'Podgórze', 60, '{culture}', '{art}', '{hours,price}', 'https://www.cricoteka.pl'),
  ('spot-rynek-podgorski', 'landmark', '{"pl":"Rynek Podgórski","en":"Podgórze Square","it":"Piazza di Podgórze"}', '{"pl":"Kościół św. Józefa jak z bajki i spokojne kamienice","en":"A fairy-tale church and quiet old houses","it":"Una chiesa da fiaba e vecchie case tranquille"}', 50.0442, 19.9497, 'Rynek Podgórski, Kraków', 'Podgórze', 20, '{calm,romantic,culture}', '{}', '{}', null),
  ('spot-bednarski', 'park', '{"pl":"Park Bednarskiego","en":"Bednarski Park","it":"Parco Bednarski"}', '{"pl":"Park w dawnym kamieniołomie","en":"A park in an old quarry","it":"Un parco in una vecchia cava"}', 50.0417, 19.9489, 'ul. Parkowa, Kraków', 'Podgórze', 35, '{outdoors,calm,romantic}', '{}', '{}', null),
  ('spot-krakus', 'view', '{"pl":"Kopiec Krakusa","en":"Krakus Mound","it":"Tumulo di Krakus"}', '{"pl":"Najlepszy zachód słońca w mieście","en":"The best sunset in town","it":"Il tramonto più bello della città"}', 50.0381, 19.9585, 'ul. Maryewskiego, Kraków', 'Podgórze', 45, '{outdoors,romantic,calm}', '{}', '{}', null),
  ('spot-bagry', 'park', '{"pl":"Zalew Bagry","en":"Bagry Lake","it":"Lago Bagry"}', '{"pl":"Plaża i woda w granicach miasta","en":"A beach and a lake inside the city","it":"Una spiaggia e un lago in città"}', 50.0328, 19.9906, 'ul. Kozia, Kraków', 'Podgórze', 90, '{outdoors,calm}', '{}', '{}', null),
  ('spot-manggha', 'museum', '{"pl":"Manggha","en":"Manggha","it":"Manggha"}', '{"pl":"Sztuka Japonii i Wawel po drugiej stronie rzeki","en":"Japanese art, with Wawel across the river","it":"Arte giapponese, con il Wawel sull’altra riva"}', 50.0508, 19.9315, 'ul. Konopnickiej 26, Kraków', 'Dębniki', 75, '{culture,calm,romantic}', '{art}', '{hours,price}', 'https://manggha.pl'),
  ('spot-zakrzowek', 'park', '{"pl":"Zakrzówek","en":"Zakrzówek","it":"Zakrzówek"}', '{"pl":"Turkusowa woda między białymi skałami","en":"Turquoise water between white cliffs","it":"Acqua turchese tra rocce bianche"}', 50.0364, 19.9106, 'ul. Twardowskiego, Kraków', 'Dębniki', 75, '{outdoors,romantic,calm}', '{}', '{}', null),
  ('spot-tyniec', 'church', '{"pl":"Opactwo w Tyńcu","en":"Tyniec Abbey","it":"Abbazia di Tyniec"}', '{"pl":"Benedyktyni na skale nad Wisłą","en":"Benedictines on a cliff above the Vistula","it":"I benedettini su una rupe sopra la Vistola"}', 50.0194, 19.8019, 'ul. Benedyktyńska 37, Kraków', 'Tyniec', 90, '{calm,culture,outdoors,romantic}', '{}', '{hours}', null),
  ('spot-botaniczny', 'park', '{"pl":"Ogród Botaniczny","en":"Botanic Garden","it":"Orto Botanico"}', '{"pl":"Stare drzewa i palmiarnie uniwersytetu","en":"Old trees and the palm houses of the university","it":"Vecchi alberi e le serre delle palme dell’università"}', 50.0628, 19.958, 'ul. Kopernika 27, Kraków', 'Grzegórzki', 75, '{outdoors,calm,romantic}', '{}', '{hours,price}', 'https://ogrod.uj.edu.pl'),
  ('spot-hala-targowa', 'market', '{"pl":"Hala Targowa","en":"Hala Targowa market","it":"Mercato Hala Targowa"}', '{"pl":"Warzywa na co dzień, w niedzielę rano starocie","en":"Vegetables on weekdays, a flea market on Sunday morning","it":"Verdure nei giorni feriali, mercatino delle pulci la domenica mattina"}', 50.0583, 19.9492, 'ul. Grzegórzecka 3, Kraków', 'Grzegórzki', 45, '{foodie,outdoors}', '{markets,vinyl,books}', '{hours}', null),
  ('spot-lotnictwo', 'museum', '{"pl":"Muzeum Lotnictwa Polskiego","en":"Polish Aviation Museum","it":"Museo dell’Aviazione Polacca"}', '{"pl":"Samoloty na dawnym lotnisku","en":"Planes on an old airfield","it":"Aerei su un vecchio aeroporto"}', 50.0777, 19.9924, 'al. Jana Pawła II 39, Kraków', 'Czyżyny', 120, '{culture,outdoors}', '{}', '{hours,price}', 'https://muzeumlotnictwa.pl'),
  ('spot-plac-centralny', 'landmark', '{"pl":"Plac Centralny","en":"Plac Centralny","it":"Plac Centralny"}', '{"pl":"Socrealistyczne serce Nowej Huty","en":"The socialist-realist heart of Nowa Huta","it":"Il cuore di Nowa Huta in stile realsocialista"}', 50.0722, 20.0372, 'plac Centralny, Kraków', 'Nowa Huta', 30, '{culture,outdoors}', '{art}', '{}', null),
  ('spot-laki', 'park', '{"pl":"Łąki Nowohuckie","en":"Nowa Huta Meadows","it":"I prati di Nowa Huta"}', '{"pl":"Dzika łąka tuż za blokami","en":"A wild meadow right behind the blocks","it":"Un prato selvatico subito dietro i palazzi"}', 50.0675, 20.0345, 'al. Jana Pawła II, Kraków', 'Nowa Huta', 40, '{outdoors,calm}', '{}', '{}', null),
  ('spot-arka', 'church', '{"pl":"Arka Pana","en":"The Lord’s Ark","it":"L’Arca del Signore"}', '{"pl":"Kościół, który mieszkańcy budowali latami","en":"The church people here spent years building","it":"La chiesa che la gente costruì per anni"}', 50.085, 20.0291, 'ul. Obrońców Krzyża 1, Kraków', 'Nowa Huta', 30, '{culture,calm}', '{art}', '{hours}', null),
  ('spot-mogila', 'church', '{"pl":"Opactwo Cystersów w Mogile","en":"Mogiła Abbey","it":"Abbazia di Mogiła"}', '{"pl":"Gotyk i freski z dala od tłumów","en":"Gothic arches and frescoes far from the crowds","it":"Gotico e affreschi lontano dalla folla"}', 50.0645, 20.0533, 'ul. Klasztorna 11, Kraków', 'Nowa Huta', 40, '{culture,calm}', '{art}', '{hours}', null),
  ('spot-wanda', 'view', '{"pl":"Kopiec Wandy","en":"Wanda Mound","it":"Tumulo di Wanda"}', '{"pl":"Prastary kopiec na skraju huty","en":"An ancient mound at the edge of the steelworks","it":"Un tumulo antichissimo ai margini dell’acciaieria"}', 50.0703, 20.0681, 'ul. Ujastek Mogilski, Kraków', 'Nowa Huta', 30, '{outdoors,calm}', '{}', '{}', null),
  ('spot-wieliczka', 'museum', '{"pl":"Kopalnia Soli „Wieliczka”","en":"Wieliczka Salt Mine","it":"Miniera di sale di Wieliczka"}', '{"pl":"Kaplica z soli głęboko pod ziemią","en":"A chapel carved in salt, deep underground","it":"Una cappella scolpita nel sale, nel profondo della terra"}', 49.9828, 20.0556, 'ul. Daniłowicza 10, Wieliczka', 'Wieliczka', 180, '{culture}', '{art}', '{hours,price}', 'https://www.kopalnia.pl')
  ) v(id, kind, name, note, lat, lng, address, district, stay, moods, interests, checks, link)
on conflict (id) do nothing;
