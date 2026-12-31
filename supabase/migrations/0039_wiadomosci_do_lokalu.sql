-- „Zostaw wiadomość”: prywatna rozmowa gościa z lokalem. Zachowanie: docs/KONTRAKT.md; pokaz robi to samo w
-- src/view/api/demo/rules/letters.ts.
--
-- Kto czyta: gość i osoby, które w tym lokalu pracują. Nikt więcej, także admin TAPI: on widzi tylko ten jeden list, który
-- ktoś zgłosił. Dlatego funkcje firmy pytają tu o `is_member`, a nie o samą rolę (admin dostaje rolę w każdym lokalu).

/** Zmienia jedno zdanie w funkcji, która jest już w bazie, i zatrzymuje migrację, gdy tego zdania nie ma. Znika razem z plikiem. */
create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ─────────────────────────────────────────────────────────────── tabele ── */

create table public.letter_threads (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  venue_id   text not null references public.venues on delete cascade,
  at         timestamptz not null default now(),
  -- lokal zakończył rozmowę: to, co było, zostaje, nowego nie da się wysłać
  closed     boolean not null default false,
  last_no    integer not null default 0,
  guest_seen integer not null default 0,
  venue_seen integer not null default 0,
  -- „nie trzeba odpowiadać” do tego listu
  done_no    integer not null default 0,
  unique (user_id, venue_id)
);
create index letter_threads_venue on public.letter_threads (venue_id);

create table public.letters (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.letter_threads on delete cascade,
  no         integer not null,
  from_guest boolean not null,
  text       text not null,
  at         timestamptz not null default now(),
  -- zdjęty przez admina
  removed_at timestamptz,
  unique (thread_id, no)
);
create index letters_at on public.letters (at);

do $$
declare t text;
begin
  foreach t in array array['letter_threads', 'letters'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end $$;

alter table public.report_cases drop constraint report_cases_target_check;
alter table public.report_cases add constraint report_cases_target_check check (target in
  ('venue', 'offer', 'event', 'story', 'review', 'room_message', 'room_photo', 'person', 'moment', 'capsule_thing', 'group', 'venue_letter'));

/** Zapamiętana odpowiedź na ponowione wysłanie też ma w sobie listy gościa. Znika razem z rozmową. */
create function private.letters_forget(thread uuid) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.once_keys o where o.method = 'biz.letters.reply' and o.result ->> 'id' = thread::text;
$$;
create function private.letters_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.letters_forget(old.id);
  return old;
end $$;
create trigger letters_gone before delete on public.letter_threads for each row execute function private.letters_gone();

/* ─────────────────────────────────────────────────────────────── wspólne ── */

create function private.letters_view(thread uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'from', case when x.from_guest then 'guest' else 'venue' end, 'text', x.text, 'at', private.iso(x.at)) order by x.no), '[]')
    from (select l.* from public.letters l where l.thread_id = $1 and l.removed_at is null order by l.no desc limit private.cfg_int('letters', 'shown')) x;
$$;

/** Rozmowa oczami gościa. Bez rozmowy: pusta, z odpowiedzią, czy ktoś tu w ogóle czyta. */
create function private.letters_guest(v text, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.letter_threads;
begin
  select * into t from public.letter_threads x where x.user_id = me and x.venue_id = v;
  return jsonb_build_object(
    'reads', exists (select 1 from public.venue_members m where m.venue_id = v),
    'closed', coalesce(t.closed, false),
    'letters', private.letters_view(t.id),
    'unread', (select count(*) from public.letters l where l.thread_id = t.id and not l.from_guest and l.removed_at is null and l.no > t.guest_seen));
end $$;

/** Ostatnie słowo należy do gościa i nikt nie powiedział, że nie trzeba odpowiadać. */
create function private.letters_wait(t public.letter_threads) returns boolean
language sql stable security definer set search_path = '' as $$
  select not (t).closed and coalesce((select l.from_guest and l.no > (t).done_no from public.letters l
    where l.thread_id = (t).id and l.removed_at is null order by l.no desc limit 1), false);
$$;

create function private.letters_venue(thread uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.letter_threads;
begin
  select * into t from public.letter_threads x where x.id = thread;
  return jsonb_build_object('id', t.id, 'guest', private.stranger_name(t.user_id), 'letters', private.letters_view(t.id), 'waiting', private.letters_wait(t),
    'unread', (select count(*) from public.letters l where l.thread_id = t.id and l.from_guest and l.removed_at is null and l.no > t.venue_seen),
    'closed', t.closed, 'at', private.iso(coalesce((select max(l.at) from public.letters l where l.thread_id = t.id and l.removed_at is null), t.at)));
end $$;

/** Dopisuje list. Rozmowa jest już zablokowana przez tego, kto woła, więc numery idą po kolei. */
create function private.letters_write(thread uuid, guest boolean, words text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.letter_threads t set last_no = t.last_no + 1,
    guest_seen = case when guest then t.last_no + 1 else t.guest_seen end, venue_seen = case when guest then t.venue_seen else t.last_no + 1 end
   where t.id = thread returning t.last_no into n;
  insert into public.letters (thread_id, no, from_guest, text) values (thread, n, guest, words);
  return n;
end $$;

/* ───────────────────────────────────────────────────────────────── gość ── */

create function public.api_letters_get(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := private.me();
  v text := private.a_key(p, 'venueId');
begin
  perform private.ok();
  if not private.may_see(v, me) then perform private.not_found(); end if;
  return private.letters_guest(v, me);
end $$;
select private.expose('letters.get', 'user');

create function public.api_letters_send(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'letters.send', p);
  v text := private.a_key(p, 'venueId');
  words text;
  t public.letter_threads;
begin
  if done is not null then return done; end if;
  perform private.ok();
  if not private.may_see(v, me) then perform private.not_found(); end if;
  if private.works_at(v, me) then perform private.not_allowed('own_venue'); end if;
  words := private.a_text(p, 'text', private.cfg_int('text', 'letter'), true);
  perform private.ok();
  if not exists (select 1 from public.venue_members m where m.venue_id = v) then perform private.not_allowed('off'); end if;

  perform private.lock_person(me);
  insert into public.letter_threads (user_id, venue_id) values (me, v) on conflict (user_id, venue_id) do nothing;
  select * into t from public.letter_threads x where x.user_id = me and x.venue_id = v for update;
  if t.closed then perform private.not_allowed('off'); end if;
  perform private.rate_take('letter:' || v, me::text, private.cfg_int('letters', 'perVenue'), interval '1 day', 'messages');
  perform private.rate_take('letter', me::text, private.cfg_int('letters', 'perDay'), interval '1 day', 'messages');
  perform private.letters_write(t.id, true, words);
  perform set_config('tapi.by', me::text, true);
  perform private.notify_team(v, 'biz_letter_new', jsonb_build_object('name', private.stranger_name(me), 'text', words), jsonb_build_object('to', 'biz_letters', 'venueId', v));
  perform set_config('tapi.by', '', true);
  return private.once_done(me, 'letters.send', p, private.letters_guest(v, me));
end $$;
select private.expose('letters.send', 'user');

create function public.api_letters_seen(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  v text := private.a_key(p, 'venueId');
begin
  perform private.ok();
  perform private.throttle(me);
  update public.letter_threads t set guest_seen = t.last_no where t.user_id = me and t.venue_id = v and t.guest_seen < t.last_no;
  update public.notifications n set read_at = now() where n.user_id = me and n.read_at is null and n.kind = 'letter_reply' and n.link ->> 'venueId' = v;
  return '{"ok": true}';
end $$;
select private.expose('letters.seen', 'user');

create function public.api_letters_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  v text := private.a_key(p, 'venueId');
  t public.letter_threads;
begin
  perform private.ok();
  perform private.throttle(me);
  select * into t from public.letter_threads x where x.user_id = me and x.venue_id = v for update;
  if t.closed then
    -- Zakończona zostaje zakończona: skasowanie i napisanie od nowa nie może być drogą dookoła.
    delete from public.letters l where l.thread_id = t.id;
    perform private.letters_forget(t.id);
  else
    delete from public.letter_threads x where x.id = t.id;
  end if;
  delete from public.notifications n where n.by_id = me and n.kind = 'biz_letter_new' and n.link ->> 'venueId' = v;
  delete from public.notifications n where n.user_id = me and n.kind = 'letter_reply' and n.link ->> 'venueId' = v;
  return '{"ok": true}';
end $$;
select private.expose('letters.remove', 'user');

/* ──────────────────────────────────────────────────────────────── firma ── */

create function public.api_biz_letters_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  q record;
begin
  select * into b from private.biz(p);
  if not b.is_member then perform private.not_allowed('role'); end if;
  select * into q from private.page(array(
    select t.id::text from public.letter_threads t
      cross join lateral (select max(l.at) as at from public.letters l where l.thread_id = t.id and l.removed_at is null) x
     where t.venue_id = b.venue_id and x.at is not null and (p -> 'waiting' is distinct from 'true' or private.letters_wait(t))
     order by x.at desc, t.id desc), p);
  return jsonb_build_object('items', (select coalesce(jsonb_agg(private.letters_venue(u.x::uuid) order by u.n), '[]')
    from unnest(q.page) with ordinality u(x, n)), 'cursor', q.cursor);
end $$;
select private.expose('biz.letters.list', 'user');

/** Rozmowa tego lokalu, już zablokowana. Tylko dla kogoś, kto tu pracuje. */
create function private.letters_desk(c private.lok_call) returns public.letter_threads
language plpgsql security definer set search_path = '' as $$
declare
  ref uuid := private.a_id(c.p, 'threadId');
  t public.letter_threads;
begin
  if not c.is_member then perform private.not_allowed('role'); end if;
  select * into t from public.letter_threads x where x.id = ref and x.venue_id = c.v for update;
  if t.id is null then
    perform private.ok();
    perform private.not_found();
  end if;
  return t;
end $$;

create function public.api_biz_letters_reply(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.letters.reply', p, true, false);
  t public.letter_threads;
  words text;
begin
  -- Zapamiętaną odpowiedź dostaje tylko ten, kto dalej tu pracuje.
  if c.done is not null then return c.done; end if;
  t := private.letters_desk(c);
  words := private.a_text(p, 'text', private.lok_text_max('reply'), true);
  perform private.ok();
  perform private.letters_write(t.id, false, words);
  perform private.notify(t.user_id, 'letter_reply', jsonb_build_object('venue', (select x.name from public.venues x where x.id = c.v), 'text', words),
    jsonb_build_object('to', 'letters', 'venueId', c.v));
  return private.lok_end(c, private.letters_venue(t.id));
end $$;
select private.expose('biz.letters.reply', 'user');

create function public.api_biz_letters_seen(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.letters.seen', p, false, false);
  t public.letter_threads := private.letters_desk(c);
begin
  update public.letter_threads x set venue_seen = x.last_no, done_no = case when p -> 'done' = 'true' then x.last_no else x.done_no end where x.id = t.id;
  update public.notifications n set read_at = now()
   where n.user_id = c.me and n.read_at is null and n.kind = 'biz_letter_new' and n.by_id = t.user_id and n.link ->> 'venueId' = c.v;
  return '{"ok": true}';
end $$;
select private.expose('biz.letters.seen', 'user');

create function public.api_biz_letters_close(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.letters.close', p, false, false);
  shut boolean := private.a_bool(p, 'closed', true);
  t public.letter_threads := private.letters_desk(c);
begin
  perform private.ok();
  update public.letter_threads x set closed = shut where x.id = t.id;
  return private.lok_end(c, private.letters_venue(t.id));
end $$;
select private.expose('biz.letters.close', 'user');

select pg_temp.patch('public.api_biz_today_get(jsonb)', $was$    'date', today,$was$, $new$    'date', today,
    'letters', (select count(*) from public.letter_threads t where t.venue_id = v and private.letters_wait(t)),$new$);

/* ─────────────────────────────────────── konto, zgłoszenia, sprzątanie ── */

select pg_temp.patch('public.api_account_export(jsonb)', $was$    'photos', (select coalesce($was$, $new$    'venueMessages', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'closed', t.closed,
        'letters', (select coalesce(jsonb_agg(jsonb_build_object('from', case when l.from_guest then 'guest' else 'venue' end, 'text', l.text, 'at', private.iso(l.at)) order by l.no), '[]')
          from public.letters l where l.thread_id = t.id and l.removed_at is null)) order by t.at, t.id), '[]')
      from public.letter_threads t join public.venues v on v.id = t.venue_id where t.user_id = me),
    'photos', (select coalesce($new$);

select pg_temp.patch('public.api_reports_create(jsonb)', $was$'capsule_thing', 'group'])$was$, $new$'capsule_thing', 'group', 'venue_letter'])$new$);
-- tylko słowa drugiej strony
select pg_temp.patch('private.can_report(text, text, uuid)', $was$    when 'capsule_thing' then$was$, $new$    when 'venue_letter' then
      yes := me is not null and exists (select 1 from public.letters l join public.letter_threads t on t.id = l.thread_id
        where l.id = u and l.removed_at is null and case when l.from_guest then private.works_at(t.venue_id, me) else t.user_id = me end);
      return;
    when 'capsule_thing' then$new$);
select pg_temp.patch('private.adm_reported(text, text)', $was$    when 'capsule_thing' then$was$, $new$    when 'venue_letter' then
      select l.text, t.venue_id, case when l.from_guest then t.user_id end into said, venue, person
        from public.letters l join public.letter_threads t on t.id = l.thread_id where l.id = u and l.removed_at is null;
    when 'capsule_thing' then$new$);
select pg_temp.patch('private.adm_queue_view(public.queue_items)', $was$when 'group' then 'room_message' else c.target end,$was$,
  $new$when 'group' then 'room_message' when 'venue_letter' then 'room_message' else c.target end,$new$);
select pg_temp.patch('private.adm_queue_view(public.queue_items)', $was$in ('moment', 'capsule_thing', 'group')$was$, $new$in ('moment', 'capsule_thing', 'group', 'venue_letter')$new$);
select pg_temp.patch('private.adm_decide(public.queue_items, boolean, text, text, timestamptz)', $was$when 'group' then 'open_groups' else 'room_messages' end,$was$,
  $new$when 'group' then 'open_groups' when 'venue_letter' then 'letters' else 'room_messages' end,$new$);

create function private.tick_letters() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.letters l where l.at < now() - make_interval(days => private.cfg_int('letters', 'keepDays'));
  -- Zakończona zostaje bez listów: dalej nie da się do niej pisać.
  delete from public.letter_threads t where not t.closed and not exists (select 1 from public.letters l where l.thread_id = t.id);
end $$;
select pg_temp.patch('private.tick()', $was$'social', 'plans'$was$, $new$'social', 'letters', 'plans'$new$);

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%'
             and not coalesce(p.proconfig, '{}') @> array['jit=off'] loop
    execute format('alter function %s set jit = off', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
