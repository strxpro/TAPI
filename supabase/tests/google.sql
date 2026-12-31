-- Karta Google: psql -v ON_ERROR_STOP=1 -q -d <baza z migracjami> -f supabase/tests/google.sql
-- Próby ataku: podrzucony numer miejsca, cudzy lokal, zalewanie pytaniami, pytanie wprost z telefonu.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
begin;
create function pg_temp.call(role text, m text, p jsonb, address text default '203.0.113.1') returns jsonb language plpgsql as $$
declare r jsonb; d text;
begin
  perform set_config('request.jwt.claims', json_build_object('role', role)::text, true);
  perform set_config('request.headers', json_build_object('x-guest-address', address, 'cf-connecting-ip', '10.0.0.1')::text, true);
  perform set_config('role', role, true);
  execute format('select public.%s($1)', m) into r using p;
  perform set_config('role', 'none', true);
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  return jsonb_build_object('error', case when sqlstate = 'P0001' then sqlerrm else sqlstate end, 'details', case when d like '{%' then d::jsonb end);
end $$;
create function pg_temp.ok(what text, yes boolean, got jsonb default null) returns void language plpgsql as $$
begin
  if yes is distinct from true then raise exception 'NIE: % -> %', what, left(coalesce(got::text, ''), 1500); end if;
end $$;
create function pg_temp.begin_(v text, address text default '203.0.113.1') returns jsonb language sql as $$ select pg_temp.call('service_role', 'edge_google_begin', jsonb_build_object('venueId', v), address) $$;
create function pg_temp.found_(v text, place jsonb) returns jsonb language sql as $$ select pg_temp.call('service_role', 'edge_google_found', jsonb_build_object('venueId', v, 'placeId', place)) $$;
create function pg_temp.used() returns bigint language sql as $$ select coalesce(sum(n), 0) from public.rate_counters where bucket like 'google%' $$;

insert into public.venues (id, name, cat, cat_label, address, lat, lng, status, town, listing) values
  ('zamkowa', 'Zamkowa', 'gastro', 'x', 'ul. Zamkowa 5', 49.802, 18.7893, 'verified', 'pl-skoczow', '{"checkedOn":"2026-12-30","sources":[{"name":"x","url":"https://example.com"}]}'),
  ('sasiad', 'Sąsiad', 'gastro', 'x', 'ul. Zamkowa 7', 49.803, 18.7893, 'verified', 'pl-skoczow', null),
  ('szkic', 'Szkic', 'gastro', 'x', 'ul. Zamkowa 9', 49.804, 18.7893, 'draft', 'pl-skoczow', '{"checkedOn":"2026-12-30","sources":[{"name":"x","url":"https://example.com"}]}');

select pg_temp.ok('na początku wyłączone', r ->> 'error' = 'not_allowed' and r #>> '{details,reason}' = 'off', r) from pg_temp.begin_('zamkowa') r;
select pg_temp.ok('odmowa nic nie liczy', pg_temp.used() = 0);
update public.feature_flags set is_on = true where key = 'google';

select pg_temp.ok('telefon nie woła tego wprost: ' || role || ' ' || f, r ->> 'error' = '42501', r) from unnest(array['anon', 'authenticated']) role, unnest(array['edge_google_begin', 'edge_google_found']) f,
  pg_temp.call(role, f, '{"venueId":"zamkowa","placeId":"ChIJ_neighbour_0001"}') r;
select pg_temp.ok('ani nie czyta tabeli', not has_table_privilege(role, 'public.google_places', 'select, insert, update, delete')) from unnest(array['anon', 'authenticated']) role;

select pg_temp.ok('nowy lokal: poszukaj blisko pinezki', r -> 'placeId' = 'null' and r #>> '{ask,name}' = 'Zamkowa' and r #>> '{ask,town}' = 'Skoczów' and (r #>> '{ask,nearM}')::int = 200, r) from pg_temp.begin_('zamkowa') r;
select pg_temp.ok('policzone dla łącza i dla wszystkich', pg_temp.used() = 2);
select pg_temp.ok('zmyślony lokal, szkic i lokal bez wizytówki Google: tak samo nic', r ->> 'error' = 'not_found', r) from unnest(array['nie-ma', 'szkic', 'sasiad', '''; drop table public.taps; --']) v, pg_temp.begin_(v) r;
select pg_temp.ok('i nic nie policzone', pg_temp.used() = 2);
select pg_temp.ok('śmieć zamiast numeru: ' || x::text, r ->> 'error' = 'invalid', r) from jsonb_array_elements('["", "krótki", "../../../etc/passwd", "ChIJ <script>alert(1)</script>", {"a":1}, 7]') x, pg_temp.found_('zamkowa', x) r;
select pg_temp.ok('numer do lokalu, którego nie ma', r ->> 'error' = 'not_found', r) from pg_temp.found_('nie-ma', '"ChIJ_zamkowa_00001"') r;

select pg_temp.ok('zapisany', r ->> 'ok' = 'true', r) from pg_temp.found_('zamkowa', '"ChIJ_zamkowa_00001"') r;
select pg_temp.ok('drugi raz nie pytamy Google', r ->> 'placeId' = 'ChIJ_zamkowa_00001' and r -> 'ask' = 'null', r) from pg_temp.begin_('zamkowa') r;
select pg_temp.ok('zapisany jest numer i nic z treści Google', (select array_agg(attname::text order by attnum) from pg_attribute where attrelid = 'public.google_places'::regclass and attnum > 0 and not attisdropped) = array['venue_id', 'place_id', 'asked_for', 'asked_at']);

-- Właściciel zmienia nazwę, adres albo pinezkę: stare oceny nie mogą przejść na nowe miejsce.
update public.venues set address = 'ul. Bielska 1' where id = 'zamkowa';
select pg_temp.ok('po zmianie adresu szukamy od nowa', r -> 'placeId' = 'null' and r #>> '{ask,address}' = 'ul. Bielska 1', r) from pg_temp.begin_('zamkowa') r;
select pg_temp.found_('zamkowa', '"ChIJ_zamkowa_00002"') \gset
update public.google_places set asked_at = now() - interval '331 days';
select pg_temp.ok('stary numer sprawdzamy raz na rok', r -> 'ask' <> 'null', r) from pg_temp.begin_('zamkowa') r;
select pg_temp.found_('zamkowa', 'null') \gset
select pg_temp.ok('Google nie zna: nie pytamy przez miesiąc', r = '{"ask": null, "placeId": null}', r) from pg_temp.begin_('zamkowa') r;
update public.google_places set asked_at = now() - interval '31 days';
select pg_temp.ok('potem pytamy znowu', r -> 'ask' <> 'null', r) from pg_temp.begin_('zamkowa') r;

-- Zalewanie: jedno łącze dostaje 20 na dobę, wszyscy razem 320, a jedna sieć IPv6 to jedno łącze.
delete from public.rate_counters;
select pg_temp.ok('dwadzieścia z jednego łącza', count(*) filter (where not r ? 'error') = 20 and count(*) filter (where r ->> 'error' = 'limit') = 10, to_jsonb(count(*))) from generate_series(1, 30) i, pg_temp.begin_('zamkowa', '198.51.100.7' || left(i::text, 0)) r;
select pg_temp.ok('podstawiony adres w IPv6 nic nie daje', count(*) filter (where not r ? 'error') = 20, to_jsonb(count(*))) from generate_series(1, 30) i, pg_temp.begin_('zamkowa', '2001:db8:1:1::' || to_hex(i)) r;
select pg_temp.ok('tysiąc łączy: razem najwyżej 320', count(*) filter (where not r ? 'error') = 280, to_jsonb(count(*) filter (where not r ? 'error'))) from generate_series(1, 1000) i, pg_temp.begin_('zamkowa', '192.0.' || i / 250 || '.' || i % 250) r;
select pg_temp.ok('wszyscy: limit mówi, kiedy znowu', r ->> 'error' = 'limit' and (r #>> '{details,max}')::int = 320 and r #>> '{details,retryAt}' is not null, r) from pg_temp.begin_('zamkowa', '192.0.99.99') r;
select pg_temp.ok('miesiąc mieści się w darmowych 10 000', private.cfg_int('google', 'perDay') * 31 < 10000);

delete from public.venues where id = 'zamkowa';
select pg_temp.ok('numer znika z lokalem', not exists (select 1 from public.google_places));
rollback;
