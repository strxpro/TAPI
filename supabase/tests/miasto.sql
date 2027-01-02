-- Test części „miasto”: psql -v ON_ERROR_STOP=1 -q -d <baza z migracjami> -f supabase/tests/miasto.sql
-- Wszystko dzieje się w jednej transakcji i na końcu znika.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
begin;

create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);

/** Wywołanie jak z telefonu. Odmowa wraca jako {"error": kod, "details": …}. */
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
  raise info 'ok  %', what;
end $$;
create function pg_temp.l(t text) returns jsonb language sql as $$ select jsonb_build_object('pl', t, 'en', t, 'it', t) $$;
/** Klucze obiektu w kolejności alfabetu, do porównania z kształtem z kontraktu. */
create function pg_temp.keys(o jsonb) returns text language sql as $$ select string_agg(k, ' ' order by k) from jsonb_object_keys(o) k $$;

\set anna    '''a0000000-0000-4000-8000-000000000001'''
\set bartek  '''a0000000-0000-4000-8000-000000000002'''
\set celina  '''a0000000-0000-4000-8000-000000000003'''
\set dominik '''a0000000-0000-4000-8000-000000000004'''
\set ewa     '''a0000000-0000-4000-8000-000000000005'''
\set nikt    '''a0000000-0000-4000-8000-000000000009'''

insert into auth.users (id, email) values (:anna, 'anna@test.pl'), (:bartek, 'bartek@test.pl'), (:celina, 'celina@test.pl'), (:dominik, 'dominik@test.pl'), (:ewa, 'ewa@test.pl');
insert into public.profiles (id, email) select u.id, u.email from auth.users u on conflict do nothing;
update public.profiles set name = 'Anna Nowak', terms_version = private.cfg_text('terms', 'guest') where id = :anna;
update public.profiles set name = 'Bartek Lis', terms_version = private.cfg_text('terms', 'guest'), interests = '{coffee}' where id = :bartek;
update public.profiles set name = 'Celina', terms_version = private.cfg_text('terms', 'guest'), locale = 'en' where id = :celina;
update public.profiles set name = 'Dominik', terms_version = private.cfg_text('terms', 'guest'), blocked_at = now(), blocked_reason = 'spam', blocked_text = 'Reklamy' where id = :dominik;
insert into public.app_admins (user_id) values (:celina);

\set allday '''{"1":[{"open":"00:00","close":"00:00"}],"2":[{"open":"00:00","close":"00:00"}],"3":[{"open":"00:00","close":"00:00"}],"4":[{"open":"00:00","close":"00:00"}],"5":[{"open":"00:00","close":"00:00"}],"6":[{"open":"00:00","close":"00:00"}],"7":[{"open":"00:00","close":"00:00"}]}'''
insert into public.venues (id, slug, name, cat, cat_label, kind, lat, lng, address, district, status, week, tagline, price_level, moods, public_since)
select id, id, name, (enum_range(null::public.venue_cat))[1], '', kind, lat, lng, 'ul. Testowa 1', 'Kazimierz', status, week::jsonb, pg_temp.l(tag), level, moods, since
  from (values
    ('t-otwarty', 'Żółta Filiżanka', 'cafe', 50.0510, 19.9450, 'verified', :allday, 'Drożdżówki od świtu', 1::smallint, array['calm'], now() - interval '3 days'),
    ('t-vip', 'Smok', 'restaurant', 50.0600, 19.9400, 'verified', :allday, 'Kuchnia z pieca', 3::smallint, array['romantic'], now() - interval '2 days'),
    ('t-bezgodzin', 'Cichy Kąt', 'bar', 50.0620, 19.9380, 'verified', '{"1":[],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}', '', null, '{}'::text[], now()),
    ('t-szkic', 'Szkic', 'club', 50.0630, 19.9390, 'draft', :allday, '', null, '{}'::text[], null)) x(id, name, kind, lat, lng, status, week, tag, level, moods, since);
insert into public.venue_members (venue_id, user_id, role) values ('t-otwarty', :anna, 'owner'), ('t-szkic', :anna, 'owner');
insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at) values
  ('t-otwarty', 'pro', 'paid', now() - interval '1 day', now() + interval '30 days'), ('t-vip', 'vip', 'paid', now() - interval '1 day', now() + interval '30 days');
insert into public.booking_settings (venue_id, enabled) values ('t-otwarty', true), ('t-bezgodzin', true);
insert into public.menu_sections (id, venue_id, name, pos) values ('b0000000-0000-4000-8000-000000000001', 't-otwarty', pg_temp.l('Słodkie'), 1);
insert into public.menu_items (venue_id, section_id, name, price_grosze, regular_grosze, lowest30_grosze, pos) values
  ('t-otwarty', 'b0000000-0000-4000-8000-000000000001', pg_temp.l('Sernik'), 1500, 1900, 1700, 1), ('t-otwarty', 'b0000000-0000-4000-8000-000000000001', pg_temp.l('Szarlotka'), 1600, null, null, 2);
insert into public.offers (id, venue_id, title, reward, cost, published_at) values ('c0000000-0000-4000-8000-000000000001', 't-otwarty', pg_temp.l('Drożdżówka gratis'), '{"type":"gift"}', 0, now());
insert into public.stories (id, venue_id, text, action, published_at, expires_at) values
  ('d0000000-0000-4000-8000-000000000001', 't-otwarty', pg_temp.l('Pierwsza blacha'), '{"to":"offer","id":"c0000000-0000-4000-8000-000000000001"}', now() - interval '2 hours', now() + interval '20 hours'),
  ('d0000000-0000-4000-8000-000000000002', 't-otwarty', pg_temp.l('Druga blacha'), null, now() - interval '1 hour', now() + interval '20 hours');
insert into public.events (id, venue_id, starts_at, title_pl, title_en, title_it, title, kind, price_grosze, spot, cancelled_at) values
  ('e0000000-0000-4000-8000-000000000001', 't-otwarty', now() + interval '2 hours', '', '', '', pg_temp.l('Degustacja drożdżówek'), 'food', 0, null, null),
  ('e0000000-0000-4000-8000-000000000002', null, now() + interval '3 days', '', '', '', pg_temp.l('Targ na Rynku'), 'market', null, '{"name":"Rynek Główny","address":"Rynek Główny 1","lat":50.0617,"lng":19.9373}', null),
  ('e0000000-0000-4000-8000-000000000003', 't-otwarty', now() + interval '1 day', '', '', '', pg_temp.l('Odwołane'), 'music', 1000, null, now()),
  ('e0000000-0000-4000-8000-000000000004', 't-bezgodzin', now() + interval '1 day', '', '', '', pg_temp.l('Poza planem'), 'music', 1000, null, null);
insert into public.taps (user_id, venue_id, at, visit_no, cell, earned) values (:bartek, 't-otwarty', now() - interval '1 hour', 1, 'x', 100);
insert into public.reviews (venue_id, user_id, stars, text, visited_on) values ('t-otwarty', :bartek, 5, 'Bardzo dobre drożdżówki', current_date), ('t-otwarty', :celina, 4, 'Miło i spokojnie', current_date);

\o /dev/null
/* ─────────────────────────────────────────────── godziny (stałe chwile, nie „teraz”) ── */
update public.venues set week = '{"1":[],"2":[],"3":[],"4":[],"5":[{"open":"17:00","close":"03:00"}],"6":[{"open":"12:00","close":"15:00"},{"open":"15:00","close":"22:00"}],"7":[]}' where id = 't-szkic';
select pg_temp.ok('piątek 17–03 trwa w sobotę o 2:59', private.open_state('t-szkic', '2027-01-09 01:59Z') = '{"open":true,"closesAt":"2027-01-09T02:00:00.000Z","opensAt":null,"why":"hours"}', private.open_state('t-szkic', '2027-01-09 01:59Z'));
select pg_temp.ok('stykające się zakresy to jedno otwarcie', private.open_state('t-szkic', '2027-01-09 13:59Z') ->> 'closesAt' = '2027-01-09T21:00:00.000Z', private.open_state('t-szkic', '2027-01-09 13:59Z'));
select pg_temp.ok('zamknięte mówi, kiedy otworzy', private.open_state('t-szkic', '2027-01-10 12:00Z') = '{"open":false,"closesAt":null,"opensAt":"2027-01-15T16:00:00.000Z","why":"hours"}', private.open_state('t-szkic', '2027-01-10 12:00Z'));
select pg_temp.ok('open_through i open_around', private.open_through('t-szkic', '2027-01-08 17:00Z', '2027-01-09 02:00Z') and not private.open_through('t-szkic', '2027-01-08 17:00Z', '2027-01-09 02:01Z')
  and private.open_around('t-szkic', '2027-01-09 02:40Z', 60) and not private.open_around('t-szkic', '2027-01-09 03:01Z', 60));
update public.venues set closed_on = '2027-01-08' where id = 't-szkic';
select pg_temp.ok('„Zamknięte dziś” obejmuje noc po północy', private.open_state('t-szkic', '2027-01-09 01:00Z') ->> 'why' = 'closed_today' and private.open_state('t-szkic', '2027-01-09 12:00Z') -> 'open' = 'true');
insert into public.venue_exceptions (venue_id, date, ranges) values ('t-szkic', '2027-01-09', '[]');
select pg_temp.ok('wyjątek zastępuje dzień tygodnia', private.open_state('t-szkic', '2027-01-09 12:00Z') ->> 'why' = 'exception');
select pg_temp.ok('brak godzin to nie „zamknięte”', private.open_state('t-bezgodzin') ->> 'why' = 'no_hours');
select pg_temp.ok('czynne całą dobę: bez godziny zamknięcia', private.open_state('t-otwarty') = '{"open":true,"closesAt":null,"opensAt":null,"why":"hours"}', private.open_state('t-otwarty'));
select pg_temp.ok('zmiana czasu: spans się nie gubią', (select count(*) from private.open_spans('t-otwarty', '2027-03-27', 3)) = 1);

/* ───────────────────────────────────────────────────────────────── konto ── */
select pg_temp.ok('session.get bez konta', r -> 'me' = 'null' and r ->> 'unread' = '0' and (select count(*) from jsonb_object_keys(r -> 'flags')) = 11 and pg_temp.keys(r) = 'flags hasVenues me now terms unread', r) from pg_temp.call(null, 'session.get') r;
select pg_temp.ok('session.get właścicielki', r #>> '{me,name}' = 'Anna Nowak' and r -> 'hasVenues' = 'true'
  and pg_temp.keys(r -> 'me') = 'about avatar birthYear birthday blocked city createdAt deletion email goesWith handle heardFrom home id interests isAdmin locale look name offersConsent phone privacy surname termsAccepted town', r) from pg_temp.call(:anna, 'session.get') r;
select pg_temp.ok('session.get zablokowanego mówi dlaczego', r #>> '{me,blocked,text}' = 'Reklamy', r) from pg_temp.call(:dominik, 'session.get') r;
select pg_temp.ok('token bez profilu', r -> 'me' = 'null', r) from pg_temp.call(:nikt, 'session.get') r;

select pg_temp.ok('bez regulaminu nic', r = '{"error":"not_allowed","details":{"reason":"terms"}}', r) from pg_temp.call(:ewa, 'profile.update', '{"name":"Ewa"}') r;
select pg_temp.ok('zablokowany nic', r = '{"error":"not_allowed","details":{"reason":"blocked"}}', r) from pg_temp.call(:dominik, 'profile.update', '{"name":"D"}') r;
select pg_temp.ok('anonim bez prawa', r ->> 'error' = '42501', r) from pg_temp.call(null, 'profile.update') r;
select pg_temp.ok('regulamin: wszystkie braki naraz', r #> '{details,fields}' = '{"birthYear":"required","name":"required","locale":"unknown","offersConsent":"required"}', r) from pg_temp.call(:ewa, 'profile.acceptTerms', '{"version":"x","age16":false,"locale":"de"}') r;
select pg_temp.ok('regulamin: stara wersja', r ->> 'error' = 'conflict' and r #>> '{details,reason}' = 'changed', r) from pg_temp.call(:ewa, 'profile.acceptTerms', '{"version":"x","age16":true,"locale":"it","offersConsent":true,"name":"Ewa"}') r;
select pg_temp.ok('regulamin przyjęty', r #> '{me,termsAccepted}' = 'true' and r #>> '{me,name}' = 'Ewa Mała' and r #>> '{me,locale}' = 'it', r)
  from pg_temp.call(:ewa, 'profile.acceptTerms', jsonb_build_object('version', private.cfg_text('terms', 'guest'), 'age16', true, 'locale', 'it', 'offersConsent', true, 'name', '  Ewa   Mała ')) r;
select pg_temp.ok('zgody zapisane', (select count(*) from public.consents where user_id = :ewa) = 3);
select pg_temp.ok('profile.update', r -> 'interests' = '["art","coffee"]' and r #> '{privacy,friendsSeeVisits}' = 'true' and r #> '{privacy,inFriendsRanking}' = 'true' and r ->> 'name' = 'Bartek', r)
  from pg_temp.call(:bartek, 'profile.update', '{"name":"Bartek","interests":["art","coffee","art"],"privacy":{"friendsSeeVisits":true}}') r;
select pg_temp.ok('zainteresowanie spoza listy', r #>> '{details,fields,interests}' = 'unknown', r) from pg_temp.call(:bartek, 'profile.update', '{"interests":["bzdura"]}') r;
insert into storage.objects (bucket_id, name, owner_id) values ('public', 'avatar/0123456789abcdef0123.jpg', :bartek);
select pg_temp.ok('cudze zdjęcie odrzucone', r #>> '{details,fields,avatar}' = 'unknown', r) from pg_temp.call(:anna, 'profile.update', '{"avatar":"public/avatar/0123456789abcdef0123.jpg"}') r;
select pg_temp.ok('własne przyjęte, drugi raz to samo', r ->> 'avatar' = 'public/avatar/0123456789abcdef0123.jpg'
  and pg_temp.call(:bartek, 'profile.update', '{"avatar":"public/avatar/0123456789abcdef0123.jpg"}') ->> 'avatar' is not null, r) from pg_temp.call(:bartek, 'profile.update', '{"avatar":"public/avatar/0123456789abcdef0123.jpg"}') r;
select pg_temp.ok('zdjęcie zdjęte', r -> 'avatar' = 'null', r) from pg_temp.call(:bartek, 'profile.update', '{"avatar":null}') r;
select pg_temp.ok('zgoda na oferty', r -> 'offersConsent' = 'true', r) from pg_temp.call(:bartek, 'profile.setOffersConsent', '{"granted":true}') r;
select pg_temp.ok('zgoda: brak pola', r #>> '{details,fields,granted}' = 'required', r) from pg_temp.call(:bartek, 'profile.setOffersConsent') r;

/* ─────────────────────────────────────────────────────── telefon i skrzynka ── */
select pg_temp.ok('push.register', r = '{"ok":true}', r) from pg_temp.call(:bartek, 'push.register', '{"token":"ExponentPushToken[abc]","platform":"ios"}') r;
select pg_temp.ok('push.register: zły system', r #>> '{details,fields,platform}' = 'unknown', r) from pg_temp.call(:bartek, 'push.register', '{"token":"ExponentPushToken[abc]","platform":"tv"}') r;
select private.notify(:bartek, 'booking_confirmed', '{}', '{"to":"inbox"}');
select private.notify(:bartek, 'broadcast', jsonb_build_object('title', pg_temp.l('Tytuł'), 'body', '{"pl":"Po polsku","en":"x","it":"y"}'::jsonb), '{"to":"city"}');
select private.notify(:celina, 'broadcast', '{}', '{"to":"city"}');
select private.notify_team('t-otwarty', 'biz_review_new', '{"stars":5,"text":"Bardzo    dobre"}', '{"to":"biz_reviews","venueId":"t-otwarty"}');
select private.notify(:bartek, 'points_adjusted', '{}', '{"to":"points"}', null, now() + interval '8 seconds');
select pg_temp.ok('oferty tylko do osób ze zgodą', not exists (select 1 from public.notifications where user_id = :celina and kind = 'broadcast'));
select pg_temp.ok('dzwonek na telefon', (select count(*) from public.push_outbox where token = 'ExponentPushToken[abc]') = 3);
select pg_temp.ok('zespół dostał', exists (select 1 from public.notifications where user_id = :anna and kind = 'biz_review_new'));
select pg_temp.ok('inbox.list bez tej, która czeka', jsonb_array_length(r -> 'items') = 2 and r -> 'cursor' = 'null'
  and pg_temp.keys(r #> '{items,0}') = 'at body id kind link read title', r) from pg_temp.call(:bartek, 'inbox.list') r;
select pg_temp.ok('inbox.list stronami', a #>> '{items,0,id}' <> b #>> '{items,0,id}' and b -> 'cursor' = 'null', b)
  from pg_temp.call(:bartek, 'inbox.list', '{"limit":1}') a, lateral pg_temp.call(:bartek, 'inbox.list', jsonb_build_object('limit', 1, 'cursor', a ->> 'cursor')) b;
select pg_temp.ok('inbox.list: zły kursor', r #>> '{details,fields,cursor}' = 'format', r) from pg_temp.call(:bartek, 'inbox.list', '{"cursor":"x"}') r;
select pg_temp.ok('cudzej wiadomości nie oznaczę', r = '{"unread":2}', r) from pg_temp.call(:bartek, 'inbox.markRead', (select jsonb_build_object('ids', jsonb_agg(id)) from public.notifications where user_id = :anna)) r;
select pg_temp.ok('inbox.markRead jedna', r = '{"unread":1}', r) from pg_temp.call(:bartek, 'inbox.markRead', (select jsonb_build_object('ids', jsonb_build_array(id)) from public.notifications where user_id = :bartek and kind = 'broadcast')) r;
select pg_temp.ok('inbox.markRead wszystkie', r = '{"unread":0}', r) from pg_temp.call(:bartek, 'inbox.markRead', '{"ids":"all"}') r;
select pg_temp.ok('inbox.markRead bez ids', r #>> '{details,fields,ids}' = 'format', r) from pg_temp.call(:bartek, 'inbox.markRead') r;
select pg_temp.ok('inbox.setPrefs', r = '{"points":true,"social":true,"bookings":false,"follows":true,"discover":false,"news":false}' and pg_temp.call(:bartek, 'inbox.prefs') = r, r) from pg_temp.call(:bartek, 'inbox.setPrefs', '{"bookings":false}') r;
select private.notify(:bartek, 'booking_confirmed', '{}', '{"to":"inbox"}');
select pg_temp.ok('wyłączony temat nie dzwoni, ale jest w skrzynce', (select count(*) from public.push_outbox where token = 'ExponentPushToken[abc]') = 3 and private.unread_of(:bartek) = 1);
select pg_temp.call(:anna, 'push.register', '{"token":"ExponentPushToken[abc]","platform":"ios"}');
select pg_temp.ok('telefon zmienił właściciela', (select user_id from public.push_tokens where token = 'ExponentPushToken[abc]') = :anna
  and not exists (select 1 from public.push_outbox where token = 'ExponentPushToken[abc]'));
select pg_temp.call(:bartek, 'push.unregister', '{"token":"ExponentPushToken[abc]"}');
select pg_temp.ok('cudzego telefonu nie wyrejestruję', exists (select 1 from public.push_tokens where token = 'ExponentPushToken[abc]'));
select pg_temp.call(:anna, 'push.unregister', '{"token":"ExponentPushToken[abc]"}');
select pg_temp.ok('push.unregister', not exists (select 1 from public.push_tokens where token = 'ExponentPushToken[abc]'));

/* ──────────────────────────────────────────────────────────────── miasto ── */
select pg_temp.ok('venues.list: tylko publiczne, płatny pierwszy i oznaczony', jsonb_path_query_array(r, '$.items[*].id') = '["t-vip","t-otwarty","t-bezgodzin"]'
  and jsonb_path_query_array(r, '$.items[*].sponsored') = '[true,false,false]', jsonb_path_query_array(r, '$.items[*].id'))
  from pg_temp.call(:bartek, 'venues.list', '{"near":{"lat":50.05,"lng":19.945}}') r;
select pg_temp.ok('wizytówka na liście ma pełny kształt', pg_temp.keys(c) = 'address alcohol cover currency distanceM district followed hue id isNew kind kindName lat listed lng logo mine moods name offer open popular priceLevel rating sample saved slug sponsored stories tagline takesBookings town traits visits'
  and c -> 'rating' = '{"count":2,"average":4.5}' and c #>> '{offer,cost}' = '0' and c ->> 'stories' = 'new' and c -> 'takesBookings' = 'true' and c ->> 'visits' = '1' and c ->> 'distanceM' = '111', c)
  from pg_temp.call(:bartek, 'venues.list', '{"near":{"lat":50.05,"lng":19.945},"kinds":["cafe"]}') r, lateral (select r #> '{items,0}' c) c;
select pg_temp.ok('szukanie bez ogonków, także po daniu', jsonb_array_length(pg_temp.call(null, 'venues.list', '{"q":"ZOLTA filizanka"}') -> 'items') = 1
  and jsonb_array_length(pg_temp.call(null, 'venues.list', '{"q":"szarlotka kawiarnia"}') -> 'items') = 1 and jsonb_array_length(pg_temp.call(null, 'venues.list', '{"q":"pierogi"}') -> 'items') = 0);
select pg_temp.ok('filtry', jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"openNow":true,"hasOffer":true}'), '$.items[*].id') = '["t-otwarty"]'
  and jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"takesBookings":true}'), '$.items[*].id') = '["t-otwarty"]'
  and jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"moods":["romantic"]}'), '$.items[*].id') = '["t-vip"]'
  and jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"maxPriceLevel":2}'), '$.items[*].id') = '["t-otwarty"]'
  and jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"withinM":300,"near":{"lat":50.05,"lng":19.945}}'), '$.items[*].id') = '["t-otwarty"]');
select pg_temp.ok('kolejności', jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"sort":"near","near":{"lat":50.05,"lng":19.945}}'), '$.items[*].id') = '["t-otwarty","t-vip","t-bezgodzin"]'
  and jsonb_path_query_array(pg_temp.call(null, 'venues.list', '{"sort":"new"}'), '$.items[*].id') = '["t-bezgodzin","t-vip","t-otwarty"]'
  and pg_temp.call(null, 'venues.list', '{"sort":"rating"}') #>> '{items,0,id}' = 't-otwarty');
select pg_temp.ok('blisko bez miejsca', r #>> '{details,fields,near}' = 'required', r) from pg_temp.call(null, 'venues.list', '{"sort":"near"}') r;
select pg_temp.ok('strony się nie powtarzają', a #>> '{items,0,id}' = 't-vip' and b #>> '{items,0,id}' = 't-otwarty', b)
  from pg_temp.call(null, 'venues.list', '{"limit":1}') a, lateral pg_temp.call(null, 'venues.list', jsonb_build_object('limit', 1, 'cursor', a ->> 'cursor')) b;
select pg_temp.ok('venues.pins', jsonb_array_length(r) = 3 and pg_temp.keys(r -> 0) = 'cover district followed hue id isNew kind lat listed lng logo name offer open rating sample saved sponsored traits visited why'
  and jsonb_path_query_array(r, '$[*] ? (@.visited == true).id') = '["t-otwarty"]' and jsonb_path_query_array(r, '$[*] ? (@.open == true).id') = '["t-otwarty","t-vip"]', r) from pg_temp.call(:bartek, 'venues.pins') r;
select pg_temp.ok('venues.get po adresie', r ->> 'id' = 't-otwarty' and r -> 'hasMenu' = 'true' and r #>> '{booking,maxParty}' = '8' and jsonb_array_length(r -> 'offers') = 1 and jsonb_array_length(r -> 'events') = 1
  and r -> 'preview' = 'false' and r #> '{my,canReview}' = 'true' and r #>> '{my,review,author}' = 'Bartek' and r #>> '{my,nextTapAt}' is not null
  and pg_temp.keys(r - 'x') = 'about address alcohol booking cover currency distanceM district email events exceptions followed hasMenu hue id isNew kind kindName lat links listed listing lng logo mine moods my name offer offers open phone photos popular preview priceLevel rating sample saved slug sponsored stories tagline takesBookings timezone town traits updatedAt visits week', r)
  from pg_temp.call(:bartek, 'venues.get', '{"slug":"t-otwarty"}') r;
select pg_temp.ok('szkic: zespół i admin widzą, reszta nie', pg_temp.call(:anna, 'venues.get', '{"venueId":"t-szkic"}') -> 'preview' = 'true' and pg_temp.call(:celina, 'venues.get', '{"venueId":"t-szkic"}') -> 'preview' = 'true'
  and pg_temp.call(:bartek, 'venues.get', '{"venueId":"t-szkic"}') ->> 'error' = 'not_found' and pg_temp.call(null, 'venues.get', '{"slug":"nie-ma"}') ->> 'error' = 'not_found' and pg_temp.call(null, 'venues.get') ->> 'error' = 'not_found');
select pg_temp.ok('venues.menu', r #> '{0,items,0,discount}' = '{"regularGrosze":1900,"lowest30Grosze":1700}' and r #> '{0,items,1,discount}' = 'null' and r #> '{0,items,1,allergens}' = 'null'
  and pg_temp.keys(r #> '{0,items,0}') = 'alcohol allergens available diet discount id name note photo priceGrosze', r) from pg_temp.call(null, 'venues.menu', '{"venueId":"t-otwarty"}') r;
select pg_temp.ok('venues.menu cudzego szkicu', r ->> 'error' = 'not_found', r) from pg_temp.call(null, 'venues.menu', '{"venueId":"t-szkic"}') r;
select pg_temp.ok('venues.surprise', r ->> 'id' = 't-vip', r) from pg_temp.call(null, 'venues.surprise', '{"notIds":["t-otwarty"],"near":{"lat":50.05,"lng":19.945}}') r;
select pg_temp.ok('venues.surprise: nic nie otwarte', r = 'null', r) from pg_temp.call(null, 'venues.surprise', '{"kinds":["bar"]}') r;
select pg_temp.ok('events.list: bez odwołanych i poza planem', jsonb_path_query_array(r, '$.items[*].title.pl') = '["Degustacja drożdżówek","Targ na Rynku"]'
  and pg_temp.keys(r #> '{items,0}') = 'cancelled cover currency distanceM district endsAt friendsGoing going goingCount id isNew kind place priceGrosze remindAt saved startsAt timezone title town venue' and r #>> '{items,1,place,name}' = 'Rynek Główny' and r #> '{items,1,venue}' = 'null', r) from pg_temp.call(null, 'events.list') r;
select pg_temp.ok('events.list: filtry', jsonb_array_length(pg_temp.call(null, 'events.list', '{"free":true}') -> 'items') = 1 and jsonb_array_length(pg_temp.call(null, 'events.list', '{"q":"targ rynek"}') -> 'items') = 1
  and jsonb_array_length(pg_temp.call(null, 'events.list', '{"kinds":["film"]}') -> 'items') = 0
  and jsonb_array_length(pg_temp.call(null, 'events.list', jsonb_build_object('from', to_char(now() + interval '2 days', 'YYYY-MM-DD'))) -> 'items') = 1);
select pg_temp.ok('events.list: zła data', r #>> '{details,fields,from}' = 'format', r) from pg_temp.call(null, 'events.list', '{"from":"jutro"}') r;
select pg_temp.ok('events.get: odwołane dalej się otwiera', r -> 'cancelled' = 'true' and r ? 'about' and r ? 'ticketUrl', r) from pg_temp.call(null, 'events.get', '{"eventId":"e0000000-0000-4000-8000-000000000003"}') r;
select pg_temp.ok('events.get: poza planem', r ->> 'error' = 'not_found', r) from pg_temp.call(null, 'events.get', '{"eventId":"e0000000-0000-4000-8000-000000000004"}') r;
select pg_temp.ok('stories.list od najstarszej', jsonb_array_length(r) = 1 and r #>> '{0,stories,0,text,pl}' = 'Pierwsza blacha' and r #>> '{0,stories,0,action,to}' = 'offer' and r #> '{0,allSeen}' = 'false', r) from pg_temp.call(:bartek, 'stories.list') r;
select pg_temp.ok('stories.seen', r = '{"ok":true}' and pg_temp.call(:bartek, 'stories.list', '{"venueId":"t-otwarty"}') #> '{0,allSeen}' = 'true', r)
  from pg_temp.call(:bartek, 'stories.seen', '{"storyIds":["d0000000-0000-4000-8000-000000000001","d0000000-0000-4000-8000-000000000002","bzdura"]}') r;
select pg_temp.ok('stories.seen bez konta', r = '{"ok":true}', r) from pg_temp.call(null, 'stories.seen', '{"storyIds":["d0000000-0000-4000-8000-000000000001"]}') r;
select pg_temp.ok('saves.set', pg_temp.call(:bartek, 'saves.set', '{"type":"venue","id":"t-otwarty","saved":true}') = '{"saved":true,"remindAt":null}' and pg_temp.call(:bartek, 'saves.set', '{"type":"venue","id":"t-otwarty","saved":true}') = '{"saved":true,"remindAt":null}'
  and pg_temp.call(:bartek, 'saves.set', '{"type":"event","id":"e0000000-0000-4000-8000-000000000002","saved":true}') ->> 'saved' = 'true'
  and pg_temp.call(:bartek, 'saves.set', '{"type":"venue","id":"t-szkic","saved":true}') ->> 'error' = 'not_found' and pg_temp.call(null, 'saves.set') ->> 'error' = '42501');
select pg_temp.ok('saves.list', r #> '{venues,0,saved}' = 'true' and r #> '{events,0,saved}' = 'true', r) from pg_temp.call(:bartek, 'saves.list') r;
select pg_temp.ok('saves.set zdejmuje', r = '{"saved":false,"remindAt":null}' and jsonb_array_length(pg_temp.call(:bartek, 'saves.list') -> 'venues') = 0, r) from pg_temp.call(:bartek, 'saves.set', '{"type":"venue","id":"t-otwarty","saved":false}') r;
update public.plan_periods set ends_at = now() where venue_id = 't-otwarty';
select pg_temp.ok('plan się skończył: znikają relacje, rezerwacje i wydarzenia, oferta zostaje', r ->> 'stories' = 'none' and r -> 'takesBookings' = 'false' and r -> 'events' = '[]' and jsonb_array_length(r -> 'offers') = 1, r)
  from pg_temp.call(null, 'venues.get', '{"venueId":"t-otwarty"}') r;
update public.plan_periods set ends_at = now() + interval '30 days' where venue_id = 't-otwarty';
update public.feature_flags set is_on = false where key = 'vip';
select pg_temp.ok('VIP wyłączony działa jak PRO', private.plan_of('t-vip') = 'pro');

/* ────────────────────────────────────────────────────────────── zaproszenia ── */
insert into public.friend_invites (code, user_id, expires_at) values ('ABCD2345', :anna, now() + interval '1 day'), ('ZZZZ2345', :dominik, now() + interval '1 day'), ('WWWW2345', :celina, now() - interval '1 day');
insert into public.rooms (id, code, name, starts_at, reveal_at) values ('f0000000-0000-4000-8000-000000000001', 'RRRR2345', 'Piątek', now() + interval '1 day', now() + interval '2 days');
insert into public.room_members (room_id, user_id, owner) values ('f0000000-0000-4000-8000-000000000001', :anna, true), ('f0000000-0000-4000-8000-000000000001', :bartek, false);
insert into public.team_invites (venue_id, role, code, expires_at) values ('t-otwarty', 'staff', 'TTTT2345', now() + interval '1 day');
select pg_temp.ok('zaproszenie znajomego: samo imię', r = '{"kind":"friend","name":"Anna","avatar":null}', r) from pg_temp.call(null, 'invites.preview', '{"kind":"friend","code":"abcd-2345"}') r;
select pg_temp.ok('zaproszenie zablokowanego i nieznane', pg_temp.call(null, 'invites.preview', '{"kind":"friend","code":"ZZZZ2345"}') ->> 'error' = 'not_found' and pg_temp.call(null, 'invites.preview', '{"kind":"room","code":"nie"}') ->> 'error' = 'not_found');
select pg_temp.ok('zaproszenie po terminie', r ->> 'error' = 'expired' and r #>> '{details,at}' is not null, r) from pg_temp.call(null, 'invites.preview', '{"kind":"friend","code":"WWWW2345"}') r;
select pg_temp.ok('zaproszenie do pokoju', r ->> 'host' = 'Anna' and r ->> 'members' = '2' and pg_temp.keys(r) = 'host kind members room startsAt', r) from pg_temp.call(null, 'invites.preview', '{"kind":"room","code":"RRRR2345"}') r;
select pg_temp.ok('zaproszenie do zespołu', r ->> 'role' = 'staff' and r #>> '{venue,slug}' = 't-otwarty', r) from pg_temp.call(null, 'invites.preview', '{"kind":"team","code":"TTTT2345"}') r;
select pg_temp.ok('zaproszenie: zły rodzaj', r #>> '{details,fields,kind}' = 'unknown', r) from pg_temp.call(null, 'invites.preview', '{"kind":"x","code":"1"}') r;

/* ─────────────────────────────────────────────────────────────── zgłoszenia ── */
select pg_temp.ok('zgłoszenie bez konta chce e-maila', r #>> '{details,fields,email}' = 'required', r) from pg_temp.call(null, 'reports.create', '{"target":"venue","targetId":"t-otwarty","reason":"spam"}') r;
select pg_temp.ok('zgłoszenie bez konta', r = '{"ok":true}', r) from pg_temp.call(null, 'reports.create', '{"target":"venue","targetId":"t-otwarty","reason":"spam","email":"Ktos@Test.pl"}') r;
select pg_temp.ok('drugie to samo i druga osoba: jedna sprawa', pg_temp.call(null, 'reports.create', '{"target":"venue","targetId":"t-otwarty","reason":"spam","email":"ktos@test.pl"}') = '{"ok":true}'
  and pg_temp.call(:bartek, 'reports.create', '{"target":"venue","targetId":"t-otwarty","reason":"fake","message":"Nie istnieje","onceKey":"11111111-0000-4000-8000-000000000001"}') = '{"ok":true}'
  and pg_temp.call(:bartek, 'reports.create', '{"target":"venue","targetId":"t-otwarty","reason":"fake","message":"Nie istnieje","onceKey":"11111111-0000-4000-8000-000000000001"}') = '{"ok":true}');
select pg_temp.ok('sprawa jest jedna, głosy dwa, admin dostał jedną wiadomość', (select count(*) from public.report_cases) = 1 and (select count(*) from public.reports) = 2
  and (select count(*) from public.queue_items where kind = 'report' and status = 'open') = 1 and (select count(*) from public.notifications where user_id = :celina and kind = 'admin_queue_new') = 1);
select pg_temp.ok('admin dostał słowa w swoim języku', (select body from public.notifications where user_id = :celina and kind = 'admin_queue_new') = 'Content report');
select pg_temp.ok('czego nie widzę, tego nie zgłoszę', pg_temp.call(:bartek, 'reports.create', '{"target":"venue","targetId":"t-szkic","reason":"spam"}') ->> 'error' = 'not_found'
  and pg_temp.call(:ewa, 'reports.create', jsonb_build_object('target', 'person', 'targetId', :anna, 'reason', 'spam')) ->> 'error' = 'not_found'
  and pg_temp.call(:bartek, 'reports.create', '{"target":"event","targetId":"e0000000-0000-4000-8000-000000000004","reason":"spam"}') ->> 'error' = 'not_found');
select pg_temp.ok('zgłoszenia: oferta, relacja, wydarzenie, opinia, osoba z pokoju', bool_and(pg_temp.call(:bartek, 'reports.create', jsonb_build_object('target', t, 'targetId', i, 'reason', 'other')) = '{"ok":true}'))
  from (values ('offer', 'c0000000-0000-4000-8000-000000000001'), ('story', 'd0000000-0000-4000-8000-000000000001'), ('event', 'e0000000-0000-4000-8000-000000000001'),
    ('review', (select id::text from public.reviews where user_id = :celina)), ('person', :anna)) x(t, i);
update public.rate_counters set n = 10 where bucket = 'report' and subject = :bartek;
select pg_temp.ok('dzienny limit zgłoszeń', r ->> 'error' = 'limit' and r #>> '{details,what}' = 'reports', r) from pg_temp.call(:bartek, 'reports.create', '{"target":"venue","targetId":"t-vip","reason":"spam"}') r;

/* ─────────────────────────────────────────────────────────────── moje dane ── */
select pg_temp.ok('account.export', r #>> '{data,profile,email}' = 'bartek@test.pl' and jsonb_array_length(r #> '{data,taps}') = 1 and jsonb_array_length(r #> '{data,reports}') = 6
  and jsonb_array_length(r #> '{data,saved}') = 1 and (select bool_and(jsonb_typeof(x.value) in ('array', 'object')) from jsonb_each(r -> 'data') x), r) from pg_temp.call(:bartek, 'account.export') r;
select pg_temp.ok('eksport działa też po blokadzie', r ? 'generatedAt', r) from pg_temp.call(:dominik, 'account.export') r;
select pg_temp.ok('eksport: limit dzienny', pg_temp.call(:dominik, 'account.export') ? 'data' and pg_temp.call(:dominik, 'account.export') ? 'data' and pg_temp.call(:dominik, 'account.export') #>> '{details,what}' = 'exports');
select pg_temp.ok('usunięcie bez potwierdzenia', r #>> '{details,fields,confirm}' = 'required', r) from pg_temp.call(:bartek, 'account.delete') r;
select pg_temp.ok('ostatni admin nie odejdzie', r #>> '{details,reason}' = 'last_one', r) from pg_temp.call(:celina, 'account.delete', '{"confirm":true}') r;
select pg_temp.ok('jedyna właścicielka czeka na termin', r ->> 'status' = 'scheduled' and pg_temp.call(:anna, 'account.delete', '{"confirm":true}') = r, r) from pg_temp.call(:anna, 'account.delete', '{"confirm":true}') r;
select pg_temp.ok('prośba jest w kolejce', (select count(*) from public.queue_items where kind = 'account_deletion' and ref_id = :anna and status = 'open') = 1);
select pg_temp.ok('account.keep cofa', r -> 'deletion' = 'null', r) from pg_temp.call(:anna, 'account.keep') r;
select pg_temp.ok('i zamyka sprawę', not exists (select 1 from public.queue_items where kind = 'account_deletion' and status = 'open'));
select pg_temp.call(:anna, 'account.delete', '{"confirm":true}');
update public.queue_items set status = 'approved' where kind = 'account_deletion' and status = 'open';
select pg_temp.ok('admin już się zgodził', r #>> '{details,reason}' = 'too_late', r) from pg_temp.call(:anna, 'account.keep') r;
select pg_temp.ok('zwykły gość znika od razu', r = '{"status":"deleted"}', r) from pg_temp.call(:bartek, 'account.delete', '{"confirm":true}') r;
select pg_temp.ok('po usunięciu: nie ma takiego konta, stuknięcie zostaje bez osoby', pg_temp.call(:bartek, 'inbox.list') ->> 'error' = 'not_signed_in' and not exists (select 1 from public.profiles where id = :bartek) and exists (select 1 from public.taps where venue_id = 't-otwarty' and user_id is null));

/* ───────────────────────────────────────────────────────────────── zamki ── */
select pg_temp.ok('funkcje pomocnicze miasta zamknięte przed światem', not exists (select 1 from pg_catalog.pg_proc f where f.pronamespace = 'private'::regnamespace
  and f.proname in ('person', 'venue_card', 'notify', 'me_view', 'session_view', 'first_offer', 'open_spans', 'venue_detail', 'can_report') and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute'))));
\o
\echo miasto: wszystko się zgadza
rollback;
