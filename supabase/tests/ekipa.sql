-- Znajomi, wspólne wieczory i plan dnia. Na świeżej bazie z wszystkimi migracjami:
--
--   psql -X -q -v ON_ERROR_STOP=1 -d <baza> -f supabase/tests/ekipa.sql
--
-- Każda metoda idzie tak jak z telefonu: rola `authenticated` albo `anon` i token osoby.
-- Wszystko dzieje się w jednej transakcji i na końcu znika.

\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create schema if not exists storage;
create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);

/** Wywołanie metody. Odmowa wraca jako {"raised": kod, "details": …}. */
create function pg_temp.call(who uuid, m text, p jsonb default '{}') returns jsonb language plpgsql as $$
declare
  f text := private.rpc_name(m);
  r jsonb;
  d text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), true);
  execute case when who is null then 'set local role anon' else 'set local role authenticated' end;
  execute format('select public.%I($1)', f) into r using p;
  reset role;
  return r;
exception when others then
  get stacked diagnostics d = pg_exception_detail;
  reset role;
  if sqlstate <> 'P0001' then
    return jsonb_build_object('raised', sqlstate, 'details', sqlerrm);
  end if;
  return jsonb_build_object('raised', sqlerrm, 'details', coalesce(nullif(d, ''), '{}')::jsonb);
end $$;

create function pg_temp.is(what text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then
    raise exception E'% \n  jest:  %\n  ma być: %', what, got, want;
  end if;
end $$;
create function pg_temp.refused(what text, r jsonb, code text, details jsonb default null) returns void language plpgsql as $$
begin
  if r ->> 'raised' is distinct from code or (details is not null and not r -> 'details' @> details) then
    raise exception E'% \n  jest:  %\n  ma być: % %', what, r, code, details;
  end if;
end $$;
create function pg_temp.keys(r jsonb) returns text language sql as $$ select string_agg(k, ' ' order by k) from jsonb_object_keys(r) k $$;

/* ─────────────────────────────────────────────────────────────── dane ── */

create temp table t (k text primary key, v jsonb);
create function pg_temp.put(k text, v jsonb) returns jsonb language sql as $$
  insert into t values (k, v) on conflict (k) do update set v = excluded.v returning v $$;
create function pg_temp.get(k text) returns jsonb language sql as $$ select v from t where t.k = $1 $$;
grant all on t to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'ola@example.test', '{"full_name":"Ola Nowak"}'),
  ('a0000000-0000-4000-8000-000000000002', 'jan@example.test', '{"full_name":"Jan Kowal"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ewa@example.test', '{"full_name":"Ewa Lis"}'),
  ('a0000000-0000-4000-8000-000000000004', 'zenon@example.test', '{"full_name":"Zenon Obcy"}'),
  ('a0000000-0000-4000-8000-000000000005', 'lucja@example.test', '{"full_name":"Łucja Bez"}');
update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id::text like 'a0000000-%' and id <> 'a0000000-0000-4000-8000-000000000005';
\set ola '''a0000000-0000-4000-8000-000000000001''::uuid'
\set jan '''a0000000-0000-4000-8000-000000000002''::uuid'
\set ewa '''a0000000-0000-4000-8000-000000000003''::uuid'
\set zen '''a0000000-0000-4000-8000-000000000004''::uuid'
\set luc '''a0000000-0000-4000-8000-000000000005''::uuid'

create function pg_temp.week(o text, c text) returns jsonb language sql as $$
  select jsonb_object_agg(d::text, jsonb_build_array(jsonb_build_object('open', o, 'close', c))) from generate_series(1, 7) d $$;
create function pg_temp.pic(ref text) returns jsonb language sql as $$
  select jsonb_build_object('id', 'p', 'ref', ref, 'width', 800, 'height', 600, 'color', '#aabbcc', 'focal', '{"x":0.5,"y":0.5}'::jsonb) $$;

insert into public.venues (id, name, cat, cat_label, slug, kind, address, lat, lng, price_level, moods, week, status, public_since)
select 'ek-' || i, 'Lokal ' || i, (enum_range(null::public.venue_cat))[1], 'x', 'ek-' || i, (array['cafe', 'restaurant', 'bar', 'culture', 'sweets'])[1 + i % 5],
       'Rynek ' || i, 50.0600 + i * 0.0008, 19.9400 + i * 0.0006, 1 + i % 3, array[(array['calm', 'foodie', 'culture', 'party'])[1 + i % 4]],
       case when i = 9 then '{"1":[],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}' when i = 8 then pg_temp.week('08:00', '09:00') else pg_temp.week('08:00', '02:00') end,
       case when i = 10 then 'draft' else 'verified' end, now()
  from generate_series(1, 10) i;
insert into public.venue_photos (venue_id, photo, pos) values ('ek-1', pg_temp.pic('asset/a.jpg'), 0);
insert into public.spots (id, pl, slot, name, lat, lng, price_grosze, stay_min, moods, interests)
values ('ek-kopiec', 'Kopiec', 'pm', '{"pl":"Kopiec","en":"Mound","it":"Tumulo"}', 50.0610, 19.9420, 1500, 60, array['outdoors'], array['art']);
insert into public.spots (id, pl, slot, name, lat, lng, week, moods)
values ('ek-zamkniete', 'Zamknięte', 'pm', '{"pl":"Zamknięte","en":"Closed","it":"Chiuso"}', 50.0610, 19.9420, pg_temp.week('05:00', '05:30'), array['calm']);
insert into public.events (id, title_pl, title_en, title_it, title, kind, starts_at, ends_at, price_grosze, spot)
select 'e0000000-0000-4000-8000-000000000001', 'Koncert', 'Gig', 'Concerto', '{"pl":"Koncert","en":"Gig","it":"Concerto"}', 'music',
       private.wall(current_date + 3, '20:00', 'Europe/Warsaw'), null, 4000, '{"name":"Park","address":"Park 1","lat":50.062,"lng":19.943}';

/* ──────────────────────────────────────────────────────────── znajomi ── */

select pg_temp.refused('bez konta', pg_temp.call(null, m), '42501') from unnest(array['friends.list', 'friends.invite', 'friends.accept', 'friends.remove', 'friends.block',
  'friends.unblock', 'friends.blocked', 'friends.ranking', 'rooms.mine', 'rooms.create', 'rooms.join', 'rooms.get', 'rooms.leave', 'rooms.removeMember', 'rooms.messages',
  'rooms.send', 'rooms.removeMessage', 'rooms.vote', 'rooms.photos', 'rooms.addPhoto', 'rooms.removePhoto', 'plans.save', 'plans.mine', 'plans.share', 'plans.remove']) m;
select pg_temp.refused('przed regulaminem', pg_temp.call(:luc, m), 'not_allowed', '{"reason":"terms"}') from unnest(array['friends.list', 'rooms.mine', 'plans.mine', 'rooms.create', 'plans.save']) m;

select pg_temp.put('inv', pg_temp.call(:ola, 'friends.invite'));
select pg_temp.is('kształt zaproszenia', pg_temp.keys(pg_temp.get('inv')), 'code expiresAt');
select pg_temp.is('to samo zaproszenie', pg_temp.call(:ola, 'friends.invite'), pg_temp.get('inv'));
select pg_temp.refused('mój własny kod', pg_temp.call(:ola, 'friends.accept', pg_temp.get('inv')), 'conflict', '{"reason":"already_member"}');
select pg_temp.is('zły kod wraca, nie leci', pg_temp.call(:jan, 'friends.accept', '{"code":"ZZZZZZZZ"}'), '{"error":{"code":"not_found","details":{}}}');
select pg_temp.is('zły kod jest policzony', (select n from public.rate_counters where bucket = 'codes' and subject = :jan::text), 1);

select pg_temp.put('fr', pg_temp.call(:jan, 'friends.accept', pg_temp.get('inv') || '{"onceKey":"b0000000-0000-4000-8000-000000000001"}'));
select pg_temp.is('kształt znajomego', pg_temp.keys(pg_temp.get('fr')), 'avatar handle id lastVisit level name since');
select pg_temp.is('znajomy', pg_temp.get('fr') ->> 'name', 'Ola Nowak');
select pg_temp.is('powtórka daje to samo', pg_temp.call(:jan, 'friends.accept', pg_temp.get('inv') || '{"onceKey":"b0000000-0000-4000-8000-000000000001"}'), pg_temp.get('fr'));
select pg_temp.is('już znajomi', pg_temp.call(:jan, 'friends.accept', pg_temp.get('inv')), pg_temp.get('fr'));
select pg_temp.is('zaproszenie zużyte raz', (select uses from public.friend_invites where code = pg_temp.get('inv') ->> 'code'), 1);
select pg_temp.is('Ola dostała wiadomość', (select title from public.notifications where user_id = :ola and kind = 'friend_joined'), 'Jan jest już wśród znajomych');
select pg_temp.is('widać się w obie strony', (pg_temp.call(:ola, 'friends.list') -> 0 ->> 'id')::uuid, :jan);

-- odwołane zaproszenie = nie ma go; wygasłe mówi, kiedy wygasło
select pg_temp.put('inv2', pg_temp.call(:ola, 'friends.invite', '{"renew":true}'));
select pg_temp.is('nowy kod', pg_temp.get('inv2') ->> 'code' <> pg_temp.get('inv') ->> 'code', true);
select pg_temp.is('stary kod nie działa', pg_temp.call(:ewa, 'friends.accept', pg_temp.get('inv')) #>> '{error,code}', 'not_found');
update public.friend_invites set expires_at = now() - interval '1 hour' where code = pg_temp.get('inv2') ->> 'code';
select pg_temp.refused('wygasłe', pg_temp.call(:ewa, 'friends.accept', pg_temp.get('inv2')), 'expired');
select pg_temp.put('inv3', pg_temp.call(:ola, 'friends.invite'));
select pg_temp.refused('wygasłe także po wydaniu nowego', pg_temp.call(:ewa, 'friends.accept', pg_temp.get('inv2')), 'expired');
select pg_temp.is('Ewa dołącza', pg_temp.call(:ewa, 'friends.accept', pg_temp.get('inv3')) ->> 'name', 'Ola Nowak');

-- ostatnia wizyta tylko za zgodą, dzień bez godziny
insert into public.taps (user_id, venue_id, at, visit_no, cell) values (:jan, 'ek-1', now() - interval '3 days', 1, '0_0');
insert into public.points_ledger (user_id, points, reason) values (:jan, 100, 'visit'), (:jan, 500, 'adjust'), (:ola, 50, 'visit');
insert into public.points_ledger (user_id, points, reason, at) values (:ola, 400, 'visit', now() - interval '70 days');
select pg_temp.is('bez zgody', (select x -> 'lastVisit' from jsonb_array_elements(pg_temp.call(:ola, 'friends.list')) x where x ->> 'name' = 'Jan Kowal'), 'null');
update public.profiles set friends_see_visits = true where id = :jan;
select pg_temp.is('za zgodą', (select x #>> '{lastVisit,venue,id}' || (x #>> '{lastVisit,date}' ~ '^\d{4}-\d\d-\d\d$')::text from jsonb_array_elements(pg_temp.call(:ola, 'friends.list')) x where x ->> 'name' = 'Jan Kowal'), 'ek-1true');

select pg_temp.is('ranking miesiąca z samych stuknięć', (select string_agg((x #>> '{person,name}') || (x ->> 'points') || (x ->> 'me'), ', ') from jsonb_array_elements(pg_temp.call(:ola, 'friends.ranking', '{"period":"month"}') -> 'rows') x),
  'Jan Kowal100false, Ola Nowak50true, Ewa Lis0false');
select pg_temp.is('ranking od początku', pg_temp.call(:ola, 'friends.ranking', '{"period":"all"}') #>> '{rows,0,points}', '450');
update public.profiles set in_friends_ranking = false where id = :ewa;
select pg_temp.is('kto nie chce, tego nie ma', jsonb_array_length(pg_temp.call(:ola, 'friends.ranking', '{"period":"all"}') -> 'rows'), 2);
select pg_temp.refused('zły okres', pg_temp.call(:ola, 'friends.ranking', '{"period":"week"}'), 'invalid', '{"fields":{"period":"unknown"}}');

/* ─────────────────────────────────────────────────────── wspólny wieczór ── */

select pg_temp.refused('złe pola naraz', pg_temp.call(:ola, 'rooms.create', '{"name":" ","startsAt":"2020-01-01T18:00:00.000Z"}'), 'invalid', '{"fields":{"name":"required","startsAt":"in_past"}}');
select pg_temp.refused('za daleko', pg_temp.call(:ola, 'rooms.create', jsonb_build_object('name', 'x', 'startsAt', private.iso(now() + interval '61 days'))), 'invalid', '{"fields":{"startsAt":"too_far_ahead"}}');
select pg_temp.put('new', jsonb_build_object('name', 'Sylwester', 'startsAt', private.iso(now() + interval '1 day'), 'onceKey', 'b0000000-0000-4000-8000-000000000002'));
select pg_temp.put('room', pg_temp.call(:ola, 'rooms.create', pg_temp.get('new')));
select pg_temp.is('kształt pokoju', pg_temp.keys(pg_temp.get('room')), 'code id leading members mine name people photos revealAt startsAt unread votes');
select pg_temp.is('powtórka nie zakłada drugiego', pg_temp.call(:ola, 'rooms.create', pg_temp.get('new')), pg_temp.get('room'));
select pg_temp.is('jeden pokój', (select count(*) from public.rooms r join public.room_members m on m.room_id = r.id where m.user_id = :ola), 1::bigint);
select pg_temp.is('odsłonięcie o dziesiątej następnego dnia', to_char((pg_temp.get('room') ->> 'revealAt')::timestamptz at time zone 'Europe/Warsaw', 'HH24:MI'), '10:00');
select pg_temp.is('wieczór po północy należy do wczoraj', private.reveal_for('2027-03-06T00:30:00Z'), '2027-03-06T09:00:00Z'::timestamptz);

create function pg_temp.r(more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('roomId', pg_temp.get('room') ->> 'id') || more $$;

select pg_temp.refused('obcy nie widzi pokoju', pg_temp.call(:zen, m, pg_temp.r('{"venueId":"ek-1","content":{"type":"text","text":"hej"},"personId":"a0000000-0000-4000-8000-000000000001"}')), 'not_found')
  from unnest(array['rooms.get', 'rooms.messages', 'rooms.send', 'rooms.vote', 'rooms.photos', 'rooms.addPhoto', 'rooms.removeMember']) m;
select pg_temp.is('zły kod pokoju', pg_temp.call(:zen, 'rooms.join', '{"code":"ZZZZZZZZ"}') #>> '{error,code}', 'not_found');
select pg_temp.is('Jan dołącza', pg_temp.call(:jan, 'rooms.join', pg_temp.get('room')) ->> 'members', '2');
select pg_temp.is('drugi raz nic nie zmienia', pg_temp.call(:jan, 'rooms.join', pg_temp.get('room')) ->> 'members', '2');
select pg_temp.is('Zenon dołącza', pg_temp.call(:zen, 'rooms.join', pg_temp.get('room')) ->> 'members', '3');
update public.room_members set joined_at = joined_at + case user_id when :jan then interval '1 second' when :zen then interval '2 seconds' else '0' end;

-- czat
select pg_temp.put('msg', pg_temp.call(:jan, 'rooms.send', pg_temp.r('{"content":{"type":"text","text":" O której? "},"onceKey":"b0000000-0000-4000-8000-000000000003"}')));
select pg_temp.is('kształt wiadomości', pg_temp.keys(pg_temp.get('msg')), 'at author content id key me');
select pg_temp.is('treść i klucz', (pg_temp.get('msg') #>> '{content,text}') || (pg_temp.get('msg') ->> 'key'), 'O której?b0000000-0000-4000-8000-000000000003');
select pg_temp.is('powtórka nie wysyła drugi raz', pg_temp.call(:jan, 'rooms.send', pg_temp.r('{"content":{"type":"text","text":"O której?"},"onceKey":"b0000000-0000-4000-8000-000000000003"}')), pg_temp.get('msg'));
select pg_temp.is('jedna wiadomość', (select count(*) from public.room_messages where type = 'text'), 1::bigint);
select pg_temp.is('Ola ma jedną nową', pg_temp.call(:ola, 'rooms.mine') #>> '{0,unread}', '1');
select pg_temp.is('Jan swojej nie liczy', pg_temp.call(:jan, 'rooms.mine') #>> '{0,unread}', '0');
select pg_temp.is('wiadomość w skrzynce Oli', (select body from public.notifications where user_id = :ola and kind = 'room_message' and read_at is null), 'Jan: O której?');
select pg_temp.put('page', pg_temp.call(:ola, 'rooms.messages', pg_temp.r('{"limit":2}')));
select pg_temp.is('najnowsze na górze, cudzy klucz ukryty', (pg_temp.get('page') #>> '{items,0,content,text}') || (pg_temp.get('page') #> '{items,0,key}')::text, 'O której?null');
select pg_temp.is('dalsza strona', jsonb_array_length(pg_temp.call(:ola, 'rooms.messages', pg_temp.r(jsonb_build_object('cursor', pg_temp.get('page') ->> 'cursor'))) -> 'items'), 2);
select pg_temp.is('przeczytane', pg_temp.call(:ola, 'rooms.get', pg_temp.r()) ->> 'unread', '0');
select pg_temp.is('powiadomienie też przeczytane', (select count(*) from public.notifications where user_id = :ola and kind = 'room_message' and read_at is null), 0::bigint);
select pg_temp.refused('zły kursor', pg_temp.call(:ola, 'rooms.messages', pg_temp.r('{"cursor":"1.x"}')), 'invalid');
select pg_temp.is('lokal', pg_temp.call(:ola, 'rooms.send', pg_temp.r('{"content":{"type":"venue","venueId":"ek-1"}}')) #>> '{content,venue,name}', 'Lokal 1');
select pg_temp.refused('lokal, którego goście nie widzą', pg_temp.call(:ola, 'rooms.send', pg_temp.r('{"content":{"type":"venue","venueId":"ek-10"}}')), 'not_found');
select pg_temp.refused('pusta', pg_temp.call(:ola, 'rooms.send', pg_temp.r('{"content":{"type":"text","text":"  "}}')), 'invalid', '{"fields":{"content.text":"required"}}');
select pg_temp.refused('nieznany rodzaj', pg_temp.call(:ola, 'rooms.send', pg_temp.r('{"content":{"type":"info","info":"left"}}')), 'invalid', '{"fields":{"content":"unknown"}}');
select pg_temp.is('cudzej nie usunę', pg_temp.call(:ola, 'rooms.removeMessage', pg_temp.r(jsonb_build_object('messageId', pg_temp.get('msg') ->> 'id'))), '{"ok":true}');
select pg_temp.is('dalej jest', (select text from public.room_messages where id = (pg_temp.get('msg') ->> 'id')::uuid), 'O której?');
select pg_temp.call(:jan, 'rooms.removeMessage', pg_temp.r(jsonb_build_object('messageId', pg_temp.get('msg') ->> 'id')));
select pg_temp.is('swoją tak, razem z treścią', (select removed_at is not null and text is null from public.room_messages where id = (pg_temp.get('msg') ->> 'id')::uuid), true);
select pg_temp.is('widać, że była', (select count(*) from jsonb_array_elements(pg_temp.call(:ola, 'rooms.messages', pg_temp.r()) -> 'items') x where x -> 'content' = '{"type":"removed"}'), 1::bigint);

-- głosy
select pg_temp.put('v', pg_temp.call(:ola, 'rooms.vote', pg_temp.r('{"venueId":"ek-1"}')));
select pg_temp.is('kształt głosu', pg_temp.keys(pg_temp.get('v') #> '{votes,0}'), 'count mine venue voters');
select pg_temp.is('prowadzi', (pg_temp.get('v') #>> '{leading,id}') || (pg_temp.get('v') #>> '{votes,0,mine}'), 'ek-1true');
select pg_temp.call(:jan, 'rooms.vote', pg_temp.r('{"venueId":"ek-2"}'));
select pg_temp.is('zmiana zdania', pg_temp.call(:ola, 'rooms.vote', pg_temp.r('{"venueId":"ek-2"}')) #>> '{votes,0,count}', '2');
select pg_temp.is('jeden głos na osobę', (select count(*) from public.room_votes), 2::bigint);
select pg_temp.is('głos cofnięty', pg_temp.call(:jan, 'rooms.vote', pg_temp.r('{"venueId":null}')) #>> '{votes,0,count}', '1');
select pg_temp.refused('nie ma takiego lokalu', pg_temp.call(:ola, 'rooms.vote', pg_temp.r('{"venueId":"nic"}')), 'not_found');

-- zdjęcia: zamknięte do odsłonięcia, także dla autora
insert into storage.objects (bucket_id, name, owner_id)
values ('private', 'room/aaaaaaaaaaaaaaaa0001.jpg', :ola::text), ('private', 'room/aaaaaaaaaaaaaaaa0002.jpg', :jan::text), ('private', 'room/aaaaaaaaaaaaaaaa0003.jpg', :ola::text);
select pg_temp.put('pic', pg_temp.call(:ola, 'rooms.addPhoto', pg_temp.r(jsonb_build_object('photo', pg_temp.pic('private/room/aaaaaaaaaaaaaaaa0001.jpg')))));
select pg_temp.is('kształt zdjęcia', pg_temp.keys(pg_temp.get('pic')), 'at author id mine photo');
select pg_temp.is('zamknięte dla autora', pg_temp.get('pic') -> 'photo', 'null');
select pg_temp.refused('cudzy plik', pg_temp.call(:ola, 'rooms.addPhoto', pg_temp.r(jsonb_build_object('photo', pg_temp.pic('private/room/aaaaaaaaaaaaaaaa0002.jpg')))), 'invalid', '{"fields":{"photo.ref":"unknown"}}');
select pg_temp.refused('ten sam plik drugi raz', pg_temp.call(:ola, 'rooms.addPhoto', pg_temp.r(jsonb_build_object('photo', pg_temp.pic('private/room/aaaaaaaaaaaaaaaa0001.jpg')))), 'invalid');
select pg_temp.call(:jan, 'rooms.addPhoto', pg_temp.r(jsonb_build_object('photo', pg_temp.pic('private/room/aaaaaaaaaaaaaaaa0002.jpg'))));
select pg_temp.is('żaden adres nie wychodzi', (select count(*) from unnest(array[:ola, :jan, :zen]) who
  where (pg_temp.call(who, 'rooms.photos', pg_temp.r())::text || pg_temp.call(who, 'rooms.messages', pg_temp.r())::text || pg_temp.call(who, 'rooms.get', pg_temp.r())::text) like '%aaaaaaaaaaaaaaaa%'), 0::bigint);
select pg_temp.is('ile jest', pg_temp.call(:ola, 'rooms.get', pg_temp.r()) -> 'photos', '{"total":2,"mine":1}');

-- blokada: znika znajomość, wiadomości i zdjęcia; kod Oli dla Jana nie działa
select pg_temp.refused('nie znam', pg_temp.call(:ewa, 'friends.block', jsonb_build_object('personId', :zen)), 'not_found');
select pg_temp.refused('siebie nie', pg_temp.call(:ola, 'friends.block', jsonb_build_object('personId', :ola)), 'invalid', '{"fields":{"personId":"unknown"}}');
select pg_temp.is('blokuję', pg_temp.call(:ola, 'friends.block', jsonb_build_object('personId', :jan)), '{"ok":true}');
select pg_temp.is('drugi raz też', pg_temp.call(:ola, 'friends.block', jsonb_build_object('personId', :jan)), '{"ok":true}');
select pg_temp.is('po znajomości', private.are_friends(:ola, :jan), false);
select pg_temp.is('lista', pg_temp.call(:ola, 'friends.blocked') #>> '{0,name}', 'Jan Kowal');
select pg_temp.is('nie widzę jego wiadomości', (select count(*) from jsonb_array_elements(pg_temp.call(:ola, 'rooms.messages', pg_temp.r()) -> 'items') x where x #>> '{author,name}' = 'Jan Kowal'), 0::bigint);
select pg_temp.is('kod nie działa', pg_temp.call(:jan, 'friends.accept', pg_temp.get('inv3')) #>> '{error,code}', 'not_found');
select pg_temp.is('plik zamknięty dla wszystkich', (select bool_or(private.can_open_room_file('room/aaaaaaaaaaaaaaaa0001.jpg', who)) from unnest(array[:ola, :jan, :zen, :ewa]) who), false);
update public.rooms set reveal_at = now() - interval '1 minute';
select pg_temp.is('plik otwarty dla pokoju, nie dla zablokowanego i obcego', (select string_agg(private.can_open_room_file('room/aaaaaaaaaaaaaaaa0001.jpg', who)::text, ' ' order by i) from unnest(array[:ola, :zen, :jan, :ewa]) with ordinality u(who, i)), 'true true false false');
select pg_temp.is('odsłonięte', pg_temp.call(:zen, 'rooms.photos', pg_temp.r()) #>> '{0,photo,width}', '800');
select pg_temp.is('zablokowany nie widzi moich zdjęć', (select count(*) from jsonb_array_elements(pg_temp.call(:jan, 'rooms.photos', pg_temp.r())) x where x #>> '{author,name}' = 'Ola Nowak'), 0::bigint);
select pg_temp.is('ja nie widzę jego', jsonb_array_length(pg_temp.call(:ola, 'rooms.photos', pg_temp.r())), 1);
select pg_temp.is('album zamknięty, kodu nie ma', pg_temp.call(:ola, 'rooms.get', pg_temp.r()) -> 'code', 'null');
select pg_temp.refused('po odsłonięciu nic nie dodasz', pg_temp.call(:ola, 'rooms.addPhoto', pg_temp.r(jsonb_build_object('photo', pg_temp.pic('private/room/aaaaaaaaaaaaaaaa0003.jpg')))), 'not_allowed', '{"reason":"state"}');
select pg_temp.refused('po odsłonięciu nikt nie dołączy', pg_temp.call(:ewa, 'rooms.join', pg_temp.get('room')), 'expired');
update public.rooms set reveal_at = now() + interval '1 day';
select pg_temp.is('odblokowuję', pg_temp.call(:ola, 'friends.unblock', jsonb_build_object('personId', :jan)), '{"ok":true}');
select pg_temp.is('pusto', pg_temp.call(:ola, 'friends.blocked'), '[]');

select pg_temp.call(:jan, 'rooms.removePhoto', pg_temp.r(jsonb_build_object('photoId', pg_temp.get('pic') ->> 'id')));
select pg_temp.is('cudzego zdjęcia nie usunę', (select count(*) from public.room_photos), 2::bigint);
select pg_temp.call(:ola, 'rooms.removePhoto', pg_temp.r(jsonb_build_object('photoId', pg_temp.get('pic') ->> 'id')));
select pg_temp.is('swoje tak', (select count(*) from public.room_photos), 1::bigint);

-- limity
insert into public.room_messages (room_id, user_id, type, text) select (pg_temp.get('room') ->> 'id')::uuid, :zen, 'text', 'x' from generate_series(1, 20);
select pg_temp.refused('za szybko', pg_temp.call(:zen, 'rooms.send', pg_temp.r('{"content":{"type":"text","text":"x"}}')), 'limit', '{"what":"messages","max":20}');

-- wyjście i wyproszenie
select pg_temp.refused('tylko założyciel', pg_temp.call(:jan, 'rooms.removeMember', pg_temp.r(jsonb_build_object('personId', :zen))), 'not_allowed', '{"reason":"role"}');
select pg_temp.refused('nie siebie', pg_temp.call(:ola, 'rooms.removeMember', pg_temp.r(jsonb_build_object('personId', :ola))), 'invalid');
select pg_temp.is('kogo już nie ma: nic się nie zmienia, kod też', pg_temp.call(:ola, 'rooms.removeMember', pg_temp.r(jsonb_build_object('personId', :ewa))) ->> 'code', pg_temp.get('room') ->> 'code');
select pg_temp.put('after', pg_temp.call(:ola, 'rooms.removeMember', pg_temp.r(jsonb_build_object('personId', :zen))));
select pg_temp.is('nowy kod', (pg_temp.get('after') ->> 'members') || (pg_temp.get('after') ->> 'code' <> pg_temp.get('room') ->> 'code')::text, '2true');
select pg_temp.is('stary kod nie wpuszcza', pg_temp.call(:zen, 'rooms.join', pg_temp.get('room')) #>> '{error,code}', 'not_found');
select pg_temp.is('Ola wychodzi', pg_temp.call(:ola, 'rooms.leave', pg_temp.r()), '{"ok":true}');
select pg_temp.is('pokój przechodzi na Jana', pg_temp.call(:jan, 'rooms.get', pg_temp.r()) ->> 'mine', 'true');
select pg_temp.refused('już mnie tu nie ma', pg_temp.call(:ola, 'rooms.get', pg_temp.r()), 'not_found');
select private.leave_all_rooms(:jan);
select pg_temp.is('ostatni gasi światło', (select count(*) from public.rooms), 0::bigint);

/* ──────────────────────────────────────────────────────────── plan dnia ── */

select pg_temp.put('q', jsonb_build_object('date', current_date + 3, 'from', '14:00', 'to', '23:30', 'moods', '["foodie","culture"]'::jsonb, 'pace', 'fast', 'budgetGrosze', 25000, 'start', '{"lat":50.0605,"lng":19.9405}'::jsonb, 'seed', 7));
select pg_temp.put('plan', pg_temp.call(null, 'plans.generate', pg_temp.get('q')));
select pg_temp.is('kształt planu', pg_temp.keys(pg_temp.get('plan')), 'costGrosze currency days request stops walkM');
select pg_temp.is('kształt dnia', pg_temp.keys(pg_temp.get('plan') #> '{days,0}'), 'costGrosze date day from short stops to walkM');
select pg_temp.is('kształt przystanku', pg_temp.keys(pg_temp.get('plan') #> '{stops,0}') || '|' || pg_temp.keys(pg_temp.get('plan') #> '{stops,0,place}'),
  'arrive by costGrosze fromPreviousM leave place travelMin warning why|address check cover day district id kind lat link lng name note type');
select pg_temp.is('ten sam seed, ten sam plan', pg_temp.call(null, 'plans.generate', pg_temp.get('q')), pg_temp.get('plan'));
select pg_temp.is('szybkie tempo, bez budżetu: pięć przystanków', jsonb_array_length(pg_temp.call(null, 'plans.generate', pg_temp.get('q') || '{"budgetGrosze":null}') -> 'stops'), 5);
select pg_temp.is('zasady planu: ' || seed, (
  with s as (select x, i, lag(x ->> 'leave') over (order by i) as before from jsonb_array_elements(d -> 'stops') with ordinality u(x, i))
  select bool_and((before is null or before <= x ->> 'arrive') and x ->> 'arrive' < x ->> 'leave' and x -> 'warning' = 'null'
                  and not x #>> '{place,id}' in ('ek-8', 'ek-9', 'ek-10', 'ek-zamkniete'))
         and count(distinct x #>> '{place,id}') = count(*) and (d ->> 'costGrosze')::integer <= 25000 and max(x ->> 'leave') <= '23:30' from s), true)
  from generate_series(1, 25) seed cross join lateral (select pg_temp.call(:ola, 'plans.generate', pg_temp.get('q') || jsonb_build_object('seed', seed)) d) y;
select pg_temp.refused('złe pytanie', pg_temp.call(null, 'plans.generate', pg_temp.get('q') || '{"date":"2020-01-01","pace":"x","moods":["y"]}'), 'invalid', '{"fields":{"date":"in_past","pace":"unknown","moods":"unknown"}}');
select pg_temp.is('noc bez otwartych miejsc: krótszy plan', jsonb_array_length(pg_temp.call(null, 'plans.generate', pg_temp.get('q') || '{"from":"03:00","to":"03:30"}') -> 'stops'), 0);

create function pg_temp.refs() returns jsonb language sql as $$ select jsonb_agg(jsonb_build_object('type', x #> '{place,type}', 'id', x #> '{place,id}') order by i) from jsonb_array_elements(pg_temp.get('plan') -> 'stops') with ordinality u(x, i) $$;
-- dlaczego dzień jest krótszy (`short`), wie tylko układanie: miejsca wybrane przez gościa nie mają czego tłumaczyć
select pg_temp.is('policzone od nowa: to samo', pg_temp.call(null, 'plans.fit', jsonb_build_object('request', pg_temp.get('q'), 'stops', pg_temp.refs())), jsonb_set(pg_temp.get('plan'), '{days,0,short}', 'null'));
select pg_temp.is('tyle, ile chce gość', (select (x #>> '{place,stayMin}') || ' ' || (x ->> 'leave')::time - (x ->> 'arrive')::time from jsonb_array_elements(pg_temp.call(null, 'plans.fit', jsonb_build_object('request', pg_temp.get('q'), 'stops',
  jsonb_set(pg_temp.refs(), '{0,stayMin}', '35'))) -> 'stops') with ordinality u(x, i) where i = 1), '35 00:35:00');
select pg_temp.is('zamknięte jest zaznaczone, nie wyrzucone', pg_temp.call(null, 'plans.fit', jsonb_build_object('request', pg_temp.get('q'), 'stops', '[{"type":"venue","id":"ek-8"},{"type":"venue","id":"nie-ma"},{"type":"venue","id":"ek-9"}]'::jsonb)) #>> '{stops,1,warning}', 'closed');
select pg_temp.refused('to samo miejsce dwa razy', pg_temp.call(null, 'plans.fit', jsonb_build_object('request', pg_temp.get('q'), 'stops', '[{"type":"venue","id":"ek-1"},{"type":"venue","id":"ek-1"}]'::jsonb)), 'invalid', '{"fields":{"stops":"format"}}');
select pg_temp.put('sw', pg_temp.call(null, 'plans.swaps', jsonb_build_object('request', pg_temp.get('q') || '{"budgetGrosze":null}', 'stops', pg_temp.refs(), 'index', 1)));
select pg_temp.is('zamiany: do pięciu, żadnego z planu', (select count(*) between 1 and 5 and bool_and(not pg_temp.refs() @> jsonb_build_array(jsonb_build_object('type', x #> '{place,type}', 'id', x #> '{place,id}'))) from jsonb_array_elements(pg_temp.get('sw')) x), true);
select pg_temp.refused('nie ma takiego przystanku', pg_temp.call(null, 'plans.swaps', jsonb_build_object('request', pg_temp.get('q'), 'stops', pg_temp.refs(), 'index', 9)), 'invalid', '{"fields":{"index":"too_big"}}');

select pg_temp.put('save', jsonb_build_object('name', 'Sobota', 'request', pg_temp.get('q'), 'stops', pg_temp.refs(), 'onceKey', 'b0000000-0000-4000-8000-000000000009'));
select pg_temp.put('mine', pg_temp.call(:ola, 'plans.save', pg_temp.get('save')));
select pg_temp.is('kształt zapisanego', pg_temp.keys(pg_temp.get('mine')), 'author cover date draft id mine name shareCode stops');
select pg_temp.is('powtórka nie zapisuje drugi raz', pg_temp.call(:ola, 'plans.save', pg_temp.get('save')), pg_temp.get('mine'));
select pg_temp.is('nie wiemy, skąd rusza', pg_temp.get('mine') #> '{draft,request,start}', 'null');
select pg_temp.is('bez miejsca startu nie ma drogi do pierwszego', pg_temp.get('mine') #> '{draft,stops,0,fromPreviousM}', 'null');
select pg_temp.is('autor po imieniu', (pg_temp.get('mine') ->> 'author') || (pg_temp.get('mine') ->> 'stops') || (pg_temp.get('mine') ->> 'mine'), 'Ola' || jsonb_array_length(pg_temp.refs()) || 'true');
select pg_temp.refused('zniknęło miejsce', pg_temp.call(:ola, 'plans.save', jsonb_build_object('name', 'x', 'request', pg_temp.get('q'), 'stops', '[{"type":"venue","id":"ek-10"}]'::jsonb)), 'not_found');
create function pg_temp.pl(more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('planId', pg_temp.get('mine') ->> 'id') || more $$;
select pg_temp.refused('cudzy plan: ' || m, pg_temp.call(:jan, m, pg_temp.get('save') - 'onceKey' || pg_temp.pl('{"on":true}')), 'not_found') from unnest(array['plans.get', 'plans.share', 'plans.save']) m;
select pg_temp.refused('bez konta po numerze nie', pg_temp.call(null, 'plans.get', pg_temp.pl()), 'not_found');
select pg_temp.is('poprawiony, ten sam', pg_temp.call(:ola, 'plans.save', pg_temp.get('save') - 'onceKey' || pg_temp.pl('{"name":"Niedziela"}')) ->> 'id', pg_temp.get('mine') ->> 'id');
select pg_temp.put('sh', pg_temp.call(:ola, 'plans.share', pg_temp.pl('{"on":true}')));
select pg_temp.is('karta', pg_temp.keys(pg_temp.get('sh')) || length(pg_temp.get('sh') ->> 'shareCode'), 'cover date id name shareCode stops40');
select pg_temp.is('link dalej ten sam', pg_temp.call(:ola, 'plans.share', pg_temp.pl('{"on":true}')), pg_temp.get('sh'));
select pg_temp.is('z linku, bez konta', (pg_temp.call(null, 'plans.get', pg_temp.get('sh')  - 'planId') ->> 'mine') || (pg_temp.call(null, 'plans.get', pg_temp.get('sh')) ->> 'name'), 'falseNiedziela');
select pg_temp.is('link wyłączony', pg_temp.call(:ola, 'plans.share', pg_temp.pl('{"on":false}')) -> 'shareCode', 'null');
select pg_temp.refused('stary link nie żyje', pg_temp.call(null, 'plans.get', pg_temp.get('sh')), 'not_found');
select pg_temp.call(:ola, 'plans.save', pg_temp.get('save') - 'onceKey' || jsonb_build_object('name', 'Plan ' || i)) from generate_series(1, 3) i;
select pg_temp.put('pp', pg_temp.call(:ola, 'plans.mine', '{"limit":3}'));
select pg_temp.is('strony', jsonb_array_length(pg_temp.get('pp') -> 'items') + jsonb_array_length(pg_temp.call(:ola, 'plans.mine', jsonb_build_object('cursor', pg_temp.get('pp') ->> 'cursor')) -> 'items'), 4);

-- plan wysłany do pokoju dostaje link
select pg_temp.put('room', pg_temp.call(:ola, 'rooms.create', pg_temp.get('new') - 'onceKey'));
select pg_temp.is('plan w czacie', length(pg_temp.call(:ola, 'rooms.send', pg_temp.r(jsonb_build_object('content', jsonb_build_object('type', 'plan') || pg_temp.pl()))) #>> '{content,plan,shareCode}'), 40);
select pg_temp.is('cudzego nie usunę', pg_temp.call(:jan, 'plans.remove', pg_temp.pl()), '{"ok":true}');
select pg_temp.is('jest', (select count(*) from public.plans where id = (pg_temp.get('mine') ->> 'id')::uuid), 1::bigint);
select pg_temp.call(:ola, 'plans.remove', pg_temp.pl());
select pg_temp.is('nie ma, w czacie ślad', pg_temp.call(:ola, 'rooms.messages', pg_temp.r()) #>> '{items,0,content,type}', 'removed');

select pg_temp.is('już nie znajomi', pg_temp.call(:ola, 'friends.remove', jsonb_build_object('personId', :ewa)), '{"ok":true}');
select pg_temp.is('pusta lista', pg_temp.call(:ola, 'friends.list'), '[]');

-- wyłącznik admina
update public.feature_flags set is_on = false where key in ('friends', 'rooms', 'room_photos', 'planner');
select pg_temp.refused('wyłączone: ' || m, pg_temp.call(:ola, m, pg_temp.r()), 'not_allowed', '{"reason":"off"}') from unnest(array['friends.invite', 'friends.accept', 'rooms.create', 'rooms.join', 'rooms.addPhoto', 'plans.generate', 'plans.swaps', 'plans.save']) m;

select pg_temp.is('pomocnicze zamknięte', (select count(*) from pg_proc f where f.pronamespace = 'private'::regnamespace and has_function_privilege('authenticated', f.oid, 'execute') and has_schema_privilege('authenticated', 'private', 'usage')), 0::bigint);

rollback;
\o
\echo 'ekipa: ok'
