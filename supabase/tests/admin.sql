-- Panel admina i zegar. Na świeżej bazie (0001–0015):
--   psql -v ON_ERROR_STOP=1 -q -d <baza> -f supabase/tests/admin.sql
-- Wywołanie i sprawdzenie stanu bazy to osobne polecenia: jedno polecenie widzi bazę sprzed swojej zmiany.
-- Każda metoda admin.* idzie tu przez publiczną funkcję, z rolą i tokenem jak z telefonu.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
\pset tuples_only on
\pset format unaligned
\o /dev/null

create temp table tapi_seen (method text, good boolean, primary key (method, good));
grant all on tapi_seen to public;
grant usage on schema public to authenticated;

create function pg_temp.call(who uuid, m text, args jsonb default '{}') returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('tapi.bad', '', true);
  perform set_config('role', 'authenticated', true);
  execute format('select public.%I($1)', 'api_' || lower(regexp_replace(replace(m, '.', '_'), '([A-Z])', '_\1', 'g'))) into r using args;
  perform set_config('role', 'none', true);
  insert into tapi_seen values (m, true) on conflict do nothing;
  return r;
end $$;

/** Odmowa: kod i, gdy podany, kawałek szczegółów. */
create function pg_temp.no(who uuid, m text, args jsonb, code text, details jsonb default '{}') returns void language plpgsql as $$
declare d text;
begin
  begin
    perform pg_temp.call(who, m, args);
  exception when raise_exception then
    get stacked diagnostics d = pg_exception_detail;
    if sqlerrm <> code or not coalesce(nullif(d, '')::jsonb, '{}') @> details then
      raise exception '% zamiast % % odpowiada % %', m, code, details, sqlerrm, d using errcode = 'XX000';
    end if;
    insert into tapi_seen values (m, false) on conflict do nothing;
    return;
  end;
  raise exception '% powinno odmówić: %', m, code using errcode = 'XX000';
end $$;

create function pg_temp.yes(what text, good boolean) returns void language plpgsql as $$
begin
  if good is not true then raise exception 'ŹLE: %', what using errcode = 'XX000'; end if;
end $$;

create function pg_temp.keys(v jsonb, wanted text) returns boolean language sql as $$
  select (select string_agg(k, ' ' order by k) from jsonb_object_keys(v) k) = (select string_agg(k, ' ' order by k) from regexp_split_to_table(wanted, ' ') k);
$$;

/* ───────────────────────────────────────────────────────────── kto i co ── */

insert into auth.users (id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'szefowa@tapi.test'), ('a0000000-0000-4000-8000-000000000002', 'drugi@tapi.test'),
  ('b0000000-0000-4000-8000-000000000001', 'wlasciciel@tapi.test'), ('b0000000-0000-4000-8000-000000000002', 'inny@tapi.test'),
  ('c0000000-0000-4000-8000-000000000001', 'kasia@gmail.com'), ('c0000000-0000-4000-8000-000000000002', 'ola@tapi.test'),
  ('c0000000-0000-4000-8000-000000000003', 'usun@tapi.test');
insert into public.profiles (id, email) select u.id, u.email from auth.users u on conflict (id) do nothing;
update public.profiles p set terms_version = private.cfg_text('terms', 'guest'), biz_terms_version = private.cfg_text('terms', 'biz'), offers_consent = true, email = u.email,
    name = case split_part(u.email, '@', 1) when 'kasia' then 'Kasia Zając' when 'ola' then 'Ola Nowak' when 'szefowa' then 'Anna Admin' else initcap(split_part(u.email, '@', 1)) end
  from auth.users u where u.id = p.id;
insert into public.app_admins (user_id) values ('a0000000-0000-4000-8000-000000000001');
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[wlasciciel01]', 'b0000000-0000-4000-8000-000000000001', 'ios'), ('ExponentPushToken[kasia0000001]', 'c0000000-0000-4000-8000-000000000001', 'android');

\set A '''a0000000-0000-4000-8000-000000000001'''
\set A2 '''a0000000-0000-4000-8000-000000000002'''
\set O '''b0000000-0000-4000-8000-000000000001'''
\set O2 '''b0000000-0000-4000-8000-000000000002'''
\set K '''c0000000-0000-4000-8000-000000000001'''
\set G '''c0000000-0000-4000-8000-000000000002'''
\set D '''c0000000-0000-4000-8000-000000000003'''

insert into public.venues (id, slug, name, kind, cat, cat_label, address, lat, lng, status, public_since, created_at) values
  ('v-mlask', 'mlask', 'Mlask', 'restaurant', 'gastro', 'x', 'ul. Józefa 1, Kraków', 50.051, 19.945, 'verified', now() - interval '90 days', now() - interval '90 days'),
  ('v-nowy', 'nowy', 'Nowy', 'cafe', 'kawa', 'x', 'ul. Nowa 2, Kraków', 50.052, 19.946, 'pending', null, now()),
  ('v-bez', 'bez', 'Bez Szefa', 'bar', 'noc', 'x', 'ul. Pusta 3, Kraków', 50.053, 19.947, 'verified', now(), now()),
  ('v-szkic', 'szkic', 'Szkic', 'bar', 'noc', 'x', 'ul. Szkicowa 4, Kraków', 50.054, 19.948, 'draft', null, now());
insert into public.venue_members (venue_id, user_id, role, since) values ('v-mlask', :O, 'owner', now() - interval '60 days'), ('v-nowy', :O2, 'owner', now()), ('v-szkic', :D, 'owner', now());
insert into public.bookings (id, venue_id, user_id, status, date, time, starts_at, ends_at, party, name, phone) values
  ('d0000000-0000-4000-8000-000000000001', 'v-mlask', :K, 'confirmed', current_date + 2, '18:00', now() + interval '2 days', now() + interval '2 days 90 minutes', 2, 'Kasia', '+48 600 100 200');
insert into public.taps (user_id, venue_id, at, visit_no, cell) values (:K, 'v-mlask', now() - interval '20 days', 1, '1_1'), (:K, 'v-bez', now() - interval '1 day', 1, '1_1'), (:G, 'v-mlask', now() - interval '20 days', 1, '1_1');

/* ─────────────────────────────────────────────── nikt poza adminem ── */

do $$
declare m text;
begin
  for m in select replace(x, ' ', '') from unnest(string_to_array('admin.queue.list admin.queue.decide admin.queue.undo admin.queue.reveal admin.venues.list admin.venues.get admin.venues.create admin.venues.suspend admin.venues.restore admin.venues.setPlan admin.people.list admin.people.get admin.people.reveal admin.people.adjustPoints admin.people.block admin.people.unblock admin.people.setAdmin admin.broadcast.estimate admin.broadcast.send admin.broadcast.cancel admin.broadcast.list admin.business.get admin.business.setGoal admin.stands.list admin.stands.update admin.events.list admin.events.save admin.events.cancel admin.spots.list admin.spots.save admin.spots.remove admin.flags.list admin.flags.set admin.audit.list', ' ')) x loop
    perform pg_temp.no('b0000000-0000-4000-8000-000000000001', m, '{}', 'not_allowed', '{"reason":"role"}');
    perform pg_temp.no(null, m, '{}', 'not_signed_in');
    perform pg_temp.yes('anon nie woła ' || m, not has_function_privilege('anon', format('public.%I(jsonb)', private.rpc_name(m)), 'execute'));
  end loop;
end $$;

/* ──────────────────────────────────────────────── kolejka: nowy lokal ── */

insert into public.venue_applications (id, venue_id, user_id, kind, phone, message, terms_version) values ('e0000000-0000-4000-8000-000000000001', 'v-nowy', :O2, 'submit', '+48 600 000 000', 'To mój lokal', 'x');
select private.queue_add('venue', 'e0000000-0000-4000-8000-000000000001', 'v-nowy', :O2, '{}', '');
select pg_temp.yes('druga taka sama sprawa nie powstaje', private.queue_add('venue', 'e0000000-0000-4000-8000-000000000001', 'v-nowy', :O2) = (select id from public.queue_items));
select pg_temp.yes('admin dostał jedną wiadomość', (select count(*) from public.notifications where user_id = :A and kind = 'admin_queue_new') = 1);
select pg_temp.call(:A, 'admin.queue.list') as q \gset
select pg_temp.yes('kształt listy', pg_temp.keys(:'q', 'items cursor counts') and (:'q'::jsonb #>> '{counts,venue}')::int = 1 and pg_temp.keys(:'q'::jsonb #> '{items,0}', 'id at dueAt kind venue contact')
  and :'q'::jsonb #>> '{items,0,contact,phone}' = '••• ••• 000' and (:'q'::jsonb #>> '{items,0,venue,inReview}')::boolean);
select pg_temp.yes('numer odsłania osobne pytanie', pg_temp.call(:A, 'admin.queue.reveal', jsonb_build_object('itemId', :'q'::jsonb #>> '{items,0,id}')) = '{"name":null,"phone":"+48 600 000 000","emails":[]}');
select pg_temp.yes('i zostaje w dzienniku', exists (select 1 from public.audit_log l where l.action = 'admin.queue.reveal' and l.target_id = 'v-nowy'));
select pg_temp.no(:A, 'admin.queue.reveal', '{"itemId":"nie-ma"}', 'not_found');
select :'q'::jsonb #>> '{items,0,id}' as item \gset
select pg_temp.no(:A, 'admin.queue.list', '{"kinds":["bzdura"]}', 'invalid');
select pg_temp.no(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'item', 'approve', false), 'invalid', '{"fields":{"reason":"required","text":"required"}}');
select pg_temp.no(:A, 'admin.queue.decide', '{"itemId":"nic","approve":true}', 'not_found');
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'item', 'approve', true, 'onceKey', 'f0000000-0000-4000-8000-000000000001')) as d \gset
select pg_temp.yes('powtórka daje ten sam wynik', pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'item', 'approve', true, 'onceKey', 'f0000000-0000-4000-8000-000000000001')) = :'d'::jsonb);
select pg_temp.no(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'item', 'approve', true), 'conflict', '{"reason":"changed"}');
select pg_temp.yes('lokal na mapie', private.is_public('v-nowy'));
select pg_temp.yes('wiadomość czeka na Cofnij', (select visible_at > now() and decision_id = :'item'::uuid from public.notifications where user_id = :O2 and kind = 'biz_venue_verified'));
select pg_temp.call(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'d'::jsonb ->> 'decisionId'));
select pg_temp.yes('cofnięte bez śladu', (select status = 'pending' and public_since is null from public.venues where id = 'v-nowy')
  and (select status = 'open' and decided_at is null from public.venue_applications where venue_id = 'v-nowy') and not exists (select 1 from public.notifications where kind = 'biz_venue_verified')
  and pg_temp.call(:A, 'admin.queue.list') = :'q'::jsonb);
select pg_temp.no(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'item'), 'not_found');
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'item', 'approve', false, 'reason', 'wrong_data', 'text', 'Popraw adres.'));
select pg_temp.yes('odmowa z powodem', (select status = 'rejected' and statement_text = 'Popraw adres.' from public.venues where id = 'v-nowy')
  and (select body like '%. Dane się nie zgadzają. Popraw adres.' from public.notifications where user_id = :O2 and kind = 'biz_venue_rejected'));
update public.queue_items set undo_until = now() - interval '1 second' where id = :'item';
select pg_temp.no(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'item'), 'conflict', '{"reason":"too_late"}');

/* ──────────────────────────────────── „to mój lokal” i zmiana danych ── */

insert into public.venue_applications (id, venue_id, user_id, kind, phone, terms_version) values
  ('e0000000-0000-4000-8000-000000000002', 'v-bez', :O2, 'claim', '1', 'x'), ('e0000000-0000-4000-8000-000000000003', 'v-bez', :G, 'claim', '2', 'x');
select private.queue_add('venue_claim', 'e0000000-0000-4000-8000-000000000002', 'v-bez', :O2) as c1, private.queue_add('venue_claim', 'e0000000-0000-4000-8000-000000000003', 'v-bez', :G) as c2 \gset
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'c1', 'approve', true));
select pg_temp.yes('właściciel jest, druga prośba zamknięta', (select count(*) from public.venue_members where venue_id = 'v-bez' and role = 'owner' and user_id = :O2) = 1
  and (select status from public.queue_items where id = :'c2') = 'closed' and (select status from public.venue_applications where id = 'e0000000-0000-4000-8000-000000000003') = 'rejected');
select pg_temp.call(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'c1'));
select pg_temp.yes('cofnięte: nikt nie ma praw, obie prośby czekają', not exists (select 1 from public.venue_members where venue_id = 'v-bez')
  and (select count(*) from public.queue_items where kind = 'venue_claim' and status = 'open') = 2 and (select count(*) from public.venue_applications where kind = 'claim' and status = 'open') = 2);
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'c1', 'approve', false, 'reason', 'no_proof', 'text', 'Nie wiemy.'));
update public.venues set pending_name = 'Mlask Dwa' where id = 'v-mlask';
select private.queue_add('venue_change', 'v-mlask', 'v-mlask', :O) as ch \gset
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'ch', 'approve', true));
select pg_temp.yes('nowa nazwa', (select name = 'Mlask Dwa' and pending_name is null from public.venues where id = 'v-mlask'));

/* ─────────────────────────────────────────────────────── zgłoszenia ── */

insert into public.reviews (id, venue_id, user_id, stars, text, visited_on) values ('90000000-0000-4000-8000-000000000001', 'v-mlask', :K, 1, 'Paskudna treść opinii', current_date);
insert into public.report_cases (id, target, target_id) values ('91000000-0000-4000-8000-000000000001', 'review', '90000000-0000-4000-8000-000000000001'), ('91000000-0000-4000-8000-000000000002', 'person', :K);
insert into public.reports (case_id, user_id, email, reason, message) values ('91000000-0000-4000-8000-000000000001', :G, null, 'offensive', 'Obraża'),
  ('91000000-0000-4000-8000-000000000001', null, 'ktos@tapi.test', 'offensive', ''), ('91000000-0000-4000-8000-000000000002', :G, null, 'spam', '');
select private.queue_add('report', '91000000-0000-4000-8000-000000000001', 'v-mlask', :K) as r1, private.queue_add('report', '91000000-0000-4000-8000-000000000002', null, :K) as r2 \gset
select pg_temp.call(:A, 'admin.queue.list', '{"kinds":["report"]}') as q \gset
select pg_temp.yes('zgłoszenie', pg_temp.keys(:'q'::jsonb #> '{items,0,report}', 'target social targetId reason message claim text photo voice video venue count contacts')
  and exists (select 1 from jsonb_array_elements(:'q'::jsonb -> 'items') x where x #>> '{report,text}' = 'Paskudna treść opinii' and x #>> '{report,count}' = '2' and x #> '{report,contacts}' = '["k•••@t•••.test"]'
    and pg_temp.call(:A, 'admin.queue.reveal', jsonb_build_object('itemId', x ->> 'id')) = '{"name":null,"phone":null,"emails":["ktos@tapi.test"]}')
  and :'q' not like '%Zając%');
select pg_temp.no(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'r1', 'approve', true), 'invalid');
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'r1', 'approve', true, 'reason', 'offensive', 'text', 'Bez wyzwisk.'));
select pg_temp.yes('opinia znika, autorka i zgłaszająca wiedzą', (select removed_at is not null from public.reviews) and (select count(*) from public.notifications where user_id = :K and kind = 'content_removed') = 1
  and (select count(*) from public.notifications where user_id = :G and kind = 'report_accepted') = 1);
select pg_temp.call(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'r1'));
select pg_temp.yes('opinia wraca', (select removed_at is null from public.reviews) and (select status = 'open' from public.report_cases where id = '91000000-0000-4000-8000-000000000001'));
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'r1', 'approve', false, 'reason', 'other', 'text', 'To opinia.'));
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'r2', 'approve', true, 'reason', 'spam', 'text', 'Spam.'));
select pg_temp.yes('osoba zablokowana, rezerwacja odwołana', (select blocked_at is not null from public.profiles where id = :K) and (select status = 'cancelled' from public.bookings where id = 'd0000000-0000-4000-8000-000000000001'));
select pg_temp.call(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'r2'));
select pg_temp.yes('odblokowana, stolik wraca, lokal o niczym nie wie', (select blocked_at is null from public.profiles where id = :K) and (select status = 'confirmed' and cancelled_by is null from public.bookings where id = 'd0000000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.notifications where kind = 'biz_booking_cancelled'));
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'r2', 'approve', false, 'reason', 'other', 'text', 'Nie.'));

/* Decyzja i „Cofnij” dla każdego rodzaju sprawy: po cofnięciu baza ma być dokładnie taka jak przed decyzją. */
-- `change_no` rośnie przy każdej zmianie, także przy cofnięciu: po nim telefony poznają, że wiadomość wróciła.
create function pg_temp.state() returns jsonb language plpgsql as $$
declare t text; one jsonb; r jsonb := '{}';
begin
  foreach t in array array['venues', 'venue_applications', 'venue_members', 'report_cases', 'offers', 'events', 'stories', 'reviews', 'room_messages', 'room_photos', 'profiles', 'bookings', 'plan_periods',
      'stand_orders', 'stands', 'billing_requests', 'notifications', 'push_outbox', 'queue_items'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''last_seen_at'' - ''undone_at'' - ''change_no'' order by to_jsonb(x)::text), ''[]'') from public.%I x', t) into one;
    r := r || jsonb_build_object(t, one);
  end loop;
  return r;
end $$;
create function pg_temp.there_and_back(what text, item uuid, approve boolean, changed text) returns void language plpgsql as $$
declare
  before jsonb := pg_temp.state();
  between jsonb;
  d jsonb;
  t text;
begin
  d := pg_temp.call('a0000000-0000-4000-8000-000000000001', 'admin.queue.decide', jsonb_build_object('itemId', item, 'approve', approve, 'reason', 'terms', 'text', 'Bo tak.'));
  between := pg_temp.state();
  foreach t in array string_to_array(changed || ' queue_items notifications', ' ') loop
    perform pg_temp.yes(what || ': decyzja zmienia ' || t, before -> t <> between -> t);
  end loop;
  perform pg_temp.call('a0000000-0000-4000-8000-000000000001', 'admin.queue.undo', jsonb_build_object('decisionId', d ->> 'decisionId'));
  between := pg_temp.state();
  for t in select k from jsonb_object_keys(before) k where before -> k <> between -> k loop
    raise exception '% po cofnięciu inne: %, było %, jest %', what, t, (select jsonb_agg(x) from jsonb_array_elements(before -> t) x where not between -> t @> jsonb_build_array(x)),
      (select jsonb_agg(x) from jsonb_array_elements(between -> t) x where not before -> t @> jsonb_build_array(x)) using errcode = 'XX000';
  end loop;
end $$;

begin;
insert into public.offers (id, venue_id, title, reward, cost, published_at) values ('94000000-0000-4000-8000-0000000000f1', 'v-mlask', '{"pl":"Kawa","en":"","it":""}', '{"type":"gift"}', 100, now());
insert into public.events (id, venue_id, title, kind, starts_at, title_pl, title_en, title_it) values ('94000000-0000-4000-8000-0000000000f2', 'v-mlask', '{"pl":"Jazz","en":"","it":""}', 'music', now() + interval '1 day', 'Jazz', '', '');
insert into public.stories (id, venue_id, text, expires_at) values ('94000000-0000-4000-8000-0000000000f3', 'v-mlask', '{"pl":"Dziś ciasto","en":"","it":""}', now() + interval '1 day');
insert into public.rooms (id, code, name, starts_at, reveal_at) values ('94000000-0000-4000-8000-0000000000f4', 'ZZZZZZ', 'X', now(), now() + interval '1 day');
insert into public.room_members (room_id, user_id, owner) values ('94000000-0000-4000-8000-0000000000f4', :K, true);
insert into public.room_messages (id, room_id, user_id, type, text) values ('94000000-0000-4000-8000-0000000000f5', '94000000-0000-4000-8000-0000000000f4', :K, 'text', 'Brzydkie słowo');
insert into public.room_photos (id, room_id, user_id, photo) values ('94000000-0000-4000-8000-0000000000f6', '94000000-0000-4000-8000-0000000000f4', :K, '{"id":"x","ref":"private/room/eeeeeeeeeeeeeeeeeeee.jpg","width":10,"height":10,"color":"#aabbcc","focal":{"x":0.5,"y":0.5}}');
create temp table matter (what text, id uuid default gen_random_uuid(), target_id text, changed text) on commit drop;
insert into matter (what, target_id, changed) values ('offer', '94000000-0000-4000-8000-0000000000f1', 'offers'), ('event', '94000000-0000-4000-8000-0000000000f2', 'events'), ('story', '94000000-0000-4000-8000-0000000000f3', 'stories'),
  ('room_message', '94000000-0000-4000-8000-0000000000f5', 'room_messages'), ('room_photo', '94000000-0000-4000-8000-0000000000f6', 'room_photos'), ('venue', 'v-mlask', 'venues'),
  ('review', '90000000-0000-4000-8000-000000000001', 'reviews'), ('person', :K, 'profiles bookings');
delete from public.reports; delete from public.report_cases;
insert into public.report_cases (id, target, target_id) select id, what, target_id from matter;
insert into public.reports (case_id, user_id, reason, message) select id, :G, 'offensive', '' from matter;
select pg_temp.there_and_back('zgłoszenie: ' || what, private.queue_add('report', id::text, case when what in ('offer', 'event', 'story', 'venue', 'review') then 'v-mlask' end, null), true, changed || ' report_cases') from matter;
select pg_temp.there_and_back('zgłoszenie odrzucone', q.id, false, 'report_cases') from public.queue_items q where q.kind = 'report' and q.status = 'open' limit 1;

update public.venues set status = 'suspended', statement_reason = 'terms', statement_text = 'x', statement_at = now() where id = 'v-bez';
insert into public.venue_applications (id, venue_id, user_id, kind, phone, terms_version) values ('e0000000-0000-4000-8000-0000000000f1', 'v-bez', :O2, 'appeal', '1', 'x');
insert into public.venue_members (venue_id, user_id, role) values ('v-bez', :O2, 'owner');
select private.queue_add('venue', 'e0000000-0000-4000-8000-0000000000f1', 'v-bez', :O2) as i \gset
select pg_temp.there_and_back('odwołanie przyjęte', :'i', true, 'venues venue_applications');
select pg_temp.there_and_back('odwołanie odrzucone', :'i', false, 'venues venue_applications');
update public.venues set pending_name = 'Mlask Trzy', pending_address = 'ul. Inna 1', pending_lat = 50.07, pending_lng = 19.9 where id = 'v-mlask';
select private.queue_add('venue_change', 'v-mlask', 'v-mlask', :O) as i \gset
select pg_temp.there_and_back('zmiana danych przyjęta', :'i', true, 'venues');
select pg_temp.there_and_back('zmiana danych odrzucona', :'i', false, 'venues');
insert into public.stand_orders (id, venue_id, user_id, quantity, color, delivery, address, items_grosze, shipping_grosze) values
  ('92000000-0000-4000-8000-0000000000f1', 'v-mlask', :O, 1, 'black', 'courier', '{"name":"a","street":"b","postCode":"30-001","city":"Kraków","phone":"1"}', 24900, 1900);
select private.queue_add('stand_order', '92000000-0000-4000-8000-0000000000f1', 'v-mlask', :O) as i \gset
select pg_temp.there_and_back('stojak przyjęty', :'i', true, 'stand_orders stands');
select pg_temp.there_and_back('stojak odrzucony', :'i', false, 'stand_orders');
update public.stand_orders set status = 'accepted', paid = true where id = '92000000-0000-4000-8000-0000000000f1';
insert into public.stands (code, venue_id, order_id, type, active) values (private.code(8), 'v-mlask', '92000000-0000-4000-8000-0000000000f1', 'stand', false);
select pg_temp.there_and_back('stojak wysłany', :'i', true, 'stand_orders stands');
insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at) values ('v-mlask', 'pro', 'trial', now() - interval '3 days', now() + interval '9 days');
insert into public.billing_requests (id, venue_id, user_id, plan, period, price_grosze, invoice) values ('93000000-0000-4000-8000-0000000000f1', 'v-mlask', :O, 'vip', 'year', 199000, '{}');
select private.queue_add('billing', '93000000-0000-4000-8000-0000000000f1', 'v-mlask', :O) as i \gset
select pg_temp.there_and_back('plan przyjęty w trakcie próby', :'i', true, 'billing_requests plan_periods');
select pg_temp.there_and_back('plan odrzucony', :'i', false, 'billing_requests');
rollback;

/* ───────────────────────────────────────────────────── stojak i plan ── */

insert into public.stand_orders (id, venue_id, user_id, quantity, color, delivery, address, items_grosze, shipping_grosze) values
  ('92000000-0000-4000-8000-000000000001', 'v-mlask', :O, 3, 'black', 'courier', '{"name":"a","street":"b","postCode":"30-001","city":"Kraków","phone":"1"}', 24900, 1900);
select private.queue_add('stand_order', '92000000-0000-4000-8000-000000000001', 'v-mlask', :O) as s1 \gset
select pg_temp.no(:A, 'admin.stands.update', '{"orderId":"92000000-0000-4000-8000-000000000001","status":"shipped"}', 'not_allowed', '{"reason":"state"}');
select pg_temp.no(:A, 'admin.stands.update', '{"orderId":"nie"}', 'not_found');
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'s1', 'approve', true));
select pg_temp.yes('trzy kody, jeszcze wyłączone', (select count(*) from public.stands where order_id = '92000000-0000-4000-8000-000000000001' and not active) = 3);
select pg_temp.call(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'s1'));
select pg_temp.yes('kody znikają', not exists (select 1 from public.stands where order_id is not null) and (select status = 'requested' from public.stand_orders));
select pg_temp.call(:A, 'admin.stands.update', '{"orderId":"92000000-0000-4000-8000-000000000001","status":"accepted"}') as s \gset
select pg_temp.yes('kształt zamówienia', pg_temp.keys(:'s', 'id status quantity design delivery address itemsGrosze shippingGrosze paid tracking reason createdAt updatedAt venue codes stickerCode kind stickers discountGrosze plan')
  and jsonb_array_length(:'s'::jsonb -> 'codes') = 3 and (select status from public.queue_items where id = :'s1') = 'closed');
select pg_temp.call(:A, 'admin.stands.update', '{"orderId":"92000000-0000-4000-8000-000000000001","paid":true}');
select pg_temp.yes('po wpłacie wraca do kolejki', (select count(*) from public.queue_items where kind = 'stand_order' and status = 'open') = 1);
select pg_temp.call(:A, 'admin.stands.update', '{"orderId":"92000000-0000-4000-8000-000000000001","status":"shipped","tracking":"PL123"}');
select pg_temp.yes('działają od wysłania', (select bool_and(active) from public.stands where order_id is not null) and (select body like '%PL123%' from public.notifications where kind = 'biz_stand_shipped')
  and not exists (select 1 from public.queue_items where kind = 'stand_order' and status = 'open'));
select pg_temp.yes('lista zamówień', pg_temp.call(:A, 'admin.stands.list', '{"status":"shipped"}') #>> '{items,0,venue,name}' = 'Mlask Dwa' and pg_temp.call(:A, 'admin.stands.list', '{"status":"requested"}') -> 'items' = '[]');

insert into public.billing_requests (id, venue_id, user_id, plan, period, price_grosze, invoice) values ('93000000-0000-4000-8000-000000000001', 'v-mlask', :O, 'pro', 'month', 7900, '{}');
select private.queue_add('billing', '93000000-0000-4000-8000-000000000001', 'v-mlask', :O) as b1 \gset
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'b1', 'approve', true));
select pg_temp.yes('PRO działa, miejsce założyciela zajęte', private.plan_of('v-mlask') = 'pro' and private.founder_places() = 29);
select pg_temp.call(:A, 'admin.queue.undo', jsonb_build_object('decisionId', :'b1'));
select pg_temp.yes('cofnięty plan', private.plan_of('v-mlask') = 'base' and private.founder_places() = 30 and (select status = 'open' from public.billing_requests));
select pg_temp.no(:A, 'admin.venues.setPlan', '{"venueId":"v-mlask","plan":"pro","until":null,"monthGrosze":7900,"note":""}', 'invalid', '{"fields":{"until":"required"}}');
select pg_temp.no(:A, 'admin.venues.setPlan', '{"venueId":"v-mlask","plan":"base","until":null,"monthGrosze":5,"note":""}', 'invalid', '{"fields":{"monthGrosze":"too_big"}}');
select pg_temp.call(:A, 'admin.venues.setPlan', jsonb_build_object('venueId', 'v-mlask', 'plan', 'pro', 'until', private.iso(now() + interval '30 days'), 'monthGrosze', 7900, 'note', 'Faktura 1')) as v \gset
select pg_temp.yes('kształt lokalu', pg_temp.keys(:'v', 'venue plan owners stands history') and :'v'::jsonb #>> '{plan,plan}' = 'pro' and :'v'::jsonb #>> '{plan,by}' = 'paid' and :'v'::jsonb #>> '{owners,0,email}' = 'w•••@t•••.test'
  and :'v'::jsonb #>> '{history,0,note}' = 'PRO. Faktura 1' and (select status = 'accepted' from public.billing_requests) and (select status = 'closed' from public.queue_items where id = :'b1'));
select count(*) as n from public.audit_log \gset
select pg_temp.call(:A, 'admin.venues.setPlan', jsonb_build_object('venueId', 'v-mlask', 'plan', 'pro', 'until', :'v'::jsonb #>> '{plan,until}', 'monthGrosze', 7900, 'note', 'Faktura 1'));
select pg_temp.yes('to samo drugi raz niczego nie zmienia', (select count(*) from public.audit_log) = :n and (select count(*) from public.plan_periods) = 1);

/* ────────────────────────────────────────────────────────── lokale ── */

select pg_temp.call(:A, 'admin.venues.list', '{"q":"mlask jozefa"}') as l \gset
select pg_temp.yes('lista lokali', pg_temp.keys(:'l'::jsonb #> '{items,0}', 'id slug name kind kindName listed sample cover hue logo currency status hidden plan planBy planUntil planRenew hasOwner taps30 lastTapAt town checkedOn') and jsonb_array_length(:'l'::jsonb -> 'items') = 1 and (:'l'::jsonb #>> '{items,0,taps30}')::int = 2);
select pg_temp.yes('ciche lokale', pg_temp.call(:A, 'admin.venues.list', '{"quiet":true}') #>> '{items,0,id}' = 'v-mlask');
select pg_temp.yes('plan i termin przy lokalu', :'l'::jsonb #>> '{items,0,plan}' = 'pro' and :'l'::jsonb #>> '{items,0,planUntil}' = :'v'::jsonb #>> '{plan,until}' and :'l'::jsonb #> '{items,0,planRenew}' = 'true');
select pg_temp.yes('kończy się w tydzień: jeszcze nie', jsonb_array_length(pg_temp.call(:A, 'admin.venues.list', '{"ending":true}') -> 'items') = 0);
begin;
update public.plan_periods set ends_at = now() + interval '6 days', starts_at = now() - interval '24 days' where venue_id = 'v-mlask' and closed_at is null;
select pg_temp.yes('kończy się w tydzień', pg_temp.call(:A, 'admin.venues.list', '{"ending":true}') #>> '{items,0,id}' = 'v-mlask' and jsonb_array_length(pg_temp.call(:A, 'admin.venues.list', '{"ending":true,"plan":"vip"}') -> 'items') = 0);
rollback;
select pg_temp.yes('strony', (with a as (select pg_temp.call(:A, 'admin.venues.list', '{"limit":2}') x) select jsonb_array_length(x -> 'items') = 2 and jsonb_array_length(pg_temp.call(:A, 'admin.venues.list', jsonb_build_object('limit', 2, 'cursor', x ->> 'cursor')) -> 'items') = 2 from a));
select pg_temp.no(:A, 'admin.venues.get', '{"venueId":"nie-ma"}', 'not_found');
select pg_temp.yes('jeden lokal', pg_temp.call(:A, 'admin.venues.get', '{"venueId":"v-mlask"}') #>> '{venue,name}' = 'Mlask Dwa');
select pg_temp.no(:A, 'admin.venues.create', '{"name":"mlask  DWA","kind":"cafe","address":"ul. X 1","lat":50.0511,"lng":19.9451}', 'conflict', '{"reason":"duplicate_venue","id":"v-mlask"}');
select pg_temp.no(:A, 'admin.venues.create', '{"name":"","kind":"zamek","lat":10}', 'invalid', '{"fields":{"name":"required","kind":"unknown","address":"required","lng":"required"}}');
select pg_temp.call(:A, 'admin.venues.create', '{"name":"Żółta Łódź","kind":"cafe","address":"ul. X 1","lat":50.0511,"lng":19.9451,"onceKey":"f0000000-0000-4000-8000-000000000002"}') as c \gset
select pg_temp.yes('nowy lokal', :'c'::jsonb ->> 'slug' = 'zolta-lodz' and :'c'::jsonb ->> 'status' = 'verified' and private.is_public(:'c'::jsonb ->> 'id') and (select count(*) from public.stands where venue_id = :'c'::jsonb ->> 'id' and type = 'qr' and active) = 1);
select pg_temp.no(:A, 'admin.venues.suspend', '{"venueId":"v-nowy","reason":"terms","text":"a"}', 'not_allowed', '{"reason":"state"}');
select pg_temp.no(:A, 'admin.venues.suspend', '{"venueId":"v-mlask"}', 'invalid');
select pg_temp.yes('zawieszony', pg_temp.call(:A, 'admin.venues.suspend', '{"venueId":"v-mlask","reason":"terms","text":"Łamie zasady."}') #>> '{venue,statement,text}' = 'Łamie zasady.');
insert into public.venue_applications (id, venue_id, user_id, kind, phone, terms_version) values ('e0000000-0000-4000-8000-000000000004', 'v-mlask', :O, 'appeal', '1', 'x');
select private.queue_add('venue', 'e0000000-0000-4000-8000-000000000004', 'v-mlask', :O) as ap \gset
select pg_temp.yes('przywrócony', pg_temp.call(:A, 'admin.venues.restore', '{"venueId":"v-mlask"}') #>> '{venue,status}' = 'verified');
select pg_temp.yes('odwołanie zamknięte', (select status = 'closed' from public.queue_items where id = :'ap')
  and (select status = 'accepted' from public.venue_applications where id = 'e0000000-0000-4000-8000-000000000004'));

/* ────────────────────────────────────────────────────────── ludzie ── */

select pg_temp.yes('po imieniu', pg_temp.call(:A, 'admin.people.list', '{"q":"kasia z"}') #>> '{items,0,name}' = 'K••••• Z.');
select pg_temp.yes('po całym adresie', pg_temp.call(:A, 'admin.people.list', '{"q":"KASIA@gmail.com"}') #>> '{items,0,email}' = 'k•••@g•••.com');
select pg_temp.yes('kawałek adresu nic nie znajduje', pg_temp.call(:A, 'admin.people.list', '{"q":"@gmail.com"}') -> 'items' = '[]');
select pg_temp.yes('tylko admini, tylko właściciele', jsonb_array_length(pg_temp.call(:A, 'admin.people.list', '{"only":"admins"}') -> 'items') = 1 and jsonb_array_length(pg_temp.call(:A, 'admin.people.list', '{"only":"owners"}') -> 'items') = 3);
select pg_temp.no(:A, 'admin.people.get', '{"personId":"nikt"}', 'not_found');
select pg_temp.call(:A, 'admin.people.adjustPoints', jsonb_build_object('personId', :K, 'points', 120, 'reason', 'Za cierpliwość')) as k \gset
select pg_temp.yes('kształt osoby', pg_temp.keys(:'k', 'id name email createdAt lastSeenAt isAdmin blocked balance visits venues statement level ledger venueList reportsMade reportsAgainst history')
  and (:'k'::jsonb ->> 'balance')::int = 120 and (:'k'::jsonb ->> 'level')::int = 1 and :'k'::jsonb #>> '{ledger,0,note}' = 'Za cierpliwość' and pg_temp.keys(:'k'::jsonb #> '{ledger,0}', 'id at points reason note venue')
  and :'k'::jsonb #> '{ledger,0,venue}' = 'null' and (:'k'::jsonb ->> 'reportsAgainst')::int = 3 and :'k'::jsonb #>> '{history,0,note}' = '+120. Za cierpliwość');
select pg_temp.yes('odczyt osoby daje to samo', pg_temp.call(:A, 'admin.people.get', jsonb_build_object('personId', :K)) = :'k'::jsonb);
select pg_temp.no(:A, 'admin.people.adjustPoints', jsonb_build_object('personId', :K, 'points', -500, 'reason', 'x'), 'no_points', '{"need":500,"have":120}');
select pg_temp.no(:A, 'admin.people.adjustPoints', jsonb_build_object('personId', :K, 'points', 0, 'reason', 'x'), 'invalid', '{"fields":{"points":"required"}}');
select pg_temp.no(:A, 'admin.people.reveal', jsonb_build_object('personId', :K), 'invalid', '{"fields":{"reason":"required"}}');
select pg_temp.yes('odsłonięte', pg_temp.call(:A, 'admin.people.reveal', jsonb_build_object('personId', :K, 'reason', 'Prosiła o pomoc')) = '{"name":"Kasia Zając","email":"kasia@gmail.com"}');
update public.rate_counters set n = 30 where bucket = 'reveal';
select pg_temp.no(:A, 'admin.people.reveal', jsonb_build_object('personId', :K, 'reason', 'x'), 'limit', '{"what":"requests","max":30}');
select pg_temp.no(:A, 'admin.people.block', jsonb_build_object('personId', :A, 'reason', 'spam', 'text', 'x'), 'not_allowed', '{"reason":"role"}');
select pg_temp.yes('zablokowana', pg_temp.call(:A, 'admin.people.block', jsonb_build_object('personId', :G, 'reason', 'spam', 'text', 'Reklamy')) #>> '{statement,reason}' = 'spam');
select pg_temp.no(:G, 'admin.queue.list', '{}', 'not_allowed', '{"reason":"blocked"}');
select pg_temp.no(:A, 'admin.people.setAdmin', jsonb_build_object('personId', :G, 'isAdmin', true), 'not_allowed', '{"reason":"state"}');
select pg_temp.yes('odblokowana', pg_temp.call(:A, 'admin.people.unblock', jsonb_build_object('personId', :G)) -> 'statement' = 'null');
select pg_temp.no(:A, 'admin.people.setAdmin', jsonb_build_object('personId', :A, 'isAdmin', false), 'conflict', '{"reason":"last_one"}');
select pg_temp.yes('drugi admin', (pg_temp.call(:A, 'admin.people.setAdmin', jsonb_build_object('personId', :A2, 'isAdmin', true)) ->> 'isAdmin')::boolean);
select pg_temp.yes('i z powrotem', not (pg_temp.call(:A, 'admin.people.setAdmin', jsonb_build_object('personId', :A2, 'isAdmin', false)) ->> 'isAdmin')::boolean);

/* ────────────────────────────────────────────────────────── wysyłki ── */

select pg_temp.yes('ile osób', pg_temp.call(:A, 'admin.broadcast.estimate', '{"audience":{"visitedVenueId":"v-mlask"}}') = '{"people":2,"pushes":1}');
select pg_temp.no(:A, 'admin.broadcast.estimate', '{"audience":{"locales":["xx"],"quietDays":0}}', 'invalid', '{"fields":{"audience.locales":"unknown","audience.quietDays":"too_small"}}');
select pg_temp.no(:A, 'admin.broadcast.send', '{"title":{"pl":"Piwo gratis"},"body":{"pl":"x"},"link":{"to":"city"},"audience":{}}', 'alcohol', '{"field":"title.pl"}');
select pg_temp.no(:A, 'admin.broadcast.send', '{"title":{},"body":{"pl":"x"},"link":{"to":"venue","venueId":"v-nowy"},"audience":{}}', 'invalid', '{"fields":{"title.pl":"required","link":"unknown"}}');
select pg_temp.call(:A, 'admin.broadcast.send', jsonb_build_object('title', '{"pl":"Nowe miejsca"}'::jsonb, 'body', '{"pl":"Zobacz mapę"}'::jsonb, 'link', '{"to":"city"}'::jsonb, 'audience', '{"visitedVenueId":"v-mlask"}'::jsonb,
  'sendAt', private.iso(now() + interval '2 days'))) as w \gset
select pg_temp.yes('kształt wysyłki', pg_temp.keys(:'w', 'id title body link audience topic status sendAt people pushes opened') and :'w'::jsonb ->> 'status' = 'scheduled');
select pg_temp.yes('odwołana, dwa razy to samo', pg_temp.call(:A, 'admin.broadcast.cancel', jsonb_build_object('broadcastId', :'w'::jsonb ->> 'id')) = pg_temp.call(:A, 'admin.broadcast.cancel', jsonb_build_object('broadcastId', :'w'::jsonb ->> 'id')));
begin;
update public.app_config set value = value || '{"quietFrom":"24:00","quietTo":"00:00"}' where key = 'limits';
select pg_temp.yes('w dzień idzie od razu', pg_temp.call(:A, 'admin.broadcast.send', '{"title":{"pl":"Teraz","en":"Now"},"body":{"pl":"x"},"link":{"to":"city"},"audience":{"visitedVenueId":"v-mlask"}}') @> '{"status":"sent","people":2,"pushes":1,"opened":0}');
select pg_temp.yes('i jest w skrzynce', (select count(*) from public.notifications where kind = 'broadcast' and title = 'Teraz' and body = 'x' and link = '{"to":"city"}') = 2);
rollback;
select pg_temp.call(:A, 'admin.broadcast.send', '{"title":{"pl":"Raz"},"body":{"pl":"x"},"link":{"to":"venue","venueId":"v-mlask"},"audience":{"visitedVenueId":"v-mlask"}}') as w \gset
select pg_temp.call(:A, 'admin.broadcast.send', jsonb_build_object('title', '{"pl":"Dwa"}'::jsonb, 'body', '{"pl":"x"}'::jsonb, 'link', '{"to":"points"}'::jsonb, 'audience', '{}'::jsonb, 'sendAt', private.iso(now() + interval '1 day')));
select pg_temp.no(:A, 'admin.broadcast.send', '{"title":{"pl":"Trzy"},"body":{"pl":"x"},"link":{"to":"city"},"audience":{}}', 'limit', '{"what":"broadcasts","max":2}');
select pg_temp.yes('cisza nocna', private.adm_out_of_quiet('2027-01-10T22:30:00Z') = '2027-01-11T08:00:00Z' and private.adm_out_of_quiet('2027-07-10T03:00:00Z') = '2027-07-10T07:00:00Z' and private.adm_out_of_quiet('2027-01-10T12:00:00Z') = '2027-01-10T12:00:00Z');
update public.broadcasts set send_at = now() - interval '1 minute' where title ->> 'pl' = 'Raz' and status = 'scheduled';
select private.tick();
select pg_temp.yes('poszła raz do dwóch osób', (select status = 'sent' and people = 2 and pushes = 1 from public.broadcasts where title ->> 'pl' = 'Raz') and (select count(*) from public.notifications where kind = 'broadcast' and broadcast_id = (:'w'::jsonb ->> 'id')::uuid) = 2);
select private.tick();
select pg_temp.yes('drugi zegar nie wysyła', (select count(*) from public.notifications where kind = 'broadcast') = 2);
select pg_temp.no(:A, 'admin.broadcast.cancel', jsonb_build_object('broadcastId', :'w'::jsonb ->> 'id'), 'conflict', '{"reason":"too_late"}');
update public.notifications set read_at = now() where kind = 'broadcast' and user_id = :K;
select pg_temp.yes('lista wysyłek', jsonb_array_length(pg_temp.call(:A, 'admin.broadcast.list') -> 'items') = 3 and exists (select 1 from jsonb_array_elements(pg_temp.call(:A, 'admin.broadcast.list') -> 'items') x where x ->> 'opened' = '1'));

/* ───────────────────────────────────────────────── firma w liczbach ── */

select pg_temp.call(:A, 'admin.business.setGoal', '{"mrrGrosze":500000,"payingVenues":50}') as b \gset
select pg_temp.yes('kształt firmy', pg_temp.keys(:'b', 'mrrGrosze goal venues trials quietVenues renewals months guests taps coupons30 stands') and (:'b'::jsonb ->> 'mrrGrosze')::int = 7900
  and :'b'::jsonb -> 'goal' = '{"mrrGrosze":500000,"payingVenues":50}' and pg_temp.keys(:'b'::jsonb -> 'venues', 'public paying trial free pro vip founderPlaces') and jsonb_array_length(:'b'::jsonb -> 'months') = 12
  and :'b'::jsonb #> '{months,11}' = jsonb_build_object('month', to_char(now() at time zone 'Europe/Warsaw', 'YYYY-MM'), 'mrrGrosze', 7900, 'paying', 1, 'joined', 1, 'left', 0)
  and :'b'::jsonb -> 'guests' = '{"total":7,"active30":2,"twoPlaces30":1,"offersConsent":7}' and :'b'::jsonb #>> '{stands,shipped}' = '1' and :'b'::jsonb #>> '{quietVenues,0,id}' = 'v-mlask');
select pg_temp.yes('odczyt daje to samo', pg_temp.call(:A, 'admin.business.get') = :'b'::jsonb);
select pg_temp.no(:A, 'admin.business.setGoal', '{"mrrGrosze":-1,"payingVenues":1}', 'invalid', '{"fields":{"mrrGrosze":"too_small"}}');

/* ───────────────────────────────────────────── wydarzenia, atrakcje ── */

select jsonb_build_object('title', '{"pl":"Koncert"}'::jsonb, 'about', '{"pl":"Na rynku"}'::jsonb, 'kind', 'music', 'startsAt', private.iso(now() + interval '3 days'), 'endsAt', null, 'priceGrosze', 0, 'ticketUrl', 'https://bilety.pl/a', 'cover', null,
  'place', '{"name":"Rynek","address":"Rynek 1","lat":50.06,"lng":19.94}'::jsonb) as ev \gset
select pg_temp.call(:A, 'admin.events.save', jsonb_build_object('event', :'ev'::jsonb)) as e \gset
select pg_temp.yes('kształt wydarzenia', pg_temp.keys(:'e', 'id title kind startsAt endsAt priceGrosze venue place distanceM cover cancelled saved about ticketUrl district isNew remindAt town timezone currency going goingCount friendsGoing') and :'e'::jsonb #>> '{place,name}' = 'Rynek' and :'e'::jsonb -> 'venue' = 'null');
select pg_temp.no(:A, 'admin.events.save', jsonb_build_object('event', '{"title":{"pl":"x"}}'::jsonb), 'invalid', '{"fields":{"kind":"required","startsAt":"required","place.name":"required","lat":"required"}}');
select pg_temp.no(:A, 'admin.events.save', jsonb_build_object('event', :'ev'::jsonb || '{"title":{"pl":"Wieczór z wódką"}}'), 'alcohol');
select pg_temp.no(:A, 'admin.events.save', jsonb_build_object('eventId', 'nie', 'event', :'ev'::jsonb), 'not_found');
select pg_temp.yes('zmiana', pg_temp.call(:A, 'admin.events.save', jsonb_build_object('eventId', :'e'::jsonb ->> 'id', 'event', :'ev'::jsonb || '{"title":{"pl":"Koncert 2"}}')) #>> '{title,pl}' = 'Koncert 2');
insert into public.saved_events (user_id, event_id) values (:K, (:'e'::jsonb ->> 'id')::uuid);
select pg_temp.yes('na liście', pg_temp.call(:A, 'admin.events.list', '{"when":"upcoming"}') #>> '{items,0,id}' = :'e'::jsonb ->> 'id' and pg_temp.call(:A, 'admin.events.list', '{"when":"past"}') -> 'items' = '[]');
select pg_temp.no(:A, 'admin.events.list', '{}', 'invalid');
select pg_temp.yes('odwołane', (pg_temp.call(:A, 'admin.events.cancel', jsonb_build_object('eventId', :'e'::jsonb ->> 'id')) ->> 'cancelled')::boolean and (pg_temp.call(:A, 'admin.events.cancel', jsonb_build_object('eventId', :'e'::jsonb ->> 'id')) ->> 'cancelled')::boolean);
select pg_temp.yes('kto zapisał, ten wie, i to raz', (select count(*) from public.notifications where user_id = :K and kind = 'event_cancelled') = 1);
select pg_temp.no(:A, 'admin.events.save', jsonb_build_object('eventId', :'e'::jsonb ->> 'id', 'event', :'ev'::jsonb), 'not_allowed', '{"reason":"state"}');
select pg_temp.no(:A, 'admin.events.cancel', '{"eventId":"nie"}', 'not_found');

select pg_temp.call(:A, 'admin.spots.save', '{"spot":{"name":{"pl":"Kopiec"},"note":{},"lat":50.055,"lng":19.89,"address":null,"priceGrosze":0,"stayMin":45,"moods":["outdoors"],"interests":[],"week":null,"cover":null,"active":true}}') as s \gset
select pg_temp.yes('kształt atrakcji', pg_temp.keys(:'s', 'id name note lat lng address priceGrosze stayMin moods interests week cover active kind district check link town') and pg_temp.call(:A, 'admin.spots.list') @> jsonb_build_array(:'s'::jsonb));
select pg_temp.no(:A, 'admin.spots.save', '{"spotId":"nie","spot":{}}', 'not_found');
select pg_temp.yes('czego panel nie zna, tego nie rusza', pg_temp.call(:A, 'admin.spots.save', jsonb_build_object('spotId', 'spot-wawel', 'spot', x - 'id' - 'kind' - 'district' - 'check' - 'link')) = x) from (select private.adm_spot(s) as x from public.spots s where id = 'spot-wawel') y;
select pg_temp.no(:A, 'admin.spots.save', '{"spot":{"name":{"pl":"x"},"note":{},"lat":50.05,"lng":19.9,"address":null,"priceGrosze":0,"stayMin":45,"moods":["outdoors"],"interests":[],"week":null,"cover":null,"active":true,"kind":"golf","check":["x"],"link":"zle"}}', 'invalid', '{"fields":{"kind":"unknown","check":"unknown","link":"format"}}');
select pg_temp.no(:A, 'admin.spots.save', '{"spot":{"stayMin":1}}', 'invalid', '{"fields":{"stayMin":"too_small","name.pl":"required","moods":"required"}}');
select pg_temp.yes('usunięta, dwa razy', pg_temp.call(:A, 'admin.spots.remove', jsonb_build_object('spotId', :'s'::jsonb ->> 'id')) = '{"ok":true}' and pg_temp.call(:A, 'admin.spots.remove', jsonb_build_object('spotId', :'s'::jsonb ->> 'id')) = '{"ok":true}');

/* okładki: pola nie ma = zostaje, null = znika, cudzy plik = odmowa */
do $$
begin
  if to_regclass('storage.objects') is null then
    create schema if not exists storage;
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text, created_at timestamptz default now());
  end if;
end $$;
insert into storage.objects (bucket_id, name, owner_id, created_at) values ('public', 'event/aaaaaaaaaaaaaaaaaaaa.jpg', :A, now() - interval '2 days'), ('public', 'spot/bbbbbbbbbbbbbbbbbbbb.jpg', :A, now() - interval '2 days'),
  ('public', 'spot/cccccccccccccccccccc.jpg', :K, now() - interval '2 days'), ('private', 'menu_scan/dddddddddddddddddddd.jpg', :O, now());
select '{"width":1200,"height":800,"color":"#AABBCC","focal":{"x":0.5,"y":0.4}}'::jsonb as ph \gset
select pg_temp.call(:A, 'admin.events.save', jsonb_build_object('event', :'ev'::jsonb || jsonb_build_object('cover', :'ph'::jsonb || '{"ref":"public/event/aaaaaaaaaaaaaaaaaaaa.jpg"}'))) as e2 \gset
select pg_temp.yes('okładka wydarzenia', :'e2'::jsonb #>> '{cover,ref}' = 'public/event/aaaaaaaaaaaaaaaaaaaa.jpg');
select pg_temp.yes('okładka zostaje, gdy pola nie ma', pg_temp.call(:A, 'admin.events.save', jsonb_build_object('eventId', :'e2'::jsonb ->> 'id', 'event', :'ev'::jsonb - 'cover')) -> 'cover' = :'e2'::jsonb -> 'cover');
select pg_temp.yes('i gdy przyszła ta sama', pg_temp.call(:A, 'admin.events.save', jsonb_build_object('eventId', :'e2'::jsonb ->> 'id', 'event', :'ev'::jsonb || jsonb_build_object('cover', :'e2'::jsonb -> 'cover'))) -> 'cover' = :'e2'::jsonb -> 'cover');
select pg_temp.yes('null ją zdejmuje', pg_temp.call(:A, 'admin.events.save', jsonb_build_object('eventId', :'e2'::jsonb ->> 'id', 'event', :'ev'::jsonb)) -> 'cover' = 'null');
select '{"name":{"pl":"Zakrzówek"},"note":{"pl":"Weź ręcznik"},"lat":50.04,"lng":19.91,"address":"ul. Wyłom","priceGrosze":0,"stayMin":90,"moods":["outdoors","calm"],"interests":[],"week":null,"active":true}'::jsonb as sp \gset
select pg_temp.no(:A, 'admin.spots.save', jsonb_build_object('spot', :'sp'::jsonb || jsonb_build_object('cover', :'ph'::jsonb || '{"ref":"public/spot/cccccccccccccccccccc.jpg"}')), 'invalid', '{"fields":{"cover.ref":"unknown"}}');
select pg_temp.call(:A, 'admin.spots.save', jsonb_build_object('spot', :'sp'::jsonb || jsonb_build_object('cover', :'ph'::jsonb || '{"ref":"public/spot/bbbbbbbbbbbbbbbbbbbb.jpg"}'))) as s2 \gset
select pg_temp.yes('okładka atrakcji', pg_temp.call(:A, 'admin.spots.save', jsonb_build_object('spotId', :'s2'::jsonb ->> 'id', 'spot', :'sp'::jsonb || '{"active":false}')) = :'s2'::jsonb || '{"active":false}' and :'s2'::jsonb #>> '{cover,color}' = '#aabbcc');

/* ───────────────────────────────────────── przełączniki i dziennik ── */

select pg_temp.yes('jedenaście przełączników', jsonb_array_length(pg_temp.call(:A, 'admin.flags.list')) = 11 and pg_temp.keys(pg_temp.call(:A, 'admin.flags.list') -> 0, 'key on updatedAt'));
select pg_temp.yes('wyłączone', pg_temp.call(:A, 'admin.flags.set', '{"key":"stories","on":false}') @> '[{"key":"stories","on":false}]');
select pg_temp.yes('i naprawdę wyłączone', not private.flag('stories'));
select pg_temp.no(:A, 'admin.flags.set', '{"key":"stories"}', 'invalid');
select pg_temp.yes('dziennik szuka', pg_temp.call(:A, 'admin.audit.list', '{"q":"reveal cierpl"}') -> 'items' = '[]' and pg_temp.call(:A, 'admin.audit.list', '{"q":"anna reveal"}') #>> '{items,0,note}' = 'Prosiła o pomoc');
select pg_temp.yes('dziennik jednej osoby i strony', (with a as (select pg_temp.call(:A, 'admin.audit.list', jsonb_build_object('targetId', :K, 'limit', 1)) x)
  select pg_temp.keys(x #> '{items,0}', 'id at actor action target note') and x #>> '{items,0,target,label}' = 'K••••• Z.' and pg_temp.call(:A, 'admin.audit.list', jsonb_build_object('targetId', :K, 'limit', 1, 'cursor', x ->> 'cursor')) #>> '{items,0,id}' <> x #>> '{items,0,id}' from a));
select pg_temp.no(:A, 'admin.audit.list', '{"cursor":"x"}', 'invalid');
select pg_temp.yes('w dzienniku nie ma nazwisk', not exists (select 1 from public.audit_log where target_type = 'person' and target_label like '%Zając%'));

/* ─────────────────────────────────────────────────────────── zegar ── */

select private.queue_add('account_deletion', :D, null, :D) as del \gset
select pg_temp.no(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'del', 'approve', false, 'reason', 'other', 'text', 'x'), 'not_allowed', '{"reason":"state"}');
select pg_temp.yes('prośba o usunięcie', pg_temp.call(:A, 'admin.queue.list', '{"kinds":["account_deletion"]}') #>> '{items,0,venues,0,id}' = 'v-szkic');
select pg_temp.call(:A, 'admin.queue.decide', jsonb_build_object('itemId', :'del', 'approve', true));
select private.tick();
select pg_temp.yes('w ciągu ośmiu sekund konto jeszcze jest', exists (select 1 from public.profiles where id = :D));
update public.profiles set deletion_due_at = now() - interval '1 second' where id = :D;
insert into public.once_keys (person, method, key, at) values (:K, 'x', gen_random_uuid(), now() - interval '2 days');
insert into public.bookings (id, venue_id, user_id, status, date, time, starts_at, ends_at, party, name, phone, note, answer_by, created_at) values
  ('d0000000-0000-4000-8000-000000000002', 'v-mlask', :K, 'pending', current_date + 2, '18:00', now() + interval '2 days', now() + interval '2 days 90 minutes', 2, 'Kasia', null, null, now() - interval '1 minute', now() - interval '1 day'),
  ('d0000000-0000-4000-8000-000000000003', 'v-mlask', :K, 'confirmed', current_date, '18:00', now() + interval '2 hours', now() + interval '3 hours', 2, 'Kasia', null, null, null, now() - interval '1 day'),
  ('d0000000-0000-4000-8000-000000000004', 'v-mlask', :K, 'arrived', current_date - 40, '18:00', now() - interval '40 days', now() - interval '39 days', 2, 'Kasia', '+48 1', 'uczulenie', null, now() - interval '41 days');
insert into public.offers (id, venue_id, title, reward, cost, published_at) values ('94000000-0000-4000-8000-000000000001', 'v-mlask', '{"pl":"Kawa","en":"","it":""}', '{"type":"gift"}', 100, now());
insert into public.claims (id, user_id, offer_id, venue_id, title, terms, reward, cost, token, code, expires_at) values
  ('95000000-0000-4000-8000-000000000001', :K, '94000000-0000-4000-8000-000000000001', 'v-mlask', '{"pl":"Kawa","en":"","it":""}', '{"pl":"","en":"","it":""}', '{"type":"gift"}', 100, repeat('a', 40), '234567', now() - interval '1 minute');
insert into public.points_ledger (user_id, points, reason, claim_id) values (:K, -100, 'claim', '95000000-0000-4000-8000-000000000001');
insert into public.rooms (id, code, name, starts_at, reveal_at) values ('96000000-0000-4000-8000-000000000001', 'ABCDEF', 'Piątek', now() - interval '1 day', now() - interval '1 minute'), ('96000000-0000-4000-8000-000000000002', 'ABCDEG', 'Stary', now() - interval '40 days', now() - interval '39 days');
insert into public.room_members (room_id, user_id, owner) values ('96000000-0000-4000-8000-000000000001', :K, true);
insert into public.room_photos (room_id, user_id, photo) values ('96000000-0000-4000-8000-000000000001', :K, '{"id":"x","ref":"private/room/aaaaaaaaaaaaaaaaaaaa.jpg","width":10,"height":10,"color":"#aabbcc","focal":{"x":0.5,"y":0.5}}');
insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at) values ('v-bez', 'pro', 'trial', now() - interval '30 days', now() - interval '1 minute');
insert into public.venue_members (venue_id, user_id, role) values ('v-bez', :O2, 'owner');
update public.plan_periods set ends_at = now() + interval '4 days' where venue_id = 'v-mlask';
select private.tick();
select private.tick();
select pg_temp.yes('zegar bez błędów: ' || (value ->> 'errors'), value -> 'errors' = '{}') from public.app_state where key = 'clock';
select pg_temp.yes('konto zniknęło, szkic lokalu też', not exists (select 1 from public.profiles where id = :D) and not exists (select 1 from auth.users where id = :D) and (select removed_at is not null from public.venues where id = 'v-szkic'));
select pg_temp.yes('punkty wróciły raz', private.balance(:K) = 120 and (select status from public.claims) = 'expired' and (select count(*) from public.notifications where kind = 'claim_refunded') = 1);
select pg_temp.yes('prośba bez odpowiedzi wygasła', (select status = 'expired' from public.bookings where id = 'd0000000-0000-4000-8000-000000000002') and (select count(*) from public.notifications where kind = 'booking_expired') = 1);
select pg_temp.yes('przypomnienie raz', (select count(*) from public.notifications where kind = 'booking_reminder') = 1);
select pg_temp.yes('telefon i notatka zapomniane', (select phone is null and note is null from public.bookings where id = 'd0000000-0000-4000-8000-000000000004'));
select pg_temp.yes('zdjęcia odsłonięte raz, stary pokój zniknął', (select count(*) from public.notifications where kind = 'room_photos') = 1 and (select count(*) from public.rooms) = 1);
select pg_temp.yes('koniec próby i przypomnienie o PRO', (select count(*) from public.notifications where kind = 'biz_trial_ended' and user_id = :O2) = 1 and (select count(*) from public.notifications where kind = 'biz_plan_ending' and user_id = :O) = 1);
select pg_temp.yes('kopie sprzed decyzji skasowane po czasie', not exists (select 1 from public.queue_items where before is not null and undo_until <= now() - interval '1 minute') and exists (select 1 from public.queue_items where status = 'rejected' and before is null));
select pg_temp.yes('klucze powtórzeń posprzątane', not exists (select 1 from public.once_keys where method = 'x'));
select pg_temp.yes('raport tygodnia najwyżej raz', (select count(*) from public.notifications where kind = 'biz_weekly_report' and user_id = :O) <= 1 and (now() < private.wall(date_trunc('week', now() at time zone 'Europe/Warsaw')::date, '10:00', 'Europe/Warsaw')
  or (select count(*) from public.notifications where kind = 'biz_weekly_report' and user_id = :O) = 1));

/* ──────────────────────────────────────────── kasowanie i dzwonki ── */

select private.erase_person(:K);
select private.erase_person(:K);
select pg_temp.yes('osoba zniknęła, wynik lokalu został', not exists (select 1 from public.points_ledger where user_id = :K) and (select count(*) from public.taps where venue_id = 'v-mlask') = 2
  and (select user_id is null and name = '—' and phone is null from public.bookings where id = 'd0000000-0000-4000-8000-000000000001') and not exists (select 1 from public.reviews));

set role service_role;
select public.edge_push_take('{"limit":500}') as m \gset
reset role;
select pg_temp.yes('dzwonki tylko do tych, co są', jsonb_array_length(:'m'::jsonb -> 'messages') > 0 and pg_temp.keys(:'m'::jsonb #> '{messages,0}', 'id notificationId token topic title body link badge consent quiet expiresAt attempt silent')
  and not exists (select 1 from jsonb_array_elements(:'m'::jsonb -> 'messages') x where x ->> 'token' <> 'ExponentPushToken[wlasciciel01]'));
select pg_temp.yes('drugi raz nic', public.edge_push_take('{}') = '{"messages":[]}');
select public.edge_push_report(jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', x ->> 'id', 'outcome', 'sent', 'ticket', 't-1')) from jsonb_array_elements(:'m'::jsonb -> 'messages') x)));
select pg_temp.yes('czekają na pokwitowanie', public.edge_push_tickets('{}') = '{"tickets":[]}');
update public.push_outbox set taken_at = now() - interval '20 minutes' where state = 'sent';
select public.edge_push_tickets('{}') as t \gset
select pg_temp.yes('pokwitowania raz na kwadrans', jsonb_array_length(:'t'::jsonb -> 'tickets') = jsonb_array_length(:'m'::jsonb -> 'messages') and public.edge_push_tickets('{}') = '{"tickets":[]}');
update public.push_tokens set updated_at = now() - interval '1 day';
select public.edge_push_report(jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', :'t'::jsonb #>> '{tickets,0,id}', 'outcome', 'dead', 'error', 'DeviceNotRegistered'))));
select pg_temp.yes('odinstalowany telefon znika', not exists (select 1 from public.push_tokens));


/* retry, hold, porzucona paczka, zablokowana osoba, telefon zapisany ponownie */
delete from public.push_outbox;
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[ola000000001]', :G, 'ios');
insert into public.notifications (id, user_id, kind, title, body, link) values ('97000000-0000-4000-8000-000000000001', :G, 'event_cancelled', 'a', 'b', '{"to":"city"}'), ('97000000-0000-4000-8000-000000000002', :G, 'event_cancelled', 'a', 'b', '{"to":"city"}');
insert into public.push_outbox (id, notification_id, token) values ('98000000-0000-4000-8000-000000000001', '97000000-0000-4000-8000-000000000001', 'ExponentPushToken[ola000000001]'),
  ('98000000-0000-4000-8000-000000000002', '97000000-0000-4000-8000-000000000002', 'ExponentPushToken[ola000000001]');
select pg_temp.yes('dwa po kolei', jsonb_array_length(public.edge_push_take('{"limit":1}') -> 'messages') = 1 and jsonb_array_length(public.edge_push_take('{"limit":9}') -> 'messages') = 1);
update public.push_outbox set taken_at = now() - interval '6 minutes';
select pg_temp.yes('porzucona paczka wraca, próba druga', public.edge_push_take('{}') #>> '{messages,1,attempt}' = '2');
select public.edge_push_report('{"results":[{"id":"98000000-0000-4000-8000-000000000001","outcome":"retry","afterS":60,"error":"x"},{"id":"98000000-0000-4000-8000-000000000002","outcome":"hold","until":"2099-01-01T08:00:00Z"},{"id":"nie","outcome":"sent"}]}');
select pg_temp.yes('retry zużywa próbę, hold nie', (select state = 'waiting' and attempts = 2 and not_before > now() + interval '50 seconds' from public.push_outbox where id = '98000000-0000-4000-8000-000000000001')
  and (select state = 'waiting' and attempts = 1 and not_before = '2099-01-01T08:00:00Z' from public.push_outbox where id = '98000000-0000-4000-8000-000000000002'));
update public.push_outbox set not_before = now() - interval '1 second';
update public.profiles set blocked_at = now() where id = :G;
select pg_temp.yes('zablokowanej osobie nic', public.edge_push_take('{}') = '{"messages":[]}');
select pg_temp.yes('i nie wraca', (select bool_and(state = 'done') from public.push_outbox));
update public.push_outbox set state = 'sent', ticket = 't', taken_at = now() - interval '1 hour';
select public.edge_push_report('{"results":[{"id":"98000000-0000-4000-8000-000000000001","outcome":"dead"}]}');
select pg_temp.yes('telefon zapisany po wysłaniu zostaje', (select count(*) from public.push_tokens) = 1);
update public.push_outbox set taken_at = now() - interval '25 hours';
select pg_temp.yes('po dobie nie pytamy', public.edge_push_tickets('{}') = '{"tickets":[]}');

select pg_temp.yes('śmieci w plikach: stare i niczyje', (select public.edge_files_take('{}') -> 'files' @> '[{"bucket":"public","path":"event/aaaaaaaaaaaaaaaaaaaa.jpg"},{"bucket":"public","path":"spot/cccccccccccccccccccc.jpg"}]')
  and not public.edge_files_take('{}') -> 'files' @> '[{"path":"spot/bbbbbbbbbbbbbbbbbbbb.jpg"}]' and not public.edge_files_take('{}') -> 'files' @> '[{"path":"menu_scan/dddddddddddddddddddd.jpg"}]');
select pg_temp.yes('rozliczenie plików', public.edge_files_done('{"files":[]}') = '{"ok":true}');
select pg_temp.yes('funkcje brzegowe tylko dla serwera: ' || f, not has_function_privilege('anon', f || '(jsonb)', 'execute') and not has_function_privilege('authenticated', f || '(jsonb)', 'execute') and has_function_privilege('service_role', f || '(jsonb)', 'execute'))
  from unnest(array['public.edge_push_take', 'public.edge_push_report', 'public.edge_push_tickets', 'public.edge_files_take', 'public.edge_files_done']) f;
select pg_temp.yes('pomocnicze funkcje admina nie dla telefonu', not exists (select 1 from pg_proc p where p.pronamespace = 'private'::regnamespace and (p.proname like 'adm\_%' or p.proname like 'tick%' or p.proname in ('erase_person', 'queue_add', 'queue_close'))
  and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))));

select pg_temp.yes('każda z 34 metod wywołana dobrze i z odmową', (select count(*) filter (where good) = 34 and count(*) filter (where not good) = 34 from tapi_seen));
\o
\echo admin.sql: dobrze
