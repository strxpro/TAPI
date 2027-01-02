-- Awatar z przepisu, „o mnie”, data urodzenia i twarz gościa przy rezerwacji. Na świeżej bazie z wszystkimi migracjami:
--
--   npm run test:db -- awatar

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
  ('b1000000-0000-4000-8000-000000000001', 'ja@test.pl'), ('b1000000-0000-4000-8000-000000000002', 'znajomy@test.pl'),
  ('b1000000-0000-4000-8000-000000000003', 'obca@test.pl');
update public.profiles set terms_version = private.cfg_text('terms', 'guest'), name = split_part(email, '@', 1), handle = split_part(email, '@', 1), birth_year = 1990 where id::text like 'b1000000-%';
\set ja '''b1000000-0000-4000-8000-000000000001''::uuid'
\set zna '''b1000000-0000-4000-8000-000000000002''::uuid'
\set obca '''b1000000-0000-4000-8000-000000000003''::uuid'
\set twarz '''face:20220100003000900'''
\set druga '''face:a1b2c3d4e5f6g7h8i'''
select private.befriend(:ja, :zna);

/* ───────────────────────────────────────────────────────────────── awatar ── */

select pg_temp.ok('narysowany jest od razu na wierzchu', r ->> 'look' = :twarz and r ->> 'avatar' = :twarz, r)
  from pg_temp.call(:ja, 'profile.update', jsonb_build_object('look', :twarz)) r;
select pg_temp.ok('widzi go znajomy', r #>> '{person,avatar}' = :twarz, r) from pg_temp.call(:zna, 'friends.page', jsonb_build_object('personId', :ja)) r;
select pg_temp.ok('zły wzór: ' || p, r ->> 'raised' = 'invalid' and r #>> '{details,fields,look}' = 'format', r)
  from unnest(array['{"look":"face:12"}', '{"look":"FACE:20220100003000900"}', '{"look":"face:2022010000300090<"}', '{"look":"public/x.webp"}', '{"look":7}', '{"look":""}',
    jsonb_build_object('look', 'face:' || repeat('1', 41))::text]) p, lateral pg_temp.call(:ja, 'profile.update', p::jsonb) r;
select pg_temp.ok('przepis nie wejdzie drogą dla zdjęć', r ->> 'raised' = 'invalid' and r #>> '{details,fields,avatar}' = 'unknown', r)
  from pg_temp.call(:ja, 'profile.update', jsonb_build_object('avatar', :druga)) r;
select pg_temp.ok('ani wprost do kolumny', (select count(*) from pg_constraint where conrelid = 'public.profiles'::regclass and pg_get_constraintdef(oid) like '%face:[0-9a-z]%') = 1);
select pg_temp.ok('litera: awatar schodzi, rysunek zostaje na później', r -> 'avatar' = 'null' and r ->> 'look' = :twarz, r) from pg_temp.call(:ja, 'profile.update', '{"avatar":null}') r;
update public.profiles set avatar = 'public/avatar/zdjecie.webp' where id = :ja;
select pg_temp.ok('wyrzucony rysunek nie zabiera zdjęcia', r ->> 'avatar' = 'public/avatar/zdjecie.webp' and r -> 'look' = 'null', r) from pg_temp.call(:ja, 'profile.update', '{"look":null}') r;
select pg_temp.call(:ja, 'profile.update', jsonb_build_object('look', :twarz));
select pg_temp.ok('wyrzucony rysunek, który był na wierzchu, oddaje literę', r -> 'avatar' = 'null' and r -> 'look' = 'null', r) from pg_temp.call(:ja, 'profile.update', '{"look":null}') r;
select pg_temp.call(:ja, 'profile.update', jsonb_build_object('look', :twarz));

/* ─────────────────────────────────────────────────────────────── o mnie ── */

select pg_temp.ok('o mnie', r ->> 'about' = 'Zawsze przy oknie.', r) from pg_temp.call(:ja, 'profile.update', '{"about":"  Zawsze przy oknie. "}') r;
select pg_temp.ok('za długie', r #>> '{details,fields,about}' = 'too_long', r) from pg_temp.call(:ja, 'profile.update', jsonb_build_object('about', repeat('x', 161))) r;
select pg_temp.ok('czyta znajomy', r ->> 'about' = 'Zawsze przy oknie.', r) from pg_temp.call(:zna, 'friends.page', jsonb_build_object('personId', :ja)) r;
select pg_temp.ok('obca osoba nie: ' || w.m, r::text not like '%przy oknie%', r)
  from (values ('friends.page', jsonb_build_object('personId', :ja)), ('friends.find', '{"handle":"ja"}'::jsonb)) w (m, p), lateral pg_temp.call(:obca, w.m, w.p) r;

/* ────────────────────────────────────────────────────────── data urodzenia ── */

select pg_temp.ok('dzień mówi też rok', r ->> 'birthday' = '1994-05-17' and r -> 'birthYear' = '1994', r) from pg_temp.call(:ja, 'profile.update', '{"birthday":"1994-05-17"}') r;
select pg_temp.ok('ten sam rok zostawia dzień', r ->> 'birthday' = '1994-05-17', r) from pg_temp.call(:ja, 'profile.update', '{"birthYear":1994}') r;
select pg_temp.ok('inny rok kasuje dzień', r -> 'birthday' = 'null' and r -> 'birthYear' = '1993', r) from pg_temp.call(:ja, 'profile.update', '{"birthYear":1993}') r;
select pg_temp.ok('zły dzień: ' || p, r ->> 'raised' = 'invalid' and r #>> '{details,fields,birthday}' = why, r)
  from (values ('{"birthday":"1994-02-30"}', 'format'), ('{"birthday":"17.05.1994"}', 'format'), ('{"birthday":"1899-12-31"}', 'format'), ('{"birthday":"2999-01-01"}', 'format'), ('{"birthday":7}', 'format'),
    (jsonb_build_object('birthday', (now() at time zone 'Europe/Warsaw')::date - 365 * 10)::text, 'too_big')) w (p, why), lateral pg_temp.call(:ja, 'profile.update', p::jsonb) r;
select pg_temp.call(:ja, 'profile.update', '{"birthday":"1994-05-17"}');
select pg_temp.ok('data urodzenia nie wychodzi: ' || w.m, not r ? 'raised' and r::text not like '%1994%', r)
  from (values ('friends.page', jsonb_build_object('personId', :ja)), ('friends.list', '{}'::jsonb), ('friends.ranking', '{"period":"month"}'::jsonb)) w (m, p), lateral pg_temp.call(:zna, w.m, w.p) r;
select pg_temp.ok('wszystko w paczce z danymi', r #>> '{data,profile,look}' = :twarz and r #>> '{data,profile,about}' = 'Zawsze przy oknie.' and r #>> '{data,profile,birthday}' = '1994-05-17', r #> '{data,profile}')
  from pg_temp.call(:ja, 'account.export') r;
select pg_temp.ok('tabeli profili nikt nie czyta wprost: ' || r || '.' || c, not has_column_privilege(r, 'public.profiles', c, 'select') and not has_column_privilege(r, 'public.profiles', c, 'update'))
  from unnest(array['anon', 'authenticated']) r, unnest(array['look', 'about', 'birthday']) c;
select pg_temp.ok('null kasuje', r -> 'about' = 'null' and r -> 'birthday' = 'null' and r -> 'birthYear' = '1994', r) from pg_temp.call(:ja, 'profile.update', '{"about":null,"birthday":null}') r;

rollback;
