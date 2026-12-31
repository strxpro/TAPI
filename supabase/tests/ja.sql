-- Ja i moi ludzie: to, czego nie widać w scenariuszu wieczoru (`tests/backend/wieczor-ja.mjs`): zegar, limity, kto czego
-- się nie dowie, pliki przekazanych zdjęć i co zostaje po koncie. Na świeżej bazie z wszystkimi migracjami:
--
--   npm run test:db -- ja.sql

\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create schema if not exists storage;
create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);

/** Wywołanie metody z telefonu. Odmowa wraca jako {"raised": kod, "details": …}, także ta zwracana zamiast zgłoszenia. */
create function pg_temp.call(who uuid, m text, p jsonb default '{}', session uuid default null) returns jsonb language plpgsql as $$
declare
  f text := private.rpc_name(m);
  r jsonb;
  d text;
begin
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', who, 'session_id', session))::text, true);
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
  if yes is not true then
    raise exception 'NIE: % -> %', what, got;
  end if;
end $$;
create function pg_temp.keys(r jsonb) returns text language sql as $$ select string_agg(k, ' ' order by k) from jsonb_object_keys(r) k $$;
create function pg_temp.told(who uuid, k text) returns bigint language sql as $$ select count(*) from public.notifications n where n.user_id = who and n.kind = k $$;

insert into auth.users (id, email, raw_user_meta_data)
select ('a0000000-0000-4000-8000-00000000000' || n)::uuid, lower(x) || '@test.pl', jsonb_build_object('full_name', x || ' Nowak')
  from unnest(array['Ada', 'Bruno', 'Cela', 'Daga', 'Emil']) with ordinality u(x, n);
update public.profiles set terms_version = private.cfg_text('terms', 'guest') where id::text like 'a0000000-%';
\set ada '''a0000000-0000-4000-8000-000000000001''::uuid'
\set bru '''a0000000-0000-4000-8000-000000000002''::uuid'
\set cel '''a0000000-0000-4000-8000-000000000003''::uuid'
\set dag '''a0000000-0000-4000-8000-000000000004''::uuid'
\set emi '''a0000000-0000-4000-8000-000000000005''::uuid'

/* ───────────────────────────────────────────────────────────── zamknięte ── */

select pg_temp.ok('nowych tabel nikt nie czyta wprost: ' || t, not has_table_privilege(r, 'public.' || t, 'select') and not has_table_privilege(r, 'public.' || t, 'insert')
  and (select c.relrowsecurity from pg_class c where c.oid = ('public.' || t)::regclass))
  from unnest(array['handle_holds', 'friend_asks', 'collections', 'wishes']) t, unnest(array['anon', 'authenticated']) r;
select pg_temp.ok('funkcji pomocniczych z telefonu się nie zawoła: ' || f::text, not has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute'))
  from pg_proc p, lateral (select p.oid::regprocedure f) y
 where p.pronamespace = 'private'::regnamespace
   and p.proname in ('befriend', 'find_person', 'found_view', 'set_handle', 'sign_out', 'talk_copy', 'here_now', 'collections_of', 'wishes_of', 'stranger', 'tend_cards', 'drop_asks');

/* ─────────────────────────────────────────────────────────────────── nick ── */

select pg_temp.ok('nick', r ->> 'handle' = x, r) from (values (:ada, 'ada.n'), (:bru, 'bruno_n'), (:dag, 'daga')) v(who, x), lateral (select pg_temp.call(who, 'profile.update', jsonb_build_object('handle', x)) r) y;
select pg_temp.ok('zmiana dopiero po dwóch tygodniach', r ->> 'raised' = 'too_soon' and r #>> '{details,nextAt}' is not null, r) from pg_temp.call(:ada, 'profile.update', '{"handle":"ada.nowa"}') r;
update public.profiles set handle_at = now() - make_interval(days => private.cfg_int('handle', 'changeDays')) where id = :ada;
select pg_temp.ok('po dwóch tygodniach wolno', r ->> 'handle' = 'ada.nowa', r) from pg_temp.call(:ada, 'profile.update', '{"handle":"ada.nowa"}') r;
select pg_temp.ok('stary nick jeszcze trzyma ją', r = '{"state":"taken"}', r) from pg_temp.call(:cel, 'profile.checkHandle', '{"handle":"ada.n"}') r;
select pg_temp.ok('i nikogo nie wskazuje', r is null, r) from pg_temp.call(:cel, 'friends.find', '{"handle":"ada.n"}') r;
update public.handle_holds set until = now() where handle = 'ada.n';
select pg_temp.ok('potem jest wolny', r ->> 'handle' = 'ada.n', r) from pg_temp.call(:cel, 'profile.update', '{"handle":"ada.n"}') r;
select pg_temp.ok('zastrzeżone, także z cyframi', r ->> 'state' = 'taken', r) from unnest(array['admin', 'admin_7', 'tapi', 'pomoc2']) h, lateral (select pg_temp.call(:emi, 'profile.checkHandle', jsonb_build_object('handle', h)) r) y;

/* ───────────────────────────────────────────────────────── kto kogo znajdzie ── */

select pg_temp.ok('obcy widzi samo imię', r = jsonb_build_object('person', jsonb_build_object('id', :ada, 'name', 'Ada', 'avatar', null), 'handle', 'ada.nowa', 'state', 'stranger'), r)
  from pg_temp.call(:dag, 'friends.find', '{"handle":"@Ada.Nowa"}') r;
select pg_temp.ok('kogoś, kto nic ode mnie nie chce, zablokować się nie da: nick nie jest listą ludzi', r ->> 'raised' = 'not_found', r) from pg_temp.call(:ada, 'friends.block', jsonb_build_object('personId', :dag)) r;
select pg_temp.call(:dag, 'friends.ask', '{"handle":"ada.nowa"}');
select pg_temp.ok('kto prosi, tego można', r = '{"ok":true}', r) from pg_temp.call(:ada, 'friends.block', jsonb_build_object('personId', :dag)) r;
delete from public.notifications where user_id = :ada;
select pg_temp.ok('zablokowana nie znajdzie, nie poprosi i nie dowie się dlaczego', pg_temp.call(:dag, 'friends.find', '{"handle":"ada.nowa"}') is null
  and pg_temp.call(:dag, 'friends.ask', '{"handle":"ada.nowa"}') = '{"raised":"not_found","details":{}}');
select pg_temp.ok('blokująca też jej nie znajdzie', pg_temp.call(:ada, 'friends.find', '{"handle":"daga"}') is null);
select pg_temp.call(:ada, 'friends.unblock', jsonb_build_object('personId', :dag));

/* ─────────────────────────────────────────────────────────────────── prośby ── */

select pg_temp.ok('prośba', r ->> 'state' = 'asked', r) from pg_temp.call(:dag, 'friends.ask', '{"handle":"ada.nowa"}') r;
select pg_temp.call(:dag, 'friends.cancelAsk', jsonb_build_object('askId', x.id)) from public.friend_asks x where x.user_id = :dag;
select pg_temp.ok('cofnięta znika u obu', pg_temp.call(:ada, 'friends.asks') -> 'toMe' = '[]' and pg_temp.call(:dag, 'friends.asks') -> 'mine' = '[]');
select pg_temp.call(:dag, 'friends.ask', '{"handle":"ada.nowa"}');
select pg_temp.ok('cofanie i wysyłanie w kółko dzwoni raz', pg_temp.told(:ada, 'friend_ask') = 1);
select pg_temp.call(:ada, 'friends.answer', jsonb_build_object('askId', x.id, 'accept', false)) from public.friend_asks x where x.user_id = :dag;
select pg_temp.ok('odmowa wygląda jak czekanie', pg_temp.call(:dag, 'friends.find', '{"handle":"ada.nowa"}') ->> 'state' = 'asked' and jsonb_array_length(pg_temp.call(:dag, 'friends.asks') -> 'mine') = 1);
select pg_temp.ok('i nikt jej nie mówi, że odmówiono', (select count(*) from public.notifications n where n.user_id = :dag) = 0);
select pg_temp.call(:dag, 'friends.cancelAsk', jsonb_build_object('askId', x.id)) from public.friend_asks x where x.user_id = :dag;
select pg_temp.ok('odmówioną też można cofnąć: znika jak każda', pg_temp.call(:dag, 'friends.asks') -> 'mine' = '[]' and pg_temp.call(:dag, 'friends.find', '{"handle":"ada.nowa"}') ->> 'state' = 'stranger');
select pg_temp.call(:dag, 'friends.ask', '{"handle":"ada.nowa"}');
select pg_temp.ok('ponowna prośba po odmowie nie wraca do Ady', pg_temp.told(:ada, 'friend_ask') = 1 and pg_temp.call(:ada, 'friends.asks') -> 'toMe' = '[]');
update public.friend_asks set at = now() - make_interval(days => private.cfg_int('friends', 'askDays')) where user_id = :dag;
select pg_temp.ok('po czasie jest znowu obca i może poprosić od nowa', pg_temp.call(:dag, 'friends.find', '{"handle":"ada.nowa"}') ->> 'state' = 'stranger'
  and pg_temp.call(:dag, 'friends.ask', '{"handle":"ada.nowa"}') ->> 'state' = 'asked' and pg_temp.told(:ada, 'friend_ask') = 2);
select pg_temp.call(:ada, 'friends.block', jsonb_build_object('personId', :dag));
select pg_temp.ok('blokada kasuje prośby', not exists (select 1 from public.friend_asks x where x.user_id = :dag));
select pg_temp.call(:ada, 'friends.unblock', jsonb_build_object('personId', :dag));

do $$
declare n integer := 0; r jsonb;
begin
  loop
    r := pg_temp.call('a0000000-0000-4000-8000-000000000005', 'friends.find', jsonb_build_object('handle', 'nick' || n));
    exit when r ? 'raised' or n > 200;
    n := n + 1;
  end loop;
  perform pg_temp.ok('zgadywanie nicków kończy się po limicie', n = private.cfg_int('friends', 'findsPerHour') and r ->> 'raised' = 'limit' and r #>> '{details,what}' = 'lookups', jsonb_build_array(n, r));
end $$;

/* ───────────────────────────────────────────────── karty, pliki, szukanie ── */

insert into public.friends (a, b) values (:ada, :bru), (:ada, :cel), (:bru, :cel);
create temp table t (k text primary key, v text);
grant all on t to anon, authenticated;
create function pg_temp.at(k text) returns text language sql as $$ select v from t where t.k = $1 $$;
insert into t select 'pair', pg_temp.call(:ada, 'talks.openPair', jsonb_build_object('personId', :bru)) ->> 'id';
insert into t select 'crew', pg_temp.call(:ada, 'talks.create', jsonb_build_object('name', 'Trójka', 'personIds', jsonb_build_array(:bru, :cel))) ->> 'id';
insert into storage.objects (bucket_id, name, owner_id) values ('private', 'talk/11111111-1111-4111-8111-111111111111.jpg', :ada::text);
insert into t select 'photo', r ->> 'id' from pg_temp.call(:ada, 'talks.send', jsonb_build_object('talkId', pg_temp.at('pair'), 'content',
  '{"type":"photo","photo":{"ref":"private/talk/11111111-1111-4111-8111-111111111111.jpg","width":800,"height":600,"color":"#445566","focal":{"x":0.5,"y":0.5}}}'::jsonb)) r;
select pg_temp.ok('zdjęcie z pary otwierają dwie osoby', private.can_open_talk_file(f, :ada) and private.can_open_talk_file(f, :bru) and not private.can_open_talk_file(f, :cel)) from (values ('talk/11111111-1111-4111-8111-111111111111.jpg')) x(f);
select pg_temp.ok('cudzego zdjęcia nikt dalej nie poda', r ->> 'raised' = 'not_allowed', r)
  from pg_temp.call(:bru, 'talks.forward', jsonb_build_object('talkId', pg_temp.at('pair'), 'messageId', pg_temp.at('photo'), 'to', jsonb_build_array(pg_temp.at('crew')))) r;
select pg_temp.ok('swoje podam dalej', r = jsonb_build_object('talkIds', jsonb_build_array(pg_temp.at('crew'))), r)
  from pg_temp.call(:ada, 'talks.forward', jsonb_build_object('talkId', pg_temp.at('pair'), 'messageId', pg_temp.at('photo'), 'to', jsonb_build_array(pg_temp.at('crew')))) r;
insert into t select 'copy', m.id::text from public.room_messages m where m.room_id = pg_temp.at('crew')::uuid and m.forwarded;
select pg_temp.ok('przekazane otwiera cała ekipa', pg_temp.at('copy') is not null and private.can_open_talk_file(f, :cel)) from (values ('talk/11111111-1111-4111-8111-111111111111.jpg')) x(f);
select pg_temp.call(:ada, 'talks.removeMessage', jsonb_build_object('talkId', pg_temp.at('crew'), 'messageId', pg_temp.at('copy')));
select pg_temp.ok('kopia usunięta: ekipa już nie, para dalej tak', not private.can_open_talk_file(f, :cel) and private.can_open_talk_file(f, :bru)) from (values ('talk/11111111-1111-4111-8111-111111111111.jpg')) x(f);

insert into t select 'secret', pg_temp.call(:ada, 'talks.send', jsonb_build_object('talkId', pg_temp.at('pair'), 'content', '{"type":"text","text":"Prezent dla Celi w szafie"}'::jsonb)) ->> 'id';
select pg_temp.ok('szukanie znajduje w swojej rozmowie', jsonb_array_length(pg_temp.call(:bru, 'talks.search', jsonb_build_object('talkId', pg_temp.at('pair'), 'text', 'PREZENT')) -> 'items') = 1);
select pg_temp.ok('i nie zagląda do cudzej', pg_temp.call(:cel, 'talks.search', jsonb_build_object('talkId', pg_temp.at('pair'), 'text', 'prezent')) ->> 'raised' = 'not_found'
  and pg_temp.call(:cel, 'talks.search', jsonb_build_object('talkId', pg_temp.at('crew'), 'text', 'prezent')) -> 'items' = '[]');
select pg_temp.call(:ada, 'talks.removeMessage', jsonb_build_object('talkId', pg_temp.at('pair'), 'messageId', pg_temp.at('secret')));
select pg_temp.ok('usuniętej wiadomości szukanie nie zna', pg_temp.call(:bru, 'talks.search', jsonb_build_object('talkId', pg_temp.at('pair'), 'text', 'prezent')) -> 'items' = '[]');

/* ─────────────────────────────────────────────────────────── „Jestem tu” ── */

select pg_temp.call(:cel, 'talks.send', jsonb_build_object('talkId', pg_temp.at('crew'), 'content', '{"type":"here","point":{"lat":50.06,"lng":19.94}}'::jsonb));
select pg_temp.ok('widzą ją ci, którym to napisała', jsonb_array_length(pg_temp.call(:ada, 'friends.here') -> 'friends') = 1 and pg_temp.call(:dag, 'friends.here') = '{"mine":null,"friends":[]}'
  and pg_temp.call(:cel, 'friends.here') #>> '{mine,talkId}' = pg_temp.at('crew'));
update public.room_messages set at = at - make_interval(hours => private.cfg_int('talk', 'hereShownHours'), mins => 1) where room_id = pg_temp.at('crew')::uuid and type = 'here';
select pg_temp.ok('po czasie znika samo', pg_temp.call(:ada, 'friends.here') -> 'friends' = '[]' and pg_temp.call(:cel, 'friends.here') -> 'mine' = 'null');

/* ───────────────────────────────────────────────────────────── sesje ── */

insert into auth.sessions (id, user_id, user_agent) values ('b0000000-0000-4000-8000-000000000001', :ada, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
select pg_temp.ok('żywa sesja wpuszcza', pg_temp.call(:ada, 'session.get', '{}', 'b0000000-0000-4000-8000-000000000001') -> 'me' <> 'null');
select pg_temp.ok('skasowana już nie, choć token jest jeszcze ważny', pg_temp.call(:ada, 'points.get', '{}', 'b0000000-0000-4000-8000-000000000002') ->> 'raised' = 'not_signed_in');
select pg_temp.ok('cudza też nie', pg_temp.call(:bru, 'points.get', '{}', 'b0000000-0000-4000-8000-000000000001') ->> 'raised' = 'not_signed_in');

/* ───────────────────────────────────────────── trzydzieści dni i potem nic ── */

select pg_temp.call(:bru, 'collections.save', '{"name":"Na potem"}');
select pg_temp.call(:bru, 'profile.wish', '{"kind":"city","value":"Gdynia","wanted":true}');
select pg_temp.call(:bru, 'profile.update', '{"phone":"600100200"}');
select pg_temp.call(:bru, 'push.register', '{"token":"ExponentPushToken[bru]","platform":"ios"}');
select pg_temp.call(:dag, 'friends.ask', '{"handle":"bruno_n"}');
select pg_temp.call(:emi, 'profile.update', '{"handle":"emil"}');
select pg_temp.call(:bru, 'friends.ask', '{"handle":"emil"}');
select pg_temp.call(:emi, 'friends.answer', jsonb_build_object('askId', x.id, 'accept', false)) from public.friend_asks x where x.user_id = :bru;
select pg_temp.ok('w kopii danych jest wszystko nowe', r #>> '{data,collections,0,name}' = 'Na potem' and r #>> '{data,wishes,0,value}' = 'Gdynia' and r #>> '{data,friendRequests}' not like '%refus%' and jsonb_array_length(r #> '{data,friendRequests}') = 1, r #> '{data,friendRequests}')
  from pg_temp.call(:bru, 'account.export') r;
select pg_temp.ok('odchodzi za trzydzieści dni', r ->> 'status' = 'scheduled', r) from pg_temp.call(:bru, 'account.delete', '{"confirm":true,"when":"later"}') r;
select pg_temp.ok('nikt go nie widzi, telefon milczy', pg_temp.call(:dag, 'friends.find', '{"handle":"bruno_n"}') is null
  and not exists (select 1 from jsonb_array_elements(pg_temp.call(:ada, 'friends.list')) f where f #>> '{person,id}' = :bru::text)
  and not exists (select 1 from public.push_tokens where user_id = :bru));
select private.notify(:bru, 'friend_joined', '{"name":"Ktoś"}', '{"to":"friends"}');
select pg_temp.ok('powiadomienia do niego nie powstają', pg_temp.told(:bru, 'friend_joined') = 0);
select pg_temp.ok('nick czeka na niego', pg_temp.call(:emi, 'profile.checkHandle', '{"handle":"bruno_n"}') ->> 'state' = 'taken');
select private.tick_erase();
select pg_temp.ok('przed czasem nic nie znika', exists (select 1 from public.profiles where id = :bru));
update public.profiles set deletion_due_at = now() - interval '1 minute' where id = :bru;
select private.tick_erase();
select pg_temp.ok('potem znika wszystko', not exists (select 1 from auth.users where id = :bru) and not exists (select 1 from public.collections where user_id = :bru)
  and not exists (select 1 from public.wishes where user_id = :bru) and not exists (select 1 from public.friend_asks where :bru in (user_id, to_id)) and not exists (select 1 from public.handle_holds where user_id = :bru));

\o
\echo ja: ok
rollback;
