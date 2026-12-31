-- Kto może dodać, zobaczyć, podmienić i skasować plik; skan karty, limit płatnych usług, zegar.
-- Reguły magazynu sprawdza sam Postgres: każde polecenie idzie z rolą i tokenem osoby, jak z Storage API.
--
--   npm run test:db -- magazyn
--
-- Wszystko dzieje się w jednej transakcji i na końcu znika.
\set ON_ERROR_STOP 1
\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create function pg_temp.is(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'NIE: % -> % zamiast %', what, got, want; end if;
end $$;

/** Jedno polecenie jako osoba (null = bez konta). Zwraca liczbę wierszy albo kod błędu. */
create function pg_temp.try(who uuid, q text) returns text language plpgsql as $$
declare n integer;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  execute case when who is null then 'set local role anon' else 'set local role authenticated' end;
  execute q;
  get diagnostics n = row_count;
  reset role;
  return n::text;
exception when others then
  reset role;
  return sqlstate;
end $$;
create function pg_temp.up(who uuid, file text) returns text language sql as $$
  select pg_temp.try(who, format('insert into storage.objects (bucket_id, name, owner, owner_id) values (%L, %L, %L, %L)', split_part(file, '/', 1), substr(file, strpos(file, '/') + 1), who, who)) $$;
create function pg_temp.sees(who uuid, file text) returns text language sql as $$
  select pg_temp.try(who, format('select 1 from storage.objects where bucket_id = %L and name = %L', split_part(file, '/', 1), substr(file, strpos(file, '/') + 1))) $$;
/** Wywołanie funkcji bazy. Odmowa wraca jako {"raised": kod, "details": …}. */
create function pg_temp.call(role_name text, who uuid, f text, p jsonb) returns jsonb language plpgsql as $$
declare r jsonb; d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  perform set_config('role', role_name, true);
  execute format('select public.%I($1)', f) into r using p;
  perform set_config('role', 'none', true);
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  return jsonb_build_object('raised', case sqlstate when 'P0001' then sqlerrm else sqlstate end, 'details', case when d like '{%' then d::jsonb end);
end $$;

insert into auth.users (email) values ('ola@t.pl'), ('jan@t.pl'), ('wlasciciel@t.pl'), ('obsluga@t.pl'), ('admin@t.pl'), ('zly@t.pl'), ('nowy@t.pl');
select id as ola from auth.users where email = 'ola@t.pl' \gset
select id as jan from auth.users where email = 'jan@t.pl' \gset
select id as own from auth.users where email = 'wlasciciel@t.pl' \gset
select id as staff from auth.users where email = 'obsluga@t.pl' \gset
select id as adm from auth.users where email = 'admin@t.pl' \gset
select id as bad from auth.users where email = 'zly@t.pl' \gset
select id as fresh from auth.users where email = 'nowy@t.pl' \gset
update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id <> :'fresh';
update public.profiles set blocked_at = now() where id = :'bad';
insert into public.app_admins (user_id) values (:'adm');
select private.new_venue('Magazynowa', 'cafe', 'Rynek 1', 50.06, 19.94, null, null, 'verified') as v \gset
select private.new_venue('Cudza', 'cafe', 'Rynek 2', 50.07, 19.95, null, null, 'verified') as v2 \gset
insert into public.venue_members (venue_id, user_id, role) values (:'v', :'own', 'owner'), (:'v', :'staff', 'staff');
update public.feature_flags set is_on = true where key in ('menu_scan', 'room_photos');

/* ─── kubły ─── */
select pg_temp.is('publiczny jest publiczny', (select public from storage.buckets where id = 'public'), true);
select pg_temp.is('prywatny jest prywatny', (select public from storage.buckets where id = 'private'), false);
select pg_temp.is('rozmiar jak w business.ts', (select jsonb_object_agg(id, file_size_limit) from storage.buckets),
  jsonb_build_object('public', private.cfg_int('limits', 'photoBytes'), 'private', greatest(private.cfg_int('limits', 'photoBytes'), private.cfg_int('talk', 'voiceBytes'), private.cfg_int('menu_scan', 'pdfBytes')), 'film', private.cfg_int('film', 'bytes')));
select pg_temp.is('film: publiczny i tylko mp4', (select public and allowed_mime_types = array['video/mp4'] from storage.buckets where id = 'film'), true);
select pg_temp.is('publiczny: tylko zdjęcia', (select allowed_mime_types from storage.buckets where id = 'public'), array['image/jpeg', 'image/png', 'image/webp']);
select pg_temp.is('prywatny: także głosówki', (select allowed_mime_types @> array['image/jpeg', 'image/png', 'image/webp', 'audio/mp4', 'audio/webm'] and not 'image/svg+xml' = any (allowed_mime_types)
  and not 'text/html' = any (allowed_mime_types) from storage.buckets where id = 'private'), true);

/* ─── dodawanie ─── */
\set u '00000000-0000-4000-8000-0000000000'
select pg_temp.is('avatar', pg_temp.up(:'ola', 'public/avatar/' || :'u' || '01.jpg'), '1');
select pg_temp.is('bez konta nic', pg_temp.up(null, 'public/avatar/' || :'u' || '02.jpg'), '42501');
select pg_temp.is('zablokowany nic', pg_temp.up(:'bad', 'public/avatar/' || :'u' || '02.jpg'), '42501');
select pg_temp.is('przed regulaminem nic', pg_temp.up(:'fresh', 'public/avatar/' || :'u' || '02.jpg'), '42501');
select pg_temp.is('token skasowanego konta nic', pg_temp.up(gen_random_uuid(), 'public/avatar/' || :'u' || '02.jpg'), '42501');
select pg_temp.is('zły kubeł: ' || x, pg_temp.up(:'own', x), '42501') from unnest(array[
  'private/avatar/' || :'u' || '03.jpg', 'public/document/' || :'u' || '03.jpg', 'public/menu_scan/' || :'u' || '03.jpg', 'public/room/' || :'u' || '03.jpg']) x;
select pg_temp.is('zła ścieżka: ' || x, pg_temp.up(:'adm', 'public/' || x), '42501') from unnest(array[
  'plik.jpg', 'avatar/krotki.jpg', 'avatar/' || :'u' || '03.svg', 'avatar/' || :'u' || '03.html', 'avatar/x/' || :'u' || '03.jpg', 'inne/' || :'u' || '03.jpg',
  '../avatar/' || :'u' || '03.jpg', 'avatar/' || :'u' || '03.jpg/x', '']) x;
insert into storage.buckets (id, name) values ('inny', 'inny');
select pg_temp.is('obcy kubeł', pg_temp.up(:'adm', 'inny/avatar/' || :'u' || '03.jpg'), '42501');
select pg_temp.is('gość nie wysyła za lokal: ' || x, pg_temp.up(:'ola', 'public/' || x || '/' || :'u' || '04.jpg'), '42501') from unnest(array['venue', 'menu', 'offer', 'story', 'event', 'spot']) x;
select pg_temp.is('zespół wysyła: ' || x, pg_temp.up(:'staff', 'public/' || x || '/' || :'u' || '05.jpg'), '1') from unnest(array['venue', 'menu', 'offer', 'story', 'event']) x;
select pg_temp.is('atrakcje tylko admin', pg_temp.up(:'own', 'public/spot/' || :'u' || '05.jpg') || pg_temp.up(:'adm', 'public/spot/' || :'u' || '05.jpg'), '425011');
select pg_temp.is('dokument', pg_temp.up(:'ola', 'private/document/' || :'u' || '06.jpg'), '1');
select pg_temp.is('karta do odczytu: właściciel tak, obsługa nie', pg_temp.up(:'own', 'private/menu_scan/' || :'u' || '07.jpg') || pg_temp.up(:'staff', 'private/menu_scan/' || :'u' || '08.jpg'), '142501');
select pg_temp.is('ten sam plik drugi raz', pg_temp.up(:'ola', 'public/avatar/' || :'u' || '01.jpg'), '23505');

/* ─── film w relacji ─── */
select pg_temp.is('film: gość nie', pg_temp.up(:'ola', 'film/story/' || :'u' || '40.mp4'), '42501');
select pg_temp.is('film: plan bez relacji nie', pg_temp.up(:'staff', 'film/story/' || :'u' || '40.mp4'), '42501');
insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at) values (:'v', 'pro', 'trial', now() - interval '1 day', now() + interval '10 days');
select pg_temp.is('film: zespół lokalu z relacjami tak', pg_temp.up(:'staff', 'film/story/' || :'u' || '40.mp4'), '1');
select pg_temp.is('film: zła ścieżka: ' || x, pg_temp.up(:'staff', x), '42501') from unnest(array[
  'film/story/' || :'u' || '41.jpg', 'film/venue/' || :'u' || '41.mp4', 'film/story/krotki.mp4', 'public/story/' || :'u' || '41.mp4', 'private/talk/' || :'u' || '41.mp4']) x;
update public.feature_flags set is_on = false where key = 'stories';
select pg_temp.is('film: relacje wyłączone', pg_temp.up(:'staff', 'film/story/' || :'u' || '41.mp4'), '42501');
update public.feature_flags set is_on = true where key = 'stories';
select pg_temp.up(:'staff', 'public/story/' || :'u' || '42.jpg');
select jsonb_build_object('ref', 'public/story/' || :'u' || '42.jpg', 'width', 720, 'height', 1280, 'color', '#aabbcc', 'focal', '{"x":0.5,"y":0.5}'::jsonb) as snap,
  jsonb_build_object('ref', 'film/story/' || :'u' || '40.mp4', 'seconds', 7.4, 'width', 720, 'height', 1280, 'sound', true) as film \gset
create function pg_temp.story(who uuid, venue text, photo jsonb, film jsonb) returns jsonb language sql as $$
  select pg_temp.call('authenticated', who, 'api_biz_stories_publish', jsonb_build_object('venueId', venue, 'story', jsonb_build_object('photo', photo, 'video', film, 'text', '{"pl":"Kto dziś gra?","en":"","it":""}'::jsonb, 'action', null, 'hours', 6), 'onceKey', gen_random_uuid())) $$;
select pg_temp.is('film bez pierwszej klatki', pg_temp.story(:'staff', :'v', null, :'film') #>> '{details,fields,photo}', 'required');
select pg_temp.is('film za długi', pg_temp.story(:'staff', :'v', :'snap', :'film'::jsonb || '{"seconds":16}') #>> '{details,fields,video}', 'too_long');
select pg_temp.is('film cudzy', pg_temp.story(:'own', :'v', null, :'film') ->> 'raised', 'invalid');
select pg_temp.is('film, którego nikt nie wysłał', pg_temp.story(:'staff', :'v', :'snap', :'film'::jsonb || jsonb_build_object('ref', 'film/story/' || :'u' || '49.mp4')) #>> '{details,fields,video.ref}', 'unknown');
select pg_temp.is('film: byle co', pg_temp.story(:'staff', :'v', :'snap', :'film'::jsonb || '{"width":"duże"}') #>> '{details,fields,video}', 'format');
select pg_temp.story(:'staff', :'v', :'snap', :'film') as said \gset
select pg_temp.is('relacja z filmem', :'said'::jsonb -> 'video', :'film'::jsonb);
select pg_temp.is('gość dostaje film', pg_temp.call('anon', null, 'api_stories_list', jsonb_build_object('venueId', :'v')) #>> '{0,stories,0,video,ref}', 'film/story/' || :'u' || '40.mp4');
select pg_temp.is('ten sam film drugi raz', pg_temp.story(:'staff', :'v', null, :'film') ->> 'raised', 'invalid');
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'film';
select pg_temp.is('film żywej relacji zostaje', pg_temp.call('service_role', null, 'edge_files_take', '{}') #> '{files}' @> jsonb_build_array(jsonb_build_object('bucket', 'film')), false);
update public.stories set published_at = now() - interval '9 hours', expires_at = now() - interval '3 hours' where id = (:'said'::jsonb ->> 'id')::uuid;
select pg_temp.is('po relacji film idzie do sprzątania', pg_temp.call('service_role', null, 'edge_files_take', '{}') #> '{files}' @> jsonb_build_array(jsonb_build_object('bucket', 'film', 'path', 'story/' || :'u' || '40.mp4')), true);
select pg_temp.is('lokal widzi po relacji samo zdjęcie', pg_temp.call('authenticated', :'staff', 'api_biz_stories_list', jsonb_build_object('venueId', :'v')) #> '{0,video}' is null, true);
insert into storage.objects (bucket_id, name, owner, owner_id) select 'film', 'story/' || :'u' || (50 + n) || '.mp4', :'staff', :'staff' from generate_series(1, private.cfg_int('film', 'perDay')) n;
select pg_temp.is('film: ponad dzienny limit', pg_temp.up(:'staff', 'film/story/' || :'u' || '43.mp4'), '42501');
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'film';
select set_config('storage.allow_delete_query', 'false', true);
delete from public.stories where venue_id = :'v';
delete from public.plan_periods where venue_id = :'v';

/* ─── pokój ─── */
select pg_temp.is('bez pokoju nie ma zdjęcia z pokoju', pg_temp.up(:'ola', 'private/room/' || :'u' || '10.jpg'), '42501');
insert into public.rooms (name, code, starts_at, reveal_at) values ('Wieczór', 'MAGAZYN2', now() - interval '1 hour', now() + interval '10 hours') returning id as room \gset
insert into public.room_members (room_id, user_id, owner) values (:'room', :'ola', true), (:'room', :'own', false);
select pg_temp.is('w pokoju można', pg_temp.up(:'ola', 'private/room/' || :'u' || '10.jpg'), '1');
insert into public.room_photos (room_id, user_id, photo) values (:'room', :'ola', jsonb_build_object('id', gen_random_uuid(), 'ref', 'private/room/' || :'u' || '10.jpg', 'width', 10, 'height', 10, 'color', '#000000', 'focal', '{"x":0.5,"y":0.5}'::jsonb));
\set shot 'private/room/' :u '10.jpg'
select pg_temp.is('przed odsłonięciem nie widzi: ' || x, pg_temp.sees(x::uuid, :'shot'), '0') from unnest(array[:'ola', :'own', :'jan', :'adm']) x;
update public.rooms set reveal_at = now() - interval '1 minute' where id = :'room';
select pg_temp.is('po odsłonięciu widzi pokój', pg_temp.sees(:'ola', :'shot') || pg_temp.sees(:'own', :'shot'), '11');
select pg_temp.is('po odsłonięciu nie widzi: obcy, admin', pg_temp.sees(:'jan', :'shot') || pg_temp.sees(:'adm', :'shot'), '00');
select pg_temp.is('bez konta nie widzi', pg_temp.sees(null, :'shot'), '0');
insert into public.friend_blocks (user_id, blocked_id) values (:'own', :'ola');
select pg_temp.is('zablokowana znajomość nie widzi', pg_temp.sees(:'own', :'shot'), '0');
update public.profiles set blocked_at = now() where id = :'ola';
select pg_temp.is('zablokowane konto nie widzi nawet swojego', pg_temp.sees(:'ola', :'shot'), '0');
update public.profiles set blocked_at = null where id = :'ola';

/* ─── reszta prywatnych, lista, zmiana, kasowanie ─── */
\set doc 'private/document/' :u '06.jpg'
\set card 'private/menu_scan/' :u '07.jpg'
select pg_temp.is('dokument: osoba i admin', pg_temp.sees(:'ola', :'doc') || pg_temp.sees(:'adm', :'doc') || pg_temp.sees(:'own', :'doc'), '110');
select pg_temp.is('karta: tylko wysyłający', pg_temp.sees(:'own', :'card') || pg_temp.sees(:'staff', :'card') || pg_temp.sees(:'adm', :'card'), '100');
select pg_temp.is('lista publicznych jest pusta, także własnych', pg_temp.try(:'ola', 'select 1 from storage.objects where bucket_id = ''public'''), '0');
select pg_temp.is('lista prywatnych to tylko moje', pg_temp.try(:'jan', 'select 1 from storage.objects'), '0');
select pg_temp.is('kubłów nie widać', pg_temp.try(:'ola', 'select 1 from storage.buckets'), '0');
select pg_temp.is('nie podmienię swojego', pg_temp.try(:'ola', 'update storage.objects set metadata = ''{}'''), '0');
select pg_temp.is('nie przejmę cudzego', pg_temp.try(:'jan', 'update storage.objects set owner_id = ''' || :'jan' || ''''), '0');
select pg_temp.is('upsert odpada', pg_temp.try(:'ola', format('insert into storage.objects (bucket_id, name, owner_id) values (''public'', %L, %L) on conflict (bucket_id, name) do update set metadata = ''{}''', 'avatar/' || :'u' || '01.jpg', :'ola')), '42501');
select set_config('storage.allow_delete_query', 'true', true);
select pg_temp.is('nie skasuję', pg_temp.try(:'ola', 'delete from storage.objects'), '0');
select pg_temp.is('funkcji reguł nie zawoła się wprost', pg_temp.try(:'ola', 'select private.may_open_file(''room/x'', null)'), '42501');

/* ─── zalew ─── */
insert into storage.objects (bucket_id, name, owner_id) select 'public', 'avatar/' || gen_random_uuid() || '.jpg', :'jan' from generate_series(1, 59);
select pg_temp.is('gość: sześćdziesiąty plik wchodzi', pg_temp.up(:'jan', 'public/avatar/' || :'u' || '20.jpg'), '1');
select pg_temp.is('gość: sześćdziesiąty pierwszy nie', pg_temp.up(:'jan', 'public/avatar/' || :'u' || '21.jpg'), '42501');
insert into storage.objects (bucket_id, name, owner_id) select 'public', 'menu/' || gen_random_uuid() || '.jpg', :'own'
  from generate_series(1, 399 - (select count(*)::int from storage.objects where owner_id = :'own'));
select pg_temp.is('lokal: czterysetny plik wchodzi', pg_temp.up(:'own', 'public/menu/' || :'u' || '22.jpg'), '1');
select pg_temp.is('lokal: czterysta pierwszy nie', pg_temp.up(:'own', 'public/menu/' || :'u' || '23.jpg'), '42501');

/* ─── sprzątanie widzi to samo, co wpuściły reguły ─── */
update storage.objects set created_at = now() - interval '2 days';
select pg_temp.is('nieużywane do skasowania, zdjęcie z pokoju nie', (select count(*) filter (where f ->> 'path' = 'room/' || :'u' || '10.jpg') || '/' || count(*) filter (where f ->> 'path' = 'document/' || :'u' || '06.jpg')
  from jsonb_array_elements(pg_temp.call('service_role', null, 'edge_files_take', '{"limit":1000}') -> 'files') f), '0/1');

/* ─── skan karty ─── */
select jsonb_build_object('venueId', :'v', 'photo', :'card') as ask \gset
select pg_temp.is('obsługa nie', pg_temp.call('authenticated', :'staff', 'edge_menu_scan_begin', :'ask') -> 'details' ->> 'reason', 'role');
select pg_temp.is('cudzy lokal nie', pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', jsonb_build_object('venueId', :'v2', 'photo', :'card')) -> 'details' ->> 'reason', 'role');
select pg_temp.is('bez konta nie', pg_temp.call('anon', null, 'edge_menu_scan_begin', :'ask') ->> 'raised', '42501');
select pg_temp.is('cudze zdjęcie nie', pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', jsonb_build_object('venueId', :'v', 'photo', :'doc')) #>> '{details,fields,photo}', 'unknown');
select pg_temp.is('bez zdjęcia nie', pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', jsonb_build_object('venueId', :'v')) ->> 'raised', 'invalid');
update public.feature_flags set is_on = false where key = 'menu_scan';
select pg_temp.is('wyłączone', pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', :'ask') -> 'details' ->> 'reason', 'off');
update public.feature_flags set is_on = true where key = 'menu_scan';
select pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', :'ask') as scan \gset
select pg_temp.is('gdzie leży zdjęcie', (:'scan'::jsonb ->> 'bucket') || '/' || (:'scan'::jsonb ->> 'path'), :'card');
select pg_temp.is('koniec tylko dla serwera', pg_temp.call('authenticated', :'own', 'edge_menu_scan_end', jsonb_build_object('scanId', :'scan'::jsonb ->> 'scanId', 'outcome', 'not_billed')) ->> 'raised', '42501');
select pg_temp.is('nieznany wynik', pg_temp.call('service_role', null, 'edge_menu_scan_end', jsonb_build_object('scanId', :'scan'::jsonb ->> 'scanId', 'outcome', 'super')) ->> 'raised', 'invalid');
select pg_temp.is('koniec', pg_temp.call('service_role', null, 'edge_menu_scan_end', jsonb_build_object('scanId', :'scan'::jsonb ->> 'scanId', 'outcome', 'not_billed')), '{"ok":true}'::jsonb);
select pg_temp.call('service_role', null, 'edge_menu_scan_end', jsonb_build_object('scanId', :'scan'::jsonb ->> 'scanId', 'outcome', 'ok'));
select pg_temp.is('drugi koniec niczego nie zmienia', (select outcome from public.menu_scans where id = (:'scan'::jsonb ->> 'scanId')::uuid), 'not_billed');
select pg_temp.is('tyle prób, ile w liczbach, bo oddana się nie liczy: ' || i, pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', :'ask') ? 'scanId', true) from generate_series(1, private.cfg_int('limits', 'menuScansPerDay')) i;
select pg_temp.is('następna nie', pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', :'ask') #> '{details}' ->> 'what', 'menu_scans');
select pg_temp.is('wiadomo, kiedy znowu', (pg_temp.call('authenticated', :'own', 'edge_menu_scan_begin', :'ask') #>> '{details,retryAt}')::timestamptz between now() + interval '23 hours' and now() + interval '25 hours', true);

/* ─── limit płatnych usług ─── */
select jsonb_build_object('personId', :'ola', 'what', 'plan_words', 'max', 2, 'hours', 24) as q \gset
select pg_temp.is('pierwszy raz', pg_temp.call('service_role', null, 'edge_quota', :'q'), '{"ok":true,"retryAt":null}'::jsonb);
select pg_temp.call('service_role', null, 'edge_quota', :'q');
select pg_temp.is('trzeci nie', pg_temp.call('service_role', null, 'edge_quota', :'q') ->> 'ok', 'false');
select pg_temp.is('odmowa nie dolicza', (select n from public.rate_counters where bucket = 'edge:plan_words' and subject = :'ola'), 2);
select pg_temp.is('wiadomo, kiedy znowu', (pg_temp.call('service_role', null, 'edge_quota', :'q') ->> 'retryAt')::timestamptz > now() + interval '23 hours', true);
update public.rate_counters set since = now() - interval '25 hours' where bucket = 'edge:plan_words';
select pg_temp.is('po dobie znowu', pg_temp.call('service_role', null, 'edge_quota', :'q') ->> 'ok', 'true');
select pg_temp.is('zablokowany nie', pg_temp.call('service_role', null, 'edge_quota', :'q'::jsonb || jsonb_build_object('personId', :'bad')) ->> 'ok', 'false');
select pg_temp.is('telefon nie woła', pg_temp.call('authenticated', :'ola', 'edge_quota', :'q') ->> 'raised', '42501');

/* ─── plany bez konta mają hamulec, każdy adres swój ─── */
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.7"}', true);
insert into public.rate_counters (bucket, subject, n) values ('plan_make', private.caller(), 120);
select jsonb_build_object('date', (now() at time zone 'Europe/Warsaw')::date + 1, 'from', '10:00', 'to', '18:00', 'moods', '["calm"]'::jsonb, 'pace', 'normal', 'budgetGrosze', null, 'start', null, 'seed', 1) as wish \gset
select pg_temp.is('ten adres czeka', pg_temp.call('anon', null, 'api_plans_generate', :'wish') #>> '{details,what}', 'requests');
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.8"}', true);
select pg_temp.is('inny adres nie', pg_temp.call('anon', null, 'api_plans_generate', :'wish') ? 'stops', true);
select pg_temp.is('i jest policzony', (select n from public.rate_counters where bucket = 'plan_make' and subject = private.caller()), 1);

/* ─── zaproszenie: podgląd mówi to samo co przyjęcie ─── */
insert into public.friend_invites (code, user_id, expires_at, uses, closed_at) values
  ('DOBRY222', :'own', now() + interval '1 day', 0, null),
  ('WYGASL22', :'staff', now() - interval '1 hour', 0, null),
  ('ROZDANY2', :'adm', now() + interval '1 day', private.cfg_int('friends', 'inviteUses'), null),
  ('ZAMKNTY2', :'staff', now() - interval '1 hour', 0, now()),
  ('DWLANY22', :'own', now() + interval '1 day', 0, now()),
  ('ZABLKWNY', :'bad', now() + interval '1 day', 0, null);
select pg_temp.is('zaproszenie ' || k, coalesce(pg_temp.call('authenticated', :'jan', 'api_invites_preview', jsonb_build_object('kind', 'friend', 'code', k)) ->> 'raised', 'ok'), want)
  from (values ('DOBRY222', 'ok'), ('WYGASL22', 'expired'), ('ROZDANY2', 'expired'), ('ZAMKNTY2', 'expired'), ('DWLANY22', 'not_found'), ('ZABLKWNY', 'not_found'), ('NIEMA222', 'not_found')) t(k, want);
select pg_temp.is('przyjęcie tak samo: ' || k, coalesce(a #>> '{error,code}', a ->> 'raised', 'ok'), want)
  from (values ('DWLANY22', 'not_found'), ('WYGASL22', 'expired'), ('ROZDANY2', 'expired'), ('ZAMKNTY2', 'expired'), ('ZABLKWNY', 'not_found'), ('NIEMA222', 'not_found'), ('DOBRY222', 'ok')) t(k, want)
  cross join lateral (select pg_temp.call('authenticated', :'jan', 'api_friends_accept', jsonb_build_object('code', k, 'onceKey', gen_random_uuid())) as a) x;

/* ─── adres lokalu w linku ─── */
select pg_temp.is('dwa lokale nie mają jednego adresu', (select indisunique from pg_index where indexrelid = 'public.venues_slug_key'::regclass), true);

/* ─── wyszukiwarka zna nazwy rodzajów we wszystkich językach ─── */
select pg_temp.is('rodzaje', private.kind_words('sweets') like '%Bakery & sweets%' and private.kind_words('market') like '%Mercatino%' and private.kind_words('nic') = '', true);

rollback;
