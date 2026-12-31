-- Kwota na pokrętle planu coś znaczy. Mała: najpierw miejsca darmowe i tanie, a cena, której nikt nie zna, czeka na końcu kolejki.
-- Duża: lepsza kolacja i bilet. Bez limitu i przy zwykłej kwocie wszystko jest po staremu. Plan nigdy nie dobija do kwoty.
-- Te same reguły co w pokazie (src/view/api/demo/rules/planner.ts), liczby są w `planner` (purse, sells, browse, tickets, dinner,
-- weights.thrift i weights.treat). Pilnuje tego tests/backend/plan-zgodnosc.test.mjs.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────────────────── ile to kosztuje naprawdę ── */

-- `dear`: jak drogo tu jest, od 0 do 1; nieznana cena liczy się jak najtańsza. `bill`: ile odłożyć, gdy ceny nie znamy (tego nie
-- pokazujemy). `needs`: ile trzeba mieć, żeby tam iść; bez grosza nie wysyłamy nikogo do kawiarni, której cen nie znamy.
alter type private.plan_place add attribute dear double precision, add attribute bill integer, add attribute needs integer, add attribute dines boolean;

-- `thrift` i `treat`: jak mocno kwota pcha w stronę taniego albo lepszego, oba 0 bez limitu. `much`: drożej niż tyle to większość
-- pieniędzy z dnia przy jednym stole. `dinner`: do tej chwili najlepszy stolik czeka.
alter type private.plan_num add attribute thrift double precision, add attribute treat double precision, add attribute much double precision, add attribute dinner timestamptz;

/** Muzeum i kino nie mają poziomu cen, ale ich cennik zaczyna się od zwykłego biletu. */
create function private.plan_ticket(v text) returns integer
language sql stable security definer set search_path = '' as $$
  select i.price_grosze from public.menu_sections s join public.menu_items i on i.section_id = s.id
   where s.venue_id = v and i.available and i.price_grosze is not null order by s.pos, s.id, i.pos, i.id limit 1;
$$;

/** Od kiedy jest kolacja tego dnia; null = dzień się przed nią kończy. */
create function private.plan_dinner(d date, b timestamptz, k private.plan_num) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select x.t from (select private.wall(d, private.cfg('planner', 'dinner', 'from') #>> '{}', k.tz) as t) x where x.t + make_interval(mins => k.stay) <= b;
$$;

select pg_temp.patch('private.plan_nums(jsonb)', '  k private.plan_num;
begin
',
  '  k private.plan_num;
  purse jsonb := c -> ''purse'' -> private.currency_in(q ->> ''town'');
  day double precision := coalesce((q ->> ''budgetGrosze'')::double precision / coalesce((q ->> ''days'')::integer, 1), (purse ->> 1)::double precision);
begin
  k.thrift := (w ->> ''thrift'')::double precision * least(1, greatest(0, ((purse ->> 1)::double precision - day) / ((purse ->> 1)::double precision - (purse ->> 0)::double precision)));
  k.treat := (w ->> ''treat'')::double precision * least(1, greatest(0, (day - (purse ->> 1)::double precision) / ((purse ->> 2)::double precision - (purse ->> 1)::double precision)));
  k.much := greatest((c #>> array[''spendIn'', private.currency_in(q ->> ''town''), ''1''])::double precision, day / 2);
');

select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '  meals text[] := array(select jsonb_array_elements_text(c #> ''{meals,kinds}''));',
  '  meals text[] := array(select jsonb_array_elements_text(c #> ''{meals,kinds}''));
  dines text[] := array(select jsonb_array_elements_text(c #> ''{dinner,kinds}''));
  sells text[] := array(select jsonb_array_elements_text(c -> ''sells''));
  browse text[] := array(select jsonb_array_elements_text(c -> ''browse''));
  tickets text[] := array(select jsonb_array_elements_text(c -> ''tickets''));
  num private.plan_num := private.plan_nums(q);
  spend jsonb := c -> ''spendIn'' -> ground.currency;
  least_known integer := (spend ->> ''1'')::integer;
  most_known double precision := (spend ->> ''3'')::double precision;');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '(c -> ''spendIn'' -> private.currency_in(v.town) ->> v.price_level::text)::integer',
  'case when v.price_level is not null then (c -> ''spendIn'' -> private.currency_in(v.town) ->> v.price_level::text)::integer when v.kind = ''culture'' then private.plan_ticket(v.id) end');
-- to samo muzeum bywa i lokalem, i atrakcją: w planie stoi raz
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 's.kind, s.kind, s.id, s.name, s.note',
  's.kind, s.kind, coalesce(n.id, s.id), s.name, s.note');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', '      from public.spots s
',
  '      from public.spots s
      left join (select v.name, min(v.id collate "C") collate "default" as id from public.venues v
                  where v.status = ''verified'' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null
                    and private.dist(mid_lat, mid_lng, v.lat, v.lng) <= ground.reach group by v.name) n on n.name = s.name ->> ''pl''
');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'private.plan_luck(mod(floor((q ->> ''seed'')::numeric), 4294967296)::bigint, r.key) end,',
  'private.plan_luck(mod(floor((q ->> ''seed'')::numeric), 4294967296)::bigint, r.key)
             - num.thrift * case when r.cost is null or r.cost > num.much then 1 else m.dear end
             + case when r.sort = any (meals) or r.cost = 0 then 0 else num.treat * greatest(m.dear, case when r.sort = any (tickets) then 0.75 else 0 end) end end,');
select pg_temp.patch('private.plan_places(uuid, jsonb, timestamptz, timestamptz, text[], boolean)', 'r.sort = any (meals), g.hours
    from rows r',
  'r.sort = any (meals), g.hours, m.dear, coalesce(r.cost, case when r.sort = any (browse) then 0 else least_known end),
         coalesce(r.cost, (r.sort = any (sells))::integer), r.sort = any (dines)
    from rows r cross join lateral (select least(1, coalesce(r.cost, least_known) / most_known) as dear offset 0) m');

-- Duża kwota je na mieście, trzyma najlepszy stolik na wieczór i ma jedną kolację. Kawiarnia jest tak samo dobra jak zawsze.
select pg_temp.patch('private.plan_score(private.plan_place, timestamptz, integer, integer, boolean, text[], timestamptz, private.plan_num)', '       - k.w_again *',
  '       + k.treat * case when not s.dines then 0
           else case when arrive - ate < k.fast or ate >= k.dinner + make_interval(mins => k.stay) then 0 else 0.5 end
             + s.dear * case when arrive < k.dinner then -1 when arrive - ate < k.fast or ate >= k.dinner + make_interval(mins => k.stay) then 0 else 1 end end
       - k.w_again *');

select pg_temp.patch('private.plan_pick(private.plan_place[], private.plan_num, timestamptz, timestamptz, double precision, double precision, timestamptz, timestamptz, text[], text[], timestamptz, integer, integer, text[])', 'coalesce(s.cost, 0) <= money',
  's.needs <= money');
select pg_temp.patch('private.plan_between(uuid, jsonb, jsonb, integer, integer, boolean)', '  select x.a, x.b into a, b from private.plan_days(q) x where x.n = on_day;',
  '  select x.a, x.b, private.plan_dinner(x.d, x.b, k) into a, b, k.dinner from private.plan_days(q) x where x.n = on_day;');
select pg_temp.patch('private.plan_between(uuid, jsonb, jsonb, integer, integer, boolean)', 'money := money - coalesce((f.place).cost, 0);',
  'money := money - (f.place).bill;');
select pg_temp.patch('private.plan_swaps(uuid, jsonb, jsonb, integer)', 'coalesce((x.place).cost, 0) <= x.budget',
  '(x.place).needs <= x.budget');
select pg_temp.patch('private.plan_options(uuid, jsonb, jsonb, integer, integer, text[], text[])', 'coalesce((f.place).cost, 0) <= f.budget',
  '(f.place).needs <= f.budget');

/**
 * Dzień po dniu od najwcześniejszej godziny, zawsze najlepsze z tego, co jeszcze pasuje. Miejsce stoi w planie raz: gdy zabraknie,
 * dzień jest krótszy albo pusty i mówi dlaczego. `kept` z `only_day`: ten jeden dzień od nowa, reszta zostaje.
 * Pieniądze mają starczyć do ostatniego dnia, a czego inne dni nie potrzebowały, w drugiej rundzie dostaje dzień, któremu zabrakło.
 */
create or replace function private.plan_generate(me uuid, q jsonb, kept jsonb default '[]', only_day integer default null) returns jsonb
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
  if only_day is null then
    select * into span from private.plan_day(q);
    select count(*) into todo from private.plan_days(q);
  else
    select x.a, x.b into span from private.plan_days(q) x where x.n = only_day;
    todo := 1;
    -- skoro gość prosi o ten dzień jeszcze raz, to, co w nim stało, idzie na koniec
    was := array(select (x ->> 'type') || ':' || (x ->> 'id') from jsonb_array_elements(kept) x where coalesce((x ->> 'day')::integer, 0) = only_day);
    select coalesce(array_agg(private.plan_stop(f.place, f.day, f.arrive, f.leave, f.metres, f.minutes, f.ride, f.chosen, q, f.warning) order by f.idx), '{}'),
           coalesce(array_agg((f.place).grp), '{}'), coalesce(sum((f.place).bill), 0)
      into others, groups, spent
      from private.plan_follow(me, q, (select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(kept) with ordinality u(x, i) where coalesce((x ->> 'day')::integer, 0) <> only_day)) f;
  end if;
  places := array(select x from private.plan_places(me, q, span.a, span.b) x where x.suits and (x.type = 'event' or x.always or x.spans is not null));

  for pass in 1 .. case when only_day is null and k.trips and budget is not null then 2 else 1 end loop
    for day in select * from private.plan_days(q) x where only_day is null or x.n = only_day order by x.n loop
      -- plan na dziś zaczyna się teraz, nie dziś rano
      from_now := to_timestamp(ceil(extract(epoch from greatest(day.a, now())) / 300)::double precision * 300);
      target := private.plan_target(k, from_now, day.b);
      k.dinner := private.plan_dinner(day.d, day.b, k);
      money := case when budget is not null then greatest(0, floor((budget - spent)::numeric / case when pass = 1 then todo else 1 end)) end;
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
        shorts := shorts - day.n::text;
        free := was_short ->> 'free';
        at_lat := was_short ->> 'lat';
        at_lng := was_short ->> 'lng';
        sorts := array(select jsonb_array_elements_text(was_short -> 'sorts'));
        ate := was_short ->> 'ate';
        rides := was_short ->> 'rides';
      end if;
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
            if shorts ->> day.n::text = 'budget' then
              paused := paused || jsonb_build_object(day.n, jsonb_build_object('free', free, 'lat', at_lat, 'lng', at_lng, 'sorts', to_jsonb(sorts), 'ate', ate, 'rides', rides));
            end if;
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
        money := case when money is not null then greatest(0, money - (got.place).bill) end;
        spent := spent + (got.place).bill;
      end loop;
      groups := groups || here;
      todo := todo - 1;
    end loop;
  end loop;
  return private.plan_draft(q, array(select s from unnest(others || stops) with ordinality u(s, i) order by coalesce((s #>> '{place,day}')::integer, 0), i), shorts);
end $$;

revoke all on function private.plan_ticket(text), private.plan_dinner(date, timestamptz, private.plan_num) from public, anon, authenticated;
drop function pg_temp.patch(regprocedure, text, text);
