-- Plan na kilka dni: kto może, co wolno wysłać, co widzi ktoś z linkiem i co zostaje po starym zapisie. Na świeżej bazie:
--
--   psql -X -q -v ON_ERROR_STOP=1 -d <baza> -f supabase/tests/plan.sql
--
-- Czy planer układa to samo co pokaz, sprawdza tests/backend/plan-zgodnosc.test.mjs. Wszystko w jednej transakcji, na końcu znika.

\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create schema if not exists storage;
create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);

/** Wywołanie metody. Odmowa wraca jako {"raised": kod, "details": …}. */
create function pg_temp.call(who uuid, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare
  f text := private.rpc_name(m);
  r jsonb;
  d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  execute case when who is null then 'set local role anon' else 'set local role authenticated' end;
  execute format('select public.%I($1)', f) into r using p;
  reset role;
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  reset role;
  if sqlstate <> 'P0001' then
    return jsonb_build_object('raised', sqlstate, 'details', sqlerrm);
  end if;
  return jsonb_build_object('raised', sqlerrm, 'details', coalesce(nullif(d, ''), '{}')::jsonb);
end $$;

create function pg_temp.is(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then
    raise exception E'% \n  jest:  %\n  ma być: %', what, got, want;
  end if;
end $$;
create function pg_temp.refused(what text, r jsonb, code text, details jsonb default null) returns void language plpgsql as $$
begin
  if r ->> 'raised' is distinct from code or (details is not null and not r -> 'details' @> details) then
    raise exception E'% \n  jest:  %\n  ma być: % %', what, r, code, details;
  end if;
end $$;
create function pg_temp.keys(r jsonb) returns text language sql as $$ select string_agg(k, ' ' order by k) from jsonb_object_keys(r) k $$;

/* ─────────────────────────────────────────────────────────────── dane ── */

create temp table t (k text primary key, v jsonb);
create function pg_temp.put(k text, v jsonb) returns jsonb language sql as $$
  insert into t values (k, v) on conflict (k) do update set v = excluded.v returning v $$;
create function pg_temp.get(k text) returns jsonb language sql as $$ select v from t where t.k = $1 $$;
grant all on t to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'ola@example.test', '{"full_name":"Ola Nowak"}'),
  ('a0000000-0000-4000-8000-000000000002', 'jan@example.test', '{"full_name":"Jan Kowal"}');
update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id = 'a0000000-0000-4000-8000-000000000001';
\set ola '''a0000000-0000-4000-8000-000000000001''::uuid'
\set jan '''a0000000-0000-4000-8000-000000000002''::uuid'

create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Europe/Warsaw')::date $$;
create function pg_temp.wish(more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('date', pg_temp.today() + 4, 'days', 3, 'from', '10:00', 'to', '20:00', 'moods', '["culture"]'::jsonb, 'pace', 'normal', 'budgetGrosze', 30000, 'start', null, 'seed', 5) || more $$;
create function pg_temp.at(day integer, variadic ids text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('type', 'spot', 'id', 'spot-' || i) || case when day > 0 then jsonb_build_object('day', day) else '{}' end order by n) from unnest(ids) with ordinality u(i, n) $$;
create function pg_temp.ask(more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('request', pg_temp.wish(), 'stops', pg_temp.at(0, 'rynek', 'wawel') || pg_temp.at(1, 'planty') || pg_temp.at(2, 'kosciuszko')) || more $$;

/* ─────────────────────────────────────────────── kto może i co wolno ── */

select pg_temp.refused('bez konta: ' || m, pg_temp.call(null, m, '{}'), '42501') from unnest(array['plans.rename', 'plans.today']) m;
select pg_temp.refused('przed regulaminem: ' || m, pg_temp.call(:jan, m, '{}'), 'not_allowed', '{"reason":"terms"}') from unnest(array['plans.rename', 'plans.today']) m;

select pg_temp.is('dzień od nowa bez konta', (r ->> 'raised') is null and (select bool_and(coalesce((s #>> '{place,day}')::integer, 0) = 1) from jsonb_array_elements(r -> 'stops') s where not pg_temp.ask() -> 'stops' @> jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('type', s #> '{place,type}', 'id', s #> '{place,id}')))), true)
  from pg_temp.call(null, 'plans.refill', pg_temp.ask('{"day":1}')) r;
select pg_temp.is('do dodania, bez tego, co już jest', jsonb_array_length(r) > 5 and not exists (select 1 from jsonb_array_elements(r) x where x #>> '{place,id}' in ('spot-rynek', 'spot-wawel', 'spot-planty', 'spot-kosciuszko')), true)
  from pg_temp.call(null, 'plans.options', pg_temp.ask('{"day":1}')) r;
select pg_temp.is('szukanie bez polskich znaków', r #>> '{0,place,id}', 'spot-krakus') from pg_temp.call(null, 'plans.options', pg_temp.ask('{"day":1,"q":"KOPIEC krakusa"}')) r;

select pg_temp.refused(m || ': nie ma takiego dnia', pg_temp.call(null, m, pg_temp.ask('{"day":3}')), 'invalid', '{"fields":{"day":"too_big"}}') from unnest(array['plans.refill', 'plans.options']) m;
select pg_temp.refused('dni nie po kolei', pg_temp.call(null, 'plans.fit', pg_temp.ask() || jsonb_build_object('stops', pg_temp.at(1, 'planty') || pg_temp.at(0, 'rynek'))), 'invalid', '{"fields":{"stops":"format"}}');
select pg_temp.refused('przystanek poza wyjazdem', pg_temp.call(null, 'plans.fit', pg_temp.ask() || jsonb_build_object('stops', pg_temp.at(3, 'planty'))), 'invalid');
select pg_temp.refused('dziewięć jednego dnia', pg_temp.call(null, 'plans.fit', pg_temp.ask() || jsonb_build_object('stops', pg_temp.at(0, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'))), 'invalid', '{"fields":{"stops":"too_big"}}');
select pg_temp.refused('za długie słowo', pg_temp.call(null, 'plans.options', pg_temp.ask(jsonb_build_object('day', 0, 'q', repeat('a', 500)))), 'invalid', '{"fields":{"q":"too_long"}}');

/* ──────────────────────────────────────────── zapis, nazwa, na dziś ── */

select pg_temp.is('nic na dziś', pg_temp.call(:ola, 'plans.today'), null::jsonb);
select pg_temp.put('p', pg_temp.call(:ola, 'plans.save', pg_temp.ask(jsonb_build_object('name', 'Kraków', 'request', pg_temp.wish('{"who":"kids","people":4,"interests":["art"],"start":{"lat":50.06,"lng":19.94}}')))));
select pg_temp.is('zapisane', (pg_temp.get('p') ->> 'days') || pg_temp.keys(pg_temp.get('p') #> '{draft,request}'), '3budgetGrosze date days from interests moods pace people seed start to who');
select pg_temp.is('skąd rusza, nie zapisujemy', pg_temp.get('p') #> '{draft,request,start}', 'null');
create function pg_temp.id(more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('planId', pg_temp.get('p') ->> 'id') || more $$;

select pg_temp.is('nowa nazwa', pg_temp.call(:ola, 'plans.rename', pg_temp.id('{"name":"  Kraków z dziećmi "}')) ->> 'name', 'Kraków z dziećmi');
select pg_temp.is('i nic poza nią', pg_temp.call(:ola, 'plans.get', pg_temp.id()), pg_temp.get('p') || '{"name":"Kraków z dziećmi"}');
select pg_temp.refused('bez nazwy', pg_temp.call(:ola, 'plans.rename', pg_temp.id('{"name":" "}')), 'invalid', '{"fields":{"name":"required"}}');
select pg_temp.refused('za długa', pg_temp.call(:ola, 'plans.rename', pg_temp.id(jsonb_build_object('name', repeat('x', 500)))), 'invalid', '{"fields":{"name":"too_long"}}');
update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id = :jan;
select pg_temp.refused('cudzego nie nazwę', pg_temp.call(:jan, 'plans.rename', pg_temp.id('{"name":"mój"}')), 'not_found');
select pg_temp.refused('nieistniejącego też nie', pg_temp.call(:ola, 'plans.rename', '{"planId":"nie","name":"x"}'), 'not_found');

-- z linku: miejsca i godziny tak, kto jechał, co lubi i za ile nie
select pg_temp.put('l', pg_temp.call(:ola, 'plans.share', pg_temp.id('{"on":true}')));
select pg_temp.is('ktoś z linkiem', pg_temp.keys(r #> '{draft,request}') || (r #> '{draft,request,budgetGrosze}')::text || (r ->> 'mine') || jsonb_array_length(r #> '{draft,stops}'), 'budgetGrosze date days from moods pace seed start tonullfalse4')
  from unnest(array[null, :jan]) who cross join lateral pg_temp.call(who, 'plans.get', jsonb_build_object('shareCode', pg_temp.get('l') ->> 'shareCode')) r;

-- plan na dziś: trwający wyjazd tak, jutrzejszy, skończony i cudzy nie
select pg_temp.is('zaczyna się za cztery dni', pg_temp.call(:ola, 'plans.today'), null::jsonb);
update public.plans set request = request || jsonb_build_object('date', pg_temp.today() - 1), date = pg_temp.today() - 1 where id = (pg_temp.get('p') ->> 'id')::uuid;
select pg_temp.is('trwa od wczoraj', (r ->> 'name') || (r #>> '{draft,days,1,date}') || (r ->> 'mine'), 'Kraków z dziećmi' || pg_temp.today() || 'true') from pg_temp.call(:ola, 'plans.today') r;
select pg_temp.is('cudzy nie mój', pg_temp.call(:jan, 'plans.today'), null::jsonb);
update public.plans set request = request || jsonb_build_object('date', pg_temp.today() - 9), date = pg_temp.today() - 9 where id = (pg_temp.get('p') ->> 'id')::uuid;
select pg_temp.is('skończony', pg_temp.call(:ola, 'plans.today'), null::jsonb);

-- plan zapisany, zanim były dni: bez `days`, bez `day`
insert into public.plans (id, user_id, name, date, request, stops) values ('d4000000-0000-4000-8000-000000000099', :ola, 'Stary', pg_temp.today() + 2,
  pg_temp.wish(jsonb_build_object('date', pg_temp.today() + 2)) - 'days', pg_temp.at(0, 'rynek', 'planty'));
select pg_temp.is('stary plan', format('%s %s %s', jsonb_array_length(r #> '{draft,stops}'), jsonb_array_length(r #> '{draft,days}'), r ? 'days'), '2 1 f') from pg_temp.call(:ola, 'plans.get', '{"planId":"d4000000-0000-4000-8000-000000000099"}') r;

/* ─────────────────────────────────────────────── prywatność i koniec ── */

select pg_temp.is('w danych do pobrania jest całe pytanie', (select x #>> '{request,who}' || (x #>> '{request,people}') from jsonb_array_elements(pg_temp.call(:ola, 'account.export') #> '{data,plans}') x where x ->> 'id' = pg_temp.get('p') ->> 'id'), 'kids4');
update public.feature_flags set is_on = false where key = 'planner';
select pg_temp.refused('wyłączone: ' || m, pg_temp.call(:ola, m, pg_temp.ask('{"day":0}')), 'not_allowed', '{"reason":"off"}') from unnest(array['plans.refill', 'plans.options']) m;
delete from auth.users where id = :ola;
select pg_temp.is('znika z kontem', (select count(*) from public.plans where user_id = 'a0000000-0000-4000-8000-000000000001' or name in ('Stary', 'Kraków z dziećmi')), 0::bigint);

rollback;
