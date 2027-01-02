-- Dzień pracy lokalu: każda metoda z 0013 wywołana tak, jak robi to telefon (rola authenticated, token w ustawieniu).
--   psql -h 127.0.0.1 -p 55432 -U postgres -d <świeża baza z migracjami> -v ON_ERROR_STOP=1 -q -f supabase/tests/firma-dzien.sql
-- Niczego nie zostawia: pierwsza część jest w jednej transakcji, na końcu cofniętej. Druga, z dwoma telefonami naraz,
-- musi zapisywać naprawdę (przez dblink), więc sprząta po sobie sama.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
set local client_min_messages = warning;

-- goły Postgres nie ma magazynu plików; w Supabase te dwie linie nic nie robią
create schema if not exists storage;
create table if not exists storage.objects (bucket_id text, name text, owner_id text);

create function pg_temp.call(who text, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare
  r jsonb;
  d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce((select u.id::text from auth.users u where u.email = who || '@test.pl'), ''), true);
  perform set_config('tapi.bad', '', true);
  perform set_config('role', 'authenticated', true);
  begin
    execute format('select public.%I($1)', 'api_' || lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'))) into r using p;
  exception when raise_exception then
    get stacked diagnostics d = pg_exception_detail;
    r := jsonb_build_object('refused', sqlerrm, 'details', d::jsonb);
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.eq(what text, got jsonb, want jsonb) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception E'%\n  jest:   %\n  ma być: %', what, got, want; end if;
end $$;
create function pg_temp.no(what text, got jsonb, code text, part jsonb default '{}') returns void language plpgsql as $$
begin
  if got ->> 'refused' is distinct from code or not got -> 'details' @> part then raise exception E'%\n  jest:   %\n  ma być: % %', what, got, code, part; end if;
end $$;
create function pg_temp.keys(j jsonb) returns text language sql as $$ select string_agg(k, ',' order by k) from jsonb_object_keys(j) k $$;
create temp table t (k text primary key, v jsonb);
create function pg_temp.put(k text, v jsonb) returns jsonb language sql as $$ insert into t values (k, v) on conflict (k) do update set v = excluded.v returning v $$;
create function pg_temp.v(name text) returns text language sql as $$ select v ->> 'id' from t where k = name $$;
create function pg_temp.at(name text, more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('venueId', pg_temp.v(name)) || more $$;

/* ─── ludzie ─── */
insert into auth.users (id, email) select gen_random_uuid(), n || '@test.pl' from unnest(array['ania', 'celina', 'bartek', 'obcy', 'admin', 'olek']) n;
update public.profiles p set name = initcap(split_part(u.email, '@', 1)) || ' Nowak', locale = 'pl', terms_version = private.cfg_text('terms', 'guest')
  from auth.users u where u.id = p.id and u.email like '%@test.pl';
insert into public.app_admins (user_id) select id from auth.users where email = 'admin@test.pl';

do $$
declare
  x jsonb;
  y jsonb;
  v text;
  place jsonb := '{"name":"Zorza Północna","kind":"cafe","address":"ul. Józefa 5, Kraków","lat":50.0510,"lng":19.9450}';
  week jsonb := '{"1":[{"open":"00:00","close":"00:00"}],"2":[{"open":"00:00","close":"00:00"}],"3":[{"open":"00:00","close":"00:00"}],"4":[{"open":"00:00","close":"00:00"}],"5":[{"open":"00:00","close":"00:00"}],"6":[{"open":"00:00","close":"00:00"}],"7":[{"open":"00:00","close":"00:00"}]}';
  biz_terms text := private.cfg_text('terms', 'biz');
  key uuid := gen_random_uuid();
  today date := private.work_day(now(), 'Europe/Warsaw');
  cal date := (now() at time zone 'Europe/Warsaw')::date;
  mine text;
  offer uuid;
  c uuid;
begin
  /* ─── lokal: szkic → prośba → na mapie ─── */
  perform pg_temp.no('bez konta', pg_temp.call('nikt', 'biz.venues.mine'), 'not_signed_in');
  perform pg_temp.eq('nic jeszcze', pg_temp.call('ania', 'biz.venues.mine'), '[]');
  perform pg_temp.no('zły lokal', pg_temp.call('ania', 'biz.venues.create', '{"name":" ","kind":"zamek","address":"x","lat":10}'), 'invalid',
    '{"fields":{"name":"required","kind":"unknown","lng":"required"}}');
  x := pg_temp.call('ania', 'biz.venues.create', place || jsonb_build_object('onceKey', key));
  perform pg_temp.put('zorza', x);
  perform pg_temp.eq('szkic', jsonb_build_array(x -> 'status', x -> 'slug', x -> 'role', x -> 'plan', x #> '{open,why}'), '["draft","zorza-polnocna","owner","base","no_hours"]');
  perform pg_temp.eq('ta sama próba, ten sam lokal', pg_temp.call('ania', 'biz.venues.create', place || jsonb_build_object('onceKey', key)) -> 'id', x -> 'id');
  v := x ->> 'id';
  perform pg_temp.eq('jeden wiersz', (select to_jsonb(count(*)) from public.venues where name = 'Zorza Północna'), '1');
  perform pg_temp.eq('kod do wydruku', (select to_jsonb(count(*)) from public.stands where venue_id = v and type = 'qr'), '1');
  perform pg_temp.eq('szkicu nikt nie znajdzie', pg_temp.call('obcy', 'biz.venues.search', '{"q":"zorza"}'), '[]');
  perform pg_temp.no('bez godzin', pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza')), 'invalid', '{"fields":{"week":"required"}}');
  update public.venues z set week = place.w from (select week as w) place where z.id = v;
  perform pg_temp.eq('dokończ wizytówkę', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"finish_card"}');
  perform pg_temp.no('stary regulamin', pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza', '{"termsVersion":"stary","phone":"600 100 200","message":""}')), 'conflict', '{"reason":"changed"}');
  perform pg_temp.no('cudzy dokument', pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza', jsonb_build_object('termsVersion', biz_terms, 'phone', '600 100 200', 'message', '', 'document', 'private/document/0123456789abcdef.jpg'))),
    'invalid', '{"fields":{"document":"unknown"}}');
  insert into storage.objects (bucket_id, name, owner_id) select 'private', 'document/0123456789abcdef.jpg', id::text from auth.users where email = 'ania@test.pl';
  perform pg_temp.no('obcy nie wysyła', pg_temp.call('obcy', 'biz.venues.submit', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  x := pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza', jsonb_build_object('termsVersion', biz_terms, 'phone', '600 100 200', 'message', 'Dzień dobry', 'document', 'private/document/0123456789abcdef.jpg', 'onceKey', gen_random_uuid())));
  perform pg_temp.eq('wysłany', jsonb_build_array(x -> 'status', x -> 'inReview'), '["pending",true]');
  perform pg_temp.no('drugi raz', pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza', jsonb_build_object('termsVersion', biz_terms, 'phone', '600 100 200', 'message', ''))), 'conflict', '{"reason":"already_open"}');
  perform pg_temp.eq('w kolejce', (select to_jsonb(count(*)) from public.queue_items q where q.kind = 'venue' and q.status = 'open' and q.venue_id = v), '1');
  perform pg_temp.eq('czeka na TAPI', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"waiting_for_tapi"}');
  -- to, co robi zgoda admina
  update public.venue_applications set status = 'accepted', decided_at = now() where venue_id = v;
  update public.queue_items set status = 'approved' where venue_id = v;
  update public.venues set status = 'verified', public_since = now() - interval '40 days' where id = v;
  perform pg_temp.no('sprawdzonego się nie wysyła', pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza')), 'not_allowed', '{"reason":"state"}');
  perform pg_temp.no('taki już jest', pg_temp.call('obcy', 'biz.venues.create', place), 'conflict', jsonb_build_object('reason', 'duplicate_venue', 'id', v));
  x := pg_temp.call('obcy', 'biz.venues.search', '{"q":"polnocna jozefa"}');
  perform pg_temp.eq('znaleziony bez ogonków, ma właściciela', jsonb_build_array(jsonb_array_length(x), x #> '{0,id}', x #> '{0,claimable}'), jsonb_build_array(1, v, false));
  perform pg_temp.eq('kształt wyniku', to_jsonb(pg_temp.keys(x -> 0)), '"address,claimable,cover,currency,hue,id,kind,kindName,lat,listed,lng,logo,name,phone,sample,slug"');
  perform pg_temp.no('ma właściciela', pg_temp.call('obcy', 'biz.venues.claim', pg_temp.at('zorza')), 'conflict', '{"reason":"already_claimed"}');

  /* ─── „To mój lokal” ─── */
  mine := private.new_venue('Stara Prasownia', 'bar', 'ul. Szeroka 1', 50.05, 19.94, null, week, 'verified');
  perform pg_temp.put('prasownia', jsonb_build_object('id', mine));
  perform pg_temp.eq('do wzięcia', pg_temp.call('olek', 'biz.venues.search', '{"q":"prasownia"}') #> '{0,claimable}', 'true');
  perform pg_temp.no('bez telefonu', pg_temp.call('olek', 'biz.venues.claim', pg_temp.at('prasownia', jsonb_build_object('termsVersion', biz_terms))), 'invalid', '{"fields":{"phone":"required"}}');
  x := pg_temp.call('olek', 'biz.venues.claim', pg_temp.at('prasownia', jsonb_build_object('termsVersion', biz_terms, 'phone', '+48 600 100 200', 'message', 'To mój bar')));
  perform pg_temp.eq('czeka', jsonb_build_array(x -> 'access', x -> 'role', to_jsonb(pg_temp.keys(x))), '["waiting","owner","access,cover,currency,hue,id,kind,kindName,listed,logo,name,plan,role,sample,slug,status"]');
  perform pg_temp.no('drugi raz', pg_temp.call('olek', 'biz.venues.claim', pg_temp.at('prasownia')), 'conflict', '{"reason":"already_open"}');
  perform pg_temp.eq('na liście', pg_temp.call('olek', 'biz.venues.mine') #> '{0,access}', '"waiting"');
  perform pg_temp.no('czekanie nie daje praw', pg_temp.call('olek', 'biz.today.get', pg_temp.at('prasownia')), 'not_allowed', '{"reason":"role"}');
  update public.venue_applications set status = 'rejected', decided_at = now() where venue_id = mine;
  perform pg_temp.eq('odmowa widoczna', pg_temp.call('olek', 'biz.venues.mine') #> '{0,access}', '"refused"');
  update public.venue_applications set decided_at = now() - interval '31 days' where venue_id = mine;
  perform pg_temp.eq('po 30 dniach nie', pg_temp.call('olek', 'biz.venues.mine'), '[]');
  perform pg_temp.no('nie ma takiego', pg_temp.call('olek', 'biz.venues.claim', '{"venueId":"nic"}'), 'not_found');

  /* ─── zespół ─── */
  perform pg_temp.no('zła rola', pg_temp.call('ania', 'biz.team.invite', pg_temp.at('zorza', '{"role":"szef"}')), 'invalid', '{"fields":{"role":"unknown"}}');
  x := pg_temp.call('ania', 'biz.team.invite', pg_temp.at('zorza', '{"role":"staff"}'));
  perform pg_temp.eq('zaproszenie', to_jsonb(pg_temp.keys(x)), '"code,expiresAt,id,role"');
  perform pg_temp.no('BASE mieści dwie osoby', pg_temp.call('ania', 'biz.team.invite', pg_temp.at('zorza', '{"role":"staff"}')), 'limit', '{"what":"team","max":2}');
  perform pg_temp.eq('unieważnione', pg_temp.call('ania', 'biz.team.cancelInvite', pg_temp.at('zorza', jsonb_build_object('inviteId', x -> 'id'))), '{"ok":true}');
  perform pg_temp.eq('zły kod wraca jako wynik, żeby licznik został', pg_temp.call('celina', 'biz.team.join', jsonb_build_object('code', x -> 'code')) #> '{error,code}', '"not_found"');
  perform pg_temp.eq('policzony', (select to_jsonb(n) from public.rate_counters where bucket = 'codes' and subject = (select id::text from auth.users where email = 'celina@test.pl')), '1');
  x := pg_temp.call('ania', 'biz.team.invite', pg_temp.at('zorza', '{"role":"staff"}'));
  y := pg_temp.call('celina', 'biz.team.join', jsonb_build_object('code', lower(x ->> 'code')));
  perform pg_temp.eq('dołączyła', jsonb_build_array(y -> 'id', y -> 'role', y -> 'access'), jsonb_build_array(v, 'staff', 'active'));
  perform pg_temp.eq('właścicielka wie', (select to_jsonb(n.title) from public.notifications n join auth.users u on u.id = n.user_id where u.email = 'ania@test.pl' and n.kind = 'biz_team_joined'), '"Celina dołącza do zespołu"');
  perform pg_temp.no('kod działa raz', pg_temp.call('bartek', 'biz.team.join', jsonb_build_object('code', x -> 'code')), 'expired');
  perform pg_temp.no('już w zespole', pg_temp.call('celina', 'biz.team.join', jsonb_build_object('code', x -> 'code')), 'conflict', '{"reason":"already_member"}');
  update public.venue_members set since = now() - interval '1 hour' where venue_id = v and role = 'owner';
  x := pg_temp.call('celina', 'biz.team.list', pg_temp.at('zorza'));
  perform pg_temp.eq('lista', jsonb_build_array(jsonb_array_length(x -> 'members'), x #> '{members,0,role}', x #> '{members,1,me}', x -> 'invites', to_jsonb(pg_temp.keys(x #> '{members,0}'))), '[2,"owner",true,[],"id,me,person,role,since"]');
  perform pg_temp.no('obcy nie widzi zespołu', pg_temp.call('obcy', 'biz.team.list', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.put('ania', x #> '{members,0}');
  perform pg_temp.put('celina', x #> '{members,1}');
  perform pg_temp.no('obsługa nie zaprasza', pg_temp.call('celina', 'biz.team.invite', pg_temp.at('zorza', '{"role":"staff"}')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('ani nie unieważnia', pg_temp.call('celina', 'biz.team.cancelInvite', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('ani nie wyrzuca', pg_temp.call('celina', 'biz.team.remove', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('ania')))), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('ani nie awansuje', pg_temp.call('celina', 'biz.team.setRole', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('celina'), 'role', 'owner'))), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('ostatnia właścicielka zostaje', pg_temp.call('ania', 'biz.team.setRole', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('ania'), 'role', 'staff'))), 'conflict', '{"reason":"last_one"}');
  perform pg_temp.no('i nie odejdzie', pg_temp.call('ania', 'biz.team.remove', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('ania')))), 'conflict', '{"reason":"last_one"}');
  perform pg_temp.eq('awans', pg_temp.call('ania', 'biz.team.setRole', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('celina'), 'role', 'owner'))) -> 'role', '"owner"');
  perform pg_temp.eq('i z powrotem', pg_temp.call('ania', 'biz.team.setRole', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('celina'), 'role', 'staff'))) -> 'role', '"staff"');
  perform pg_temp.no('nie ma takiej osoby', pg_temp.call('ania', 'biz.team.setRole', pg_temp.at('zorza', '{"memberId":"x","role":"staff"}')), 'not_found');

  /* ─── co dzwoni ─── */
  perform pg_temp.eq('na start wszystko', pg_temp.call('celina', 'biz.notify.get', pg_temp.at('zorza')), '{"bookings":true,"reviews":true,"weeklyReport":true,"taps":false,"hints":true,"orders":true}');
  perform pg_temp.eq('zmiana jednego', pg_temp.call('celina', 'biz.notify.set', pg_temp.at('zorza', '{"reviews":false}')), '{"bookings":true,"reviews":false,"weeklyReport":true,"taps":false,"hints":true,"orders":true}');
  perform pg_temp.no('zła wartość', pg_temp.call('celina', 'biz.notify.set', pg_temp.at('zorza', '{"reviews":"nie"}')), 'invalid');
  perform pg_temp.no('admin spoza zespołu', pg_temp.call('admin', 'biz.notify.get', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('i nie zmienia', pg_temp.call('admin', 'biz.notify.set', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');

  /* ─── rezerwacje ─── */
  perform pg_temp.no('BASE bez rezerwacji', pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza')), 'not_allowed', '{"reason":"plan"}');
  y := pg_temp.call('celina', 'biz.bookings.settings', pg_temp.at('zorza'));
  perform pg_temp.eq('ustawienia z konfiguracji', y, private.cfg('booking', 'settings'));
  perform pg_temp.no('włączyć bez planu nie można', pg_temp.call('ania', 'biz.bookings.saveSettings', pg_temp.at('zorza', jsonb_build_object('settings', y || '{"enabled":true}'))), 'not_allowed', '{"reason":"plan"}');
  insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at) values (v, 'pro', 'paid', now() - interval '20 days', now() + interval '60 days');
  perform pg_temp.no('obsługa nie zmienia ustawień', pg_temp.call('celina', 'biz.bookings.saveSettings', pg_temp.at('zorza', jsonb_build_object('settings', y))), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('złe liczby', pg_temp.call('ania', 'biz.bookings.saveSettings', pg_temp.at('zorza', jsonb_build_object('settings', y || '{"slotMin":20,"seats":6,"maxParty":8}'))), 'invalid', '{"fields":{"slotMin":"unknown","maxParty":"too_big"}}');
  perform pg_temp.no('bez ustawień', pg_temp.call('ania', 'biz.bookings.saveSettings', pg_temp.at('zorza')), 'invalid', '{"fields":{"enabled":"required","seats":"required"}}');
  y := y || '{"enabled":true,"seats":6,"maxParty":6}';
  perform pg_temp.eq('zapisane', pg_temp.call('ania', 'biz.bookings.saveSettings', pg_temp.at('zorza', jsonb_build_object('settings', y))), y);
  perform pg_temp.no('zły dzień i ludzie', pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza', jsonb_build_object('date', cal - 3, 'time', '25:00', 'party', 0))), 'invalid',
    '{"fields":{"date":"in_past","time":"format","party":"too_small","name":"required"}}');
  key := gen_random_uuid();
  y := jsonb_build_object('date', cal + 2, 'time', '19:00', 'party', 4, 'name', ' Pan  Marek ', 'phone', '600 100 200', 'staffNote', 'przy oknie', 'onceKey', key);
  x := pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza', y));
  perform pg_temp.put('stolik', x);
  perform pg_temp.eq('ręczna', jsonb_build_array(x -> 'status', x -> 'source', x -> 'name', x -> 'staffNote', x -> 'next', x -> 'cancelledBy'), '["confirmed","manual","Pan Marek","przy oknie",["cancelled"],null]');
  perform pg_temp.eq('kształt', to_jsonb(pg_temp.keys(x)), '"avatar,cancelledBy,createdAt,date,endsAt,id,name,next,note,party,phone,reason,source,staffNote,startsAt,status,time"');
  perform pg_temp.eq('powtórka nie robi drugiej', pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza', y)) -> 'id', x -> 'id');
  y := y - 'onceKey';
  perform pg_temp.no('nie ma miejsca', pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza', y)), 'full', '{"left":2}');
  perform pg_temp.eq('chyba że świadomie', pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza', y || '{"overbook":true}')) -> 'status', '"confirmed"');
  perform pg_temp.no('godzina, której nie ma (zmiana czasu)', private_test.r, 'invalid', '{"fields":{"time":"unknown"}}')
    from (select case when cal + 60 < '2027-03-28' then '{"refused":"invalid","details":{"fields":{"time":"unknown"}}}'::jsonb
      else pg_temp.call('celina', 'biz.bookings.create', pg_temp.at('zorza', '{"date":"2027-03-28","time":"02:30","party":1,"name":"Ola"}')) end as r) private_test;
  perform pg_temp.no('obcy', pg_temp.call('obcy', 'biz.bookings.create', pg_temp.at('zorza', y)), 'not_allowed', '{"reason":"role"}');

  -- prośba gościa
  insert into public.bookings (venue_id, user_id, status, date, time, starts_at, ends_at, party, name, answer_by)
  select v, u.id, 'pending', cal + 3, '18:00', private.wall(cal + 3, '18:00', 'Europe/Warsaw'), private.wall(cal + 3, '19:30', 'Europe/Warsaw'), 5, 'Bartek Nowak', now() + interval '1 day'
    from auth.users u where u.email = 'bartek@test.pl' returning bookings.id into c;
  perform pg_temp.eq('najpierw odpowiedz', pg_temp.call('celina', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"answer_bookings","count":1}');
  y := jsonb_build_object('bookingId', c);
  perform pg_temp.no('nie ta kolejność', pg_temp.call('celina', 'biz.bookings.setStatus', pg_temp.at('zorza', y || '{"status":"arrived"}')), 'not_allowed', '{"reason":"state"}');
  perform pg_temp.no('cudza rezerwacja', pg_temp.call('admin', 'biz.bookings.setStatus', pg_temp.at('prasownia', y || '{"status":"confirmed"}')), 'not_found');
  x := pg_temp.call('celina', 'biz.bookings.setStatus', pg_temp.at('zorza', y || '{"status":"declined","reason":"Mamy wesele"}'));
  perform pg_temp.eq('odmowa', jsonb_build_array(x -> 'status', x -> 'reason', x -> 'next'), '["declined","Mamy wesele",["confirmed"]]');
  perform pg_temp.eq('gość wie', (select to_jsonb(n.body) from public.notifications n where n.kind = 'booking_declined'), to_jsonb('Zorza Północna, ' || (private.short_date(private.wall(cal + 3, '18:00', 'Europe/Warsaw')) ->> 'pl') || ' o 18:00. Mamy wesele'));
  perform pg_temp.eq('przez pomyłkę: przyjęta', pg_temp.call('celina', 'biz.bookings.setStatus', pg_temp.at('zorza', y || '{"status":"confirmed"}')) -> 'status', '"confirmed"');
  perform pg_temp.eq('drugi raz bez drugiej wiadomości', pg_temp.call('celina', 'biz.bookings.setStatus', pg_temp.at('zorza', y || '{"status":"confirmed"}')) -> 'status', '"confirmed"');
  perform pg_temp.eq('jedna wiadomość', (select to_jsonb(count(*)) from public.notifications n where n.kind = 'booking_confirmed'), '1');
  x := pg_temp.call('celina', 'biz.bookings.setStatus', pg_temp.at('zorza', y || '{"status":"cancelled","reason":"Awaria"}'));
  perform pg_temp.eq('lokal odwołał', jsonb_build_array(x -> 'status', x -> 'cancelledBy', x -> 'next'), '["cancelled","venue",[]]');
  perform pg_temp.no('lista była stara', pg_temp.call('celina', 'biz.bookings.setStatus', pg_temp.at('zorza', y || '{"status":"confirmed"}')), 'conflict', '{"reason":"changed"}');
  y := jsonb_build_object('bookingId', pg_temp.v('stolik'));
  perform pg_temp.eq('notatka', pg_temp.call('celina', 'biz.bookings.setNote', pg_temp.at('zorza', y || '{"staffNote":"tort"}')) -> 'staffNote', '"tort"');
  perform pg_temp.eq('pusta ją kasuje', pg_temp.call('celina', 'biz.bookings.setNote', pg_temp.at('zorza', y || '{"staffNote":" "}')) -> 'staffNote', 'null');
  perform pg_temp.no('obcy nie pisze', pg_temp.call('obcy', 'biz.bookings.setNote', pg_temp.at('zorza', y)), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('nie ma takiej', pg_temp.call('celina', 'biz.bookings.setNote', pg_temp.at('zorza', '{"bookingId":"x"}')), 'not_found');
  x := pg_temp.call('celina', 'biz.bookings.list', pg_temp.at('zorza', jsonb_build_object('date', cal + 2)));
  perform pg_temp.eq('dzień', jsonb_build_array(x -> 'open', x -> 'seats', jsonb_array_length(x -> 'bookings'), x -> 'date'), jsonb_build_array(true, 6, 2, cal + 2));
  insert into public.venue_exceptions (venue_id, date) select v, cal + i from generate_series(9, 11) i;
  perform pg_temp.eq('dzień zamknięty', pg_temp.call('celina', 'biz.bookings.list', pg_temp.at('zorza', jsonb_build_object('date', cal + 10))) -> 'open', 'false');
  perform pg_temp.no('zła data', pg_temp.call('celina', 'biz.bookings.list', pg_temp.at('zorza', '{"date":"jutro"}')), 'invalid', '{"fields":{"date":"format"}}');
  perform pg_temp.no('obcy nie czyta', pg_temp.call('obcy', 'biz.bookings.list', pg_temp.at('zorza', jsonb_build_object('date', cal))), 'not_allowed', '{"reason":"role"}');
  x := pg_temp.call('celina', 'biz.bookings.days', pg_temp.at('zorza', jsonb_build_object('from', cal, 'to', cal + 3)));
  perform pg_temp.eq('pasek dni', x, jsonb_build_array(jsonb_build_object('date', cal, 'pending', 0, 'confirmed', 0, 'guests', 0), jsonb_build_object('date', cal + 1, 'pending', 0, 'confirmed', 0, 'guests', 0),
    jsonb_build_object('date', cal + 2, 'pending', 0, 'confirmed', 2, 'guests', 8), jsonb_build_object('date', cal + 3, 'pending', 0, 'confirmed', 0, 'guests', 0)));
  perform pg_temp.no('za długi', pg_temp.call('celina', 'biz.bookings.days', pg_temp.at('zorza', jsonb_build_object('from', cal, 'to', cal + 62))), 'invalid', '{"fields":{"to":"too_far_ahead"}}');
  perform pg_temp.no('obcy', pg_temp.call('obcy', 'biz.bookings.days', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('obcy', pg_temp.call('obcy', 'biz.bookings.settings', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');

  /* ─── kupony przy barze ─── */
  insert into public.offers (venue_id, title, reward, cost, published_at, created_at) values (v, '{"pl":"Kawa","en":"Coffee","it":"Caffè"}', '{"type":"gift"}', 100, now(), now() - interval '5 days') returning id into offer;
  insert into public.points_ledger (user_id, points, reason, venue_id) select id, 500, 'visit', v from auth.users where email = 'bartek@test.pl';
  insert into public.claims (user_id, offer_id, venue_id, title, terms, reward, cost, token, code, expires_at)
  select u.id, offer, v, '{"pl":"Kawa","en":"Coffee","it":"Caffè"}', '{"pl":"","en":"","it":""}', '{"type":"gift"}', 100, repeat('ab12', 10), 'KAWA23', now() + interval '20 seconds'
    from auth.users u where u.email = 'bartek@test.pl' returning claims.id into c;
  x := pg_temp.call('celina', 'biz.redeem.preview', pg_temp.at('zorza', '{"code":" kawa-23 "}'));
  perform pg_temp.eq('TAK', jsonb_build_array(x -> 'ok', x -> 'claimId', x -> 'guest', to_jsonb(pg_temp.keys(x)), x -> 'expiresAt'),
    jsonb_build_array(true, c, 'Bartek', 'claimId,crew,expiresAt,guest,ok,reward,terms,title,visits', private.iso(now() + interval '60 seconds')));
  update public.claims set expires_at = now() + interval '30 seconds' where id = c;
  perform pg_temp.eq('z linku; dłużej tylko raz', pg_temp.call('celina', 'biz.redeem.preview', pg_temp.at('zorza', jsonb_build_object('code', 'https://tapi.app/k/' || repeat('ab12', 10)))) -> 'expiresAt', to_jsonb(private.iso(now() + interval '30 seconds')));
  perform pg_temp.eq('nieznany', pg_temp.call('celina', 'biz.redeem.preview', pg_temp.at('zorza', '{"code":"ZZZZZZ"}')), '{"ok":false,"why":"unknown","at":null}');
  insert into public.venue_members (venue_id, user_id, role) select mine, id, 'staff' from auth.users where email = 'olek@test.pl';
  perform pg_temp.eq('nie tutaj', pg_temp.call('olek', 'biz.redeem.preview', pg_temp.at('prasownia', '{"code":"KAWA23"}')), '{"ok":false,"why":"other_venue","at":null}');
  perform pg_temp.eq('nie tutaj', pg_temp.call('olek', 'biz.redeem.confirm', pg_temp.at('prasownia', jsonb_build_object('claimId', c))), '{"ok":false,"why":"other_venue","at":null}');
  perform pg_temp.no('admin nie stoi za barem', pg_temp.call('admin', 'biz.redeem.preview', pg_temp.at('zorza', '{"code":"KAWA23"}')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('admin nie stoi za barem', pg_temp.call('admin', 'biz.redeem.confirm', pg_temp.at('zorza', jsonb_build_object('claimId', c))), 'not_allowed', '{"reason":"role"}');
  y := jsonb_build_object('claimId', c, 'onceKey', gen_random_uuid());
  perform pg_temp.eq('wydany', pg_temp.call('celina', 'biz.redeem.confirm', pg_temp.at('zorza', y)) -> 'ok', 'true');
  perform pg_temp.eq('zgubiona odpowiedź', pg_temp.call('celina', 'biz.redeem.confirm', pg_temp.at('zorza', y)) -> 'ok', 'true');
  perform pg_temp.eq('te same ręce, nowy klucz', pg_temp.call('celina', 'biz.redeem.confirm', pg_temp.at('zorza', jsonb_build_object('claimId', c))) -> 'ok', 'true');
  perform pg_temp.eq('inne ręce', pg_temp.call('ania', 'biz.redeem.confirm', pg_temp.at('zorza', jsonb_build_object('claimId', c))) - 'at', '{"ok":false,"why":"used"}');
  perform pg_temp.eq('drugi raz NIE', pg_temp.call('celina', 'biz.redeem.preview', pg_temp.at('zorza', '{"code":"KAWA23"}')) - 'at', '{"ok":false,"why":"used"}');
  -- dzień zaczyna się o 5:00: tuż po piątej „godzinę temu” byłoby jeszcze wczoraj
  insert into public.claims (user_id, offer_id, venue_id, title, terms, reward, cost, token, code, status, created_at, expires_at)
  select u.id, offer, v, '{"pl":"Kawa","en":"","it":""}', '{"pl":"","en":"","it":""}', '{"type":"gift"}', 100, repeat('cd34', 10), 'STARY2', 'active', greatest(now() - interval '1 hour', private.wall(today, '05:00', 'Europe/Warsaw')), now() - interval '1 minute'
    from auth.users u where u.email = 'bartek@test.pl' returning claims.id into c;
  perform pg_temp.eq('po czasie', pg_temp.call('celina', 'biz.redeem.confirm', pg_temp.at('zorza', jsonb_build_object('claimId', c))), jsonb_build_object('ok', false, 'why', 'expired', 'at', private.iso(now() - interval '1 minute')));
  update public.rate_counters set n = 30 where bucket = 'wrong_coupon';
  perform pg_temp.no('zgadywanie się kończy', pg_temp.call('celina', 'biz.redeem.preview', pg_temp.at('zorza', '{"code":"KAWA23"}')), 'limit', '{"what":"code_attempts","max":30}');

  /* ─── „Dziś” i wyniki ─── */
  insert into public.taps (user_id, venue_id, at, visit_no, cell, test)
  select u.id, v, a.at, a.no, 'x', a.test from auth.users u, (values (now(), 2, false), (now() - interval '3 days', 1, false), (now(), 1, true)) a (at, no, test) where u.email = 'bartek@test.pl';
  insert into public.taps (user_id, venue_id, at, visit_no, cell) values (null, v, now(), 1, 'x'), (null, v, now() - interval '7 days', 1, 'x');
  -- w jednej transakcji now() stoi, a kupon zapisuje prawdziwą chwilę
  update public.claims set used_at = now() where used_at > now();
  x := pg_temp.call('celina', 'biz.today.get', pg_temp.at('zorza'));
  perform pg_temp.eq('kształt', to_jsonb(pg_temp.keys(x)), '"bookings,closedToday,coupons,date,feed,hint,letters,open,points,taps"');
  perform pg_temp.eq('dziś', jsonb_build_array(x -> 'date', x -> 'closedToday', x -> 'taps', x -> 'coupons', x #> '{bookings,next}', x -> 'hint'),
    jsonb_build_array(today, false, '{"today":2,"weekAgo":0,"newGuests":1}'::jsonb, '{"used":1,"active":0,"claimed":2}'::jsonb, null, null));
  perform pg_temp.eq('co się działo', (select jsonb_agg(distinct f -> 'kind') from jsonb_array_elements(x -> 'feed') f), '["booking","claim","coupon","first_tap","tap"]');
  perform pg_temp.eq('właścicielka: dodaj zdjęcie', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"add_photo"}');
  perform pg_temp.no('obcy', pg_temp.call('obcy', 'biz.today.get', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  -- dalsze podpowiedzi po kolei; każda znika, gdy właścicielka ją załatwi
  insert into public.venue_photos (venue_id, photo, pos) values (v, '{"id":"1","ref":"public/venue/a.jpg","width":10,"height":10,"color":"#aabbcc","focal":{"x":0.5,"y":0.5}}', 0);
  perform pg_temp.eq('karta', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"add_menu"}');
  with s as (insert into public.menu_sections (venue_id, name, pos) values (v, '{"pl":"Kawy","en":"","it":""}', 0) returning id)
  insert into public.menu_items (venue_id, section_id, name, pos) select v, id, '{"pl":"Flat white","en":"","it":""}', 0 from s;
  perform pg_temp.eq('stojak', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"order_stand"}');
  update public.offers set valid_to = now() + interval '1 day' where id = offer;
  perform pg_temp.eq('oferta się kończy', pg_temp.call('admin', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', jsonb_build_object('key', 'offer_ending', 'offerId', offer, 'at', private.iso(now() + interval '1 day')));
  insert into public.reviews (venue_id, user_id, stars, text, visited_on) select v, id, 4, 'Dobra kawa i cisza', today from auth.users where email = 'bartek@test.pl';
  perform pg_temp.eq('opinia', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"answer_reviews","count":1}');
  update public.offers set paused_at = now() where id = offer;
  perform pg_temp.eq('oferta', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"add_offer"}');
  update public.plan_periods set ends_at = now() + interval '3 days', by = 'trial' where venue_id = v;
  perform pg_temp.eq('koniec próby', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', jsonb_build_object('key', 'trial_ending', 'at', private.iso(now() + interval '3 days')));
  update public.plan_periods set ends_at = now() + interval '60 days', by = 'paid' where venue_id = v;
  update public.offers set paused_at = null, valid_to = null where id = offer;
  update public.reviews set reply_text = 'Dziękujemy', reply_at = now() where venue_id = v;
  insert into public.stands (venue_id, type, code) values (v, 'stand', private.code(8));
  update public.taps set at = at - interval '12 days', test = test or at < now() where venue_id = v;
  perform pg_temp.eq('cisza', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', '{"key":"quiet","days":12}');
  update public.taps set at = at + interval '12 days' where venue_id = v;
  perform pg_temp.eq('wszystko zrobione', pg_temp.call('ania', 'biz.today.get', pg_temp.at('zorza')) -> 'hint', 'null');
  update public.taps set test = false where venue_id = v and not (visit_no = 1 and at = now() and user_id is not null);
  delete from public.reviews where venue_id = v;
  x := pg_temp.call('celina', 'biz.results.get', pg_temp.at('zorza', jsonb_build_object('from', today - 6, 'to', today)));
  perform pg_temp.eq('kształt', to_jsonb(pg_temp.keys(x)), '"averageBillGrosze,before,bookings,coupons,days,followers,from,guests,hours,offers,rank,reviews,taps,to,views"');
  perform pg_temp.eq('tydzień', jsonb_build_array(x -> 'taps', x -> 'guests', x -> 'coupons', x -> 'reviews', jsonb_array_length(x -> 'days'), x #> '{days,6}', x #> '{offers,0,used}', x -> 'before'),
    jsonb_build_array(3, '{"unique":2,"new":2,"returning":0}'::jsonb, '{"claimed":2,"used":1}'::jsonb, '{"count":0,"average":null}'::jsonb, 7,
      jsonb_build_object('date', today, 'taps', 2, 'coupons', 1, 'bookings', 0), 1, '{"taps":1,"guests":1,"newGuests":1,"returning":0,"coupons":0,"claimed":0,"bookings":0,"bookedGuests":0,"noShows":0,"views":0,"reviews":0,"average":null}'::jsonb));
  perform pg_temp.eq('godziny sumują się do stuknięć', (select to_jsonb(sum((h ->> 'taps')::integer)) from jsonb_array_elements(x -> 'hours') h), '3');
  perform pg_temp.no('dalej niż plan', pg_temp.call('celina', 'biz.results.get', pg_temp.at('zorza', jsonb_build_object('from', today - 90, 'to', today))), 'not_allowed', '{"reason":"plan"}');
  perform pg_temp.no('od tyłu', pg_temp.call('celina', 'biz.results.get', pg_temp.at('zorza', jsonb_build_object('from', today + 2, 'to', today + 1))), 'invalid', '{"fields":{"from":"too_big","to":"too_far_ahead"}}');
  perform pg_temp.no('obcy', pg_temp.call('obcy', 'biz.results.get', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');

  /* ─── admin w cudzym lokalu działa jak właściciel, a zmiany zostają w dzienniku ─── */
  x := pg_temp.call('admin', 'biz.team.invite', pg_temp.at('zorza', '{"role":"staff"}'));
  perform pg_temp.eq('admin unieważnia', pg_temp.call('admin', 'biz.team.cancelInvite', pg_temp.at('zorza', jsonb_build_object('inviteId', x -> 'id'))), '{"ok":true}');
  x := pg_temp.call('admin', 'biz.bookings.setNote', pg_temp.at('zorza', jsonb_build_object('bookingId', pg_temp.v('stolik'), 'staffNote', 'od TAPI')));
  x := pg_temp.call('admin', 'biz.bookings.setStatus', pg_temp.at('zorza', jsonb_build_object('bookingId', pg_temp.v('stolik'), 'status', 'cancelled')));
  x := pg_temp.call('admin', 'biz.bookings.saveSettings', pg_temp.at('zorza', jsonb_build_object('settings', pg_temp.call('admin', 'biz.bookings.settings', pg_temp.at('zorza')))));
  x := pg_temp.call('admin', 'biz.bookings.create', pg_temp.at('zorza', jsonb_build_object('date', cal + 2, 'time', '12:00', 'party', 1, 'name', 'Ola')));
  perform pg_temp.eq('w dzienniku', (select jsonb_agg(l.action order by l.at) from public.audit_log l where l.actor = (select id from auth.users where email = 'admin@test.pl')),
    '["biz.team.invite","biz.team.cancelInvite","biz.bookings.setNote","biz.bookings.setStatus","biz.bookings.saveSettings","biz.bookings.create"]');

  /* ─── odwołanie od zawieszenia ─── */
  update public.venues set status = 'suspended', statement_reason = 'spam', statement_text = 'x', statement_at = now() where id = v;
  perform pg_temp.no('zawieszony nie wpisuje nowych', pg_temp.call('ania', 'biz.bookings.create', pg_temp.at('zorza')), 'not_allowed', '{"reason":"state"}');
  x := pg_temp.call('ania', 'biz.venues.submit', pg_temp.at('zorza', jsonb_build_object('termsVersion', biz_terms, 'phone', '600 100 200', 'message', 'To pomyłka')));
  perform pg_temp.eq('odwołanie: dalej zawieszony, powód zostaje', jsonb_build_array(x -> 'status', x -> 'inReview', x #> '{statement,reason}'), '["suspended",true,"spam"]');
  perform pg_temp.eq('rodzaj', (select to_jsonb(a.kind) from public.venue_applications a where a.venue_id = v and a.status = 'open'), '"appeal"');

  /* ─── odejście i koniec ─── */
  perform pg_temp.eq('obsługa odchodzi sama', pg_temp.call('celina', 'biz.team.remove', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('celina')))), '{"ok":true}');
  perform pg_temp.no('i już nic nie widzi', pg_temp.call('celina', 'biz.today.get', pg_temp.at('zorza')), 'not_allowed', '{"reason":"role"}');
  perform pg_temp.no('drugi raz to już nie ich lokal', pg_temp.call('celina', 'biz.team.remove', pg_temp.at('zorza', jsonb_build_object('memberId', pg_temp.v('celina')))), 'not_allowed', '{"reason":"role"}');
  update public.claims set expires_at = now() + interval '5 minutes' where id = c;
  insert into public.bookings (venue_id, user_id, status, date, time, starts_at, ends_at, party, name)
  select v, id, 'confirmed', cal + 4, '18:00', private.wall(cal + 4, '18:00', 'Europe/Warsaw'), private.wall(cal + 4, '19:30', 'Europe/Warsaw'), 2, 'Bartek' from auth.users where email = 'bartek@test.pl';
  perform pg_temp.no('trzeba wpisać nazwę', pg_temp.call('ania', 'biz.venues.remove', pg_temp.at('zorza')), 'invalid', '{"fields":{"confirmName":"required"}}');
  perform pg_temp.no('i to tę', pg_temp.call('ania', 'biz.venues.remove', pg_temp.at('zorza', '{"confirmName":"Zorza"}')), 'invalid', '{"fields":{"confirmName":"unknown"}}');
  perform pg_temp.no('obcy', pg_temp.call('obcy', 'biz.venues.remove', pg_temp.at('zorza', '{"confirmName":"Zorza Północna"}')), 'not_allowed', '{"reason":"role"}');
  insert into public.events (venue_id, starts_at, cat, title_pl, title_en, title_it, title) values (v, now() + interval '5 days', 'noc', 'Koncert', 'Gig', 'Concerto', '{"pl":"Koncert","en":"Gig","it":"Concerto"}');
  insert into public.saved_events (user_id, event_id) select u.id, e.id from auth.users u, public.events e where u.email = 'bartek@test.pl' and e.venue_id = v;
  insert into public.stand_orders (venue_id, quantity, color, delivery, address, items_grosze, shipping_grosze) values (v, 1, 'black', 'courier', '{}', 1, 1);
  insert into public.billing_requests (venue_id, plan, period, price_grosze, invoice) values (v, 'pro', 'month', 1, '{}');
  y := pg_temp.at('zorza', jsonb_build_object('confirmName', ' zorza  PÓŁNOCNA ', 'onceKey', gen_random_uuid()));
  perform pg_temp.eq('koniec', pg_temp.call('ania', 'biz.venues.remove', y), '{"ok":true}');
  perform pg_temp.eq('powtórka po zgubionej odpowiedzi', pg_temp.call('ania', 'biz.venues.remove', y), '{"ok":true}');
  perform pg_temp.eq('kupon wrócił raz', (select jsonb_agg(points) from public.points_ledger where reason = 'refund'), '[100]');
  perform pg_temp.eq('goście wiedzą', (select jsonb_agg(n.kind order by n.kind) from public.notifications n join auth.users u on u.id = n.user_id where u.email = 'bartek@test.pl' and n.kind in ('claim_refunded', 'booking_cancelled')), '["booking_cancelled","booking_cancelled","claim_refunded"]');
  perform pg_temp.eq('kto zapisał wydarzenie, też', (select to_jsonb(n.title || ' ' || n.body like '%Koncert%') from public.notifications n where n.kind = 'event_cancelled'), 'true');
  perform pg_temp.eq('nic nie zostało otwarte', (select jsonb_build_array(
    (select count(*) from public.queue_items q where q.venue_id = v and q.status = 'open'), (select count(*) from public.stand_orders o where o.venue_id = v and o.status = 'requested'),
    (select count(*) from public.billing_requests b where b.venue_id = v and b.status = 'open'), (select count(*) from public.venue_applications a where a.venue_id = v and a.status = 'open'),
    (select count(*) from public.offers o where o.venue_id = v and o.removed_at is null), (select count(*) from public.events e where e.venue_id = v and e.removed_at is null),
    (select count(*) from public.stands s where s.venue_id = v and s.active), (select count(*) from public.venue_members m where m.venue_id = v))), '[0,0,0,0,0,0,0,0]');
  perform pg_temp.eq('dziennik', (select jsonb_agg(l.action order by l.at) from public.audit_log l where l.target_id = v and l.action like 'biz.venues.%'), '["biz.venues.submit","biz.venues.submit","biz.venues.remove"]');
  perform pg_temp.eq('nie ma go na liście', pg_temp.call('ania', 'biz.venues.mine'), '[]');
  perform pg_temp.eq('ani w szukaniu', pg_temp.call('obcy', 'biz.venues.search', '{"q":"zorza"}'), '[]');
end $$;

-- z zewnątrz: anon nie wywoła niczego z tej grupy, a klocków nikt
do $$
declare bad text;
begin
  select string_agg(o.proname, ', ') into bad from pg_proc o
   where o.pronamespace = 'public'::regnamespace and o.proname ~ '^api_biz_(today|results|redeem|bookings|team|venues|notify)_'
     and (has_function_privilege('anon', o.oid, 'execute') or not has_function_privilege('authenticated', o.oid, 'execute')
          or not o.prosecdef or o.proconfig is null);
  if bad is not null then raise exception 'złe prawa: %', bad; end if;
  select string_agg(o.proname, ', ') into bad from pg_proc o
   where o.pronamespace = 'private'::regnamespace and (has_function_privilege('authenticated', o.oid, 'execute') and o.proname like 'fd_%');
  if bad is not null then raise exception 'klocki dostępne z zewnątrz: %', bad; end if;
end $$;
rollback;

/* ─── dwa telefony naraz ─── */
set client_min_messages = warning;
create extension if not exists dblink;
create temp table two (k text primary key, v text);

create function pg_temp.rpc(who text, f text, p jsonb) returns text language sql as $$
  select format('select public.%I(%L::jsonb) from (select set_config(''request.jwt.claim.sub'', %L, true), set_config(''role'', ''authenticated'', true)) s', f, p,
    (select u.id from auth.users u where u.email = who)) $$;
/** Pierwszy zaczyna i nie kończy, drugi musi czekać; potem pierwszy zatwierdza. Zwraca oba wyniki. */
create function pg_temp.race(q1 text, q2 text) returns jsonb language plpgsql as $$
declare
  a jsonb;
  b jsonb;
  waited boolean;
begin
  perform dblink_exec('a', 'begin');
  select r into a from dblink('a', q1) t(r jsonb);
  perform dblink_exec('b', 'begin');
  perform dblink_send_query('b', q2);
  perform pg_sleep(0.3);
  waited := dblink_is_busy('b') = 1;
  perform dblink_exec('a', 'commit');
  begin
    select r into b from dblink_get_result('b') t(r jsonb);
    perform * from dblink_get_result('b') t(r jsonb);
  exception when raise_exception then
    b := jsonb_build_object('refused', sqlerrm);
    perform * from dblink_get_result('b') t(r jsonb);
  end;
  perform dblink_exec('b', 'commit');
  return jsonb_build_array(a, b, waited);
end $$;

insert into auth.users (id, email) select gen_random_uuid(), n || '@naraz.test' from unnest(array['a', 'b', 'gosc']) n;
update public.profiles p set name = 'Osoba', terms_version = private.cfg_text('terms', 'guest') from auth.users u where u.id = p.id and u.email like '%@naraz.test';
insert into two values ('v', private.new_venue('Naraz Test', 'cafe', 'ul. Próbna 1', 50.05, 19.94, null, null, 'verified'));
insert into public.venue_members (venue_id, user_id, role) select v, u.id, 'owner' from two, auth.users u where k = 'v' and u.email in ('a@naraz.test', 'b@naraz.test');
insert into public.plan_periods (venue_id, plan, by, ends_at) select v, 'pro', 'paid', now() + interval '9 days' from two where k = 'v';
with o as (insert into public.offers (venue_id, title, reward, cost, published_at) select v, '{"pl":"Kawa","en":"","it":""}', '{"type":"gift"}', 0, now() from two where k = 'v' returning id, venue_id),
     c as (insert into public.claims (user_id, offer_id, venue_id, title, terms, reward, cost, token, code, expires_at)
           select u.id, o.id, o.venue_id, '{"pl":"Kawa","en":"","it":""}', '{"pl":"","en":"","it":""}', '{"type":"gift"}', 0, md5(random()::text) || md5(random()::text), private.code(6), now() + interval '5 minutes'
             from o, auth.users u where u.email = 'gosc@naraz.test' returning id)
insert into two select 'c', id::text from c;
select dblink_connect(n, format('host=%s port=%s dbname=%s user=%s', coalesce(host(inet_server_addr()), split_part(current_setting('unix_socket_directories'), ',', 1)), current_setting('port'), current_database(), current_user))
  from unnest(array['a', 'b']) n \g /dev/null

do $$
declare
  v text := (select x.v from two x where x.k = 'v');
  r jsonb;
  p jsonb;
  day date := (now() at time zone 'Europe/Warsaw')::date + 2;
begin
  p := jsonb_build_object('venueId', v, 'claimId', (select x.v from two x where x.k = 'c'));
  r := pg_temp.race(pg_temp.rpc('a@naraz.test', 'api_biz_redeem_confirm', p), pg_temp.rpc('b@naraz.test', 'api_biz_redeem_confirm', p));
  if r #> '{0,ok}' is distinct from 'true' or r #> '{1,ok}' is distinct from 'false' or r #>> '{1,why}' is distinct from 'used' or r -> 2 is distinct from 'true' then raise exception 'kupon wydany dwa razy: %', r; end if;

  -- to samo żądanie wysłane drugi raz, zanim pierwsze skończyło
  p := jsonb_build_object('venueId', v, 'date', day, 'time', '18:00', 'party', 12, 'name', 'Ola', 'onceKey', gen_random_uuid());
  r := pg_temp.race(pg_temp.rpc('a@naraz.test', 'api_biz_bookings_create', p), pg_temp.rpc('a@naraz.test', 'api_biz_bookings_create', p));
  if r #> '{0,id}' is distinct from r #> '{1,id}' or r -> 2 is distinct from 'true' then raise exception 'jedno żądanie, dwie rezerwacje: %', r; end if;

  -- zostało 8 z 20 miejsc, a dwie osoby biorą po 5
  p := p - 'onceKey' || '{"party":5}';
  r := pg_temp.race(pg_temp.rpc('a@naraz.test', 'api_biz_bookings_create', p), pg_temp.rpc('b@naraz.test', 'api_biz_bookings_create', p));
  if r #>> '{0,status}' is distinct from 'confirmed' or r #>> '{1,refused}' is distinct from 'full' or r -> 2 is distinct from 'true' then raise exception 'te same miejsca dwa razy: %', r; end if;

  -- dwoje właścicieli odchodzi naraz: jedno musi zostać
  r := pg_temp.race(
    pg_temp.rpc('a@naraz.test', 'api_biz_team_remove', jsonb_build_object('venueId', v, 'memberId', (select m.id from public.venue_members m join auth.users u on u.id = m.user_id where m.venue_id = v and u.email = 'a@naraz.test'))),
    pg_temp.rpc('b@naraz.test', 'api_biz_team_remove', jsonb_build_object('venueId', v, 'memberId', (select m.id from public.venue_members m join auth.users u on u.id = m.user_id where m.venue_id = v and u.email = 'b@naraz.test'))));
  if r #> '{0,ok}' is distinct from 'true' or r #>> '{1,refused}' is distinct from 'conflict' or r -> 2 is distinct from 'true' then raise exception 'lokal bez właściciela: %', r; end if;

  -- jeden kod, dwie osoby
  insert into two select 'code', (select t.r ->> 'code' from dblink('b', pg_temp.rpc('b@naraz.test', 'api_biz_team_invite', jsonb_build_object('venueId', v, 'role', 'staff'))) t(r jsonb));
  p := jsonb_build_object('code', (select x.v from two x where x.k = 'code'));
  r := pg_temp.race(pg_temp.rpc('gosc@naraz.test', 'api_biz_team_join', p), pg_temp.rpc('a@naraz.test', 'api_biz_team_join', p));
  if r #>> '{0,role}' is distinct from 'staff' or r #>> '{1,refused}' is distinct from 'expired' or r -> 2 is distinct from 'true' then raise exception 'kod zadziałał dwa razy: %', r; end if;

  -- właściciel usuwa lokal, a ktoś w tej samej chwili wpisuje rezerwację
  r := pg_temp.race(pg_temp.rpc('b@naraz.test', 'api_biz_venues_remove', jsonb_build_object('venueId', v, 'confirmName', 'Naraz Test')),
    pg_temp.rpc('gosc@naraz.test', 'api_biz_bookings_create', jsonb_build_object('venueId', v, 'date', day, 'time', '20:00', 'party', 1, 'name', 'Ola')));
  if r #> '{0,ok}' is distinct from 'true' or r #>> '{1,refused}' is distinct from 'not_allowed' or r -> 2 is distinct from 'true' then raise exception 'rezerwacja w usuniętym lokalu: %', r; end if;
end $$;

select dblink_disconnect(n) from unnest(array['a', 'b']) n \g /dev/null
delete from public.venues where id = (select v from two where k = 'v');
delete from public.once_keys o using auth.users u where o.person = u.id and u.email like '%@naraz.test';
delete from public.rate_counters r using auth.users u where r.subject = u.id::text and u.email like '%@naraz.test';
delete from auth.users where email like '%@naraz.test';
\echo firma-dzien: ok
