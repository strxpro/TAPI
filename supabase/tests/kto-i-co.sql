-- „Kto i co”: dwa pytania na koncie, liczniki użycia bez osoby i panel, który pokazuje tylko grupy od 5 osób. Na świeżej bazie:
--
--   npm run test:db -- kto-i-co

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
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  reset role;
  perform set_config('tapi.bad', '', true);
  return jsonb_build_object('raised', case when sqlstate = 'P0001' then sqlerrm else sqlstate end, 'details', case when sqlstate = 'P0001' then coalesce(nullif(d, ''), '{}')::jsonb else to_jsonb(sqlerrm) end);
end $$;
create function pg_temp.ok(what text, yes boolean, got jsonb default null) returns void language plpgsql as $$
begin
  if yes is not true then raise exception 'NIE: % -> %', what, got; end if;
end $$;

insert into auth.users (id, email) select ('c0000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'gosc' || n || '@test.pl' from generate_series(1, 12) n;
update public.profiles set terms_version = private.cfg_text('terms', 'guest'), name = split_part(email, '@', 1) where id::text like 'c0000000-%';
insert into public.app_admins (user_id) values ('c0000000-0000-4000-8000-000000000012');
\set jeden '''c0000000-0000-4000-8000-000000000001''::uuid'
\set szef '''c0000000-0000-4000-8000-000000000012''::uuid'

/* ───────────────────────────────────────────────────────── dwa nowe pytania ── */

select pg_temp.ok('zapis', r ->> 'goesWith' = 'friends' and r #>> '{home,id}' = 'pl-skoczow' and r #>> '{home,name,pl}' = 'Skoczów', r) from pg_temp.call(:jeden, 'profile.update', '{"goesWith":"friends","home":"pl-skoczow"}') r;
select pg_temp.ok('w paczce z danymi', r #>> '{data,profile,goesWith}' = 'friends' and r #>> '{data,profile,home,id}' = 'pl-skoczow', r -> 'data' -> 'profile') from pg_temp.call(:jeden, 'account.export') r;
select pg_temp.ok('złe wartości: ' || p, r ->> 'raised' = 'invalid', r)
  from unnest(array['{"goesWith":"dog"}', '{"goesWith":3}', '{"home":"pl-nigdzie"}', '{"home":4}']) p, lateral pg_temp.call(:jeden, 'profile.update', p::jsonb) r;
select pg_temp.ok('pominięte zostaje', r ->> 'goesWith' = 'friends' and r #>> '{home,id}' = 'pl-skoczow', r) from pg_temp.call(:jeden, 'profile.update', '{"heardFrom":"sticker"}') r;
select pg_temp.ok('null kasuje', r -> 'goesWith' = 'null' and r -> 'home' = 'null', r) from pg_temp.call(:jeden, 'profile.update', '{"goesWith":null,"home":null}') r;
select pg_temp.ok('nikt nie czyta wprost: ' || r || '.' || c, not has_column_privilege(r, 'public.profiles', c, 'select') and not has_column_privilege(r, 'public.profiles', c, 'update'))
  from unnest(array['anon', 'authenticated']) r, unnest(array['goes_with', 'home']) c;

/* ─────────────────────────────────────────────────────── liczniki bez osoby ── */

select pg_temp.ok('kolumny mówią wszystko, co wiemy', (select array_agg(attname::text order by attnum) from pg_attribute where attrelid = 'public.usage_daily'::regclass and attnum > 0) = '{date,town,at,act,n}');
select pg_temp.ok('tabela zamknięta dla ' || r, not has_table_privilege(r, 'public.usage_daily', 'select, insert, update, delete')) from unnest(array['anon', 'authenticated']) r;
insert into public.venues (id, slug, name, cat, cat_label, kind, lat, lng, address, status, public_since)
  values ('v-usage', 'v-usage', 'Próba', (enum_range(null::public.venue_cat))[1], '', 'cafe', 49.8009, 18.7894, 'ul. Próbna 1', 'verified', now());
select pg_temp.ok('bez konta', r = '{"ok":true}', r) from pg_temp.call(null, 'usage.add', '{"town":"pl-skoczow","lines":[{"at":"map","act":"open","n":3},{"at":"map","act":"open","n":2},{"at":"hi","act":"open","n":7}]}') r;
select pg_temp.ok('z kontem to samo', r = '{"ok":true}', r) from pg_temp.call(:jeden, 'usage.add', '{"town":"pl-skoczow","lines":[{"at":"map","act":"open","n":1}]}') r;
select pg_temp.ok('wieś bez lokali i nic to to samo', pg_temp.call(null, 'usage.add', '{"town":"pl-gorki-wielkie","lines":[{"at":"map","act":"left","n":4}]}') = '{"ok":true}' and pg_temp.call(null, 'usage.add', '{"lines":[{"at":"map","act":"left","n":4}]}') = '{"ok":true}');
select pg_temp.ok('wiersze', (select jsonb_agg(jsonb_build_array(u.town, u.at, u.act, u.n) order by u.town, u.at, u.act) from public.usage_daily u)
  = '[["","map","left",8],["pl-skoczow","hi","open",7],["pl-skoczow","map","open",6]]', (select jsonb_agg(to_jsonb(u)) from public.usage_daily u));
select pg_temp.ok('odmowa: ' || p, r ->> 'raised' = 'invalid', r)
  from unnest(array['{}', '{"lines":[]}', '{"lines":"x"}', '{"lines":[7]}', '{"lines":[{"at":"map","act":"open"}]}', '{"lines":[{"at":"v-zorzyk","act":"open","n":1}]}', '{"lines":[{"at":"map","act":"spy","n":1}]}',
    '{"lines":[{"at":"map","act":"open","n":0}]}', '{"lines":[{"at":"map","act":"open","n":201}]}', '{"lines":[{"at":"map","act":"open","n":1.5}]}', '{"town":"nope","lines":[{"at":"map","act":"open","n":1}]}',
    (select jsonb_build_object('lines', jsonb_agg('{"at":"map","act":"open","n":1}'::jsonb))::text from generate_series(1, 61))]) p, lateral pg_temp.call(null, 'usage.add', p::jsonb) r;
select pg_temp.ok('po adresie nie zostaje ślad', not exists (select 1 from public.rate_counters where bucket = 'usage' and subject <> 'all'));

insert into public.usage_daily values (private.work_day(now(), 'Europe/Warsaw') - 30, 'pl-skoczow', 'map', 'open', 1000), (current_date - 401, 'pl-skoczow', 'map', 'open', 1000);
select pg_temp.ok('ostatnie 30 dni, małe liczby milczą', r -> 'use' = '{"screens":[{"screen":"map","opened":6,"done":0,"left":8}],"steps":[{"step":"hi","opened":7}]}', r -> 'use') from pg_temp.call(:szef, 'admin.crowd.get') r;
select private.tick_sweep();
select pg_temp.ok('stare wiersze znikają', (select count(*) from public.usage_daily where n = 1000) = 1);

/* ─────────────────────────────────────────────────────────── grupy od pięciu ── */

update public.profiles set heard_from = case when substr(id::text, 35)::integer <= 6 then 'friend' when substr(id::text, 35)::integer <= 10 then 'tiktok' end, goes_with = 'alone', birth_year = extract(year from now())::integer - 20,
  interests = case when substr(id::text, 35)::integer <= 5 then '{pizza,coffee}'::text[] else '{pizza}' end, home = case when substr(id::text, 35)::integer <= 5 then 'pl-skoczow' when substr(id::text, 35)::integer <= 7 then 'pl-cieszyn' end
 where id::text like 'c0000000-%';
select pg_temp.ok('cztery osoby to „za mało osób”', r -> 'heardFrom' = '{"people":6,"groups":[{"key":"friend","people":6},{"key":"tiktok","people":null}]}', r -> 'heardFrom') from pg_temp.call(:szef, 'admin.crowd.get') r;
select pg_temp.ok('reszta grup', r -> 'ages' = '{"people":12,"groups":[{"key":"18-24","people":12}]}' and r -> 'goesWith' = '{"people":12,"groups":[{"key":"alone","people":12}]}'
  and r -> 'likes' = '{"people":12,"groups":[{"key":"pizza","people":12},{"key":"coffee","people":5}]}', r) from pg_temp.call(:szef, 'admin.crowd.get') r;
select pg_temp.ok('miejscowość z dwiema osobami nie ma nazwy', r -> 'homes' ->> 'few' = '1' and r #>> '{homes,people}' = '5' and r #>> '{homes,groups,0,town,id}' = 'pl-skoczow' and r::text not like '%Cieszyn%', r -> 'homes') from pg_temp.call(:szef, 'admin.crowd.get') r;
select pg_temp.ok('tylko dla admina', r ->> 'raised' in ('not_allowed', 'not_signed_in', '42501'), r) from (values (:jeden), (null::uuid)) w (who), lateral pg_temp.call(w.who, 'admin.crowd.get') r;

rollback;
