-- Więcej pieniędzy nigdy nie daje tańszego planu: na jeden dzień układamy go dla każdej kwoty z pokrętła aż do tej, o którą gość
-- pyta, i zostaje najdroższy (przy równych ten dla największej kwoty). Gdy jest otwarte coś do jedzenia i starcza na to pieniędzy,
-- jeden przystanek tym jest. Te same reguły co w pokazie (src/view/api/demo/rules/planner.ts), kwoty są w `planner.rungs`.
-- Pilnuje tego tests/backend/plan-zgodnosc.test.mjs.

-- Dotychczasowe układanie dla jednej kwoty zostaje pod nazwą plan_lay. `eat_at`: ten przystanek ma być czymś do jedzenia, jeśli coś tam pasuje.
-- `known`: miejsca już policzone, bo ich lista trwa dłużej niż całe układanie.
do $$
declare
  body text := pg_get_functiondef('private.plan_generate(uuid, jsonb, jsonb, integer)'::regprocedure);
  swaps text[] := array[
    'FUNCTION private.plan_generate(me uuid, q jsonb, kept jsonb DEFAULT ''[]''::jsonb, only_day integer DEFAULT NULL::integer)',
    'FUNCTION private.plan_lay(me uuid, q jsonb, kept jsonb DEFAULT ''[]''::jsonb, only_day integer DEFAULT NULL::integer, eat_at integer DEFAULT NULL::integer, known private.plan_place[] DEFAULT NULL::private.plan_place[])',
    '        select * into got from private.plan_pick(pool, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, money, rides, was);
',
    '        got := null;
        if cardinality(sorts) = eat_at then
          select * into got from private.plan_pick(array(select x from unnest(pool) x where x.food), k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, money, rides, was);
        end if;
        if got is null then
          select * into got from private.plan_pick(pool, k, day.a, day.b, at_lat, at_lng, free, early, here, sorts, ate, money, rides, was);
        end if;
',
    '  places := array(select x from private.plan_places(me, q, span.a, span.b) x where',
    '  places := case when known is null then array(select x from private.plan_places(me, q, span.a, span.b) x where',
    'or x.spans is not null));
',
    'or x.spans is not null)) else known end;
'];
begin
  for i in 1 .. array_length(swaps, 1) by 2 loop
    if length(body) - length(replace(body, swaps[i], '')) <> length(swaps[i]) then
      raise exception 'W plan_generate nie ma dokładnie jednego: %', swaps[i];
    end if;
    body := replace(body, swaps[i], swaps[i + 1]);
  end loop;
  execute body;
end $$;

create function private.plan_eats(draft jsonb, meals text[]) returns boolean
language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(draft -> 'stops') s where s #>> '{place,kind}' = any (meals));
$$;

create or replace function private.plan_generate(me uuid, q jsonb, kept jsonb default '[]', only_day integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' set jit = off as $$
declare
  k private.plan_num;
  most integer := (q ->> 'budgetGrosze')::integer;
  c jsonb := private.cfg('planner');
  span record;
  base private.plan_place[];
  places private.plan_place[];
  place private.plan_place;
  meals text[] := array(select jsonb_array_elements_text(c #> '{meals,kinds}'));
  tickets text[] := array(select jsonb_array_elements_text(c -> 'tickets'));
  sum jsonb;
  asked jsonb;
  draft jsonb;
  other jsonb;
  best jsonb;
begin
  if only_day is null then
    k := private.plan_nums(q);
  end if;
  if only_day is not null or k.trips then
    return private.plan_lay(me, q, kept, only_day);
  end if;
  -- bez kwoty urok miejsca nie ma w sobie pieniędzy: dokładamy je niżej dla każdej kwoty osobno, tak jak robi to plan_places
  select * into span from private.plan_day(q);
  base := array(select x from private.plan_places(me, q || '{"budgetGrosze":null}', span.a, span.b) x where x.suits and (x.type = 'event' or x.always or x.spans is not null));
  for sum in
    select x from jsonb_array_elements(c -> 'rungs' -> private.currency_in(q ->> 'town')) with ordinality u(x, i) where most is null or x::integer <= most
    union all select 'null'::jsonb where most is null
  loop
    asked := q || jsonb_build_object('budgetGrosze', sum);
    k := private.plan_nums(asked);
    places := '{}';
    foreach place in array base loop
      place.charm := place.charm - k.thrift * case when place.cost is null or place.cost > k.much then 1 else place.dear end
        + case when place.food or place.cost = 0 then 0 else k.treat * greatest(place.dear, case when place.sort = any (tickets) then 0.75 else 0 end) end;
      places := places || place;
    end loop;
    draft := private.plan_lay(me, asked, '[]', null, null, places);
    for at in reverse jsonb_array_length(draft -> 'stops') - 1 .. 0 loop
      exit when private.plan_eats(draft, meals);
      other := private.plan_lay(me, asked, '[]', null, at, places);
      if private.plan_eats(other, meals) then
        draft := other;
      end if;
    end loop;
    if best is null or (draft ->> 'costGrosze')::integer >= (best ->> 'costGrosze')::integer then
      best := draft;
    end if;
  end loop;
  return best || jsonb_build_object('request', q);
end $$;

revoke all on function private.plan_lay(uuid, jsonb, jsonb, integer, integer, private.plan_place[]), private.plan_eats(jsonb, text[]) from public, anon, authenticated;
