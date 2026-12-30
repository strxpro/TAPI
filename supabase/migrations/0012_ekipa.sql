-- Ekipa: znajomi, wspólne wieczory (czat, głosy, zdjęcia) i plan dnia.
--
-- Blokady: osoba (przy dwóch: mniejszy identyfikator pierwszy) → pokój. Wszystko, co pisze w pokoju,
-- bierze jego wiersz, więc numery wiadomości rosną w kolejności zapisu i „przeczytane do” niczego nie gubi.

/* ─────────────────────────────────────────────────────────── kto z kim ── */

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friends f where f.a = least($1, $2) and f.b = greatest($1, $2));
$$;

/** Czy `who` zablokował osobę `whom`. Tylko w tę stronę: ona się o tym nie dowiaduje. */
create function private.blocks(who uuid, whom uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friend_blocks f where f.user_id = $1 and f.blocked_id = $2);
$$;

/** Blokada w którąkolwiek stronę: zamyka zaproszenia, pokoje i zdjęcia między tą dwójką. */
create function private.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.blocks($1, $2) or private.blocks($2, $1);
$$;

create function private.share_room(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_members x join public.room_members y on y.room_id = x.room_id
                  where x.user_id = $1 and y.user_id = $2);
$$;

create function private.lock_pair(a uuid, b uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_person(least(a, b));
  perform private.lock_person(greatest(a, b));
end $$;

create function private.lock_room(r uuid) returns void
language sql volatile security definer set search_path = '' as $$
  select 1 from public.rooms x where x.id = r for no key update;
$$;

/* ──────────────────────────────────────────────────────────────── pokój ── */

/** Wpis w pokoju. Własne słowa są przeczytane, ale tylko gdy ktoś był na bieżąco. */
create function private.room_write(room uuid, who uuid, content jsonb, k uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  before bigint;
  m public.room_messages;
begin
  perform private.lock_room(room);
  select coalesce(max(x.no), 0) into before from public.room_messages x where x.room_id = room;
  insert into public.room_messages (room_id, user_id, type, text, info, venue_id, plan_id, key)
  values (room, who, content ->> 'type', content ->> 'text', content ->> 'info', content ->> 'venueId', (content ->> 'planId')::uuid, k)
  returning * into m;
  update public.room_members x set read_no = m.no where x.room_id = room and x.user_id = who and x.read_no >= before;
  return m.id;
end $$;

create function private.room_say(room uuid, who uuid, content jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.room_write(room, who, content);
end $$;

/** Wyjście, samemu albo wyproszenie. Pokój przechodzi na najdłużej obecną osobę, ostatnia go zamyka. */
create function private.leave_room(room uuid, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare gone boolean;
begin
  perform private.lock_room(room);
  delete from public.room_members m where m.room_id = room and m.user_id = who returning m.owner into gone;
  if not found then
    return;
  end if;
  delete from public.room_votes v where v.room_id = room and v.user_id = who;
  if not exists (select 1 from public.room_members m where m.room_id = room) then
    delete from public.rooms r where r.id = room;
    return;
  end if;
  if gone and not exists (select 1 from public.room_members m where m.room_id = room and m.owner) then
    update public.room_members m set owner = true where m.room_id = room and m.user_id =
      (select x.user_id from public.room_members x where x.room_id = room order by x.joined_at, x.user_id limit 1);
  end if;
  perform private.room_write(room, who, '{"type":"info","info":"left"}');
end $$;

create function private.leave_all_rooms(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  for r in select m.room_id from public.room_members m where m.user_id = who order by m.room_id loop
    perform private.leave_room(r, who);
  end loop;
end $$;

/* ──────────────────────────────────────────────────────────── znajomi ── */

/** Znajomy na liście. */
create function private.friend_view(who uuid, since timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  last record;
  venue jsonb;
begin
  -- dzień, nigdy godzina, i tylko za zgodą tej osoby
  select t.venue_id, t.at into last from public.taps t join public.profiles p on p.id = t.user_id and p.friends_see_visits
   where t.user_id = who and not t.test order by t.at desc, t.id desc limit 1;
  if found then
    venue := private.venue_ref(last.venue_id);
  end if;
  return private.person(who) || jsonb_build_object(
    'since', private.iso(since),
    'level', private.level_for(private.earned(who)) -> 'level',
    'lastVisit', case when venue is not null then jsonb_build_object('venue', venue,
      'date', to_char(last.at at time zone private.cfg_text('city', 'timezone'), 'YYYY-MM-DD')) end);
end $$;

/**
 * Zaproszenie i jego stan: 'ok', 'expired' (po terminie albo rozdane) albo 'gone' (odwołane, nie ma).
 * Indeks pozwala na jedno otwarte zaproszenie, więc wygasłe zamykamy po terminie, a odwołane przed nim.
 */
create function private.friend_invite(c text, out host uuid, out state text, out expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare i public.friend_invites;
begin
  select * into i from public.friend_invites x where x.code = private.clean_code(c);
  host := i.user_id;
  expires_at := i.expires_at;
  state := case
    when i.code is null or (i.closed_at < i.expires_at and i.uses < private.cfg_int('friends', 'inviteUses')) then 'gone'
    when i.closed_at is not null or i.expires_at <= now() or i.uses >= private.cfg_int('friends', 'inviteUses') then 'expired'
    else 'ok' end;
end $$;

create function public.api_friends_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return coalesce((
    select jsonb_agg(private.friend_view(x.id, x.since) order by x.name collate pg_catalog."pl-x-icu", x.id)
      from (select o.id, o.name, f.since from public.friends f
              join public.profiles o on o.id = case when f.a = me then f.b else f.a end
             where me in (f.a, f.b)) x), '[]');
end $$;
select private.expose('friends.list', 'user');

create function public.api_friends_invite(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  renew boolean := coalesce(private.a_bool(p, 'renew'), false);
  i public.friend_invites;
begin
  perform private.need_flag('friends');
  perform private.ok();
  perform private.throttle(me);
  perform private.lock_person(me);
  select * into i from public.friend_invites x where x.user_id = me and x.closed_at is null;
  if i.code is null or renew or i.expires_at <= now() or i.uses >= private.cfg_int('friends', 'inviteUses') then
    update public.friend_invites x set closed_at = now() where x.code = i.code;
    loop
      insert into public.friend_invites (code, user_id, expires_at)
      values (private.code(8), me, now() + make_interval(days => private.cfg_int('friends', 'inviteDays')))
      on conflict (code) do nothing returning * into i;
      exit when found;
    end loop;
  end if;
  return jsonb_build_object('code', i.code, 'expiresAt', private.iso(i.expires_at));
end $$;
select private.expose('friends.invite', 'user');

create function public.api_friends_accept(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'friends.accept', p);
  most integer := private.cfg_int('friends', 'max');
  i record;
  since timestamptz;
begin
  if out is not null then return out; end if;
  perform private.need_flag('friends');
  perform private.codes_left(me);
  select * into i from private.friend_invite(p ->> 'code');
  if i.host is not null then
    perform private.lock_pair(me, i.host);
    -- pod blokadą jeszcze raz: ktoś mógł właśnie odwołać zaproszenie albo mnie zablokować
    select * into i from private.friend_invite(p ->> 'code');
  end if;
  if i.host is null or i.state = 'gone' then
    return private.once_done(me, 'friends.accept', p, private.wrong_code(me));
  elsif i.host = me then
    perform private.conflict('already_member');
  end if;
  select f.since into since from public.friends f where f.a = least(me, i.host) and f.b = greatest(me, i.host);
  if since is null then
    if private.is_blocked(me, i.host) or exists (select 1 from public.profiles h where h.id = i.host and h.blocked_at is not null) then
      return private.once_done(me, 'friends.accept', p, private.wrong_code(me));
    elsif i.state = 'expired' then
      perform private.fail('expired', jsonb_build_object('at', private.iso(i.expires_at)));
    elsif (select count(*) from public.friends f where me in (f.a, f.b)) >= most
       or (select count(*) from public.friends f where i.host in (f.a, f.b)) >= most then
      perform private.over_limit('friends', most);
    end if;
    since := now();
    insert into public.friends (a, b, since, invited_by) values (least(me, i.host), greatest(me, i.host), since, i.host);
    update public.friend_invites x set uses = x.uses + 1 where x.code = private.clean_code(p ->> 'code');
    perform private.notify(i.host, 'friend_joined', jsonb_build_object('name', private.stranger_name(me)), '{"to":"friends"}');
  end if;
  return private.once_done(me, 'friends.accept', p, private.friend_view(i.host, since));
end $$;
select private.expose('friends.accept', 'user');

create function public.api_friends_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
begin
  perform private.ok();
  perform private.throttle(me);
  delete from public.friends f where f.a = least(me, who) and f.b = greatest(me, who);
  return '{"ok":true}';
end $$;
select private.expose('friends.remove', 'user');

create function public.api_friends_block(p jsonb default '{}') returns jsonb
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
  delete from public.friends f where f.a = least(me, who) and f.b = greatest(me, who);
  insert into public.friend_blocks (user_id, blocked_id) values (me, who);
  return '{"ok":true}';
end $$;
select private.expose('friends.block', 'user');

create function public.api_friends_unblock(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
begin
  perform private.ok();
  perform private.throttle(me);
  delete from public.friend_blocks b where b.user_id = me and b.blocked_id = who;
  return '{"ok":true}';
end $$;
select private.expose('friends.unblock', 'user');

create function public.api_friends_blocked(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return coalesce((select jsonb_agg(private.person(b.blocked_id) order by b.at, b.blocked_id) from public.friend_blocks b where b.user_id = me), '[]');
end $$;
select private.expose('friends.blocked', 'user');

create function public.api_friends_ranking(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  period text := private.a_enum(p, 'period', array['month', 'all']);
  tz text := private.cfg_text('city', 'timezone');
  since timestamptz;
begin
  perform private.ok();
  if period = 'month' then
    since := private.wall(date_trunc('month', now() at time zone tz)::date, '00:00', tz);
  end if;
  return jsonb_build_object('rows', (
    select jsonb_agg(jsonb_build_object('person', private.person(x.id), 'points', x.points, 'me', x.id = me)
             order by x.points desc, x.name collate pg_catalog."pl-x-icu", x.id)
      from (select o.id, o.name, private.earned(o.id, since) as points from public.profiles o
             where o.id = me or (o.in_friends_ranking and private.are_friends(me, o.id))) x));
end $$;
select private.expose('friends.ranking', 'user');

/* ─────────────────────────────────────────────────────── wspólny wieczór ── */

/** Następny dzień o dziesiątej. Wieczór po północy należy jeszcze do poprzedniego dnia. */
create function private.reveal_for(starts timestamptz) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select private.wall(private.work_day(starts, c.tz) + 1, private.cfg_text('room', 'revealAt'), c.tz)
    from (select private.cfg_text('city', 'timezone') as tz) c;
$$;

/** Pokój, w którym jestem. Dla wszystkich innych go nie ma. */
create function private.my_room(me uuid, p jsonb, keep boolean default false) returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  room uuid := private.a_id(p, 'roomId');
  r public.rooms;
begin
  perform private.ok();
  if keep then
    perform private.lock_room(room);
  end if;
  select x.* into r from public.rooms x join public.room_members m on m.room_id = x.id and m.user_id = me where x.id = room;
  if r.id is null then
    perform private.not_found();
  end if;
  return r;
end $$;

/** Miejsca do wyboru: najwięcej głosów na górze, przy remisie wcześniej zaproponowane. */
create function private.room_tally(room uuid) returns table (venue_id text, voters uuid[], pos bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
  select x.venue_id, x.voters, row_number() over (order by cardinality(x.voters) desc, x.at, x.venue_id)
    from (select rp.venue_id, rp.at, array(
            select v.user_id from public.room_votes v join public.room_members m on m.room_id = v.room_id and m.user_id = v.user_id
             where v.room_id = rp.room_id and v.venue_id = rp.venue_id order by m.joined_at, m.user_id) as voters
            from public.room_places rp where rp.room_id = room and private.is_public(rp.venue_id)) x;
end $$;

create function private.room_card(r public.rooms, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object(
    'id', r.id, 'name', r.name, 'startsAt', private.iso(r.starts_at), 'revealAt', private.iso(r.reveal_at),
    'members', (select count(*) from public.room_members m where m.room_id = r.id),
    'unread', (select count(*) from public.room_messages x join public.room_members m on m.room_id = x.room_id and m.user_id = me
                where x.room_id = r.id and x.no > m.read_no and x.type <> 'info' and x.removed_at is null
                  and x.user_id <> me and not private.blocks(me, x.user_id)),
    'leading', (select private.venue_ref(t.venue_id) from private.room_tally(r.id) t where t.pos = 1 and cardinality(t.voters) > 0));
end $$;

create function private.room_view(room uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms x where x.id = room;
  return private.room_card(r, me) || jsonb_build_object(
    'code', case when r.reveal_at > now() then r.code end,
    'mine', coalesce((select m.owner from public.room_members m where m.room_id = room and m.user_id = me), false),
    'people', (select jsonb_agg(private.person(m.user_id) || jsonb_build_object('owner', m.owner, 'me', m.user_id = me) order by m.joined_at, m.user_id)
                 from public.room_members m where m.room_id = room),
    'votes', coalesce((select jsonb_agg(jsonb_build_object('venue', private.venue_card(t.venue_id, me), 'count', cardinality(t.voters),
                 'voters', to_jsonb(t.voters), 'mine', me = any (t.voters)) order by t.pos) from private.room_tally(room) t), '[]'),
    -- te same zdjęcia, które pokaże `rooms.photos`
    'photos', (select jsonb_build_object('total', count(*), 'mine', count(*) filter (where x.user_id = me))
                 from public.room_photos x where x.room_id = room and not private.is_blocked(me, x.user_id)));
end $$;

create function private.room_message_view(m public.room_messages, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare content jsonb;
begin
  content := case
    when m.removed_at is not null then null
    when m.type = 'text' then jsonb_build_object('type', 'text', 'text', m.text)
    when m.type = 'info' then jsonb_build_object('type', 'info', 'info', m.info, 'venue', case when m.venue_id is not null then private.venue_ref(m.venue_id) end)
    when m.type = 'venue' and m.venue_id is not null then jsonb_build_object('type', 'venue', 'venue', private.venue_ref(m.venue_id))
    when m.type = 'plan' and m.plan_id is not null then jsonb_build_object('type', 'plan', 'plan', private.plan_card(m.plan_id))
  end;
  return jsonb_build_object('id', m.id, 'at', private.iso(m.at), 'author', private.person(m.user_id), 'me', m.user_id = me,
    'key', case when m.user_id = me then m.key end, 'content', coalesce(content, '{"type":"removed"}'));
end $$;

/** Plik zakrytego zdjęcia nie wychodzi z bazy przed czasem, nawet do autora. */
create function private.room_photo_view(x public.room_photos, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object('id', x.id, 'at', private.iso(x.at), 'author', private.person(x.user_id), 'mine', x.user_id = me,
    'photo', (select x.photo from public.rooms r where r.id = x.room_id and r.reveal_at <= now()));
end $$;

/** Woła się pod blokadą osoby: dwa pokoje naraz nie przeskoczą limitu. */
create function private.room_left(me uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare most integer := private.cfg_int('room', 'perPerson');
begin
  if (select count(*) from public.room_members m join public.rooms r on r.id = m.room_id where m.user_id = me and r.reveal_at > now()) >= most then
    perform private.over_limit('rooms', most);
  end if;
end $$;

create function private.room_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare c text;
begin
  loop
    c := private.code(8);
    exit when not exists (select 1 from public.rooms r where r.code = c);
  end loop;
  return c;
end $$;

create function public.api_rooms_mine(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  -- najpierw przyszłe, najbliższy na górze; pod nimi minione, najnowszy na górze
  return coalesce((
    select jsonb_agg(private.room_card(r, me) order by r.reveal_at <= now(),
             case when r.reveal_at > now() then r.starts_at end, r.starts_at desc, r.id)
      from public.rooms r join public.room_members m on m.room_id = r.id and m.user_id = me), '[]');
end $$;
select private.expose('rooms.mine', 'user');

create function public.api_rooms_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'rooms.create', p);
  title text := private.a_line(p, 'name', private.cfg_int('text', 'roomName'), true);
  starts timestamptz := private.a_at(p, 'startsAt');
  r public.rooms;
begin
  if out is not null then return out; end if;
  perform private.need_flag('rooms');
  -- „Już siedzimy”: wieczór, który zaczął się kilka godzin temu, też może mieć pokój
  if starts < now() - interval '6 hours' or private.reveal_for(starts) <= now() then
    perform private.bad('startsAt', 'in_past');
  elsif starts > now() + make_interval(days => private.cfg_int('room', 'daysAhead')) then
    perform private.bad('startsAt', 'too_far_ahead');
  end if;
  perform private.ok();
  perform private.lock_person(me);
  perform private.room_left(me);
  -- Załóż i wyjdź w kółko: tak samo jak przy lokalach.
  perform private.rate_take('room_new', me::text, 4 * private.cfg_int('room', 'perPerson'), interval '1 day', 'rooms');
  insert into public.rooms (code, name, starts_at, reveal_at) values (private.room_code(), title, starts, private.reveal_for(starts)) returning * into r;
  insert into public.room_members (room_id, user_id, owner) values (r.id, me, true);
  perform private.room_write(r.id, me, '{"type":"info","info":"created"}');
  return private.once_done(me, 'rooms.create', p, private.room_view(r.id, me));
end $$;
select private.expose('rooms.create', 'user');

create function public.api_rooms_join(p jsonb default '{}') returns jsonb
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
  select x.id into room from public.rooms x where x.code = c;
  perform private.lock_room(room);
  -- pod blokadą jeszcze raz: kod zmienia się razem z wyproszeniem, a ostatnia osoba mogła zamknąć pokój
  select * into r from public.rooms x where x.id = room and x.code = c;
  if r.id is null then
    return private.wrong_code(me);
  elsif exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = me) then
    return private.room_view(r.id, me);
  elsif exists (select 1 from public.room_members m where m.room_id = r.id and m.owner and private.is_blocked(me, m.user_id)) then
    return private.wrong_code(me);
  elsif r.reveal_at <= now() then
    perform private.fail('expired', jsonb_build_object('at', private.iso(r.reveal_at)));
  elsif (select count(*) from public.room_members m where m.room_id = r.id) >= most then
    perform private.fail('full', '{"left":0}');
  end if;
  perform private.room_left(me);
  insert into public.room_members (room_id, user_id, read_no)
  values (r.id, me, (select coalesce(max(x.no), 0) from public.room_messages x where x.room_id = r.id));
  perform private.room_write(r.id, me, '{"type":"info","info":"joined"}');
  return private.room_view(r.id, me);
end $$;
select private.expose('rooms.join', 'user');

create function public.api_rooms_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_room(me, p);
begin
  return private.room_view(r.id, me);
end $$;
select private.expose('rooms.get', 'user');

create function public.api_rooms_leave(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  room uuid := private.a_id(p, 'roomId');
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.leave_room(room, me);
  return '{"ok":true}';
end $$;
select private.expose('rooms.leave', 'user');

create function public.api_rooms_remove_member(p jsonb default '{}') returns jsonb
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
    -- już jej nie ma, na przykład to powtórka po zgubionej odpowiedzi
    return private.room_view(r.id, me);
  end if;
  perform private.leave_room(r.id, who);
  update public.rooms x set code = private.room_code() where x.id = r.id;
  return private.room_view(r.id, me);
end $$;
select private.expose('rooms.removeMember', 'user');

create function public.api_rooms_messages(p jsonb default '{}') returns jsonb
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
    update public.notifications o set read_at = now()
     where o.user_id = me and o.room_id = r.id and o.kind = 'room_message' and o.read_at is null;
  end if;
  select array_agg(x order by x.no desc) into rows from (
    select m.* from public.room_messages m
     where m.room_id = r.id and (c.id is null or m.no < c.id::bigint)
       and not exists (select 1 from public.friend_blocks b where b.user_id = me and b.blocked_id = m.user_id)
     order by m.no desc limit n + 1) x;
  if cardinality(rows) > n then
    next := private.cur(rows[n].at, rows[n].no::text);
  end if;
  return jsonb_build_object('cursor', next, 'items', coalesce((
    select jsonb_agg(private.room_message_view(x, me) order by x.no desc) from unnest(rows[1:n]) x), '[]'));
end $$;
select private.expose('rooms.messages', 'user');

create function public.api_rooms_send(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'rooms.send', p);
  most integer := private.cfg_int('room', 'messagesPerMinute');
  what jsonb := case when jsonb_typeof(p -> 'content') = 'object' then p -> 'content' else '{}' end;
  kind text := what ->> 'type';
  key uuid := case when p ->> 'onceKey' is not null then private.to_id(p ->> 'onceKey') end;
  r public.rooms;
  oldest timestamptz;
  words text;
  msg uuid;
  m public.room_messages;
  who uuid;
begin
  if out is not null then return out; end if;
  r := private.my_room(me, p, true);
  select x.at into oldest from public.room_messages x
   where x.user_id = me and x.at > now() - interval '1 minute' order by x.at desc offset most - 1 limit 1;
  if found then
    perform private.over_limit('messages', most, oldest + interval '1 minute');
  end if;
  if kind = 'text' then
    words := private.a_text(what, 'text', private.cfg_int('text', 'message'), true, 0, 'content.text');
    perform private.ok();
    msg := private.room_write(r.id, me, jsonb_build_object('type', kind, 'text', words), key);
  elsif kind = 'venue' then
    if not coalesce(private.is_public(what ->> 'venueId'), false) then
      perform private.not_found();
    end if;
    select v.name into words from public.venues v where v.id = what ->> 'venueId';
    msg := private.room_write(r.id, me, jsonb_build_object('type', kind, 'venueId', what ->> 'venueId'), key);
  elsif kind = 'plan' then
    -- wysłany plan musi się dać otworzyć, więc link włącza się sam
    update public.plans x set share_code = coalesce(x.share_code, private.token())
     where x.id = private.to_id(what ->> 'planId') and x.user_id = me returning x.name into words;
    if not found then
      perform private.not_found();
    end if;
    msg := private.room_write(r.id, me, jsonb_build_object('type', kind, 'planId', private.to_id(what ->> 'planId')), key);
  else
    perform private.invalid('content', 'unknown');
  end if;
  for who in select x.user_id from public.room_members x where x.room_id = r.id and x.user_id <> me order by x.user_id loop
    if not private.blocks(who, me) then
      perform private.notify(who, 'room_message', jsonb_build_object('room', r.name, 'name', private.stranger_name(me), 'text', words),
        jsonb_build_object('to', 'room', 'roomId', r.id));
    end if;
  end loop;
  select * into m from public.room_messages x where x.id = msg;
  return private.once_done(me, 'rooms.send', p, private.room_message_view(m, me));
end $$;
select private.expose('rooms.send', 'user');

create function public.api_rooms_remove_message(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  room uuid := private.a_id(p, 'roomId');
  msg uuid := private.a_id(p, 'messageId');
begin
  perform private.ok();
  perform private.throttle(me);
  -- usunięta wiadomość nie zostaje nawet w bazie
  update public.room_messages m set removed_at = now(), text = null, venue_id = null, plan_id = null
   where m.id = msg and m.room_id = room and m.user_id = me and m.type <> 'info' and m.removed_at is null;
  return '{"ok":true}';
end $$;
select private.expose('rooms.removeMessage', 'user');

create function public.api_rooms_vote(p jsonb default '{}') returns jsonb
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
    perform private.room_write(r.id, me, jsonb_build_object('type', 'info', 'info', 'voted', 'venueId', venue));
  end if;
  return private.room_view(r.id, me);
end $$;
select private.expose('rooms.vote', 'user');

create function public.api_rooms_photos(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_room(me, p);
begin
  return coalesce((select jsonb_agg(private.room_photo_view(x, me) order by x.at, x.id)
    from public.room_photos x where x.room_id = r.id and not private.is_blocked(me, x.user_id)), '[]');
end $$;
select private.expose('rooms.photos', 'user');

create function public.api_rooms_add_photo(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'rooms.addPhoto', p);
  most integer := private.cfg_int('room', 'photosPerPerson');
  r public.rooms;
  photo jsonb;
  x public.room_photos;
begin
  if out is not null then return out; end if;
  perform private.need_flag('room_photos');
  r := private.my_room(me, p, true);
  -- gdy wszyscy już widzieli, album jest zamknięty
  if r.reveal_at <= now() then
    perform private.not_allowed('state');
  elsif (select count(*) from public.room_photos y where y.room_id = r.id and y.user_id = me) >= most then
    perform private.over_limit('photos', most);
  end if;
  photo := private.a_photo(p, 'photo', 'room', me, true);
  perform private.ok();
  insert into public.room_photos (room_id, user_id, photo) values (r.id, me, photo) returning * into x;
  perform private.room_write(r.id, me, '{"type":"info","info":"photo"}');
  return private.once_done(me, 'rooms.addPhoto', p, private.room_photo_view(x, me));
end $$;
select private.expose('rooms.addPhoto', 'user');

create function public.api_rooms_remove_photo(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  room uuid := private.a_id(p, 'roomId');
  pic uuid := private.a_id(p, 'photoId');
begin
  perform private.ok();
  perform private.throttle(me);
  delete from public.room_photos x where x.id = pic and x.room_id = room and x.user_id = me;
  return '{"ok":true}';
end $$;
select private.expose('rooms.removePhoto', 'user');

/* ───────────────────────────────────────────────────────── plan dnia ── */

/** Miejsce, które może trafić do planu. Godziny liczymy raz na lokal, nie przy każdym przystanku. */
create type private.plan_place as (
  key       text,
  type      text,
  id        text,
  -- dwa takie same z rzędu wystarczą
  sort      text,
  -- wydarzenie i lokal, w którym się odbywa, to jedno miejsce
  grp       text,
  name      jsonb,
  note      jsonb,
  lat       double precision,
  lng       double precision,
  address   text,
  cover     jsonb,
  cost      integer,
  moods     text[],
  interests integer,
  offer     boolean,
  rating    double precision,
  stay_min  integer,
  -- otwarte zawsze; `spans` null = nikt nie podał godzin, więc nie planujemy
  always    boolean,
  spans     tstzmultirange,
  -- wydarzenie ma swoją porę
  starts    timestamptz,
  ends      timestamptz
);

/** Otwarcia z samego tygodnia (atrakcje miasta), od podanego dnia. */
create function private.week_spans(w jsonb, day_from date, days integer, tz text) returns tstzmultirange
language sql stable set search_path = '' as $$
  select pg_catalog.range_agg(tstzrange(private.wall(d.d, r ->> 'open', tz),
           private.wall(case when r ->> 'close' <= r ->> 'open' then d.d + 1 else d.d end, r ->> 'close', tz), '[]'))
    from (select day_from + i as d from generate_series(0, days - 1) i) d
   cross join lateral jsonb_array_elements(w -> extract(isodow from d.d)::integer::text) r;
$$;

/** Klimat wydarzeń według rodzaju. */
create function private.event_moods(kind text) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select case kind
    when 'music' then array['culture', 'party', 'romantic'] when 'party' then array['party'] when 'food' then array['foodie']
    when 'art' then array['culture', 'calm'] when 'market' then array['outdoors', 'foodie'] when 'film' then array['culture', 'romantic', 'calm']
    when 'workshop' then array['culture', 'calm'] else '{}'::text[] end;
$$;

/**
 * Lokale, atrakcje i wydarzenia między dwiema chwilami. `keys` zawęża do wybranych („venue:id”),
 * `lite`: tylko czy istnieją i jak wyglądają, bez godzin i ocen.
 */
create function private.plan_places(me uuid, a timestamptz, b timestamptz, keys text[] default null, lite boolean default false)
returns setof private.plan_place language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := private.cfg_text('city', 'timezone');
  spend jsonb := private.cfg('planner', 'spendGrosze');
  first date := (a at time zone tz)::date - 1;
  -- wybrane miejsca mogą wyjść poza porę planu, szukane nigdy
  days integer := case when keys is null then (b at time zone tz)::date - first else 3 end;
  likes text[] := array(select unnest(p.interests) from public.profiles p where p.id = me);
  kinds text[] := array(select k from unnest(likes) i cross join lateral jsonb_array_elements_text(private.cfg('interests', i, 'kinds')) k);
  shows text[] := array(select k from unnest(likes) i cross join lateral jsonb_array_elements_text(private.cfg('interests', i, 'events')) k);
  deals text[];
begin
  -- Oferty, oceny i godziny całego miasta po jednym zapytaniu. Pytane po kolei o tysiąc lokali trwały ponad sekundę.
  if keys is null then
    deals := array(select o.venue_id from private.first_offers() o);
  elsif not lite then
    deals := array(select v.id from public.venues v where 'venue:' || v.id = any (keys) and private.first_offer(v.id, me) is not null);
  end if;
  return query
  with town as materialized (
    select v.* from public.venues v
     where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null and (keys is null or 'venue:' || v.id = any (keys))
  ), hours as (
    select t.id, range_agg(tstzrange(o.s, o.e, '[]')) as spans
      from town t cross join generate_series(0, days) i cross join lateral private.day_ranges(t.id, t.week, t.closed_on, t.timezone, first + i) o
     where not lite group by t.id
  ), stars as (
    select r.venue_id, round(avg(r.stars), 1)::double precision as average from public.reviews r
     where not lite and private.flag('reviews') and r.removed_at is null and (keys is null or 'venue:' || r.venue_id = any (keys)) group by r.venue_id
  )
  select 'venue:' || v.id, 'venue', v.id, v.kind, v.id, jsonb_build_object('pl', v.name, 'en', v.name, 'it', v.name), v.tagline,
         v.lat, v.lng, coalesce(v.address, ''), (select f.photo from public.venue_photos f where f.venue_id = v.id order by f.pos, f.id limit 1),
         (spend ->> v.price_level::text)::integer, v.moods, cardinality(array_positions(kinds, v.kind)),
         d.id is not null, case when not lite then coalesce(r.average, 0) end,
         null::integer, false, h.spans, null::timestamptz, null::timestamptz
    from town v left join hours h on h.id = v.id left join stars r on r.venue_id = v.id left join unnest(deals) d(id) on d.id = v.id;
  return query
  select 'spot:' || s.id, 'spot', s.id, 'spot', s.id, s.name, s.note, s.lat, s.lng, s.address, s.cover, s.price_grosze, s.moods,
         (select count(*)::integer from unnest(likes) i where i = any (s.interests)), false, 0::double precision, s.stay_min, s.week is null,
         case when s.week is not null then private.week_spans(s.week, first, 4, tz) end, null::timestamptz, null::timestamptz
    from public.spots s
   where s.active and s.name is not null and s.lat is not null and s.lng is not null and (keys is null or 'spot:' || s.id = any (keys));
  return query
  select 'event:' || e.id, 'event', e.id::text, 'event', coalesce(e.venue_id, e.id::text),
         coalesce(e.title, jsonb_build_object('pl', e.title_pl, 'en', e.title_en, 'it', e.title_it)),
         jsonb_build_object('pl', x.place ->> 'name', 'en', x.place ->> 'name', 'it', x.place ->> 'name'),
         (x.place ->> 'lat')::double precision, (x.place ->> 'lng')::double precision, x.place ->> 'address', e.cover, e.price_grosze,
         private.event_moods(e.kind), cardinality(array_positions(shows, e.kind)), false, 0::double precision, null::integer, false, null::tstzmultirange,
         e.starts_at, private.event_end(e.starts_at, e.ends_at)
    from public.events e
   -- `offset 0`: karta liczona raz, a nie przy każdym polu z osobna
   cross join lateral (select private.event_card(e.id, null) -> 'place' as place offset 0) x
   -- spóźnić się wolno kwadrans, a po końcu planu nic się nie zaczyna
   where e.starts_at between a - case when keys is null then interval '15 minutes' else interval '1 day' end and b + case when keys is null then interval '0' else interval '1 day' end
     and e.cancelled_at is null
     and (e.venue_id is not null or e.spot is not null)
     and (keys is null or 'event:' || e.id = any (keys)) and private.event_visible(e.id, null);
end $$;

/** Od kiedy do kiedy. `to` nie później niż `from` = następnego dnia. */
create function private.plan_day(q jsonb, out a timestamptz, out b timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := private.cfg_text('city', 'timezone');
  d date := (q ->> 'date')::date;
begin
  a := private.wall(d, q ->> 'from', tz);
  b := private.wall(case when q ->> 'to' <= q ->> 'from' then d + 1 else d end, q ->> 'to', tz);
end $$;

/** Pytanie o plan, sprawdzone. `prefix`: w `plans.generate` pola nie mają przedrostka. */
create function private.plan_request(v jsonb, prefix text, from_today boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb := case when jsonb_typeof(v) = 'object' then v else '{}' end;
  d date := private.a_date(q, 'date', true, prefix || 'date');
  ahead integer := d - (now() at time zone private.cfg_text('city', 'timezone'))::date;
  t_from text := private.a_time(q, 'from', true, prefix || 'from');
  t_to text := private.a_time(q, 'to', true, prefix || 'to');
  moods text[] := private.a_enums(q, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors'], prefix || 'moods');
  pace text := private.a_enum(q, 'pace', array['slow', 'normal', 'fast'], true, prefix || 'pace');
  budget integer := private.a_int(q, 'budgetGrosze', 0, 10000000, false, prefix || 'budgetGrosze');
  start jsonb := private.a_place(jsonb_build_object(prefix || 'start', q -> 'start'), prefix || 'start');
begin
  if from_today and ahead < 0 then
    perform private.bad(prefix || 'date', 'in_past');
  elsif ahead > 365 then
    perform private.bad(prefix || 'date', 'too_far_ahead');
  end if;
  if moods is null then
    perform private.bad(prefix || 'moods', 'unknown');
  end if;
  -- liczba może mieć sto tysięcy cyfr, a liczymy z niej skrót dla każdego miejsca
  if jsonb_typeof(q -> 'seed') is distinct from 'number' or length(q ->> 'seed') > 40 then
    perform private.bad(prefix || 'seed', 'format');
  end if;
  return jsonb_build_object('date', d, 'from', t_from, 'to', t_to, 'moods', to_jsonb(moods), 'pace', pace, 'budgetGrosze', budget,
    'start', start, 'seed', q -> 'seed');
end $$;

create function private.plan_stops(p jsonb, required boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := p -> 'stops';
  n integer;
  c jsonb := private.cfg('planner');
begin
  if jsonb_typeof(v) is distinct from 'array' then
    perform private.bad('stops', 'required');
    return '[]';
  end if;
  n := jsonb_array_length(v);
  if n > (c ->> 'maxStops')::integer then
    perform private.bad('stops', 'too_big');
  elsif required and n = 0 then
    perform private.bad('stops', 'required');
  elsif exists (select 1 from jsonb_array_elements(v) x where coalesce(x ->> 'type' not in ('venue', 'spot', 'event'), true)
             or jsonb_typeof(x -> 'id') is distinct from 'string'
             -- ile tam posiedzieć, gdy gość ustawił to sam
             or (x ? 'stayMin' and case when jsonb_typeof(x -> 'stayMin') = 'number' then (x ->> 'stayMin')::numeric not between (c ->> 'stayMin')::integer and (c ->> 'stayMax')::integer
                  or (x ->> 'stayMin')::numeric % 1 <> 0 else true end))
     or (select count(distinct (x ->> 'type', x ->> 'id')) from jsonb_array_elements(v) x) <> n then
    perform private.bad('stops', 'format');
  else
    return (select coalesce(jsonb_agg(jsonb_build_object('type', x ->> 'type', 'id', x ->> 'id')
              || case when x ? 'stayMin' and x ->> 'type' <> 'event' then jsonb_build_object('stayMin', (x ->> 'stayMin')::numeric::integer) else '{}' end order by i), '[]')
              from jsonb_array_elements(v) with ordinality u(x, i));
  end if;
  return '[]';
end $$;

create function private.plan_keys(stops jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array(select (x ->> 'type') || ':' || (x ->> 'id') from jsonb_array_elements(stops) with ordinality u(x, i) order by i);
$$;

-- Te dwie są wołane dla każdego miejsca przy każdym przystanku. Bez `set search_path`, żeby dały się wkleić.

/** Kiedy można tam być, idąc z poprzedniego przystanku, i czy wtedy jest otwarte. `c` = `planner` z ustawień. */
create function private.plan_visit(s private.plan_place, lat double precision, lng double precision, free timestamptz, pace text, c jsonb)
returns table (arrive timestamptz, leave timestamptz, metres integer, walk interval, works boolean)
language sql stable as $$
  select y.arrive, y.leave, x.metres, w.walk,
         case when s.starts is not null then y.arrive <= s.starts + interval '15 minutes'
              else s.always or coalesce(s.spans @> tstzrange(y.arrive, y.leave, '[]'), false) end
    from (select case when lat is not null then private.dist(lat, lng, s.lat, s.lng) end as metres) x
   cross join lateral (select make_interval(secs => coalesce(x.metres, 0) * (c ->> 'streetFactor')::double precision / (c ->> 'walkMPerMin')::double precision * 60) as walk) w
   cross join lateral (select case when x.metres is null then free
     else to_timestamp(ceil(extract(epoch from free + w.walk) / 300)::double precision * 300) end as soonest) z
   cross join lateral (select greatest(z.soonest, s.starts) as arrive,
     case when s.starts is not null then greatest(z.soonest, s.starts, least(s.ends, greatest(z.soonest, s.starts) + interval '3 hours'))
          else z.soonest + make_interval(mins => coalesce(s.stay_min, (c -> 'stay' ->> pace)::integer)) end as leave) y;
$$;

/** Ocena. Ostatni składnik to szczęście: to samo dla tego samego `seed`, inne po „ułóż inaczej”. */
create function private.plan_score(s private.plan_place, q jsonb, metres integer, c jsonb) returns double precision
language sql stable as $$
  select (c #>> '{weights,mood}')::double precision * (q -> 'moods' ?| s.moods)::integer
       + (c #>> '{weights,interest}')::double precision * least(2, s.interests)
       + (c #>> '{weights,offer}')::double precision * s.offer::integer
       + (c #>> '{weights,event}')::double precision * (s.type = 'event')::integer
       + (c #>> '{weights,rating}')::double precision * coalesce(s.rating, 0)
       - (c #>> '{weights,perKm}')::double precision * coalesce(metres, 0) / 1000
       + 2 * ((hashtextextended(s.key || '|' || (q ->> 'seed'), 0) & 4294967295) / 4294967296.0);
$$;

create function private.plan_stop(s private.plan_place, arrive timestamptz, leave timestamptz, metres integer, q jsonb, warning text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'place', jsonb_build_object('type', s.type, 'id', s.id, 'name', s.name, 'note', s.note, 'lat', s.lat, 'lng', s.lng, 'address', s.address, 'cover', s.cover),
    'arrive', private.hhmm(arrive, c.tz), 'leave', private.hhmm(leave, c.tz), 'costGrosze', s.cost, 'fromPreviousM', metres,
    'why', (select coalesce(jsonb_agg(w.k order by w.i), '[]') from (values
        (1, 'event', s.type = 'event'), (2, 'mood', q -> 'moods' ?| s.moods), (3, 'interest', s.interests > 0), (4, 'offer', s.offer),
        (5, 'near', metres <= 600), (6, 'budget', s.cost <= (q ->> 'budgetGrosze')::numeric / private.cfg_int('planner', 'stops', q ->> 'pace'))) w(i, k, ok) where w.ok),
    'warning', warning)
    from (select private.cfg_text('city', 'timezone') as tz) c;
$$;

create function private.plan_draft(q jsonb, stops jsonb[]) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('request', q, 'stops', coalesce(jsonb_agg(s order by i), '[]'),
    'costGrosze', coalesce(sum((s ->> 'costGrosze')::integer), 0), 'walkM', coalesce(sum((s ->> 'fromPreviousM')::integer), 0))
    from unnest(stops) with ordinality u(s, i);
$$;

/** Od najwcześniejszej godziny, zawsze najlepsze z tego, co jeszcze pasuje. Nic otwartego = krótszy plan. */
create function private.plan_generate(me uuid, q jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c jsonb := private.cfg('planner');
  most integer := (c -> 'stops' ->> (q ->> 'pace'))::integer;
  budget integer := (q ->> 'budgetGrosze')::integer;
  hop integer := (c ->> 'maxHopM')::integer;
  day record;
  places private.plan_place[];
  best record;
  got private.plan_place;
  at_lat double precision := (q #>> '{start,lat}')::double precision;
  at_lng double precision := (q #>> '{start,lng}')::double precision;
  free timestamptz;
  spent integer := 0;
  groups text[] := '{}';
  sorts text[] := '{}';
  stops jsonb[] := '{}';
  n integer := 0;
begin
  select * into day from private.plan_day(q);
  places := array(select x from private.plan_places(me, day.a, day.b) x);
  -- plan na dziś zaczyna się teraz, nie dziś rano
  free := to_timestamp(ceil(extract(epoch from greatest(day.a, now())) / 300)::double precision * 300);
  while n < most loop
    select s.key, v.arrive, v.leave, v.metres into best
      from unnest(places) s cross join lateral private.plan_visit(s, at_lat, at_lng, free, q ->> 'pace', c) v
     where not s.grp = any (groups)
       and (n < 2 or not (sorts[n] = s.sort and sorts[n - 1] = s.sort))
       and (budget is null or spent + coalesce(s.cost, 0) <= budget)
       and (n = 0 or coalesce(v.metres, 0) <= hop)
       and v.leave <= day.b and v.works
       -- godzina na ławce przed koncertem to nie plan
       and v.arrive - free <= interval '1 hour' + v.walk
     order by private.plan_score(s, q, v.metres, c) desc, s.key collate "C" limit 1;
    exit when not found;
    select * into got from unnest(places) s where s.key = best.key;
    stops := stops || private.plan_stop(got, best.arrive, best.leave, best.metres, q, null);
    n := n + 1;
    groups := groups || got.grp;
    sorts := sorts || got.sort;
    free := best.leave;
    at_lat := got.lat;
    at_lng := got.lng;
    spent := spent + coalesce(got.cost, 0);
  end loop;
  return private.plan_draft(q, stops);
end $$;

/** Kolejność gościa: niczego nie wyrzucamy, tylko liczymy godziny. Miejsc, których już nie ma, nie pokazujemy. */
create function private.plan_follow(me uuid, q jsonb, stops jsonb)
returns table (n integer, place private.plan_place, arrive timestamptz, leave timestamptz, metres integer, works boolean, chosen integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  c jsonb := private.cfg('planner');
  keys text[] := private.plan_keys(stops);
  day record;
  places private.plan_place[];
  k text;
  free timestamptz;
  at_lat double precision := (q #>> '{start,lat}')::double precision;
  at_lng double precision := (q #>> '{start,lng}')::double precision;
begin
  select * into day from private.plan_day(q);
  places := array(select x from private.plan_places(me, day.a, day.b, keys) x);
  free := day.a;
  n := 0;
  foreach k in array keys loop
    select * into place from unnest(places) s where s.key = k;
    continue when not found;
    -- wydarzenie ma swoją porę, reszta tyle, ile chce gość
    chosen := case when (place).type <> 'event' then (select (x ->> 'stayMin')::integer from jsonb_array_elements(stops) x where x ->> 'type' = (place).type and x ->> 'id' = (place).id) end;
    if chosen is not null then
      place.stay_min := chosen;
    end if;
    select v.arrive, v.leave, v.metres, v.works into arrive, leave, metres, works from private.plan_visit(place, at_lat, at_lng, free, q ->> 'pace', c) v;
    n := n + 1;
    return next;
    free := leave;
    at_lat := (place).lat;
    at_lng := (place).lng;
  end loop;
end $$;

create function private.plan_fit(me uuid, q jsonb, stops jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare day record;
begin
  select * into day from private.plan_day(q);
  return private.plan_draft(q, array(
    select case when f.chosen is null then x.stop else jsonb_set(x.stop, '{place,stayMin}', to_jsonb(f.chosen)) end
      from private.plan_follow(me, q, stops) f
     cross join lateral (select private.plan_stop(f.place, f.arrive, f.leave, f.metres, q, case when not f.works then 'closed' when f.leave > day.b then 'late' end) as stop) x
     order by f.n));
end $$;

create function private.plan_swaps(me uuid, q jsonb, stops jsonb, idx integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c jsonb := private.cfg('planner');
  hop integer := (c ->> 'maxHopM')::integer;
  budget integer := (q ->> 'budgetGrosze')::integer;
  day record;
  f record;
  has_next boolean := false;
  has_old boolean := false;
  groups text[] := '{}';
  free timestamptz;
  at_lat double precision := (q #>> '{start,lat}')::double precision;
  at_lng double precision := (q #>> '{start,lng}')::double precision;
  next_lat double precision;
  next_lng double precision;
begin
  select * into day from private.plan_day(q);
  free := day.a;
  for f in select * from private.plan_follow(me, q, stops) x order by x.n loop
    groups := groups || (f.place).grp;
    if f.n <> idx + 1 then
      budget := budget - coalesce((f.place).cost, 0);
    else
      has_old := true;
    end if;
    if f.n = idx then
      free := f.leave;
      at_lat := (f.place).lat;
      at_lng := (f.place).lng;
    elsif f.n = idx + 2 then
      has_next := true;
      next_lat := (f.place).lat;
      next_lng := (f.place).lng;
    end if;
  end loop;
  if not has_old then
    return '[]';
  end if;
  return coalesce((select jsonb_agg(private.plan_stop(o.s, o.arrive, o.leave, o.metres, q, null) order by o.score desc, (o.s).key collate "C") from (
    select s, v.arrive, v.leave, v.metres,
           private.plan_score(s, q, v.metres, c) - (c #>> '{weights,perKm}')::double precision 
             * case when has_next then private.dist(s.lat, s.lng, next_lat, next_lng) else 0 end / 1000 as score
      from private.plan_places(me, day.a, day.b) s cross join lateral private.plan_visit(s, at_lat, at_lng, free, q ->> 'pace', c) v
     where not s.grp = any (groups) and (budget is null or coalesce(s.cost, 0) <= budget)
       and v.works and v.leave <= day.b
       and (idx = 0 or coalesce(v.metres, 0) <= hop)
       and (not has_next or private.dist(s.lat, s.lng, next_lat, next_lng) <= hop)
     order by score desc, s.key collate "C" limit 5) o), '[]');
end $$;

create function private.plan_card(id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.plans;
  day record;
  alive integer;
  cover jsonb;
begin
  select * into x from public.plans z where z.id = plan_card.id;
  if x.id is null then
    return null;
  end if;
  select * into day from private.plan_day(x.request);
  select count(*), (array_agg(s.cover order by k.i) filter (where s.cover is not null))[1] into alive, cover
    from unnest(private.plan_keys(x.stops)) with ordinality k(k, i)
    join private.plan_places(null, day.a, day.b, private.plan_keys(x.stops), true) s on s.key = k.k;
  return jsonb_build_object('id', x.id, 'name', x.name, 'date', x.date, 'stops', alive, 'cover', cover, 'shareCode', x.share_code);
end $$;

create function private.plan_view(id uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.plans;
begin
  select * into x from public.plans z where z.id = plan_view.id;
  return private.plan_card(x.id) || jsonb_build_object('mine', x.user_id is not distinct from me, 'author', private.stranger_name(x.user_id),
    'draft', private.plan_fit(me, x.request, x.stops));
end $$;

/**
 * Plan układa się też bez konta, a to najdroższe zapytania w bazie. Liczymy osobę, a bez konta skrót adresu.
 * Bez adresu w nagłówkach (testy, konsola) nie ma kogo liczyć. Funkcja `plan-day` podaje adres gościa: patrz caller().
 */
create function private.plan_calls(b text, max integer) returns void
language plpgsql security definer set search_path = '' as $$
declare who text := coalesce(private.viewer()::text, private.caller());
begin
  if who <> 'nobody' then
    perform private.rate_take(b, who, max, interval '10 minutes', 'requests');
  end if;
end $$;

create function public.api_plans_generate(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q jsonb;
begin
  perform private.plan_calls('plan_make', 120);
  perform private.need_flag('planner');
  q := private.plan_request(p, '', true);
  perform private.ok();
  return private.plan_generate(private.viewer(), q);
end $$;
select private.expose('plans.generate', 'public');

create function public.api_plans_swaps(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  stops jsonb;
  i integer;
begin
  perform private.plan_calls('plan_make', 120);
  perform private.need_flag('planner');
  q := private.plan_request(p -> 'request', 'request.', true);
  stops := private.plan_stops(p, true);
  i := private.a_int(p, 'index', 0, greatest(0, jsonb_array_length(stops) - 1));
  perform private.ok();
  return private.plan_swaps(private.viewer(), q, stops, i);
end $$;
select private.expose('plans.swaps', 'public');

create function public.api_plans_fit(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb := private.plan_request(p -> 'request', 'request.', false);
  stops jsonb := private.plan_stops(p);
begin
  perform private.plan_calls('plan_fit', 600);
  perform private.ok();
  return private.plan_fit(private.viewer(), q, stops);
end $$;
select private.expose('plans.fit', 'public');

create function public.api_plans_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'plans.save', p);
  plan uuid := private.a_id(p, 'planId', false);
  most integer := private.cfg_int('planner', 'savedPerPerson');
  q jsonb;
  refs jsonb;
  title text;
  day record;
begin
  if out is not null then return out; end if;
  perform private.need_flag('planner');
  q := private.plan_request(p -> 'request', 'request.', plan is null);
  refs := private.plan_stops(p, true);
  title := private.a_line(p, 'name', private.cfg_int('text', 'planName'), true);
  perform private.ok();
  perform private.lock_person(me);
  if plan is not null then
    perform 1 from public.plans x where x.id = plan and x.user_id = me for update;
    if not found then
      perform private.not_found();
    end if;
  elsif (select count(*) from public.plans x where x.user_id = me) >= most then
    perform private.over_limit('plans', most);
  end if;
  select * into day from private.plan_day(q);
  if (select count(*) from private.plan_places(null, day.a, day.b, private.plan_keys(refs), true)) < jsonb_array_length(refs) then
    perform private.not_found();
  end if;
  -- miejsce startu to czyjś dom: nigdy go nie zapisujemy
  q := q || '{"start":null}';
  if plan is null then
    insert into public.plans (user_id, name, date, request, stops) values (me, title, (q ->> 'date')::date, q, refs)
    returning plans.id into plan;
  else
    update public.plans x set name = title, date = (q ->> 'date')::date, request = q, stops = refs where x.id = plan;
  end if;
  return private.once_done(me, 'plans.save', p, private.plan_view(plan, me));
end $$;
select private.expose('plans.save', 'user');

create function public.api_plans_mine(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  n integer := private.a_limit(p);
  c record;
  rows public.plans[];
  next text;
begin
  select * into c from private.a_cur(p);
  perform private.ok();
  select array_agg(x order by x.created_at desc, x.id desc) into rows from (
    select y.* from public.plans y where y.user_id = me and (c.id is null or (y.created_at, y.id) < (c.at, private.to_id(c.id)))
     order by y.created_at desc, y.id desc limit n + 1) x;
  if cardinality(rows) > n then
    next := private.cur(rows[n].created_at, rows[n].id::text);
  end if;
  return jsonb_build_object('cursor', next, 'items', coalesce((
    select jsonb_agg(private.plan_card(x.id) order by x.created_at desc, x.id desc) from unnest(rows[1:n]) x), '[]'));
end $$;
select private.expose('plans.mine', 'user');

create function public.api_plans_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  plan uuid;
begin
  perform private.plan_calls('plan_get', 600);
  if p ? 'planId' then
    select x.id into plan from public.plans x where x.id = private.to_id(p ->> 'planId') and x.user_id = me;
  else
    select x.id into plan from public.plans x where x.share_code = p ->> 'shareCode';
  end if;
  if plan is null then
    perform private.not_found();
  end if;
  return private.plan_view(plan, me);
end $$;
select private.expose('plans.get', 'public');

create function public.api_plans_share(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  plan uuid := private.a_id(p, 'planId');
  turn_on boolean := private.a_bool(p, 'on', true);
begin
  perform private.ok();
  perform private.throttle(me);
  -- wyłączony link nie wraca: włączenie daje nowy
  update public.plans x set share_code = case when turn_on then coalesce(x.share_code, private.token()) end
   where x.id = plan and x.user_id = me;
  if not found then
    perform private.not_found();
  end if;
  return private.plan_card(plan);
end $$;
select private.expose('plans.share', 'user');

create function public.api_plans_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  plan uuid := private.a_id(p, 'planId');
begin
  perform private.ok();
  perform private.throttle(me);
  delete from public.plans x where x.id = plan and x.user_id = me;
  return '{"ok":true}';
end $$;
select private.expose('plans.remove', 'user');

create index room_photos_ref on public.room_photos ((photo ->> 'ref'));

/** Czy ta osoba może otworzyć plik z pokoju. Dla reguł magazynu: `name` bez nazwy kubła. Przed odsłonięciem nikt, także autor. */
create function private.can_open_room_file(name text, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_photos x
      join public.rooms r on r.id = x.room_id and r.reveal_at <= now()
      join public.room_members m on m.room_id = x.room_id and m.user_id = who
     where x.photo ->> 'ref' = 'private/' || $1 and not private.is_blocked(who, x.user_id));
$$;
