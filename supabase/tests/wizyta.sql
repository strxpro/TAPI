-- Każda metoda z 0011_wizyta.sql wywołana jak z telefonu: droga dobra, odmowy, brak uprawnień.
-- Świeża baza z migracjami, jedno polecenie, niczego nie zostawia (całość kończy rollback):
--
--   psql -v ON_ERROR_STOP=1 -q -d <baza> -f supabase/tests/wizyta.sql
--
-- Dziesięć telefonów naraz sprawdza supabase/tests/wizyta.mjs.

\set QUIET on
\pset tuples_only on
set client_min_messages = warning;
begin;
create schema wt;
create table wt.passed (n integer generated always as identity, label text);

create function wt.call(who uuid, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare
  f text := private.rpc_name(m);
  r jsonb;
  s text;
  msg text;
  d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  begin
    perform set_config('role', case when who is null then 'anon' else 'authenticated' end, true);
    execute format('select public.%I($1)', f) into r using p;
    perform set_config('role', 'none', true);
  exception when others then
    get stacked diagnostics s = returned_sqlstate, msg = message_text, d = pg_exception_detail;
    if s = 'P0001' then
      r := jsonb_build_object('error', jsonb_build_object('code', msg, 'details', d::jsonb));
    elsif s = '42501' then
      r := '{"error":{"code":"not_signed_in"}}';
    else
      raise exception '% % : % (%)', m, p, msg, s;
    end if;
  end;
  -- ślad po złych polach nie może przeciec do następnego wywołania w tej samej transakcji
  perform set_config('tapi.bad', '', true);
  return r;
end $$;

create function wt.eq(label text, got jsonb, want jsonb) returns void language plpgsql as $$
begin
  if got is distinct from want then
    raise exception E'NIE: %\n  jest:     %\n  ma być:   %', label, got, want;
  end if;
  insert into wt.passed (label) values (eq.label);
end $$;
/** Kod odmowy, a gdy trzeba, także powód. */
create function wt.no(label text, got jsonb, code text, details jsonb default null) returns void language plpgsql as $$
begin
  perform wt.eq(label, got #> '{error,code}', to_jsonb(code));
  if details is not null then
    perform wt.eq(label || ' (szczegóły)', (select jsonb_object_agg(k, got #> array['error', 'details', k]) from jsonb_object_keys(details) k), details);
  end if;
end $$;
/** Dokładnie te pola, które obiecuje kontrakt. */
create function wt.shape(label text, got jsonb, keys text) returns void language plpgsql as $$
begin
  perform wt.eq(label, (select jsonb_agg(k order by k) from jsonb_object_keys(got) k), (select jsonb_agg(k order by k) from unnest(string_to_array(keys, ' ')) k));
end $$;

/* ─── ludzie i lokale ─── */

create table wt.people (key text primary key, id uuid default gen_random_uuid());
insert into wt.people (key) values ('ola'), ('jan'), ('ewa'), ('zly'), ('nowy'), ('szef');
create function wt.p(k text) returns uuid language sql stable as $$ select id from wt.people where key = k $$;
insert into auth.users (id, email, raw_user_meta_data) select id, key || '@test.pl', jsonb_build_object('full_name', initcap(key) || ' Nowak') from wt.people;
update public.profiles set terms_version = private.cfg_text('terms', 'guest'), terms_at = now() where id in (select id from wt.people where key <> 'nowy');
update public.profiles set blocked_at = now(), blocked_reason = 'spam' where id = wt.p('zly');
insert into public.app_admins (user_id) values (wt.p('szef'));

create function wt.week(r text) returns jsonb language sql as $$ select jsonb_object_agg(d::text, r::jsonb) from generate_series(1, 7) d $$;
insert into public.venues (id, name, cat, cat_label, kind, slug, status, public_since, lat, lng, address, phone, week) values
  ('wt-a', 'Kawa Zawsze', 'kawa', 'Kawa', 'cafe', 'wt-a', 'verified', now(), 50.0600, 19.9400, 'Długa 1', '+48 123 456 789', wt.week('[{"open":"00:00","close":"00:00"}]')),
  -- otwarte tylko za trzy dni
  ('wt-b', 'Bar Później', 'noc', 'Bar', 'bar', 'wt-b', 'verified', now(), 50.0500, 19.9500, 'Długa 2', null,
    wt.week('[]') || jsonb_build_object(extract(isodow from (now() at time zone 'Europe/Warsaw')::date + 3)::text, '[{"open":"12:00","close":"18:00"}]'::jsonb)),
  ('wt-c', 'Szkic', 'kawa', 'Kawa', 'cafe', 'wt-c', 'draft', null, 50.0700, 19.9600, 'Długa 3', null, wt.week('[]'));
insert into public.venue_members (venue_id, user_id, role) values ('wt-a', wt.p('ewa'), 'owner'), ('wt-c', wt.p('ewa'), 'owner');
insert into public.plan_periods (venue_id, plan, by, ends_at) values ('wt-a', 'pro', 'paid', now() + interval '1 year');
insert into public.stands (venue_id, type, code) values ('wt-a', 'stand', 'AAAA2222'), ('wt-b', 'qr', 'BBBB2222'), ('wt-c', 'qr', 'CCCC2222');
with o as (insert into public.stand_orders (venue_id, status, quantity, color, delivery, address, items_grosze, shipping_grosze)
  values ('wt-a', 'shipped', 1, 'black', 'courier', '{}', 9900, 1900) returning id)
update public.stands set order_id = (select id from o) where code = 'AAAA2222';

create table wt.offer (key text primary key, id uuid default gen_random_uuid());
insert into wt.offer (key) values ('ciastko'), ('gratis'), ('ostatnia'), ('okno'), ('szkic'), ('koniec'), ('zamkniete'), ('raz');
create function wt.o(k text) returns text language sql stable as $$ select id::text from wt.offer where key = k $$;
create function wt.l(t text) returns jsonb language sql as $$ select jsonb_build_object('pl', t, 'en', t, 'it', t) $$;
insert into public.offers (id, venue_id, title, reward, cost, stock, per_guest, valid_from, valid_to, time_window, published_at, created_at) values
  (wt.o('ciastko')::uuid, 'wt-a', wt.l('Ciastko'), '{"type":"gift"}', 80, null, null, null, null, null, now(), now() - interval '1 hour'),
  (wt.o('gratis')::uuid, 'wt-a', wt.l('Woda'), '{"type":"gift"}', 0, null, null, null, null, null, now(), now() - interval '2 hours'),
  (wt.o('ostatnia')::uuid, 'wt-a', wt.l('Ostatnia'), '{"type":"percent","percent":20}', 10, 1, null, null, null, null, now(), now() - interval '3 hours'),
  (wt.o('okno')::uuid, 'wt-a', wt.l('Okno'), '{"type":"gift"}', 10, null, null, null, null,
    jsonb_build_object('days', jsonb_build_array(extract(isodow from (now() at time zone 'Europe/Warsaw')::date + 3)::integer), 'from', '10:00', 'to', '12:00'), now(), now() - interval '4 hours'),
  (wt.o('szkic')::uuid, 'wt-a', wt.l('Szkic'), '{"type":"gift"}', 10, null, null, null, null, null, null, now() - interval '5 hours'),
  (wt.o('koniec')::uuid, 'wt-a', wt.l('Koniec'), '{"type":"gift"}', 10, null, null, now() - interval '9 days', now() - interval '1 day', null, now(), now() - interval '6 hours'),
  (wt.o('raz')::uuid, 'wt-a', wt.l('Raz'), '{"type":"gift"}', 10, null, 1, null, null, null, now(), now() - interval '7 hours'),
  (wt.o('zamkniete')::uuid, 'wt-b', wt.l('Zamkniete'), '{"type":"gift"}', 10, null, null, null, null, null, now(), now() - interval '8 hours');
insert into public.booking_settings (venue_id, enabled, seats, max_party, auto_confirm_up_to) values ('wt-a', true, 10, 8, 4);

/* ─── bez uprawnień ─── */

do $$
declare m text;
begin
  foreach m in array array['tap.checkIn', 'tap.history', 'tap.fog', 'points.get', 'points.ledger', 'coupons.claim', 'coupons.status', 'coupons.cancel', 'coupons.mine',
    'bookings.create', 'bookings.mine', 'bookings.get', 'bookings.cancel', 'reviews.save', 'reviews.remove'] loop
    perform wt.no(m || ' bez konta', wt.call(null, m), 'not_signed_in');
    perform wt.no(m || ' po usunięciu konta', wt.call(gen_random_uuid(), m), 'not_signed_in');
    perform wt.no(m || ' po blokadzie', wt.call(wt.p('zly'), m), 'not_allowed', '{"reason":"blocked"}');
    perform wt.no(m || ' przed regulaminem', wt.call(wt.p('nowy'), m), 'not_allowed', '{"reason":"terms"}');
  end loop;
end $$;

/* ─── stuknięcia i punkty ─── */

do $$
declare
  ola uuid := wt.p('ola');
  r jsonb;
  k text := gen_random_uuid()::text;
  id text;
begin
  r := wt.call(null, 'tap.preview', '{"code":"aaaa-2222"}');
  perform wt.shape('tap.preview: pola', r, 'venue offer points nextTapAt');
  perform wt.eq('tap.preview: punkty za pierwszy raz', r -> 'points', '100');
  perform wt.eq('tap.preview: oferta na wierzch jest najtańsza', r #> '{offer,title,pl}', '"Woda"');
  perform wt.no('tap.preview: zły kod', wt.call(null, 'tap.preview', '{"code":"ZZZZ9999"}'), 'not_found');
  perform wt.no('tap.preview: szkic', wt.call(ola, 'tap.preview', '{"code":"CCCC2222"}'), 'not_allowed', '{"reason":"off"}');
  perform wt.eq('tap.preview: zespół nie dostaje punktów', wt.call(wt.p('ewa'), 'tap.preview', '{"code":"CCCC2222"}') -> 'points', '0');

  perform wt.no('tap.checkIn: bez kodu', wt.call(ola, 'tap.checkIn', '{"at":{"lat":1}}'), 'invalid', '{"fields":{"code":"required","at":"format"}}');
  perform wt.eq('tap.checkIn: zły kod jest zwracany, nie zgłaszany', wt.call(ola, 'tap.checkIn', jsonb_build_object('code', 'ZZZZ9999', 'onceKey', k)), '{"error":{"code":"not_found","details":{}}}');
  perform wt.eq('zły kod się liczy', (select to_jsonb(n) from public.rate_counters where bucket = 'codes' and subject = ola::text), '1');
  perform wt.no('tap.checkIn: za daleko', wt.call(ola, 'tap.checkIn', '{"code":"AAAA2222","at":{"lat":50.1,"lng":19.94,"accuracyM":20}}'), 'not_allowed', '{"reason":"too_far"}');
  perform wt.no('tap.checkIn: zamknięte', wt.call(ola, 'tap.checkIn', '{"code":"BBBB2222"}'), 'closed',
    jsonb_build_object('opensAt', private.iso(private.wall((now() at time zone 'Europe/Warsaw')::date + 3, '12:00', 'Europe/Warsaw'))));
  perform wt.no('tap.checkIn: szkic', wt.call(ola, 'tap.checkIn', '{"code":"CCCC2222"}'), 'not_allowed', '{"reason":"off"}');

  r := wt.call(ola, 'tap.checkIn', jsonb_build_object('code', 'AAAA2222', 'at', '{"lat":50.0601,"lng":19.9401,"accuracyM":20}'::jsonb, 'onceKey', k));
  perform wt.shape('tap.checkIn: pola', r, 'id at venue parts earned balance level levelUp streak visitNo fog offer test repeated');
  perform wt.eq('tap.checkIn: kawałki', r -> 'parts', '[{"reason":"visit","points":50},{"reason":"first_visit","points":50}]');
  perform wt.eq('tap.checkIn: stan i numer wizyty', jsonb_build_array(r -> 'earned', r -> 'balance', r -> 'visitNo', r -> 'test', r -> 'repeated', r #> '{fog,isNew}'), '[100,100,1,false,false,true]');
  perform wt.eq('tap.checkIn: poziom', r -> 'level', '{"level":1,"earned":100,"toNext":200}');
  perform wt.eq('tap.checkIn: seria', (r -> 'streak') - 'endsAt', '{"weeks":1,"thisWeek":true,"best":1}');
  perform wt.eq('tap.checkIn: wizytówka zna wizytę', r #> '{venue,visits}', '1');
  perform wt.eq('ten sam klucz, ten sam wynik', wt.call(ola, 'tap.checkIn', jsonb_build_object('code', 'AAAA2222', 'onceKey', k)), r);
  perform wt.eq('drugie stuknięcie zaraz potem niczego nie dodaje', (select jsonb_build_array(x -> 'repeated', x -> 'balance', x -> 'id') from wt.call(ola, 'tap.checkIn', '{"code":"AAAA2222"}') x), jsonb_build_array(true, 100, r -> 'id'));
  perform wt.eq('paczka doszła', (select to_jsonb(status) from public.stand_orders where venue_id = 'wt-a'), '"delivered"');

  update public.taps set at = at - interval '1 hour' where user_id = ola;
  perform wt.no('tap.checkIn: za wcześnie', wt.call(ola, 'tap.checkIn', '{"code":"AAAA2222"}'), 'too_soon', jsonb_build_object('nextAt', private.iso(now() + interval '19 hours')));
  perform wt.eq('tap.preview: kiedy znowu', wt.call(ola, 'tap.preview', '{"code":"AAAA2222"}') -> 'nextTapAt', to_jsonb(private.iso(now() + interval '19 hours')));

  -- trzeci tydzień z rzędu
  update public.taps set at = now() - interval '7 days' where user_id = ola;
  insert into public.taps (user_id, venue_id, at, visit_no, cell) values (ola, 'wt-a', now() - interval '14 days', 1, 'x');
  r := wt.call(ola, 'tap.checkIn', '{"code":"AAAA2222"}');
  perform wt.eq('seria 3 tygodni daje 30', r -> 'parts', '[{"reason":"visit","points":50},{"reason":"streak","points":30}]');
  perform wt.eq('seria po stuknięciu', (r -> 'streak') - 'endsAt', '{"weeks":3,"thisWeek":true,"best":3}');
  perform wt.eq('suma historii = stan', to_jsonb(private.balance(ola)), '180');

  r := wt.call(wt.p('ewa'), 'tap.checkIn', '{"code":"AAAA2222"}');
  perform wt.eq('zespół stuka na próbę', jsonb_build_array(r -> 'test', r -> 'earned', r -> 'parts', r -> 'balance'), '[true,0,[],0]');

  -- limit na dobę: osiem lokali
  insert into public.taps (user_id, venue_id, at, visit_no, cell) select wt.p('jan'), 'wt-b', now() - i * interval '1 hour', 1, 'x' from generate_series(1, 8) i;
  perform wt.no('tap.checkIn: osiem na dobę', wt.call(wt.p('jan'), 'tap.checkIn', '{"code":"AAAA2222"}'), 'limit', jsonb_build_object('what', 'taps', 'max', 8, 'retryAt', private.iso(now() + interval '12 hours')));
  delete from public.taps where user_id = wt.p('jan');

  for i in 1..9 loop perform wt.call(ola, 'tap.checkIn', '{"code":"ZZZZ9999"}'); end loop;
  perform wt.no('dziesięć złych kodów zamyka na godzinę', wt.call(ola, 'tap.checkIn', '{"code":"AAAA2222"}'), 'limit', '{"what":"code_attempts","max":10}');
  delete from public.rate_counters;

  r := wt.call(ola, 'tap.history', '{"limit":2}');
  perform wt.eq('tap.history: strona', jsonb_build_array(jsonb_array_length(r -> 'items'), r #> '{items,0,earned}'), '[2,80]');
  perform wt.shape('tap.history: pola', r #> '{items,0}', 'id at venue earned visitNo');
  r := wt.call(ola, 'tap.history', jsonb_build_object('limit', 2, 'cursor', r -> 'cursor'));
  perform wt.eq('tap.history: ostatnia strona', jsonb_build_array(jsonb_array_length(r -> 'items'), r -> 'cursor'), '[1,null]');
  perform wt.eq('tap.history: inny lokal', wt.call(ola, 'tap.history', '{"venueId":"wt-b"}'), '{"items":[],"cursor":null}');
  perform wt.no('zły kursor', wt.call(ola, 'tap.history', '{"cursor":"bzdura"}'), 'invalid', '{"fields":{"cursor":"format"}}');

  r := wt.call(ola, 'tap.fog');
  perform wt.shape('tap.fog: pola', r, 'cells places total');
  perform wt.eq('tap.fog: miejsce', (r #> '{places,0}') - 'lastAt', '{"venueId":"wt-a","lat":50.06,"lng":19.94,"visits":3}');

  r := wt.call(ola, 'points.get');
  perform wt.shape('points.get: pola', r, 'balance level streak visits places');
  perform wt.eq('points.get', jsonb_build_array(r -> 'balance', r #> '{level,level}', r -> 'visits', r -> 'places'), '[180,1,3,1]');
  r := wt.call(ola, 'points.ledger', '{"limit":3}');
  perform wt.eq('points.ledger: od najnowszych', (select jsonb_agg(x -> 'reason') from jsonb_array_elements(r -> 'items') x), '["streak","visit","first_visit"]');
  perform wt.shape('points.ledger: pola', r #> '{items,0}', 'id at points reason venue note');
  r := wt.call(ola, 'points.ledger', jsonb_build_object('limit', 3, 'cursor', r -> 'cursor'));
  perform wt.eq('points.ledger: następna strona', jsonb_build_array(jsonb_array_length(r -> 'items'), r #> '{items,0,reason}', r -> 'cursor'), '[1,"visit",null]');
  perform wt.eq('nowa osoba ma zera', (select x - 'level' from wt.call(wt.p('jan'), 'points.get') x), '{"balance":0,"streak":{"weeks":0,"thisWeek":false,"best":0,"endsAt":null},"visits":0,"places":0}');
end $$;

/* ─── kupony ─── */

do $$
declare
  ola uuid := wt.p('ola');
  jan uuid := wt.p('jan');
  r jsonb;
  c jsonb;
  k text := gen_random_uuid()::text;
begin
  r := wt.call(null, 'coupons.list', '{"venueId":"wt-a","near":{"lat":50.06,"lng":19.94}}');
  perform wt.eq('coupons.list bez konta: szkicu i skończonej nie ma', (select jsonb_agg(x #>> '{title,pl}' order by x #>> '{title,pl}') from jsonb_array_elements(r -> 'items') x), '["Ciastko","Okno","Ostatnia","Raz","Woda"]');
  perform wt.shape('coupons.list: pola', r #> '{items,0}', 'id venue title terms reward photo cost validTo window audience keep left my');
  perform wt.eq('coupons.list bez konta', (select jsonb_agg(distinct x #> '{my,why}') from jsonb_array_elements(r -> 'items') x), '["sign_in","window"]');
  r := wt.call(ola, 'coupons.list', '{"venueId":"wt-a"}');
  perform wt.eq('coupons.list: gotowe do odebrania na górze, okno na końcu', (select jsonb_agg(x #> '{title,pl}' order by i) from jsonb_array_elements(r -> 'items') with ordinality u(x, i)), '["Woda","Ostatnia","Raz","Ciastko","Okno"]');
  perform wt.eq('coupons.list: tylko dostępne', (select jsonb_agg(distinct x #> '{my,canClaim}') from jsonb_array_elements(wt.call(ola, 'coupons.list', '{"claimable":true}') -> 'items') x), '[true]');
  perform wt.eq('coupons.list: zamknięty lokal', wt.call(ola, 'coupons.list', '{"venueId":"wt-b"}') #> '{items,0,my}', '{"canClaim":false,"why":"closed","visits":0}');
  perform wt.no('coupons.list: złe miejsce', wt.call(null, 'coupons.list', '{"near":{"lat":500,"lng":1}}'), 'invalid', '{"fields":{"near":"format"}}');

  perform wt.no('coupons.claim: nie ma takiej', wt.call(ola, 'coupons.claim', '{"offerId":"x"}'), 'not_found');
  perform wt.no('coupons.claim: bez oferty', wt.call(ola, 'coupons.claim'), 'invalid');
  perform wt.no('coupons.claim: szkic', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('szkic'))), 'not_found');
  perform wt.no('coupons.claim: skończona', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('koniec'))), 'expired', jsonb_build_object('at', private.iso(now() - interval '1 day')));
  perform wt.no('coupons.claim: poza oknem', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('okno'))), 'closed',
    jsonb_build_object('opensAt', private.iso(private.wall((now() at time zone 'Europe/Warsaw')::date + 3, '10:00', 'Europe/Warsaw'))));
  perform wt.no('coupons.claim: lokal zamknięty', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('zamkniete'))), 'closed');
  perform wt.no('coupons.claim: za mało punktów', wt.call(jan, 'coupons.claim', jsonb_build_object('offerId', wt.o('ciastko'))), 'no_points', '{"need":80,"have":0}');
  perform wt.no('coupons.claim: za darmo dopiero po stuknięciu', wt.call(jan, 'coupons.claim', jsonb_build_object('offerId', wt.o('gratis'))), 'not_allowed', '{"reason":"needs_tap"}');

  c := wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('ciastko'), 'onceKey', k));
  perform wt.shape('coupons.claim: pola', c, 'id status offerId title terms reward venue cost token code createdAt expiresAt usedAt refunded keep window crew');
  perform wt.eq('coupons.claim', jsonb_build_array(c -> 'status', c -> 'cost', c -> 'refunded', c -> 'expiresAt', length(c ->> 'token') >= 32, length(c ->> 'code')),
    jsonb_build_array('active', 80, false, private.iso(now() + interval '15 minutes'), true, 6));
  perform wt.eq('punkty zeszły', wt.call(ola, 'points.get') -> 'balance', '100');
  perform wt.eq('ten sam klucz, ten sam kupon', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('ciastko'), 'onceKey', k)), c);
  perform wt.eq('ta sama oferta, ten sam kupon', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('ciastko'))), c);
  perform wt.eq('i dalej jedno obciążenie', wt.call(ola, 'points.get') -> 'balance', '100');
  perform wt.no('drugi naraz', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('gratis'))), 'conflict', jsonb_build_object('reason', 'already_open', 'id', c -> 'id'));

  perform wt.eq('coupons.status', wt.call(ola, 'coupons.status', jsonb_build_object('claimId', c -> 'id')), c);
  perform wt.no('coupons.status: cudzy', wt.call(jan, 'coupons.status', jsonb_build_object('claimId', c -> 'id')), 'not_found');
  perform wt.no('coupons.cancel: cudzy', wt.call(jan, 'coupons.cancel', jsonb_build_object('claimId', c -> 'id')), 'not_found');
  r := wt.call(ola, 'coupons.cancel', jsonb_build_object('claimId', c -> 'id'));
  perform wt.eq('coupons.cancel oddaje punkty', jsonb_build_array(r -> 'status', r -> 'refunded', r -> 'token', r -> 'code', wt.call(ola, 'points.get') -> 'balance'), '["cancelled",true,null,null,180]');
  perform wt.eq('coupons.cancel drugi raz: to samo, bez drugiego zwrotu', jsonb_build_array(wt.call(ola, 'coupons.cancel', jsonb_build_object('claimId', c -> 'id')), wt.call(ola, 'points.get') -> 'balance'), jsonb_build_array(r, 180));

  -- kupon po czasie, zanim zajrzał tu zegar
  c := wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('ostatnia')));
  perform wt.no('ostatnia sztuka zajęta', wt.call(jan, 'coupons.claim', jsonb_build_object('offerId', wt.o('ostatnia'))), 'full', '{"left":0}');
  update public.claims set expires_at = now() - interval '1 second' where id = (c ->> 'id')::uuid;
  perform wt.eq('sztuka wraca z chwilą końca', (select x -> 'left' from jsonb_array_elements(wt.call(null, 'coupons.list', '{"venueId":"wt-a"}') -> 'items') x where x ->> 'id' = wt.o('ostatnia')), '1');
  perform wt.eq('stan zna zwrot, choć nikt go nie zapisał', to_jsonb(private.balance(ola)), '180');
  perform wt.no('oddać po czasie się nie da', wt.call(ola, 'coupons.cancel', jsonb_build_object('claimId', c -> 'id')), 'expired');
  r := wt.call(ola, 'coupons.status', jsonb_build_object('claimId', c -> 'id'));
  perform wt.eq('coupons.status po czasie', jsonb_build_array(r -> 'status', r -> 'refunded', r -> 'token'), '["expired",true,null]');
  perform wt.eq('zwrot zapisany raz', (select to_jsonb(count(*)) from public.points_ledger where claim_id = (c ->> 'id')::uuid and reason = 'refund'), '1');
  perform wt.eq('wiadomość o zwrocie', (select jsonb_agg(body) from public.notifications where user_id = ola and kind = 'claim_refunded'), '["10 pkt za „Ostatnia” masz znowu na koncie."]');

  -- jeden raz na gościa
  c := wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('raz')));
  update public.claims set status = 'used', used_at = now(), ended_at = now(), used_by = wt.p('ewa') where id = (c ->> 'id')::uuid;
  perform wt.eq('coupons.status: wykorzystany', (select jsonb_build_array(x -> 'status', x -> 'usedAt', x -> 'refunded', x -> 'code') from wt.call(ola, 'coupons.status', jsonb_build_object('claimId', c -> 'id')) x), jsonb_build_array('used', private.iso(now()), false, null));
  perform wt.no('coupons.cancel: wykorzystany', wt.call(ola, 'coupons.cancel', jsonb_build_object('claimId', c -> 'id')), 'already_used', jsonb_build_object('at', private.iso(now())));
  perform wt.no('raz na gościa', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('raz'))), 'limit', '{"what":"offer_per_guest","max":1}');

  -- pięć na dobę
  for i in 1..2 loop
    c := wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('gratis')));
    perform wt.call(ola, 'coupons.cancel', jsonb_build_object('claimId', c -> 'id'));
  end loop;
  perform wt.no('szósty na dobę', wt.call(ola, 'coupons.claim', jsonb_build_object('offerId', wt.o('gratis'))), 'limit', jsonb_build_object('what', 'claims', 'max', 5, 'retryAt', private.iso(now() + interval '24 hours')));

  r := wt.call(ola, 'coupons.mine', '{"status":"used"}');
  perform wt.eq('coupons.mine: wykorzystane', jsonb_build_array(jsonb_array_length(r -> 'items'), r -> 'cursor'), '[1,null]');
  r := wt.call(ola, 'coupons.mine', '{"limit":4}');
  r := wt.call(ola, 'coupons.mine', jsonb_build_object('limit', 4, 'cursor', r -> 'cursor'));
  perform wt.eq('coupons.mine: druga strona', jsonb_build_array(jsonb_array_length(r -> 'items'), r -> 'cursor'), '[1,null]');
  perform wt.no('coupons.mine: nieznany status', wt.call(ola, 'coupons.mine', '{"status":"nowy"}'), 'invalid');
  perform wt.eq('stan = historia', wt.call(ola, 'points.get') -> 'balance', (select to_jsonb(sum(points)) from public.points_ledger where user_id = ola));

  -- plan BASE mieści jedną ofertę: zostaje najnowsza
  update public.plan_periods set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where venue_id = 'wt-a';
  perform wt.eq('mniejszy plan wstrzymuje starsze oferty', (select jsonb_agg(x #> '{title,pl}') from jsonb_array_elements(wt.call(null, 'coupons.list', '{"venueId":"wt-a"}') -> 'items') x), '["Ciastko"]');
  perform wt.eq('i mówi o tym status', to_jsonb(private.offer_status(wt.o('gratis')::uuid)), '"paused"');
  update public.plan_periods set starts_at = now() - interval '1 day', ends_at = now() + interval '1 year' where venue_id = 'wt-a';
end $$;

/* ─── rezerwacje ─── */

do $$
declare
  ola uuid := wt.p('ola');
  jan uuid := wt.p('jan');
  tomorrow text := to_char((now() at time zone 'Europe/Warsaw')::date + 1, 'YYYY-MM-DD');
  args jsonb := jsonb_build_object('venueId', 'wt-a', 'date', tomorrow, 'time', '19:00', 'party', 4, 'name', '  Ola   Nowak ', 'phone', '+48 600 100 200', 'note', 'Przy oknie');
  r jsonb;
  b jsonb;
  big jsonb;
  k text := gen_random_uuid()::text;
begin
  r := wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-a', 'date', tomorrow, 'party', 2));
  perform wt.eq('bookings.slots: otwarte', r -> 'open', 'true');
  perform wt.eq('bookings.slots: 19:00 wolna', (select x - 'startsAt' from jsonb_array_elements(r -> 'slots') x where x ->> 'time' = '19:00'), '{"time":"19:00","state":"free"}');
  perform wt.no('bookings.slots: szkic', wt.call(ola, 'bookings.slots', jsonb_build_object('venueId', 'wt-c', 'date', tomorrow, 'party', 2)), 'not_found');
  perform wt.no('bookings.slots: złe pola naraz', wt.call(null, 'bookings.slots', '{"venueId":"wt-a","date":"2027-02-30","party":9}'), 'invalid', '{"fields":{"date":"format","party":"too_big"}}');
  perform wt.eq('bookings.slots: lokal bez rezerwacji', wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-b', 'date', tomorrow, 'party', 2)), '{"slots":[],"open":false}');
  perform wt.eq('bookings.slots: za daleko', wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-a', 'date', to_char(now() + interval '70 days', 'YYYY-MM-DD'), 'party', 2)), '{"slots":[],"open":true}');

  perform wt.no('bookings.create: nie ma lokalu', wt.call(ola, 'bookings.create', args || '{"venueId":"nic"}'), 'not_found');
  perform wt.no('bookings.create: wyłączone', wt.call(ola, 'bookings.create', args || '{"venueId":"wt-b"}'), 'not_allowed', '{"reason":"off"}');
  perform wt.no('bookings.create: złe pola naraz', wt.call(ola, 'bookings.create', '{"venueId":"wt-a","date":"2020-01-01","time":"25:00","party":0,"phone":"abc"}'), 'invalid',
    '{"fields":{"date":"in_past","time":"format","party":"too_small","name":"required","phone":"format"}}');
  perform wt.no('bookings.create: godzina spoza listy', wt.call(ola, 'bookings.create', args || '{"time":"19:07"}'), 'invalid', '{"fields":{"time":"unknown"}}');

  b := wt.call(ola, 'bookings.create', args || jsonb_build_object('onceKey', k));
  perform wt.shape('bookings.create: pola', b, 'id status date time startsAt endsAt party name phone note reason cancelledBy createdAt venue canCancel');
  perform wt.eq('bookings.create: od razu przyjęta', jsonb_build_array(b -> 'status', b -> 'name', b -> 'canCancel', b -> 'date', b #> '{venue,address}'), jsonb_build_array('confirmed', 'Ola Nowak', true, tomorrow, 'Długa 1'));
  perform wt.eq('ten sam klucz, jedna rezerwacja', wt.call(ola, 'bookings.create', args || jsonb_build_object('onceKey', k)), b);
  perform wt.no('nachodzi na moją', wt.call(ola, 'bookings.create', args || '{"time":"20:00"}'), 'conflict', jsonb_build_object('reason', 'already_open', 'id', b -> 'id'));
  perform wt.eq('zespół wie', (select to_jsonb(body) from public.notifications where user_id = wt.p('ewa') and kind = 'biz_booking_new'),
    to_jsonb((select private.fill(private.cfg_text('notifications', 'biz_booking_new', 'body', 'pl'), private.booking_vars((b ->> 'id')::uuid), 'pl'))));
  perform wt.eq('bookings.slots: przy 4 z 10 zostaje mało', (select x -> 'state' from jsonb_array_elements(wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-a', 'date', tomorrow, 'party', 2)) -> 'slots') x where x ->> 'time' = '18:00'), '"few"');
  perform wt.no('bookings.create: pełne', wt.call(jan, 'bookings.create', args || '{"party":7}'), 'full', '{"left":6}');
  big := wt.call(jan, 'bookings.create', args || '{"party":6,"name":"Jan"}');
  perform wt.eq('większa grupa czeka na zgodę', big -> 'status', '"pending"');
  perform wt.eq('bookings.slots: pełne', (select x -> 'state' from jsonb_array_elements(wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-a', 'date', tomorrow, 'party', 1)) -> 'slots') x where x ->> 'time' = '19:00'), '"full"');

  -- prośba bez odpowiedzi przestaje trzymać miejsca z chwilą końca, zanim zajrzy tu zegar
  update public.bookings set answer_by = now() where id = (big ->> 'id')::uuid;
  perform wt.eq('bookings.get: wygasła', (select jsonb_build_array(x -> 'status', x -> 'canCancel') from wt.call(jan, 'bookings.get', jsonb_build_object('bookingId', big -> 'id')) x), '["expired",false]');
  perform wt.no('bookings.cancel: wygasła', wt.call(jan, 'bookings.cancel', jsonb_build_object('bookingId', big -> 'id')), 'not_allowed', '{"reason":"state"}');
  perform wt.eq('i oddaje miejsca', to_jsonb(private.seats_taken('wt-a', (b ->> 'startsAt')::timestamptz, (b ->> 'endsAt')::timestamptz)), '4');
  perform wt.eq('bookings.mine: jest w minionych', wt.call(jan, 'bookings.mine', '{"when":"past"}') #> '{items,0,id}', big -> 'id');

  perform wt.call(ola, 'bookings.create', args || '{"time":"10:00"}');
  perform wt.call(ola, 'bookings.create', args || '{"time":"13:00"}');
  perform wt.no('trzy naraz to limit', wt.call(ola, 'bookings.create', args || '{"time":"16:00"}'), 'limit', '{"what":"bookings","max":3}');
  r := wt.call(ola, 'bookings.mine', '{"when":"upcoming","limit":2}');
  perform wt.eq('bookings.mine: od najbliższej', (select jsonb_agg(x -> 'time') from jsonb_array_elements(r -> 'items') x), '["10:00","13:00"]');
  r := wt.call(ola, 'bookings.mine', jsonb_build_object('when', 'upcoming', 'limit', 2, 'cursor', r -> 'cursor'));
  perform wt.eq('bookings.mine: druga strona', jsonb_build_array(r #> '{items,0,time}', r -> 'cursor'), '["19:00",null]');
  perform wt.no('bookings.mine: bez when', wt.call(ola, 'bookings.mine'), 'invalid', '{"fields":{"when":"required"}}');

  perform wt.no('bookings.get: cudza', wt.call(jan, 'bookings.get', jsonb_build_object('bookingId', b -> 'id')), 'not_found');
  perform wt.no('bookings.cancel: cudza', wt.call(jan, 'bookings.cancel', jsonb_build_object('bookingId', b -> 'id')), 'not_found');
  r := wt.call(ola, 'bookings.cancel', jsonb_build_object('bookingId', b -> 'id'));
  perform wt.eq('bookings.cancel', jsonb_build_array(r -> 'status', r -> 'cancelledBy', r -> 'canCancel'), '["cancelled","guest",false]');
  perform wt.eq('bookings.cancel drugi raz: to samo', wt.call(ola, 'bookings.cancel', jsonb_build_object('bookingId', b -> 'id')), r);
  perform wt.eq('zespół dostał jedną wiadomość', (select to_jsonb(count(*)) from public.notifications where user_id = wt.p('ewa') and kind = 'biz_booking_cancelled'), '1');

  perform wt.shape('biz_booking_view: pola', private.biz_booking_view((b ->> 'id')::uuid), 'id status date time startsAt endsAt party name phone note reason cancelledBy createdAt source staffNote next');
  perform wt.eq('dokąd z przyjętej przed początkiem', private.biz_booking_view((select id from public.bookings where user_id = ola and time = '10:00')) -> 'next',
    case when now() >= (select starts_at from public.bookings where user_id = ola and time = '10:00') - interval '1 hour' then '["arrived","cancelled"]' else '["cancelled"]' end::jsonb);
  perform private.cancel_future_bookings(ola);
  perform wt.eq('usunięcie konta odwołuje przyszłe', wt.call(ola, 'bookings.mine', '{"when":"upcoming"}'), '{"items":[],"cursor":null}');

  -- własne godziny stolików i „Zamknięte dziś”
  update public.booking_settings set hours = wt.week('[{"open":"12:00","close":"15:00"}]') where venue_id = 'wt-a';
  perform wt.eq('własne godziny stolików', (select jsonb_agg(x -> 'time') from jsonb_array_elements(wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-a', 'date', tomorrow, 'party', 2)) -> 'slots') x), '["12:00","12:30","13:00","13:30","14:00"]');
  perform wt.no('poza nimi zamknięte', wt.call(ola, 'bookings.create', args), 'closed', jsonb_build_object('opensAt', private.iso(private.wall(tomorrow::date + 1, '12:00', 'Europe/Warsaw'))));
  update public.venues set closed_on = tomorrow::date where id = 'wt-a';
  perform wt.eq('zamknięty dzień nie ma stolików', wt.call(null, 'bookings.slots', jsonb_build_object('venueId', 'wt-a', 'date', tomorrow, 'party', 2)), '{"slots":[],"open":false}');
  update public.venues set closed_on = null where id = 'wt-a';
end $$;

/* ─── opinie ─── */

do $$
declare
  ola uuid := wt.p('ola');
  r jsonb;
  s jsonb;
begin
  perform wt.no('reviews.save: bez stuknięcia', wt.call(wt.p('jan'), 'reviews.save', '{"venueId":"wt-a","stars":5,"text":"Bardzo dobra kawa"}'), 'not_allowed', '{"reason":"needs_tap"}');
  perform wt.no('reviews.save: własny lokal', wt.call(wt.p('ewa'), 'reviews.save', '{"venueId":"wt-a","stars":5,"text":"Bardzo dobra kawa"}'), 'not_allowed', '{"reason":"own_venue"}');
  perform wt.no('reviews.save: cudzy szkic', wt.call(ola, 'reviews.save', '{"venueId":"wt-c","stars":5,"text":"Bardzo dobra kawa"}'), 'not_found');
  perform wt.no('reviews.save: złe pola naraz', wt.call(ola, 'reviews.save', '{"venueId":"wt-a","stars":6,"text":"krótko"}'), 'invalid', '{"fields":{"stars":"too_big","text":"too_short"}}');
  r := wt.call(ola, 'reviews.save', '{"venueId":"wt-a","stars":5,"text":"Bardzo dobra kawa"}');
  perform wt.shape('reviews.save: pola', r, 'id stars text author visitedOn at mine reply');
  perform wt.eq('reviews.save', r - 'id', jsonb_build_object('stars', 5, 'text', 'Bardzo dobra kawa', 'author', 'Ola', 'visitedOn', to_char(now() at time zone 'Europe/Warsaw', 'YYYY-MM-DD'), 'at', private.iso(now()), 'mine', true, 'reply', null));
  update public.reviews set reply_text = 'Dziękujemy', reply_at = now() where id = (r ->> 'id')::uuid;
  s := wt.call(ola, 'reviews.save', '{"venueId":"wt-a","stars":4,"text":"Bardzo dobra kawa"}');
  perform wt.eq('zmiana to ta sama opinia', jsonb_build_array(s -> 'id', s -> 'stars', s #> '{reply,text}'), jsonb_build_array(r -> 'id', 4, 'Dziękujemy'));
  perform wt.eq('jedna wiadomość do zespołu', (select to_jsonb(count(*)) from public.notifications where user_id = wt.p('ewa') and kind = 'biz_review_new'), '1');

  s := wt.call(null, 'reviews.list', '{"venueId":"wt-a"}');
  perform wt.eq('reviews.list bez konta', jsonb_build_array(jsonb_array_length(s -> 'items'), s #> '{items,0,mine}', s #> '{items,0,author}', s -> 'cursor'), '[1,false,"Ola",null]');
  perform wt.no('reviews.list: szkic', wt.call(null, 'reviews.list', '{"venueId":"wt-c"}'), 'not_found');
  perform wt.eq('reviews.list: szkic dla zespołu', wt.call(wt.p('ewa'), 'reviews.list', '{"venueId":"wt-c"}'), '{"items":[],"cursor":null}');
  perform wt.eq('reviews.remove: cudza zostaje', wt.call(wt.p('jan'), 'reviews.remove', jsonb_build_object('reviewId', r -> 'id')), '{"ok":true}');
  perform wt.eq('…naprawdę', (select to_jsonb(count(*)) from public.reviews where venue_id = 'wt-a'), '1');
  perform wt.eq('reviews.remove', wt.call(ola, 'reviews.remove', jsonb_build_object('reviewId', r -> 'id')), '{"ok":true}');
  perform wt.eq('nie ma jej', wt.call(null, 'reviews.list', '{"venueId":"wt-a"}'), '{"items":[],"cursor":null}');
  update public.feature_flags set is_on = false where key = 'reviews';
  perform wt.no('reviews.save: wyłączone', wt.call(ola, 'reviews.save', '{"venueId":"wt-a","stars":5,"text":"Bardzo dobra kawa"}'), 'not_allowed', '{"reason":"off"}');
end $$;

/* ─── klocki nie są na zewnątrz ─── */

select wt.eq('żaden klocek z private nie jest dla telefonu', to_jsonb(count(*)), '0') from pg_catalog.pg_proc p
 where p.pronamespace = 'private'::regnamespace and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
   and p.proname in ('balance', 'add_points', 'give_back', 'close_claim', 'expire_claims', 'claim_view', 'offer_view', 'booking_view', 'biz_booking_view', 'cancel_future_bookings', 'tap_result');

select 'wizyta: ' || count(*) || ' sprawdzeń, wszystkie dobre' from wt.passed;
rollback;
