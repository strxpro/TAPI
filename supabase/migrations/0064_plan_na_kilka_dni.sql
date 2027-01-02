-- Większa kwota nigdy nie daje tańszego planu: teraz także na kilka dni i przy jednym dniu od nowa. Dla samej kwoty gościa nic nie
-- układamy, tylko dla stopni, które się w niej mieszczą (`planner.rungs`, na dzień i na cały wyjazd), zawsze tych samych, i zostaje
-- najdroższy plan. Bez limitu = najwyższy stopień. Od `planner.rich` dzień nie może być wart tyle samo co za małą kwotę, jeśli otwarte
-- jest coś droższego, co do niego pasuje: wtedy najtańszy przystanek ustępuje. Powód „mieści się w kwocie” liczymy od kwoty gościa.
-- Te same reguły co w pokazie (src/view/api/demo/rules/planner.ts). Pilnuje tego tests/backend/plan-zgodnosc.test.mjs.

-- zanim wejdzie plik z liczbami, który też je ma
update public.app_config set value = value || '{"rich":{"PLN":30000,"EUR":10000},"stepDays":21}', updated_at = now() where key = 'planner' and not value ? 'rich';

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────── urok miejsca bez pieniędzy, kwota osobno ── */

-- `worth`: ile to znaczy dla dużej kwoty, od 0 do 1; darmowe i jedzenie 0, bo o stoliku decyduje pora. Lista miejsc jest teraz ta sama
-- dla każdej kwoty, a układa się ją wiele razy.
alter type private.plan_place add attribute worth double precision;

select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '
             - num.thrift * case when r.cost is null or r.cost > num.much then 1 else m.dear end
             + case when r.sort = any (meals) or r.cost = 0 then 0 else num.treat * greatest(m.dear, case when r.sort = any (tickets) then 0.75 else 0 end) end end,', ' end,');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'coalesce(r.cost, (r.sort = any (sells))::integer), r.sort = any (dines)',
  'coalesce(r.cost, (r.sort = any (sells))::integer), r.sort = any (dines),
         case when r.sort = any (meals) or r.cost = 0 then 0 else greatest(m.dear, case when r.sort = any (tickets) then 0.75 else 0 end) end');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '  num private.plan_num := private.plan_nums(q);
', '');

/** Urok miejsca razem z tym, co do niego dokłada albo odejmuje kwota. */
create function private.plan_charm(s private.plan_place, k private.plan_num) returns double precision
language sql immutable as $$
  select s.charm - k.thrift * case when s.cost is null or s.cost > k.much then 1 else s.dear end + k.treat * s.worth;
$$;
select pg_temp.patch('private.plan_score(private.plan_place, timestamptz, integer, integer, boolean, text[], timestamptz, private.plan_num)', 'select s.charm +', 'select private.plan_charm(s, k) +');

/* ──────────────────────────────────────────── jedno układanie dla jednej kwoty ── */

-- Układamy teraz kilka razy, więc odległość liczy się w miejscu, a nie przez osobne wywołanie (`strict` na to nie pozwalał). Wynik ten sam.
create or replace function private.dist(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns integer
language sql immutable parallel safe as $$
  select case when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null
    else round(2 * 6371000 * asin(least(1, sqrt(sin(radians(lat2 - lat1) / 2) ^ 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2))))::integer end;
$$;

drop function private.plan_lay(uuid, jsonb, jsonb, integer, integer, private.plan_place[]);
drop function private.plan_eats(jsonb, text[]);

create type private.plan_point as (place private.plan_place, day integer, arrive timestamptz, leave timestamptz, metres integer, minutes integer, ride boolean);
/** Ułożone dni. `cost`: ceny, które znamy; `worth`: to samo z zapasem na te, których nie znamy. */
create type private.plan_laid as (points private.plan_point[], shorts jsonb, cost integer, worth integer);

/**
 * Dzień po dniu od najwcześniejszej godziny, zawsze najlepsze z tego, co jeszcze pasuje. Miejsce stoi w planie raz: gdy zabraknie,
 * dzień jest krótszy albo pusty i mówi dlaczego. Pieniądze mają starczyć do ostatniego dnia, a czego inne dni nie potrzebowały,
 * w drugiej rundzie dostaje dzień, któremu zabrakło.
 * `groups`, `spent`: co stoi w dniach, których nie ruszamy, i ile już zabrało; `was`: co stało w tym dniu przed chwilą.
 * `eat_at`: ten przystanek ma być czymś do jedzenia, jeśli coś tam pasuje. `keep` z `swap_at`: te same przystanki, tylko ten jeden
 * ustępuje czemuś droższemu; gdy się nie da, plan wychodzi krótszy.
 */
create function private.plan_lay(q jsonb, sum integer, only_day integer, places private.plan_place[], groups text[], spent integer, was text[],
  eat_at integer default null, keep private.plan_place[] default null, swap_at integer default null) returns private.plan_laid
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  k private.plan_num := private.plan_nums(q || jsonb_build_object('budgetGrosze', sum));
  size integer := private.cfg_int('planner', 'pool');
  target integer;
  before integer := plan_lay.spent;
  day record;
  got record;
  old private.plan_place;
  pool private.plan_place[];
  these private.plan_place[];
  todo integer;
  laid private.plan_laid;
  -- dni, którym zabrakło pieniędzy: gdzie stanęły
  paused jsonb := '{}';
  was_short jsonb;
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
  laid.points := '{}';
  laid.shorts := '{}';
  laid.cost := 0;
  select count(*) into todo from private.plan_days(q) x where only_day is null or x.n = only_day;
  -- raz dla wszystkich dni; dalej ta kolejność zostaje
  places := array(select s from unnest(places) s order by private.exact(private.plan_charm(s, k)) desc, s.key collate "C");
  for pass in 1 .. case when only_day is null and k.trips then 2 else 1 end loop
    for day in select * from private.plan_days(q) x where only_day is null or x.n = only_day order by x.n loop
      -- plan na dziś zaczyna się teraz, nie dziś rano
      from_now := to_timestamp(ceil(extract(epoch from greatest(day.a, now())) / 300)::double precision * 300);
      target := private.plan_target(k, from_now, day.b);
      k.dinner := private.plan_dinner(day.d, day.b, k);
      money := greatest(0, floor((sum - spent)::numeric / case when pass = 1 then todo else 1 end));
      here := '{}';
      if pass = 1 then
        free := from_now;
        at_lat := case when day.n = 0 then (q #>> '{start,lat}')::double precision end;
        at_lng := case when day.n = 0 then (q #>> '{start,lng}')::double precision end;
        sorts := '{}';
        ate := null;
        rides := 0;
      else
        was_short := paused -> day.n::text;
        continue when was_short is null or money = 0;
        laid.shorts := laid.shorts - day.n::text;
        free := was_short ->> 'free';
        at_lat := was_short ->> 'lat';
        at_lng := was_short ->> 'lng';
        sorts := array(select jsonb_array_elements_text(was_short -> 'sorts'));
        ate := was_short ->> 'ate';
        rides := was_short ->> 'rides';
      end if;
      pool := array(select s from unnest(places) s
        where s.grp <> all (groups) and case when s.type = 'event' then s.ends > day.a and s.starts < day.b else s.always or s.spans && tstzrange(least(day.a, day.b), day.b, '[]') end limit size);
      while cardinality(sorts) < coalesce(cardinality(keep), target) loop
        early := private.plan_early(k, from_now, day.b, cardinality(sorts), target);
        these := null;
        if keep is not null then
          old := keep[cardinality(sorts) + 1];
          these := case when cardinality(sorts) <> swap_at then array[old]
            -- jedzenie ustępuje tylko jedzeniu, więc nikt nie je dwa razy z rzędu
            else array(select x from unnest(pool) x where x.food = old.food and x.bill > old.bill and coalesce(x.cost, 0) >= coalesce(old.cost, 0)
              and not exists (select 1 from unnest(keep) y where y.grp = x.grp)) end;
        elsif cardinality(sorts) = eat_at then
          these := array(select x from unnest(pool) x where x.food);
        end if;
        got := null;
        if these is not null then
          select * into got from private.plan_pick(these, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, money, rides, was);
        end if;
        if got is null then
          exit when keep is not null;
          select * into got from private.plan_pick(pool, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, money, rides, was);
        end if;
        if got is null then
          if cardinality(sorts) < k.usual then
            laid.shorts := laid.shorts || jsonb_build_object(day.n, case
              when exists (select 1 from private.plan_pick(pool, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, null, rides, was)) then 'budget'
              when day.b - greatest(free, early) >= make_interval(mins => k.stay) then 'places' else 'time' end);
            if laid.shorts ->> day.n::text = 'budget' then
              paused := paused || jsonb_build_object(day.n, jsonb_build_object('free', free, 'lat', at_lat, 'lng', at_lng, 'sorts', to_jsonb(sorts), 'ate', ate, 'rides', rides));
            end if;
          end if;
          exit;
        end if;
        laid.points := laid.points || row(got.place, day.n, got.arrive, got.leave, got.metres, got.minutes, got.ride)::private.plan_point;
        laid.cost := laid.cost + coalesce((got.place).cost, 0);
        here := here || (got.place).grp;
        sorts := sorts || (got.place).sort;
        if (got.place).food then
          ate := got.leave;
        end if;
        rides := rides + got.trip::integer;
        free := got.leave;
        at_lat := (got.place).lat;
        at_lng := (got.place).lng;
        money := greatest(0, money - (got.place).bill);
        spent := spent + (got.place).bill;
      end loop;
      groups := groups || here;
      todo := todo - 1;
    end loop;
  end loop;
  laid.worth := spent - before;
  return laid;
end $$;

/**
 * Najdroższy z planów dla tych stopni, od największego; przy równych ten dla największej kwoty. Plan nigdy nie kosztuje więcej niż
 * kwota, dla której powstał, więc tego, co jest poniżej najlepszego, nie trzeba układać. Jeden dzień ma w sobie coś do jedzenia, gdy
 * coś jest otwarte i starcza na to pieniędzy.
 */
create function private.plan_dearest(best private.plan_laid, steps integer[], one boolean, q jsonb, only_day integer, places private.plan_place[], groups text[], spent integer, was text[]) returns private.plan_laid
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  sum integer;
  next private.plan_laid;
  other private.plan_laid;
begin
  foreach sum in array steps loop
    exit when best.cost + spent >= sum;
    next := private.plan_lay(q, sum, only_day, places, groups, spent, was);
    if one and not exists (select 1 from unnest(next.points) p where (p.place).food) then
      for at in reverse cardinality(next.points) - 1 .. 0 loop
        other := private.plan_lay(q, sum, only_day, places, groups, spent, was, at);
        if exists (select 1 from unnest(other.points) p where (p.place).food) then
          next := other;
          exit;
        end if;
      end loop;
    end if;
    if best.cost is null or (next.cost, next.worth) > (best.cost, best.worth) then
      best := next;
    end if;
  end loop;
  return best;
end $$;

create or replace function private.plan_generate(me uuid, q jsonb, kept jsonb default '[]', only_day integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  c jsonb := private.cfg('planner');
  cur text := private.currency_in(q ->> 'town');
  days integer := coalesce((q ->> 'days')::integer, 1);
  one boolean := only_day is not null or days = 1;
  most integer := (q ->> 'budgetGrosze')::integer;
  -- od tej kwoty dzień jest „na bogato”
  top integer := (c #>> array['rich', cur])::integer;
  span record;
  places private.plan_place[];
  keep private.plan_place[];
  others jsonb[] := '{}';
  groups text[] := '{}';
  was text[] := '{}';
  spent integer := 0;
  steps integer[];
  every integer;
  best private.plan_laid;
  small private.plan_laid;
  other private.plan_laid;
  at integer;
begin
  if only_day is null then
    select * into span from private.plan_day(q);
  else
    select x.a, x.b into span from private.plan_days(q) x where x.n = only_day;
    -- skoro gość prosi o ten dzień jeszcze raz, to, co w nim stało, idzie na koniec
    was := array(select (x ->> 'type') || ':' || (x ->> 'id') from jsonb_array_elements(kept) x where coalesce((x ->> 'day')::integer, 0) = only_day);
    select coalesce(array_agg(private.plan_stop(f.place, f.day, f.arrive, f.leave, f.metres, f.minutes, f.ride, f.chosen, q, f.warning) order by f.idx), '{}'),
           coalesce(array_agg((f.place).grp), '{}'), coalesce(sum((f.place).bill), 0)
      into others, groups, spent
      from private.plan_follow(me, q, (select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(kept) with ordinality u(x, i) where coalesce((x ->> 'day')::integer, 0) <> only_day)) f;
  end if;
  places := array(select x from private.plan_places(me, q, span.a, span.b) x where x.suits and (x.type = 'event' or x.always or x.spans is not null));
  -- im dłuższy wyjazd, tym rzadsze stopnie: każdy z nich to cały plan
  every := case when one then 1 else ceil(days / (c ->> 'stepDays')::numeric) end;
  steps := array(select distinct s.at
    from (select x::integer as x, row_number() over (order by i desc) - 1 as nth, count(*) filter (where x::integer <= top) over (order by i desc) - 1 as rich from jsonb_array_elements_text(c -> 'rungs' -> cur) with ordinality u(x, i)) r
    cross join lateral (values (case when r.nth % every = 0 or r.x = 0 then spent + r.x end), (case when days > 1 and r.x <= top and r.rich % every = 0 then r.x * days end)) s(at)
    where s.at >= spent and (most is null or s.at <= most) order by s.at desc);
  top := spent + top;

  best := private.plan_dearest(null, array(select x from unnest(steps) x where not one or x <= top order by x desc), one, q, only_day, places, groups, spent, was);
  if best.cost is null then
    best := private.plan_dearest(null, array[most], one, q, only_day, places, groups, spent, was);
  elsif one and (most is null or most >= top) then
    small := private.plan_dearest(null, array(select x from unnest(steps) x where x <= spent + (c #>> array['purse', cur, '0'])::integer order by x desc), one, q, only_day, places, groups, spent, was);
    -- dzień na bogato wart tyle co skromny: najtańszy przystanek, który się da, przy równych ostatni, ustępuje czemuś droższemu
    if best.worth <= small.worth then
      keep := array(select p.place from unnest(best.points) with ordinality p(place, day, arrive, leave, metres, minutes, ride, i) order by p.i);
      for at in select i - 1 from generate_subscripts(keep, 1) i order by (keep[i]).bill, i desc loop
        other := private.plan_lay(q, top, only_day, places, groups, spent, was, null, keep, at);
        if cardinality(other.points) = cardinality(keep) then
          other.shorts := best.shorts;
          best := other;
          exit;
        end if;
      end loop;
    end if;
    best := private.plan_dearest(best, array(select x from unnest(steps) x where x > top order by x desc), one, q, only_day, places, groups, spent, was);
  end if;
  return private.plan_draft(q,
    array(select s from unnest(others || array(select private.plan_stop(p.place, p.day, p.arrive, p.leave, p.metres, p.minutes, p.ride, null, q, null)
        from unnest(best.points) with ordinality p(place, day, arrive, leave, metres, minutes, ride, i) order by p.i))
      with ordinality u(s, i) order by coalesce((s #>> '{place,day}')::integer, 0), i),
    -- bez limitu nic nie przepada przez pieniądze
    case when most is null then (select coalesce(jsonb_object_agg(x.key, case when x.value = 'budget' then 'places' else x.value end), '{}') from jsonb_each_text(best.shorts) x) else best.shorts end);
end $$;

revoke all on function private.plan_lay(jsonb, integer, integer, private.plan_place[], text[], integer, text[], integer, private.plan_place[], integer),
  private.plan_dearest(private.plan_laid, integer[], boolean, jsonb, integer, private.plan_place[], text[], integer, text[]), private.plan_charm(private.plan_place, private.plan_num) from public, anon, authenticated;
drop function pg_temp.patch(regprocedure, text, text);
