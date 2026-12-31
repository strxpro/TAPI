-- Rozmowy w tym, co już było: pokoje (`rooms.*`), powiadomienia, zgłoszenia, eksport, usunięcie konta, zegar, push.
--
-- `rooms.*` widzi wyłącznie wieczory, a pisze przez te same funkcje co `talks.*` (0020), więc obie strony widzą to samo.
-- Funkcje są tu przepisane w całości, bo Postgres nie umie podmienić ich kawałka.

/* ──────────────────────────────────────────────────────── powiadomienie ── */

/** Wiadomości z rozmów mają własną drogę (`talk_ring`), bo podmieniają jeden wpis. Tu jest cała reszta, także `talk_added`. */
create or replace function private.notify(who uuid, kind text, vars jsonb, link jsonb, v text default null,
  show_at timestamptz default now(), decision uuid default null, ring_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p public.profiles;
  t jsonb := private.cfg('notifications', notify.kind);
  topic text := t ->> 'topic';
  room uuid := case link ->> 'to' when 'room' then (link ->> 'roomId')::uuid when 'talk' then (link ->> 'talkId')::uuid end;
  rings boolean;
  n uuid;
begin
  if t is null then
    raise exception 'Nieznane powiadomienie: %', kind;
  end if;
  select * into p from public.profiles z where z.id = who;
  if p.id is null or (topic = 'offers' and not p.offers_consent) then
    return;
  end if;
  rings := (t ->> 'push')::boolean and case topic
    when 'always' then true when 'offers' then true
    when 'bookings' then p.notify_bookings when 'points' then p.notify_points when 'social' then p.notify_social
    else coalesce((select case topic when 'biz.bookings' then m.notify_bookings when 'biz.reviews' then m.notify_reviews else m.notify_weekly end
      from public.venue_members m where m.venue_id = v and m.user_id = who), false) end;
  insert into public.notifications as z (user_id, kind, title, body, link, visible_at, venue_id, room_id, decision_id, expires_at)
  values (who, notify.kind, private.fill(t -> 'title' ->> p.locale, vars, p.locale), private.fill(t -> 'body' ->> p.locale, vars, p.locale),
    notify.link, show_at, v, room, decision, ring_until)
  returning z.id into n;
  if rings then
    insert into public.push_outbox (notification_id, token, not_before, silent)
    -- „dodaje Cię do rozmowy” o drugiej w nocy ma przyjść tak samo cicho jak wiadomość
    select n, k.token, show_at, notify.kind = 'talk_added' and private.talk_is_night(p.talk_night) from public.push_tokens k where k.user_id = who;
  end if;
end $$;

/* ─────────────────────────────────────────────────────── pokój = wieczór ── */

/** Wpis w pokoju z krótkiego zapisu. Zostaje dla linii „ktoś coś zrobił” w głosowaniu i przy zdjęciach. */
create or replace function private.room_write(room uuid, who uuid, content jsonb, k uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.room_messages;
begin
  d.room_id := room;
  d.user_id := who;
  d.type := content ->> 'type';
  d.text := content ->> 'text';
  d.info := content ->> 'info';
  d.venue_id := content ->> 'venueId';
  d.plan_id := (content ->> 'planId')::uuid;
  d.key := k;
  return (private.talk_put(d)).id;
end $$;

drop function private.leave_room(uuid, uuid);
/** Wyjście: samemu albo wyproszenie przez `host`. Grupa przechodzi na najdłużej obecną osobę, ostatnia ją zamyka. */
create function private.leave_room(room uuid, who uuid, host uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  was_owner boolean;
  era integer;
begin
  perform private.lock_room(room);
  delete from public.room_members m where m.room_id = room and m.user_id = who returning m.owner, m.epoch into was_owner, era;
  if not found then
    return;
  end if;
  delete from public.room_votes v where v.room_id = room and v.user_id = who;
  delete from public.notifications n where n.user_id = who and n.room_id = room and n.kind in ('room_message', 'crew_message', 'talk_mention', 'talk_added');
  if not exists (select 1 from public.room_members m where m.room_id = room) then
    delete from public.rooms r where r.id = room;
    return;
  end if;
  if was_owner and not exists (select 1 from public.room_members m where m.room_id = room and m.owner) then
    update public.room_members m set owner = true where m.room_id = room and m.user_id =
      (select x.user_id from public.room_members x where x.room_id = room order by x.joined_at, x.user_id limit 1);
  end if;
  insert into public.talk_left (room_id, user_id, by, epoch) values (room, who, case when host is null then 'self' else 'owner' end, era)
  on conflict (room_id, user_id) do update set by = excluded.by, epoch = excluded.epoch, at = now();
  if host is null then
    perform private.talk_info(room, who, 'left');
  else
    perform private.talk_info(room, host, 'removed', null, who);
  end if;
  perform private.talk_changed(array[room]);
end $$;

create or replace function private.my_room(me uuid, p jsonb, keep boolean default false) returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  room uuid := private.a_id(p, 'roomId');
  r public.rooms;
begin
  perform private.ok();
  if keep then
    perform private.lock_room(room);
  end if;
  select x.* into r from public.rooms x join public.room_members m on m.room_id = x.id and m.user_id = me where x.id = room and x.kind = 'evening';
  if r.id is null then
    perform private.not_found();
  end if;
  return r;
end $$;

/** Nowsze rodzaje wiadomości jako linia tekstu, w języku czytającego: stary ekran pokoju nie zna innych. */
create or replace function private.room_message_view(m public.room_messages, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  k text := private.talk_type(m);
  venue jsonb := case when m.venue_id is not null then private.venue_ref(m.venue_id) end;
  -- stary ekran nie wie, kto kogo: zostaje osoba, której to dotyczy
  about uuid := case when m.info in ('added', 'removed') then coalesce(m.person_id, m.user_id) else m.user_id end;
begin
  return jsonb_build_object('id', m.id, 'at', private.iso(m.at), 'author', private.person(about), 'me', about = me,
    'key', case when m.user_id = me then m.key end, 'content', case k
      when 'removed' then '{"type":"removed"}'
      when 'info' then jsonb_build_object('type', 'info', 'info', case m.info when 'added' then 'joined' when 'removed' then 'left' else m.info end, 'venue', venue)
      when 'venue' then jsonb_build_object('type', 'venue', 'venue', venue)
      when 'plan' then jsonb_build_object('type', 'plan', 'plan', private.plan_card(m.plan_id))
      else jsonb_build_object('type', 'text', 'text', private.talk_line(m, (select p.locale from public.profiles p where p.id = me))) end);
end $$;

/** Woła się pod blokadą osoby: dwa pokoje naraz nie przeskoczą limitu. */
create or replace function private.room_left(me uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.talk_is_full(me, 'evening') then
    perform private.over_limit('rooms', private.cfg_int('room', 'perPerson'));
  end if;
end $$;

create or replace function public.api_rooms_mine(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  -- najpierw przyszłe, najbliższy na górze; pod nimi minione, najnowszy na górze
  return coalesce((
    select jsonb_agg(private.room_card(r, me) order by r.reveal_at <= now(),
             case when r.reveal_at > now() then r.starts_at end, r.starts_at desc, r.id)
      from public.rooms r join public.room_members m on m.room_id = r.id and m.user_id = me where r.kind = 'evening'), '[]');
end $$;

create or replace function public.api_rooms_join(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  most integer := private.cfg_int('room', 'members');
  c text := private.clean_code(p ->> 'code');
  room uuid;
  r public.rooms;
begin
  perform private.need_flag('rooms');
  perform private.throttle(me);
  perform private.codes_left(me);
  perform private.lock_person(me);
  select x.id into room from public.rooms x where x.code = c and x.kind = 'evening';
  perform private.lock_room(room);
  -- pod blokadą jeszcze raz: kod zmienia się razem z wyproszeniem, a ostatnia osoba mogła zamknąć pokój
  select * into r from public.rooms x where x.id = room and x.code = c;
  if r.id is null then
    return private.wrong_code(me);
  elsif exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = me) then
    return private.room_view(r.id, me);
  elsif exists (select 1 from public.room_members m where m.room_id = r.id and m.owner and private.is_blocked(me, m.user_id))
     -- jak w ekipie: kogo usunął założyciel, tego dodaje tylko on
     or exists (select 1 from public.talk_left l where l.room_id = r.id and l.user_id = me and l.by = 'owner') then
    return private.wrong_code(me);
  elsif r.reveal_at <= now() then
    perform private.fail('expired', jsonb_build_object('at', private.iso(r.reveal_at)));
  elsif (select count(*) from public.room_members m where m.room_id = r.id) >= most then
    perform private.fail('full', '{"left":0}');
  end if;
  perform private.room_left(me);
  perform private.talk_enter(r, me);
  perform private.talk_info(r.id, me, 'joined');
  perform private.talk_changed(array[r.id]);
  return private.room_view(r.id, me);
end $$;

create or replace function public.api_rooms_leave(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  room uuid := private.a_id(p, 'roomId');
begin
  perform private.ok();
  perform private.throttle(me);
  if exists (select 1 from public.rooms r where r.id = room and r.kind = 'evening') then
    perform private.leave_room(room, me);
  end if;
  return '{"ok":true}';
end $$;

create or replace function public.api_rooms_remove_member(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
  r public.rooms;
begin
  perform private.throttle(me);
  r := private.my_room(me, p, true);
  if not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = me and m.owner) then
    perform private.not_allowed('role');
  elsif who = me then
    perform private.invalid('personId', 'unknown');
  elsif not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = who) then
    perform private.talk_shut(r.id, who);
    return private.room_view(r.id, me);
  end if;
  perform private.leave_room(r.id, who, me);
  update public.rooms x set code = private.room_code() where x.id = r.id;
  return private.room_view(r.id, me);
end $$;

create or replace function public.api_rooms_messages(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_room(me, p);
  n integer := private.a_limit(p);
  c record;
  rows public.room_messages[];
  next text;
begin
  select * into c from private.a_cur(p);
  if c.id !~ '^\d{1,18}$' then
    perform private.bad('cursor', 'format');
  end if;
  perform private.ok();
  if c.id is null then
    update public.room_members m set read_no = x.last
      from (select max(y.no) as last from public.room_messages y where y.room_id = r.id) x
     where m.room_id = r.id and m.user_id = me and m.read_no < x.last;
    perform private.talk_seen(r.id, me, (select coalesce(max(y.no), 0) from public.room_messages y where y.room_id = r.id));
  end if;
  select array_agg(x order by x.no desc) into rows from (
    select m.* from public.room_messages m
     where m.room_id = r.id and (c.id is null or m.no < c.id::bigint)
       and not exists (select 1 from public.friend_blocks b where b.user_id = me and b.blocked_id = m.user_id)
       -- nazwa, zdjęcie, kolor i przypięcie to linie, których stary ekran nie umie nazwać
       and (m.info is null or m.info not in ('renamed', 'picture', 'theme', 'pinned'))
     order by m.no desc limit n + 1) x;
  if cardinality(rows) > n then
    next := private.cur(rows[n].at, rows[n].no::text);
  end if;
  return jsonb_build_object('cursor', next, 'items', coalesce((
    select jsonb_agg(private.room_message_view(x, me) order by x.no desc) from unnest(rows[1:n]) x), '[]'));
end $$;

create or replace function public.api_rooms_send(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'rooms.send', p);
  what jsonb := case when jsonb_typeof(p -> 'content') = 'object' then p -> 'content' else '{}' end;
  most integer := private.cfg_int('room', 'messagesPerMinute');
  oldest timestamptz;
  r public.rooms;
  d public.room_messages;
  m public.room_messages;
begin
  if out is null then
    if what ->> 'type' = 'plan' then
      perform private.talk_lock_plan(me, private.to_id(what ->> 'planId'), private.to_id(p ->> 'roomId'));
    end if;
    r := private.my_room(me, p, true);
    m.id := private.talk_sent(r.id, me, p ->> 'onceKey');
  end if;
  if m.id is not null then
    out := private.once_done(me, 'rooms.send', p, jsonb_build_object('id', m.id));
  elsif out is null then
    -- stara droga liczy po staremu: wszystko, co ta osoba napisała gdziekolwiek
    select x.at into oldest from public.room_messages x
     where x.user_id = me and x.at > now() - interval '1 minute' order by x.at desc offset most - 1 limit 1;
    if found then
      perform private.over_limit('messages', most, oldest + interval '1 minute');
    end if;
    if coalesce(what ->> 'type', '') not in ('text', 'venue', 'plan') then
      perform private.invalid('content', 'unknown');
    end if;
    d := private.talk_draft(r, me, what);
    d.room_id := r.id;
    d.user_id := me;
    d.key := case when p ->> 'onceKey' is not null then private.to_id(p ->> 'onceKey') end;
    m := private.talk_put(d);
    perform private.talk_ring(r, m);
    -- sam numer: treść usuniętej wiadomości nie może zostać w pamięci powtórek
    out := private.once_done(me, 'rooms.send', p, jsonb_build_object('id', m.id));
  end if;
  select * into m from public.room_messages x where x.id = (out ->> 'id')::uuid;
  if m.id is null then
    perform private.not_found();
  end if;
  return private.room_message_view(m, me);
end $$;

create or replace function public.api_rooms_remove_message(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  room uuid := private.a_id(p, 'roomId');
  msg uuid := private.a_id(p, 'messageId');
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.talk_unsay(room, msg, me);
  return '{"ok":true}';
end $$;

create or replace function public.api_rooms_vote(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  venue text := private.a_key(p, 'venueId', false);
  r public.rooms;
begin
  perform private.throttle(me);
  r := private.my_room(me, p, true);
  if venue is null then
    delete from public.room_votes v where v.room_id = r.id and v.user_id = me;
    -- karta rozmowy pokazuje, co prowadzi
    if found then perform private.talk_changed(array[r.id]); end if;
  elsif not exists (select 1 from public.room_votes v where v.room_id = r.id and v.user_id = me and v.venue_id = venue) then
    if not coalesce(private.is_public(venue), false) then
      perform private.not_found();
    end if;
    insert into public.room_places (room_id, venue_id) values (r.id, venue) on conflict do nothing;
    insert into public.room_votes (room_id, user_id, venue_id) values (r.id, me, venue)
    on conflict (room_id, user_id) do update set venue_id = excluded.venue_id, at = now();
    -- Jedna osoba mogłaby przeklikać całe miasto, a pokój liczy kartę każdego miejsca: zostają te z głosami i kilka innych.
    delete from public.room_places x where x.room_id = r.id and x.venue_id in (
      select y.venue_id from public.room_places y
       where y.room_id = r.id and not exists (select 1 from public.room_votes o where o.room_id = r.id and o.venue_id = y.venue_id)
       order by y.at desc, y.venue_id offset 20);
    perform private.talk_info(r.id, me, 'voted', null, null, venue);
    perform private.talk_changed(array[r.id]);
  end if;
  return private.room_view(r.id, me);
end $$;

/* ────────────────────────────────────── zaproszenie, zgłoszenie, eksport ── */

create or replace function public.api_invites_preview(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  kind text := p ->> 'kind';
  k text := private.clean_code(p ->> 'code');
  f record;
  r public.rooms;
  t public.team_invites;
  host uuid;
begin
  if kind = 'friend' then
    perform private.need_flag('friends');
    -- Ta sama odpowiedź, którą za chwilę da friends.accept: stan zaproszenia liczy jedna funkcja.
    select * into f from private.friend_invite(k);
    if f.host is null or f.state = 'gone' or (me is not null and private.is_blocked(me, f.host))
       or exists (select 1 from public.profiles h where h.id = f.host and h.blocked_at is not null) then
      perform private.not_found();
    elsif f.state = 'expired' and not exists (select 1 from public.friends x where x.a = least(me, f.host) and x.b = greatest(me, f.host)) then
      perform private.fail('expired', jsonb_build_object('at', private.iso(f.expires_at)));
    end if;
    return jsonb_build_object('kind', kind, 'name', private.stranger_name(f.host), 'avatar', private.person(f.host) -> 'avatar');
  elsif kind = 'room' then
    perform private.need_flag('rooms');
    select * into r from public.rooms x where x.code = k and x.kind = 'evening';
    select m.user_id into host from public.room_members m where m.room_id = r.id and m.owner limit 1;
    if host is null or (me is not null and private.is_blocked(me, host)) then perform private.not_found(); end if;
    if r.reveal_at <= now() or r.revealed_at is not null then
      perform private.fail('expired', jsonb_build_object('at', private.iso(r.reveal_at)));
    end if;
    return jsonb_build_object('kind', kind, 'host', private.stranger_name(host), 'room', r.name, 'startsAt', private.iso(r.starts_at),
      'members', (select count(*) from public.room_members m where m.room_id = r.id));
  elsif kind = 'team' then
    select i.* into t from public.team_invites i join public.venues v on v.id = i.venue_id and v.removed_at is null where i.code = k and i.cancelled_at is null;
    if t.id is null then perform private.not_found(); end if;
    if t.used_at is not null or t.expires_at <= now() then
      perform private.fail('expired', jsonb_build_object('at', private.iso(coalesce(t.used_at, t.expires_at))));
    end if;
    return jsonb_build_object('kind', kind, 'venue', private.venue_ref(t.venue_id), 'role', t.role);
  end if;
  perform private.invalid('kind', 'unknown');
end $$;

create or replace function private.can_report(target text, target_id text, me uuid, out yes boolean, out v text)
language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := private.to_id(target_id);
  r uuid;
begin
  case target
    when 'venue' then v := target_id;
    when 'offer' then select o.venue_id into v from public.offers o where o.id = u and o.published_at is not null and o.removed_at is null;
    when 'story' then select s.venue_id into v from public.stories s where s.id = u and s.removed_at is null;
    when 'review' then select w.venue_id into v from public.reviews w where w.id = u and w.removed_at is null;
    when 'event' then
      select e.venue_id into v from public.events e where e.id = u;
      yes := private.event_visible(u, me);
      return;
    when 'room_message' then
      -- linia „ktoś dołączył” to nasze słowa, nie czyjeś; reszta tylko, jeśli ta osoba ją widzi
      yes := exists (select 1 from public.room_messages m join public.room_members o on o.room_id = m.room_id and o.user_id = me
        where m.id = u and m.removed_at is null and m.type <> 'info' and m.no > o.from_no);
      return;
    when 'room_photo' then select f.room_id into r from public.room_photos f where f.id = u;
    else
      yes := me is not null and me <> u and exists (select 1 from public.profiles x where x.id = u) and (private.are_friends(me, u) or private.share_room(me, u));
      return;
  end case;
  if target = 'room_photo' then
    yes := exists (select 1 from public.room_members m where m.room_id = r and m.user_id = me);
  else
    yes := v is not null and private.may_see(v, me);
  end if;
end $$;

create or replace function private.adm_reported(target text, i text, out said text, out photo jsonb, out venue text, out person uuid, out is_there boolean)
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.to_id(i);
begin
  case target
    when 'venue' then
      select concat_ws(E'\n', x.name, nullif(x.about ->> 'pl', '')), (select f.photo from public.venue_photos f where f.venue_id = x.id order by f.pos, f.created_at limit 1), x.id
        into said, photo, venue from public.venues x where x.id = i;
    when 'offer' then
      select concat_ws(E'\n', nullif(x.title ->> 'pl', ''), nullif(x.terms ->> 'pl', '')), x.photo, x.venue_id into said, photo, venue from public.offers x where x.id = u;
    when 'event' then
      select concat_ws(E'\n', nullif(coalesce(x.title ->> 'pl', x.title_pl), ''), nullif(x.about ->> 'pl', '')), x.cover, x.venue_id into said, photo, venue from public.events x where x.id = u;
    when 'story' then
      select nullif(x.text ->> 'pl', ''), x.photo, x.venue_id into said, photo, venue from public.stories x where x.id = u;
    when 'review' then
      select x.text, x.venue_id, x.user_id into said, venue, person from public.reviews x where x.id = u and x.removed_at is null;
    when 'room_message' then
      -- głosówka, ankieta czy punkt mówią, czym są, jednym zdaniem; zdjęcie widać
      select case when x.removed_at is null then private.talk_line(x, 'pl') end, case when x.removed_at is null and x.type = 'photo' then x.data end, x.user_id
        into said, photo, person from public.room_messages x where x.id = u;
    when 'room_photo' then
      select x.photo, x.user_id into photo, person from public.room_photos x where x.id = u;
    when 'person' then
      select private.adm_mask_name(x.name), x.id into said, person from public.profiles x where x.id = u;
  end case;
  is_there := found;
end $$;

/** Rozmowa we dwoje nie ma nazwy: jest nią druga osoba, w eksporcie tylko z imienia. */
create function private.talk_name(r public.rooms, me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return case r.kind when 'pair' then private.stranger_name(case me when r.pair_a then r.pair_b else r.pair_a end) else r.name end;
end $$;

create or replace function public.api_reports_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  done jsonb := private.once(me, 'reports.create', p);
  what text := private.a_enum(p, 'target', array['venue', 'offer', 'event', 'story', 'review', 'room_message', 'room_photo', 'person']);
  why text := private.a_enum(p, 'reason', array['wrong_info', 'closed_for_good', 'offensive', 'spam', 'fake', 'alcohol', 'privacy', 'illegal', 'other']);
  words text := private.a_text(p, 'message', private.cfg_int('text', 'report'));
  mail text := case when me is null then private.a_email(p, 'email', true) end;
  thing text := private.a_key(p, 'targetId');
  about record;
  matter uuid;
  fresh boolean := false;
begin
  if done is not null then return done; end if;
  perform private.ok();
  -- ten sam numer wielkimi literami albo bez kresek to ta sama rzecz, a nie druga sprawa u admina
  thing := case what when 'venue' then thing else private.to_id(thing)::text end;
  about := private.can_report(what, thing, me);
  if not coalesce(about.yes, false) then perform private.not_found(); end if;
  if me is not null then perform private.lock_person(me); end if;
  select c.id into matter from public.report_cases c where c.target = what and c.target_id = thing and c.status = 'open';
  -- dwa razy to samo od jednej osoby to nadal jedna osoba
  if matter is not null and exists (select 1 from public.reports r where r.case_id = matter and (case when me is not null then r.user_id = me else r.email = mail end)) then
    return private.once_done(me, 'reports.create', p, '{"ok":true}');
  end if;
  perform private.rate_take('report', coalesce(me::text, private.caller()), private.cfg_int('limits', 'reportsPerDay'), interval '1 day', 'reports');
  if matter is null then
    insert into public.report_cases as c (target, target_id) values (what, thing)
    on conflict (target, target_id) where status = 'open' do nothing returning c.id into matter;
    fresh := found;
    if not fresh then
      select c.id into matter from public.report_cases c where c.target = what and c.target_id = thing and c.status = 'open';
    end if;
  end if;
  insert into public.reports (case_id, user_id, email, reason, message) values (matter, me, mail, why, coalesce(words, '')) on conflict do nothing;
  if fresh then
    -- osoby nie podajemy: sprawa ma zostać, gdy zgłaszający usunie konto
    perform private.queue_add('report', matter::text, about.v, null, jsonb_build_object('target', what, 'targetId', thing, 'reason', why), coalesce(words, ''));
  end if;
  return private.once_done(me, 'reports.create', p, '{"ok":true}');
end $$;

create or replace function public.api_account_export(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  x public.profiles;
begin
  perform private.rate_take('export', me::text, private.cfg_int('limits', 'exportsPerDay'), interval '1 day', 'exports');
  select * into x from public.profiles z where z.id = me;
  return jsonb_build_object('generatedAt', private.iso(now()), 'data', jsonb_build_object(
    'profile', private.me_view(me) || jsonb_build_object('termsVersion', x.terms_version, 'notifications', private.prefs_of(me)),
    'consents', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(c.at), 'kind', c.kind, 'granted', c.granted, 'version', c.version) order by c.id), '[]')
      from public.consents c where c.user_id = me),
    'taps', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(t.at), 'venue', v.name, 'points', t.earned) order by t.at), '[]')
      from public.taps t left join public.venues v on v.id = t.venue_id where t.user_id = me),
    'points', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(l.at), 'points', l.points, 'reason', l.reason, 'venue', v.name, 'note', l.note) order by l.seq), '[]')
      from public.points_ledger l left join public.venues v on v.id = l.venue_id where l.user_id = me),
    'coupons', (select coalesce(jsonb_agg((private.claim_view(c.id) - 'token' - 'code') || jsonb_build_object('venue', v.name) order by c.created_at), '[]')
      from public.claims c left join public.venues v on v.id = c.venue_id where c.user_id = me),
    'bookings', (select coalesce(jsonb_agg(private.booking_view(b.id) || jsonb_build_object('venue', v.name) order by b.starts_at), '[]')
      from public.bookings b left join public.venues v on v.id = b.venue_id where b.user_id = me),
    'saved', (select coalesce(jsonb_agg(s.x order by s.at), '[]') from (
      select z.saved_at as at, jsonb_build_object('type', 'venue', 'at', private.iso(z.saved_at), 'name', v.name) x
        from public.saved_venues z join public.venues v on v.id = z.venue_id where z.user_id = me
      union all
      select z.saved_at, jsonb_build_object('type', 'event', 'at', private.iso(z.saved_at), 'name', coalesce(e.title ->> 'pl', e.title_pl))
        from public.saved_events z join public.events e on e.id = z.event_id where z.user_id = me) s),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'date', to_char(l.date, 'YYYY-MM-DD'), 'request', l.request, 'stops', l.stops,
        'shareCode', l.share_code, 'createdAt', private.iso(l.created_at)) order by l.created_at), '[]') from public.plans l where l.user_id = me),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'venue', v.name, 'stars', r.stars, 'text', r.text, 'visitedOn', to_char(r.visited_on, 'YYYY-MM-DD'),
        'at', private.iso(r.at), 'reply', case when r.reply_text is not null then jsonb_build_object('text', r.reply_text, 'at', private.iso(r.reply_at)) end) order by r.at), '[]')
      from public.reviews r left join public.venues v on v.id = r.venue_id where r.user_id = me),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'since', private.iso(f.since)) order by f.since), '[]')
      from public.friends f join public.profiles o on o.id = case when f.a = me then f.b else f.a end where me in (f.a, f.b)),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'at', private.iso(b.at)) order by b.at), '[]')
      from public.friend_blocks b join public.profiles o on o.id = b.blocked_id where b.user_id = me),
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('room', private.talk_name(r, me), 'joinedAt', private.iso(m.joined_at), 'owner', m.owner) order by m.joined_at), '[]')
      from public.room_members m join public.rooms r on r.id = m.room_id where m.user_id = me),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(m.at), 'room', private.talk_name(r, me), 'content', jsonb_strip_nulls(jsonb_build_object(
        'type', case when m.removed_at is null then m.type else 'removed' end, 'text', m.text, 'info', m.info, 'venueId', m.venue_id, 'planId', m.plan_id,
        'file', m.file, 'data', case when m.type <> 'photo' and m.removed_at is null then m.data end, 'editedAt', private.iso(m.edited_at)))) order by m.no), '[]')
      from public.room_messages m join public.rooms r on r.id = m.room_id where m.user_id = me),
    'reactions', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(k.at), 'room', private.talk_name(r, me), 'key', k.key) order by k.at), '[]')
      from public.talk_reactions k join public.room_messages m on m.id = k.message_id join public.rooms r on r.id = m.room_id where k.user_id = me),
    'pollVotes', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(k.at), 'room', private.talk_name(r, me),
        'option', (select o - 'id' from jsonb_array_elements(m.data -> 'options') o where o ->> 'id' = k.option_id)) order by k.at), '[]')
      from public.talk_votes k join public.room_messages m on m.id = k.message_id join public.rooms r on r.id = m.room_id where k.user_id = me),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(f.at), 'room', r.name) order by f.at), '[]')
      from public.room_photos f join public.rooms r on r.id = f.room_id where f.user_id = me),
    'venues', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'role', m.role, 'access', 'active', 'since', private.iso(m.since)) order by m.since), '[]')
      from public.venue_members m join public.venues v on v.id = m.venue_id where m.user_id = me),
    'applications', (select coalesce(jsonb_agg(jsonb_build_object('venue', v.name, 'kind', a.kind, 'phone', a.phone, 'message', a.message, 'status', a.status,
        'at', private.iso(a.created_at)) order by a.created_at), '[]') from public.venue_applications a join public.venues v on v.id = a.venue_id where a.user_id = me),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'target', c.target, 'targetId', c.target_id, 'reason', r.reason, 'message', r.message,
        'at', private.iso(r.at)) order by r.at), '[]') from public.reports r join public.report_cases c on c.id = r.case_id where r.user_id = me),
    'inbox', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(n.visible_at), 'title', n.title, 'body', n.body, 'read', n.read_at is not null) order by n.visible_at), '[]')
      from public.notifications n where n.user_id = me and n.visible_at <= now()),
    'phones', (select coalesce(jsonb_agg(jsonb_build_object('platform', t.platform, 'at', private.iso(t.updated_at))), '[]') from public.push_tokens t where t.user_id = me)));
end $$;

/* ───────────────────────────────────────────────────────────── blokada ── */

create or replace function public.api_friends_block(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.lock_pair(me, who);
  if private.blocks(me, who) then
    return '{"ok":true}';
  elsif who = me then
    perform private.invalid('personId', 'unknown');
  elsif not private.are_friends(me, who) and not private.share_room(me, who) then
    perform private.not_found();
  end if;
  -- wspólne rozmowy naraz i po numerze, zanim koniec znajomości zajmie jedną z nich
  perform private.talk_lock(private.talk_between(me, who));
  delete from public.friends f where f.a = least(me, who) and f.b = greatest(me, who);
  insert into public.friend_blocks (user_id, blocked_id) values (me, who);
  return '{"ok":true}';
end $$;

/* ─────────────────────────────────────────────────────── usunięcie osoby ── */

create or replace function private.erase_person(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text;
  talks uuid[];
begin
  perform private.lock_person(who);
  if not exists (select 1 from public.profiles p where p.id = who) then
    return;
  end if;
  for v in select x from private.adm_only_owner(who) x order by x loop
    perform private.lock_venue(v);
    -- Nikt już za niego nie odpowiada: szkic znika, publiczny chowa się, aż ktoś go przejmie.
    update public.venues x
       set removed_at = case when x.public_since is null then now() end, hidden = x.hidden or x.public_since is not null
     where x.id = v;
    update public.queue_items q set status = 'closed', decided_at = now()
     where q.venue_id = v and q.status = 'open' and exists (select 1 from public.venues x where x.id = v and x.removed_at is not null);
  end loop;
  perform private.fd_close_invites(m.venue_id) from public.venue_members m where m.user_id = who and m.role = 'owner';
  perform private.cancel_future_bookings(who);
  update public.bookings b set name = '—', phone = null, note = null, user_id = null where b.user_id = who;
  delete from public.claims c where c.user_id = who and c.status <> 'used';
  -- Rozmowy, w których jest albo coś zostawiła: wszystkie naraz i po numerze, więc nikt się o nie nie zablokuje.
  talks := array(select m.room_id from public.room_members m where m.user_id = who union select m.room_id from public.room_messages m where m.user_id = who
    union select m.room_id from public.talk_reactions x join public.room_messages m on m.id = x.message_id where x.user_id = who
    union select m.room_id from public.talk_votes x join public.room_messages m on m.id = x.message_id where x.user_id = who);
  perform private.talk_lock(talks);
  -- Skasowany wiersz nie ma numeru zmiany, więc telefony pozostałych mają zacząć od nowa. Zanim cokolwiek zniknie: kto ma
  -- rozmowę otwartą, bierze najpierw swoje miejsce, potem wpis w skrzynce, a kasowanie szłoby w drugą stronę.
  update public.room_members m set epoch = m.epoch + 1 where m.room_id = any (talks);
  -- we dwoje: rozmowa znika też u drugiej osoby
  delete from public.rooms r where r.kind = 'pair' and who in (r.pair_a, r.pair_b);
  perform private.leave_all_rooms(who);
  delete from public.talk_reactions x where x.user_id = who;
  delete from public.talk_votes x where x.user_id = who;
  delete from public.room_messages m where m.user_id = who;
  delete from public.once_keys o where o.person = who;
  -- Licznik, który trzyma teraz jej własne żądanie (czeka na rozmowę zajętą tutaj), zostaje: zamiecie go zegar.
  delete from public.rate_counters r where r.ctid = any (array(select x.ctid from public.rate_counters x where x.subject = who::text for update skip locked));
  update public.queue_items q set status = 'closed', decided_at = now() where q.person_id = who and q.status = 'open';
  -- Reszta (punkty, opinie, plany, wiadomości, zdjęcia, znajomi, telefony) idzie kaskadą. Pliki sprząta clean-files.
  delete from auth.users u where u.id = who;
  delete from public.profiles p where p.id = who;
end $$;

/* ──────────────────────────────────────────────────────────────── zegar ── */

create or replace function private.tick_rooms() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rooms;
  old uuid[];
begin
  -- kto właśnie patrzy na stary wieczór, trzyma swoje miejsce i sięga po wpis: miejsca przed wpisami, jak wszędzie
  old := array(select x.id from public.rooms x where x.reveal_at + make_interval(days => private.cfg_int('room', 'keepDays')) <= now());
  perform private.talk_lock(old);
  perform 1 from public.room_members m where m.room_id = any (old) order by m.room_id, m.user_id for update;
  delete from public.rooms x where x.id = any (old);
  for r in select * from public.rooms x where x.kind = 'evening' and x.revealed_at is null and x.reveal_at <= now() order by x.id for no key update skip locked loop
    update public.rooms x set revealed_at = now() where x.id = r.id;
    -- nikt już nie dołączy: znika kod i „dodaj osobę”
    perform private.talk_changed(array[r.id]);
    perform private.notify(m.user_id, 'room_photos', jsonb_build_object('room', r.name), jsonb_build_object('to', 'room', 'roomId', r.id))
       from public.room_members m where m.room_id = r.id and exists (select 1 from public.room_photos f where f.room_id = r.id);
  end loop;
end $$;

/** Porządki w rozmowach. Paczkami, w każdej po numerze rozmowy, żeby nie zatrzymać nikogo, kto akurat pisze. */
create function private.tick_talks() returns void
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  old timestamptz := now() - make_interval(days => private.cfg_int('talk', 'keepDays'));
begin
  -- usunięte przez admina: godzina na „Cofnij” i pomyłkę, potem treść znika naprawdę
  for x in select * from (select m.id, m.room_id from public.room_messages m where m.removed_at < now() - interval '1 hour' and m.removed_by is null
                           order by m.removed_at limit 500) y order by y.room_id, y.id loop
    perform private.lock_room(x.room_id);
    perform private.talk_wipe(x.id, 'tapi');
  end loop;
  -- „Jestem tu” z mapy: po dobie zostaje wiadomość, a punkt nie
  for x in select * from (select m.id, m.room_id from public.room_messages m where m.type = 'here' and m.data ? 'point'
                             and m.at < now() - make_interval(hours => private.cfg_int('talk', 'hereKeepHours'))
                           order by m.at limit 500) y order by y.room_id, y.id loop
    perform private.lock_room(x.room_id);
    update public.room_messages m set data = m.data - 'point' where m.id = x.id;
  end loop;
  -- We dwoje i ekipy: rok. Wieczory kasuje tick_rooms w całości, długo przed tym.
  for x in select distinct y.room_id from (select m.room_id from public.room_messages m where m.at < old order by m.at limit 2000) y order by y.room_id loop
    perform private.lock_room(x.room_id);
    delete from public.room_messages m where m.id in (select z.id from public.room_messages z where z.room_id = x.room_id and z.at < old order by z.no limit 2000);
  end loop;
end $$;

create or replace function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  job text;
  broken jsonb := '{}';
begin
  if not pg_try_advisory_xact_lock(hashtextextended('tapi.tick', 0)) then
    return;
  end if;
  foreach job in array array['coupons', 'bookings', 'rooms', 'talks', 'plans', 'erase', 'broadcasts', 'reports', 'sweep'] loop
    begin
      execute format('select private.%I()', 'tick_' || job);
    exception when others then
      raise warning 'zegar, %: % (%)', job, sqlerrm, sqlstate;
      broken := broken || jsonb_build_object(job, sqlerrm);
    end;
  end loop;
  insert into public.app_state as s (key, value) values ('clock', jsonb_build_object('at', private.iso(now()), 'errors', broken))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

/* ───────────────────────────────────────────────────────────────── push ── */

create or replace function public.edge_push_take(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  most integer := least(1000, greatest(1, coalesce((p ->> 'limit')::integer, 500)));
  ids uuid[];
  quiet jsonb := jsonb_build_object('from', private.cfg_text('limits', 'quietFrom'), 'to', private.cfg_text('limits', 'quietTo'));
begin
  ids := array(select o.id from public.push_outbox o
    where o.not_before <= now() and (o.state = 'waiting' or (o.state = 'taken' and o.taken_at < now() - interval '5 minutes'))
    order by o.not_before, o.id limit most for update skip locked);
  update public.push_outbox o set state = 'taken', taken_at = now(), attempts = o.attempts + 1 where o.id = any (ids);
  -- Między zapisem a wysyłką ktoś mógł zostać zablokowany albo wyłączyć ten temat.
  update public.push_outbox o set state = 'done', error = 'off'
    from public.notifications n join public.profiles u on u.id = n.user_id
   where o.id = any (ids) and n.id = o.notification_id and (u.blocked_at is not null
      or not case private.cfg_text('notifications', n.kind, 'topic') when 'bookings' then u.notify_bookings when 'points' then u.notify_points when 'social' then u.notify_social
        when 'biz.bookings' then coalesce((select m.notify_bookings from public.venue_members m where m.venue_id = n.venue_id and m.user_id = u.id), false)
        when 'biz.reviews' then coalesce((select m.notify_reviews from public.venue_members m where m.venue_id = n.venue_id and m.user_id = u.id), false)
        when 'biz.weeklyReport' then coalesce((select m.notify_weekly from public.venue_members m where m.venue_id = n.venue_id and m.user_id = u.id), false)
        else true end);
  -- Ktoś zdążył zajrzeć do rozmowy: nie ma o czym dzwonić.
  update public.push_outbox o set state = 'done', error = 'seen'
    from public.notifications n where o.id = any (ids) and o.state = 'taken' and n.id = o.notification_id and n.read_at is not null
     and n.kind in ('room_message', 'pair_message', 'crew_message', 'talk_mention', 'talk_added');
  return jsonb_build_object('messages', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'notificationId', n.id, 'token', o.token,
      'topic', private.cfg_text('notifications', n.kind, 'topic'), 'title', n.title, 'body', n.body, 'link', n.link,
      'badge', (select count(*) from public.notifications x where x.user_id = n.user_id and x.read_at is null and x.visible_at <= now()),
      'consent', u.offers_consent, 'quiet', quiet, 'expiresAt', private.iso(n.expires_at), 'attempt', o.attempts,
      'silent', o.silent) order by o.not_before, o.id), '[]')
    from public.push_outbox o join public.notifications n on n.id = o.notification_id join public.profiles u on u.id = n.user_id
   where o.id = any (ids) and o.state = 'taken'));
end $$;

/** Zgłoszoną wiadomość admin zdejmuje spod tej samej blokady co jej autor: osoba, lokal, rozmowa. */
create or replace function private.adm_lock_matter(i uuid) returns public.queue_items
language plpgsql security definer set search_path = '' as $$
declare
  q public.queue_items;
  c public.report_cases;
  w record;
  who uuid;
  v text;
begin
  select * into q from public.queue_items x where x.id = i;
  if q.id is null then
    perform private.not_found();
  end if;
  who := case when q.kind = 'account_deletion' then private.to_id(q.ref_id) end;
  v := q.venue_id;
  if q.kind = 'report' then
    select * into c from public.report_cases x where x.id::text = q.ref_id;
    select * into w from private.adm_reported(c.target, c.target_id);
    who := w.person;
    v := coalesce(v, w.venue);
  end if;
  perform private.lock_person(who);
  perform private.lock_venue(v);
  if c.target = 'room_message' then
    perform private.lock_room(m.room_id) from public.room_messages m where m.id = private.to_id(c.target_id);
  end if;
  select * into q from public.queue_items x where x.id = i for update;
  if q.id is null then
    perform private.not_found();
  end if;
  return q;
end $$;

/* ──────────────────────────────────────────────────────────────── zamek ── */

-- Kompilacja JIT kosztuje przy każdym pytaniu więcej, niż daje (0016).
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'api\_%'
             and not coalesce(p.proconfig, '{}') @> array['jit=off'] loop
    execute format('alter function %s set jit = off', f);
  end loop;
end $$;

-- Postgres daje prawo wywołania nowej funkcji każdemu. Dla telefonu otwarte są tylko dwie, dla reguł magazynu.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname not in ('may_upload', 'may_open_file') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
