-- Nazwisko i „skąd o nas wiesz”: widzi je tylko ta osoba, panel dostaje samą liczbę. Na świeżej bazie z wszystkimi migracjami:
--
--   npm run test:db -- rejestracja

\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create function pg_temp.call(who uuid, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare
  f text := private.rpc_name(m);
  r jsonb;
  d text;
begin
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', who))::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  execute case when who is null then 'set local role anon' else 'set local role authenticated' end;
  execute format('select public.%I($1)', f) into r using p;
  reset role;
  return case when jsonb_typeof(r -> 'error') = 'object' then jsonb_build_object('raised', r #>> '{error,code}', 'details', r #> '{error,details}') else r end;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  reset role;
  return jsonb_build_object('raised', case when sqlstate = 'P0001' then sqlerrm else sqlstate end, 'details', case when sqlstate = 'P0001' then coalesce(nullif(d, ''), '{}')::jsonb else to_jsonb(sqlerrm) end);
end $$;
create function pg_temp.ok(what text, yes boolean, got jsonb default null) returns void language plpgsql as $$
begin
  if yes is not true then raise exception 'NIE: % -> %', what, got; end if;
end $$;

insert into auth.users (id, email) values
  ('b0000000-0000-4000-8000-000000000001', 'nowa@test.pl'), ('b0000000-0000-4000-8000-000000000002', 'znajomy@test.pl'),
  ('b0000000-0000-4000-8000-000000000003', 'obca@test.pl'), ('b0000000-0000-4000-8000-000000000004', 'szef@test.pl');
update public.profiles set terms_version = private.cfg_text('terms', 'guest'), name = split_part(email, '@', 1) where id::text like 'b0000000-%' and email <> 'nowa@test.pl';
insert into public.app_admins (user_id) values ('b0000000-0000-4000-8000-000000000004');
\set nowa '''b0000000-0000-4000-8000-000000000001''::uuid'
\set zna '''b0000000-0000-4000-8000-000000000002''::uuid'
\set obca '''b0000000-0000-4000-8000-000000000003''::uuid'
\set szef '''b0000000-0000-4000-8000-000000000004''::uuid'

/* ───────────────────────────────────────────────────────────── przed zgodami ── */

select pg_temp.ok('wolny nick widać przed zgodami', pg_temp.call(:nowa, 'profile.checkHandle', '{"handle":"nowa.osoba"}') = '{"state":"free"}', pg_temp.call(:nowa, 'profile.checkHandle', '{"handle":"nowa.osoba"}'));
select pg_temp.ok('bez konta nie', pg_temp.call(null, 'profile.checkHandle', '{"handle":"nowa.osoba"}') ? 'raised');
select pg_temp.ok('ale zapisać nic się nie da', r ->> 'raised' = 'not_allowed' and r #>> '{details,reason}' = 'terms', r) from pg_temp.call(:nowa, 'profile.update', '{"surname":"Nowak"}') r;
select pg_temp.ok('nic nie zostało', (select surname is null and heard_from is null and handle is null from public.profiles where id = :nowa));

/* ─────────────────────────────────────────────────────────────── moje i tylko moje ── */

select pg_temp.ok('zgody', not r ? 'raised', r) from pg_temp.call(:nowa, 'profile.acceptTerms',
  jsonb_build_object('version', private.cfg_text('terms', 'guest'), 'name', 'Nowa', 'birthYear', 1990, 'offersConsent', false, 'locale', 'pl')) r;
select pg_temp.ok('zapis', r ->> 'surname' = 'Tajemnicza Zając' and r ->> 'heardFrom' = 'tiktok', r)
  from pg_temp.call(:nowa, 'profile.update', '{"surname":"  Tajemnicza   Zając ","heardFrom":"tiktok","handle":"nowa.osoba","interests":["pizza","sights"]}') r;
select pg_temp.ok('w paczce z danymi', r #>> '{data,profile,surname}' = 'Tajemnicza Zając' and r #>> '{data,profile,heardFrom}' = 'tiktok', r -> 'data' -> 'profile') from pg_temp.call(:nowa, 'account.export') r;
select pg_temp.ok('złe wartości: ' || p, r ->> 'raised' = 'invalid', r)
  from unnest(array['{"heardFrom":"radio"}', '{"heardFrom":7}', '{"surname":7}', jsonb_build_object('surname', repeat('x', 41))::text]) p, lateral pg_temp.call(:nowa, 'profile.update', p::jsonb) r;

select pg_temp.ok('tabeli profili nikt nie czyta wprost: ' || r || '.' || c, not has_column_privilege(r, 'public.profiles', c, 'select') and not has_column_privilege(r, 'public.profiles', c, 'update'))
  from unnest(array['anon', 'authenticated']) r, unnest(array['surname', 'heard_from']) c;

select private.befriend(:nowa, :zna);
insert into public.friend_asks (user_id, to_id) select :nowa, :obca on conflict do nothing;
/** Wszystko, w czym stoi cudza osoba: znajomy, obca, admin. Nazwiska nie ma nigdzie. */
select pg_temp.ok('nazwisko i „skąd” nie wychodzą: ' || w.kto || ' ' || w.m, not r ? 'raised' and r::text not like '%Tajemnicza%' and (w.m = 'admin.business.get' or r::text not like '%tiktok%'), r)
  from (values ('znajomy', :zna, 'friends.list', '{}'), ('znajomy', :zna, 'friends.ranking', '{"period":"month"}'), ('znajomy', :zna, 'friends.page', jsonb_build_object('personId', :nowa)::text),
    ('znajomy', :zna, 'friends.find', '{"handle":"nowa.osoba"}'), ('obca', :obca, 'friends.find', '{"handle":"nowa.osoba"}'), ('obca', :obca, 'friends.asks', '{}'),
    ('admin', :szef, 'admin.people.list', '{}'), ('admin', :szef, 'admin.people.get', jsonb_build_object('personId', :nowa)::text), ('admin', :szef, 'admin.business.get', '{}')) w (kto, who, m, p),
  lateral pg_temp.call(w.who, w.m, w.p::jsonb) r;

/* ───────────────────────────────────────────────────────────────── panel ── */

select pg_temp.ok('panel dostaje samą liczbę', r -> 'heardFrom' = '[{"from":"tiktok","people":1}]', r -> 'heardFrom') from pg_temp.call(:szef, 'admin.business.get') r;
select pg_temp.call(:zna, 'profile.update', '{"heardFrom":"friend"}'), pg_temp.call(:obca, 'profile.update', '{"heardFrom":"friend"}');
select pg_temp.ok('najczęstsze na górze', r -> 'heardFrom' = '[{"from":"friend","people":2},{"from":"tiktok","people":1}]', r -> 'heardFrom') from pg_temp.call(:szef, 'admin.business.get') r;
select pg_temp.ok('i tylko dla admina', r ->> 'raised' = 'not_allowed', r) from pg_temp.call(:zna, 'admin.business.get') r;

/* ─────────────────────────────────────────────────────────────── zmiana i usunięcie ── */

select pg_temp.ok('pominięte pole zostaje', r ->> 'surname' = 'Tajemnicza Zając', r) from pg_temp.call(:nowa, 'profile.update', '{"heardFrom":"other"}') r;
select pg_temp.ok('null i puste kasują', r -> 'surname' = 'null' and r -> 'heardFrom' = 'null', r) from pg_temp.call(:nowa, 'profile.update', '{"surname":" ","heardFrom":null}') r;
select pg_temp.call(:nowa, 'profile.update', '{"surname":"Tajemnicza","heardFrom":"venue"}');
select pg_temp.ok('konto usunięte', r ->> 'status' = 'deleted', r) from pg_temp.call(:nowa, 'account.delete', '{"confirm":true}') r;
select pg_temp.ok('po koncie nie zostaje nic', not exists (select 1 from public.profiles where surname is not null or heard_from = 'venue'));

rollback;
