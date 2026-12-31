-- Test miejscowości: psql -v ON_ERROR_STOP=1 -q -d <baza z migracjami> -f supabase/tests/miejscowosci.sql
-- Te same kroki w pokazie i w bazie sprawdza tests/backend/miasto-zgodnosc.test.mjs. Tutaj to, czego telefon nigdy nie wyśle.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
begin;

create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);
create function pg_temp.call(who uuid, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare r jsonb; d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  perform set_config('request.jwt.claims', case when who is null then '{}' else json_build_object('sub', who)::text end, true);
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, true);
  execute format('select public.api_%s($1)', lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'))) into r using p;
  perform set_config('role', 'none', true);
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  if sqlstate = 'P0001' and d like '{%' then
    return jsonb_build_object('error', sqlerrm, 'details', d::jsonb);
  end if;
  return jsonb_build_object('error', sqlstate, 'details', sqlerrm);
end $$;
create function pg_temp.ok(what text, yes boolean, got jsonb default null) returns void language plpgsql as $$
begin
  if yes is distinct from true then raise exception 'NIE: % -> %', what, left(coalesce(got::text, ''), 1500); end if;
end $$;
create function pg_temp.l(t text) returns jsonb language sql as $$ select jsonb_build_object('pl', t, 'en', t, 'it', t) $$;

\set ola  '''b0000000-0000-4000-8000-000000000001'''
\set ela  '''b0000000-0000-4000-8000-000000000002'''
insert into auth.users (id, email) values (:ola, 'ola@test.pl'), (:ela, 'ela@test.pl');
insert into public.profiles (id, email) select u.id, u.email from auth.users u on conflict do nothing;
update public.profiles set name = 'Ola', terms_version = private.cfg_text('terms', 'guest') where id in (:ola, :ela);

/* ─────────────────────────────────────────────────────────── z pinezki ── */

insert into public.venues (id, slug, name, cat, cat_label, kind, lat, lng, address, status, public_since)
select id, id, id, (enum_range(null::public.venue_cat))[1], '', 'cafe', lat, lng, 'ul. Testowa 1', 'verified', now()
  from (values ('t-skoczow', 49.8009, 18.7894), ('t-bolonia', 44.4938, 11.3426), ('t-sardynia', 41.2413, 9.1890), ('t-wieden', 48.2, 16.37), ('t-bez', null, null)) x(id, lat, lng);
select pg_temp.ok('miejscowość i strefa z pinezki', jsonb_object_agg(x.id, x.town || ' ' || x.timezone) = '{"t-skoczow":"pl-skoczow Europe/Warsaw","t-bolonia":"it-bologna Europe/Rome",
  "t-sardynia":"it-santa-teresa-gallura Europe/Rome","t-wieden":"pl-krakow Europe/Warsaw","t-bez":"pl-krakow Europe/Warsaw"}', jsonb_object_agg(x.id, x.town || ' ' || x.timezone)) from public.venues x where x.id like 't-%';
update public.venues x set lat = 44.4938, lng = 11.3426 where x.id = 't-bez';
select pg_temp.ok('przestawiona pinezka', x.town = 'it-bologna' and x.timezone = 'Europe/Rome') from public.venues x where x.id = 't-bez';
-- wydarzenia pokazuje dopiero plan płatny
insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at) values ('t-skoczow', 'pro', 'paid', now() - interval '1 day', now() + interval '30 days');
insert into public.events (id, venue_id, starts_at, title_pl, title_en, title_it, title, kind, spot) values
  ('e0000000-0000-4000-8000-00000000000a', null, now() + interval '2 days', '', '', '', pg_temp.l('Targ'), 'market', '{"name":"Piazza","address":"Piazza 1","lat":44.4938,"lng":11.3426}'),
  ('e0000000-0000-4000-8000-00000000000b', 't-skoczow', now() + interval '2 days', '', '', '', pg_temp.l('Koncert'), 'music', null);
select pg_temp.ok('wydarzenie lokalu nie ma własnej miejscowości', array_agg(e.town order by e.id) = array['it-bologna', null]) from public.events e where e.id::text like 'e0000000%';

select pg_temp.ok('lista z miejscowości', jsonb_path_query_array(r, '$.items[*].id') @> '["t-bolonia","t-bez"]' and r ->> 'total' = '2', r) from pg_temp.call(null, 'venues.list', '{"town":"it-bologna"}') r;
select pg_temp.ok('wydarzenia z miejscowości', jsonb_path_query_array(r, '$.items[*].title.pl') = '["Koncert"]' and r #>> '{items,0,currency}' = 'PLN', r) from pg_temp.call(null, 'events.list', '{"town":"pl-skoczow"}') r;
select pg_temp.ok('najbliższe, gdy nic tu nie ma', r ->> 'venues' = '0' and jsonb_array_length(r -> 'nearest') = 5 and (r #>> '{nearest,1,fromM}')::int < (r #>> '{nearest,2,fromM}')::int, r)
  from pg_temp.call(null, 'towns.get', '{"town":"it-verona"}') r;
select pg_temp.ok('śmieci zamiast miejscowości', pg_temp.call(null, 'venues.pins', jsonb_build_object('town', x)) #>> '{details,fields,town}' = 'unknown', x)
  from jsonb_array_elements('["", "x", 1, true, [], {}, "IT-BOLOGNA", "it-bologna "]') x;

/* ─────────────────────────────────────────────────────────────── logo ── */

insert into public.venue_members (venue_id, user_id, role) values ('t-bolonia', :ola, 'owner'), ('t-bolonia', :ela, 'staff');
insert into storage.objects (bucket_id, name, owner_id) values ('public', 'logo/aaaaaaaaaaaaaaaaaaaa.png', :ola), ('public', 'logo/bbbbbbbbbbbbbbbbbbbb.png', :ela), ('public', 'venue/cccccccccccccccccccc.jpg', :ola);
create function pg_temp.set_logo(who uuid, ref text, w integer default 512, h integer default 512) returns jsonb language sql as $$
  select pg_temp.call(who, 'biz.logo.set', jsonb_build_object('venueId', 't-bolonia', 'logo', jsonb_build_object('ref', ref, 'width', w, 'height', h, 'color', '#112233', 'focal', '{"x":0.5,"y":0.5}'::jsonb))) $$;
select pg_temp.ok('nie kwadrat', r #>> '{details,fields,logo.ref}' = 'format', r) from pg_temp.set_logo(:ola, 'public/logo/aaaaaaaaaaaaaaaaaaaa.png', 512, 400) r;
select pg_temp.ok('za duże', r #>> '{details,fields,logo.ref}' = 'format', r) from pg_temp.set_logo(:ola, 'public/logo/aaaaaaaaaaaaaaaaaaaa.png', 900, 900) r;
select pg_temp.ok('cudzy plik', r #>> '{details,fields,logo.ref}' = 'unknown', r) from pg_temp.set_logo(:ola, 'public/logo/bbbbbbbbbbbbbbbbbbbb.png') r;
select pg_temp.ok('zdjęcie to nie logo', r #>> '{details,fields,logo.ref}' = 'unknown', r) from pg_temp.set_logo(:ola, 'public/venue/cccccccccccccccccccc.jpg') r;
select pg_temp.ok('obsługa nie zmienia', r ->> 'error' = 'not_allowed', r) from pg_temp.set_logo(:ela, 'public/logo/bbbbbbbbbbbbbbbbbbbb.png') r;
select pg_temp.ok('bez konta', r ->> 'error' = '42501', r) from pg_temp.set_logo(null, 'public/logo/aaaaaaaaaaaaaaaaaaaa.png') r;
select pg_temp.ok('wgrane', r #>> '{logo,ref}' = 'public/logo/aaaaaaaaaaaaaaaaaaaa.png', r) from pg_temp.set_logo(:ola, 'public/logo/aaaaaaaaaaaaaaaaaaaa.png') r;
select pg_temp.ok('widać na karcie i na mapie', pg_temp.call(null, 'venues.get', '{"venueId":"t-bolonia"}') #>> '{logo,ref}' = r ->> 0 and r ->> 0 is not null, r)
  from (select jsonb_path_query_array(pg_temp.call(null, 'venues.pins', '{"town":"it-bologna"}'), '$[*] ? (@.id == "t-bolonia").logo.ref') r) z;
select pg_temp.ok('sprzątanie zostawia używany plik', exists (select 1 from private.media_refs m where m.ref = 'public/logo/aaaaaaaaaaaaaaaaaaaa.png'));
select pg_temp.ok('zdjęte', r -> 'logo' = 'null', r) from pg_temp.call(:ola, 'biz.logo.set', '{"venueId":"t-bolonia","logo":null}') r;

/* ──────────────────────────────────────────────────────── zamki ── */

select pg_temp.ok('lista miejscowości i funkcje pomocnicze są tylko dla serwera',
  not has_table_privilege('anon', 'public.towns', 'insert') and not has_table_privilege('authenticated', 'public.towns', 'update')
  and not exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in ('town_at', 'a_town', 'tell_towns', 'plan_ground', 'wish_is_for') and has_function_privilege('authenticated', p.oid, 'execute')));
rollback;
