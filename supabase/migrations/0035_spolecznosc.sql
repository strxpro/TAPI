-- Relacje znajomych, kapsuła czasu, otwarte grupy, strona znajomego i znajomi przy lokalach. Tabele są w 0034.
-- Zachowanie: docs/KONTRAKT.md; pokaz robi to samo w src/view/api/demo/rules/{moments,capsules,groups}.ts.
--
-- `offset 0` przy kółkach i kartach: bez niego baza liczy tę samą kartę osobno dla każdej kolumny, która z niej czyta.
--
-- Kolejność blokad (dopisek do 0019): licznik osoby → osoby po numerze → rozmowy po numerze → relacja albo kapsuła → wpisy w skrzynce.

/** Zmienia jedno zdanie w funkcji, która jest już w bazie, i zatrzymuje migrację, gdy tego zdania nie ma. Znika razem z plikiem. */
create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ──────────────────────────────────────────────────────────── wspólne ── */

create function private.friends_of(me uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select o.id from public.friends f cross join lateral (select case when f.a = $1 then f.b else f.a end as id) o
   where $1 in (f.a, f.b) and private.are_friends(f.a, f.b);
$$;

/** Lista osób z telefonu: zostają znajomi, reszta i tak niczego nie widzi. */
create function private.a_friends(p jsonb, k text, me uuid) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if jsonb_typeof(p -> k) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p -> k) e where jsonb_typeof(e) <> 'string') then
    perform private.invalid(k, 'format');
  end if;
  return array(select f from private.friends_of(me) f where f in (select private.to_id(e) from jsonb_array_elements_text(p -> k) e));
end $$;

/** Osoby po imieniu, jak na każdej liście. */
create function private.people_of(ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.person(p.id) order by p.name collate pg_catalog."pl-x-icu", p.id), '[]') from public.profiles p where p.id = any ($1);
$$;

/** Czeka zgłoszenie albo właśnie zapadła decyzja, którą da się jeszcze cofnąć. Do tego czasu rzecz zostaje, dla samego admina. */
create function private.under_report(target text, thing text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.report_cases c left join public.queue_items q on q.kind = 'report' and q.ref_id = c.id::text
    where c.target = $1 and c.target_id = $2 and (c.status = 'open' or q.undo_until > now()));
$$;

/** `notify` ze słowami o kimś: dopisuje, o kim. Między tymi dwiema osobami stoi blokada = cisza. */
create function private.tell(who uuid, kind text, vars jsonb, link jsonb, by_whom uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_blocked(who, by_whom) then
    return;
  end if;
  perform set_config('tapi.by', by_whom::text, true);
  perform private.notify(who, kind, vars, link);
  perform set_config('tapi.by', '', true);
end $$;

create or replace function private.notification_context() returns trigger
language plpgsql set search_path = '' as $$
declare
  d text := nullif(current_setting('tapi.decision', true), '');
begin
  if d is not null then
    new.decision_id := d::uuid;
    new.visible_at := greatest(new.visible_at, current_setting('tapi.decision_until')::timestamptz);
    new.at := new.visible_at;
  end if;
  -- wpis znika razem z tym, o czym mówi
  new.by_id := coalesce(new.by_id, nullif(current_setting('tapi.by', true), '')::uuid);
  if new.link ->> 'to' = 'friends' then
    new.capsule_id := (new.link ->> 'capsuleId')::uuid;
    new.group_id := (new.link ->> 'groupId')::uuid;
  end if;
  return new;
end $$;

/** Lokal i jego żywe relacje. Nic = nie ma czego pokazać. */
create function private.story_ring(v text, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) > 0 then jsonb_build_object('venue', private.venue_ref($1), 'stories', jsonb_agg(x.view order by x.published_at, x.id),
      'allSeen', bool_and((x.view ->> 'seen')::boolean)) end
    from (select s.id, s.published_at, private.story_view(s, $2) as view from private.live_stories($1) s where private.is_public($1)) x;
$$;

/* ═════════════════════════════════════════════════ relacje znajomych ═══ */

create function private.moment_lives(m public.moments) returns boolean
language sql stable set search_path = '' as $$ select m.id is not null and m.removed_at is null and m.until > now(); $$;

/** Jedyne miejsce, które mówi, kto widzi relację: listy, sam plik, cytat w rozmowie i zgłoszenie pytają tutaj. */
create function private.sees_moment(m public.moments, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if who is null or not private.moment_lives(m) or not private.flag('stories') then
    return false;
  end if;
  return m.user_id = who or (
    not who = any (m.hidden_from) and private.are_friends(who, m.user_id) and not private.is_blocked(who, m.user_id)
    and not exists (select 1 from public.moment_hidden h where h.user_id = m.user_id and h.hidden_id = who)
    and exists (select 1 from public.profiles p where p.id = m.user_id and p.blocked_at is null));
end $$;

create function private.moment_view(m public.moments, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.moment_seen;
begin
  if m.user_id <> me then
    select * into s from public.moment_seen x where x.moment_id = m.id and x.user_id = me;
  end if;
  return jsonb_build_object('id', m.id, 'photo', m.photo, 'theme', m.theme, 'text', m.text, 'venue', case when m.venue_id is not null then private.venue_ref(m.venue_id) end,
    'at', private.iso(m.at), 'until', private.iso(m.until), 'seen', m.user_id = me or s.user_id is not null, 'reaction', s.reaction,
    'views', case when m.user_id = me then (select count(*) from public.moment_seen x where x.moment_id = m.id) end);
end $$;

/** To, co `me` widzi u tej osoby, od najstarszej. `v` = tylko z tego lokalu. Nic = nie ma kółka. */
create function private.moment_ring(who uuid, me uuid, v text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) > 0 then jsonb_build_object('person', private.person($1), 'me', $1 = $2, 'moments', jsonb_agg(x.view order by x.at, x.id),
      'allSeen', bool_and((x.view ->> 'seen')::boolean)) end
    from (select m.id, m.at, private.moment_view(m, $2) as view from public.moments m
           where m.user_id = $1 and m.until > now() and ($3 is null or m.venue_id = $3) and private.sees_moment(m, $2)) x;
$$;

/** Cytat w rozmowie we dwoje. Czego czytający już nie widzi, z tego nie zostaje tu nic. */
create function private.talk_moment(moment uuid, owner uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m public.moments;
  gone boolean;
begin
  select * into m from public.moments x where x.id = moment;
  gone := not private.sees_moment(m, me);
  return jsonb_build_object('id', moment, 'mine', owner = me, 'gone', gone, 'photo', case when not gone then m.photo end, 'theme', case when not gone then m.theme end,
    'text', case when not gone then m.text end, 'venue', case when not gone and m.venue_id is not null then private.venue_ref(m.venue_id) end);
end $$;

/** Rozmowy, w których ktoś odpowiedział na żywe jeszcze relacje tej osoby. */
create function private.moment_rooms(owner uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select distinct m.room_id from public.room_messages m where m.type = 'moment' and m.at > now() - interval '2 days' and m.data ->> 'ownerId' = $1::text);
$$;

/** Cytaty, które zmieniły się u czytających (skończyły się, zniknęły, ukryto je), dostają nowy numer zmiany, więc telefony je odświeżą. */
create function private.tend_moment_cards(owner uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare x record;
begin
  for x in
    select m.id, m.room_id, private.talk_mark(m) as mark from public.room_messages m
     where m.type = 'moment' and m.removed_at is null and m.at > now() - interval '2 days' and (owner is null or m.data ->> 'ownerId' = owner::text)
     order by m.room_id, m.no
  loop
    perform private.lock_room(x.room_id);
    update public.room_messages m set card = x.mark where m.id = x.id and m.removed_at is null and m.card is distinct from x.mark;
  end loop;
end $$;

create function public.api_moments_circles(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  most integer := private.cfg_int('moment', 'perDay');
begin
  if not private.flag('stories') then
    return '{"mine":null,"left":0,"circles":[]}';
  end if;
  return jsonb_build_object('mine', private.moment_ring(me, me),
    'left', greatest(0, most - coalesce((select r.n from public.rate_counters r where r.bucket = 'moment' and r.subject = me::text and r.since > now() - interval '1 day'), 0)),
    'circles', coalesce((
      select jsonb_agg(jsonb_build_object('of', c.kind, 'ring', c.ring) order by (c.ring ->> 'allSeen')::boolean, c.newest desc, c.id) from (
        select 'friend' as kind, f::text as id, r.ring, r.ring #>> '{moments,-1,at}' as newest
          from private.friends_of(me) f cross join lateral (select private.moment_ring(f, me) as ring offset 0) r where r.ring is not null
        union all
        select 'venue', w.venue_id, r.ring, r.ring #>> '{stories,-1,publishedAt}'
          from public.follows w cross join lateral (select private.story_ring(w.venue_id, me) as ring offset 0) r where w.user_id = me and r.ring is not null) c), '[]'));
end $$;
select private.expose('moments.circles', 'user');

create function public.api_moments_at(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  v text := p ->> 'venueId';
begin
  if not coalesce(private.may_see(v, me), false) then
    perform private.not_found();
  end if;
  return jsonb_build_object('venue', private.story_ring(v, me), 'friends', coalesce((
    select jsonb_agg(c.ring order by c.mine desc, (c.ring ->> 'allSeen')::boolean, c.ring #>> '{moments,-1,at}' desc, c.id) from (
      select o.id, o.id = me as mine, private.moment_ring(o.id, me, v) as ring from (select me as id union all select private.friends_of(me)) o offset 0) c where c.ring is not null), '[]'));
end $$;
select private.expose('moments.at', 'user');

create function public.api_moments_add(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'moments.add', p);
  m public.moments;
  pictured boolean := coalesce(jsonb_typeof(p -> 'photo'), 'null') <> 'null';
begin
  if done is not null then
    select * into m from public.moments x where x.id = (done ->> 'id')::uuid;
    if not private.moment_lives(m) then perform private.not_found(); end if;
    return private.moment_view(m, me);
  end if;
  perform private.need_flag('stories');
  if not pictured then
    m.theme := private.a_enum(p, 'theme', private.talk_keys('theme'));
  elsif coalesce(jsonb_typeof(p -> 'theme'), 'null') <> 'null' then
    perform private.bad('theme', 'format');
  end if;
  m.text := private.a_text(p, 'text', private.cfg_int('text', 'moment'), not pictured);
  perform private.ok();
  if p ->> 'venueId' is not null then
    m.venue_id := private.need_public(p ->> 'venueId');
  end if;
  m.hidden_from := case when p ? 'hideFrom' then private.a_friends(p, 'hideFrom', me) else '{}' end;
  perform private.rate_take('moment', me::text, private.cfg_int('moment', 'perDay'), interval '1 day', 'moments');
  if pictured then
    m.photo := private.a_photo(p, 'photo', 'moment', me, true);
    perform private.ok();
  end if;
  insert into public.moments as x (user_id, photo, theme, text, venue_id, until, hidden_from)
  values (me, m.photo, m.theme, m.text, m.venue_id, now() + make_interval(hours => private.cfg_int('moment', 'hours')), m.hidden_from) returning x.* into m;
  perform private.once_done(me, 'moments.add', p, jsonb_build_object('id', m.id));
  return private.moment_view(m, me);
end $$;
select private.expose('moments.add', 'user');

create function public.api_moments_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  moment uuid := private.to_id(p ->> 'momentId');
begin
  perform private.throttle(me);
  perform private.lock_person(me);
  if exists (select 1 from public.moments x where x.id = moment and x.user_id = me and x.removed_at is null) then
    perform private.talk_lock(private.moment_rooms(me));
    if private.under_report('moment', moment::text) then
      update public.moments x set removed_at = now() where x.id = moment;
    else
      delete from public.moments x where x.id = moment;
    end if;
    perform private.tend_moment_cards(me);
  end if;
  return '{"ok":true}';
end $$;
select private.expose('moments.remove', 'user');

create function public.api_moments_seen(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  if jsonb_typeof(p -> 'momentIds') is distinct from 'array' then
    perform private.invalid('momentIds', 'format');
  end if;
  perform private.throttle(me);
  insert into public.moment_seen (moment_id, user_id)
  select m.id, me from public.moments m
   where m.id in (select private.to_id(x) from jsonb_array_elements_text(p -> 'momentIds') with ordinality u(x, i) where i <= 100)
     and m.user_id <> me and private.sees_moment(m, me)
   order by m.id
  on conflict do nothing;
  return '{"ok":true}';
end $$;
select private.expose('moments.seen', 'user');

/** Moja, dopóki żyje. */
create function private.my_moment(me uuid, p jsonb) returns public.moments
language plpgsql stable security definer set search_path = '' as $$
declare m public.moments;
begin
  select * into m from public.moments x where x.id = private.to_id(p ->> 'momentId') and x.user_id = me;
  if not private.moment_lives(m) then
    perform private.not_found();
  end if;
  return m;
end $$;

create function private.moment_views(m public.moments, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object('person', private.person(s.user_id), 'at', private.iso(s.at), 'reaction', s.reaction) order by s.at desc, s.user_id), '[]')
      from public.moment_seen s where s.moment_id = m.id and not private.is_blocked($2, s.user_id)),
    'hiddenFrom', private.people_of(m.hidden_from || array(select f from private.friends_of($2) f join public.moment_hidden h on h.user_id = $2 and h.hidden_id = f)));
$$;

create function public.api_moments_seen_by(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return private.moment_views(private.my_moment(me, p), me);
end $$;
select private.expose('moments.seenBy', 'user');

create function public.api_moments_hide_from(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  m public.moments;
  whom uuid[];
begin
  perform private.throttle(me);
  perform private.lock_person(me);
  m := private.my_moment(me, p);
  whom := private.a_friends(p, 'personIds', me);
  perform private.talk_lock(private.moment_rooms(me));
  update public.moments x set hidden_from = whom where x.id = m.id returning x.* into m;
  perform private.tend_moment_cards(me);
  return private.moment_views(m, me);
end $$;
select private.expose('moments.hideFrom', 'user');

create function public.api_moments_hidden(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return private.people_of(array(select f from private.friends_of(me) f join public.moment_hidden h on h.user_id = me and h.hidden_id = f));
end $$;
select private.expose('moments.hidden', 'user');

create function public.api_moments_set_hidden(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.to_id(p ->> 'personId');
  hide boolean := private.a_bool(p, 'hidden', true);
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.lock_person(me);
  if not hide then
    delete from public.moment_hidden h where h.user_id = me and h.hidden_id = who;
  elsif who = me or not private.are_friends(me, who) then
    perform private.not_found();
  else
    insert into public.moment_hidden (user_id, hidden_id) values (me, who) on conflict do nothing;
  end if;
  if found then
    perform private.tend_moment_cards(me);
  end if;
  return '{"ok":true}';
end $$;
select private.expose('moments.setHidden', 'user');

/** Cudza, którą teraz widzę. Trzyma obie osoby, więc autor w tej chwili jej nie zdejmie ani nie ukryje. */
create function private.their_moment(me uuid, p jsonb) returns public.moments
language plpgsql security definer set search_path = '' as $$
declare
  m public.moments;
  moment uuid := private.to_id(p ->> 'momentId');
  owner uuid;
begin
  select x.user_id into owner from public.moments x where x.id = moment;
  if owner is null or owner = me then
    perform private.not_found();
  end if;
  perform private.lock_pair(me, owner);
  select * into m from public.moments x where x.id = moment;
  if not private.sees_moment(m, me) then
    perform private.not_found();
  end if;
  return m;
end $$;

/** Odpowiedź albo reakcja: wiadomość w naszej rozmowie we dwoje, którą w razie potrzeby zakłada. */
create function private.answer_moment(m public.moments, me uuid, words text, reaction text) returns public.room_messages
language plpgsql security definer set search_path = '' as $$
declare
  r public.rooms;
  d public.room_messages;
begin
  r := private.my_talk(me, jsonb_build_object('talkId', public.api_talks_open_pair(jsonb_build_object('personId', m.user_id)) ->> 'id'), true);
  perform private.talk_write(r);
  perform private.talk_pace(r.id, me, private.cfg_int('talk', 'messagesPerMinute'));
  d.room_id := r.id;
  d.user_id := me;
  d.type := 'moment';
  d.text := words;
  d.data := jsonb_build_object('momentId', m.id, 'ownerId', m.user_id, 'reaction', reaction);
  d := private.talk_put(d);
  perform private.talk_ring(r, d);
  return d;
end $$;

create function public.api_moments_reply(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'moments.reply', p);
  m public.moments;
  d public.room_messages;
  words text;
begin
  if done is not null then return done; end if;
  m := private.their_moment(me, p);
  words := private.a_text(p, 'text', private.cfg_int('text', 'message'), true);
  perform private.ok();
  d := private.answer_moment(m, me, words, null);
  insert into public.moment_seen (moment_id, user_id) values (m.id, me) on conflict do nothing;
  return private.once_done(me, 'moments.reply', p, jsonb_build_object('talkId', d.room_id, 'messageId', d.id));
end $$;
select private.expose('moments.reply', 'user');

create function public.api_moments_react(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  m public.moments;
  s public.moment_seen;
  d public.room_messages;
  k text;
begin
  perform private.throttle(me);
  m := private.their_moment(me, p);
  if not p ? 'key' then
    perform private.invalid('key', 'required');
  end if;
  k := private.a_enum(p, 'key', private.talk_keys('reaction'), false);
  perform private.ok();
  select * into s from public.moment_seen x where x.moment_id = m.id and x.user_id = me;
  if s.reaction is not distinct from k then
    return private.moment_view(m, me);
  end if;
  if s.message_id is not null then
    perform private.lock_room(x.room_id) from public.room_messages x where x.id = s.message_id;
    select * into d from public.room_messages x where x.id = s.message_id and x.removed_at is null;
  end if;
  if k is null then
    if d.id is not null then
      perform private.talk_wipe(d.id, 'author');
      d := null;
    end if;
  elsif d.id is not null then
    update public.room_messages x set data = x.data || jsonb_build_object('reaction', k) where x.id = d.id returning x.* into d;
    perform private.talk_reword(d);
  else
    d := private.answer_moment(m, me, null, k);
  end if;
  insert into public.moment_seen as x (moment_id, user_id, reaction, message_id) values (m.id, me, k, d.id)
  on conflict (moment_id, user_id) do update set reaction = excluded.reaction, message_id = excluded.message_id;
  return private.moment_view(m, me);
end $$;
select private.expose('moments.react', 'user');

/* ─── wiadomość „moment” w rozmowie ─── */

select pg_temp.patch('private.talk_content(public.room_messages, uuid, boolean)', $was$    when 'info' then jsonb_build_object('info', m.info,$was$,
  $new$    when 'moment' then jsonb_build_object('moment', private.talk_moment((m.data ->> 'momentId')::uuid, (m.data ->> 'ownerId')::uuid, me), 'text', m.text, 'reaction', m.data -> 'reaction')
    when 'info' then jsonb_build_object('info', m.info,$new$);
select pg_temp.patch('private.talk_words(public.room_messages, uuid)', $was$when 'poll' then m.text$was$, $new$when 'poll' then m.text when 'moment' then m.text$new$);
select pg_temp.patch('private.talk_line(public.room_messages, text)', $was$(k = 'photo' and m.text is not null)$was$, $new$(k in ('photo', 'moment') and m.text is not null)$new$);
select pg_temp.patch('private.talk_found_by(public.room_messages)', $was$when 'photo' then m.text$was$, $new$when 'photo' then m.text when 'moment' then m.text$new$);
-- Znak tego, co widzi odpowiadający: jemu relacja może zniknąć wcześniej niż po dobie, autorowi nigdy.
create or replace function private.talk_mark(m public.room_messages) returns text
language sql stable security definer set search_path = '' as $$
  select case when m.type in ('event', 'offer', 'booking') then md5(private.talk_content(m, null, false)::text)
              when m.type = 'moment' then md5(private.talk_content(m, m.user_id, false)::text) end;
$$;

/* ═══════════════════════════════════════════════════════ kapsuła czasu ═══ */

/** Kiedy się zamknęła. Po terminie jest zamknięta od razu, zanim zegar zdąży to zapisać. */
create function private.capsule_shut(c public.capsules) returns timestamptz
language sql stable set search_path = '' as $$ select coalesce(c.sealed_at, case when c.closes_at <= now() then c.closes_at end); $$;

create function private.capsule_empty(capsule uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select not exists (select 1 from public.capsule_things t where t.capsule_id = $1); $$;

/** Kapsuła dla tej osoby. Nic: nie ma jej w środku, z drugą osobą dzieli ją blokada (jak z rozmową we dwoje) albo pusta właśnie się zamknęła. */
create function private.capsule_of(capsule uuid, who uuid) returns public.capsules
language plpgsql stable security definer set search_path = '' as $$
declare c public.capsules;
begin
  select x.* into c from public.capsules x join public.capsule_people m on m.capsule_id = x.id and m.user_id = who where x.id = capsule;
  if c.id is null or (c.kind = 'pair' and exists (select 1 from public.capsule_people o where o.capsule_id = c.id and private.is_blocked(o.user_id, who)))
     or (c.sealed_at is null and c.closes_at <= now() and private.capsule_empty(c.id)) then
    return null;
  end if;
  return c;
end $$;

/** `keep` = trzyma ją do końca zapisu: dorzucanie, zamykanie i otwieranie czekają na siebie. */
create function private.my_capsule(me uuid, p jsonb, keep boolean default false) returns public.capsules
language plpgsql security definer set search_path = '' as $$
declare
  capsule uuid := private.a_id(p, 'capsuleId');
  c public.capsules;
begin
  perform private.ok();
  if keep then
    update public.capsules x set sealed_at = x.closes_at where x.id = capsule and x.sealed_at is null and x.closes_at <= now();
    perform 1 from public.capsules x where x.id = capsule for no key update;
  end if;
  c := private.capsule_of(capsule, me);
  if c.id is null then
    perform private.not_found();
  end if;
  return c;
end $$;

/** Stuknięcie na miejscu w dniu późniejszym niż zamknięcie. Lokal, którego już nie ma, nie każe czekać nikomu. */
create function private.capsule_returned(c public.capsules, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v public.venues;
begin
  select * into v from public.venues x where x.id = c.venue_id and x.removed_at is null;
  return v.id is null or exists (select 1 from public.taps t where t.user_id = who and t.venue_id = v.id and not t.test
    and (t.at at time zone v.timezone)::date > (coalesce(private.capsule_shut(c), now()) at time zone v.timezone)::date);
end $$;

create function private.capsule_state(c public.capsules, who uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return case when c.opened_at is not null then 'opened' when private.capsule_shut(c) is null then 'filling'
    when c.opens_at <= now() then 'ready' when c.on_return and private.capsule_returned(c, who) then 'ready' else 'sealed' end;
end $$;

/** Wszystko, co widać z zewnątrz: kto się dorzucił i ile zostało. Nigdy co ani ile. */
create function private.capsule_card(c public.capsules, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  venue jsonb := case when c.venue_id is not null then private.venue_ref(c.venue_id) end;
  talk uuid := c.room_id;
begin
  if c.kind = 'pair' then
    select r.id into talk from public.capsule_people o join public.rooms r on r.kind = 'pair' and r.pair_a = least(me, o.user_id) and r.pair_b = greatest(me, o.user_id)
     where o.capsule_id = c.id and o.user_id <> me limit 1;
  end if;
  return jsonb_build_object('id', c.id, 'kind', c.kind, 'name', c.name, 'theme', c.theme, 'venue', venue,
    'talkId', case when exists (select 1 from public.room_members m where m.room_id = talk and m.user_id = me) then talk end,
    'state', private.capsule_state(c, me),
    'opens', case when c.on_return and venue is not null then jsonb_build_object('on', 'return', 'venue', venue) else jsonb_build_object('on', 'date', 'date', to_char(c.opens_on, 'YYYY-MM-DD')) end,
    'opensAt', private.iso(c.opens_at), 'closesAt', case when private.capsule_shut(c) is null then private.iso(c.closes_at) end,
    'sealedAt', private.iso(private.capsule_shut(c)), 'openedAt', private.iso(c.opened_at),
    'people', (select jsonb_agg(jsonb_build_object('person', private.person(m.user_id), 'me', m.user_id = me,
        'added', exists (select 1 from public.capsule_things t where t.capsule_id = c.id and t.user_id = m.user_id)) order by m.joined_at, m.owner desc, m.user_id)
      from public.capsule_people m where m.capsule_id = c.id),
    'mine', (select m.owner from public.capsule_people m where m.capsule_id = c.id and m.user_id = me), 'createdAt', private.iso(c.created_at));
end $$;

/** Jedyne drzwi do tego, co w środku: odpowiedzi `capsules.*`, pliki i zgłoszenia pytają tutaj. Przed otwarciem `false` dla każdego, także dla autora. */
create function private.sees_thing(t public.capsule_things, who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare c public.capsules;
begin
  if who is null or t.id is null or t.removed_at is not null then
    return false;
  end if;
  c := private.capsule_of(t.capsule_id, who);
  return c.opened_at is not null and not private.blocks(who, t.user_id);
end $$;

create function private.capsule_view(c public.capsules, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.capsule_card(c, me) || jsonb_build_object('things', case when c.opened_at is not null then (
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'at', private.iso(t.at), 'by', private.person(t.user_id), 'me', t.user_id = me, 'type', t.type)
        || case t.type when 'photo' then jsonb_build_object('photo', t.data, 'text', t.text) when 'text' then jsonb_build_object('text', t.text)
             else jsonb_build_object('voice', jsonb_build_object('ref', t.file, 'seconds', t.data -> 'seconds', 'wave', t.data -> 'wave')) end order by t.at, t.id), '[]')
      from public.capsule_things t where t.capsule_id = c.id and private.sees_thing(t, me)) end);
end $$;

/** Do otwarcia, zbierane, zamknięte (najbliższe najpierw), otwarte (najnowsze najpierw). `beside` = tylko te, w których jest też ta osoba. */
create function private.capsules_of(me uuid, beside uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.card order by array_position(array['ready', 'filling', 'sealed', 'opened'], x.card ->> 'state'), x.opened_at desc nulls first, x.opens_at, x.id), '[]') from (
    select c.id, c.opens_at, c.opened_at, private.capsule_card(c, $1) as card from public.capsule_people m cross join lateral private.capsule_of(m.capsule_id, $1) c
     where m.user_id = $1 and c.id is not null and ($2 is null or exists (select 1 from public.capsule_people o where o.capsule_id = c.id and o.user_id = $2)) offset 0) x;
$$;

/** Wyjście ze wszystkim, co się włożyło. Zamknięta i pusta nie ma na co czekać; opiekę bierze ten, kto jest w niej najdłużej. */
create function private.leave_capsule(capsule uuid, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.capsules;
  was_owner boolean;
begin
  select * into c from public.capsules x where x.id = capsule for update;
  delete from public.capsule_people m where m.capsule_id = capsule and m.user_id = who returning m.owner into was_owner;
  if not found then
    return;
  end if;
  delete from public.capsule_things t where t.capsule_id = capsule and t.user_id = who;
  delete from public.notifications n where n.user_id = who and n.capsule_id = capsule;
  if not exists (select 1 from public.capsule_people m where m.capsule_id = capsule) or (private.capsule_shut(c) is not null and private.capsule_empty(capsule)) then
    delete from public.capsules x where x.id = capsule;
  elsif was_owner then
    update public.capsule_people m set owner = true where m.capsule_id = capsule and m.user_id =
      (select o.user_id from public.capsule_people o where o.capsule_id = capsule order by o.joined_at, o.user_id limit 1);
  end if;
end $$;

/** Wszystkie tej ekipy, a bez `room` wszystkie w ogóle. */
create function private.leave_capsules(who uuid, room uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare one uuid;
begin
  for one in select c.id from public.capsules c join public.capsule_people m on m.capsule_id = c.id and m.user_id = who
      where room is null or c.room_id = room order by c.id loop
    perform private.leave_capsule(one, who);
  end loop;
end $$;

create function public.api_capsules_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return private.capsules_of(private.me());
end $$;
select private.expose('capsules.list', 'user');

create function public.api_capsules_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return private.capsule_view(private.my_capsule(me, p), me);
end $$;
select private.expose('capsules.get', 'user');

create function public.api_capsules_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  -- pamiętamy sam numer: treść kapsuły nie może czekać w pamięci powtórek
  done jsonb := private.once(me, 'capsules.create', p);
  tz text := private.cfg_text('city', 'timezone');
  today date := (now() at time zone tz)::date;
  last date := today + 365 * private.cfg_int('capsule', 'years');
  most integer := private.cfg_int('capsule', 'perPerson');
  who uuid := case when p ->> 'personId' is not null then private.to_id(p ->> 'personId') end;
  c public.capsules;
  r public.rooms;
  one uuid;
begin
  if done is not null then
    return private.capsule_view(private.my_capsule(me, jsonb_build_object('capsuleId', done ->> 'id')), me);
  end if;
  perform private.need_flag('friends');
  c.name := private.a_line(p, 'name', private.cfg_int('text', 'capsuleName'), true);
  c.theme := private.a_enum(p, 'theme', private.talk_keys('theme'), false);
  c.on_return := coalesce(private.a_bool(p, 'onReturn'), false);
  if who is not null and p ->> 'talkId' is not null then
    perform private.bad('talkId', 'format');
  end if;
  if c.on_return then
    if p ->> 'opensOn' is not null then perform private.bad('opensOn', 'format'); end if;
    if p ->> 'venueId' is null then perform private.bad('venueId', 'required'); end if;
    c.opens_on := last;
  else
    c.opens_on := private.a_date(p, 'opensOn');
    if c.opens_on <= today then perform private.bad('opensOn', 'in_past');
    elsif c.opens_on > last then perform private.bad('opensOn', 'too_far_ahead'); end if;
  end if;
  perform private.ok();
  c.venue_id := case when p ->> 'venueId' is not null then private.need_public(p ->> 'venueId') end;
  c.kind := case when who is not null then 'pair' when p ->> 'talkId' is not null then 'crew' else 'solo' end;
  if c.kind = 'pair' then
    perform private.lock_pair(me, who);
    if who = me or not private.are_friends(me, who) or private.is_blocked(me, who) then
      perform private.not_found();
    end if;
  else
    perform private.lock_person(me);
  end if;
  if c.kind = 'crew' then
    r := private.my_talk(me, p, true);
    if r.kind <> 'crew' then
      perform private.not_allowed('state');
    end if;
  end if;
  if (select count(*) from public.capsule_people m join public.capsules x on x.id = m.capsule_id where m.user_id = me and x.opened_at is null) >= most then
    perform private.over_limit('capsules', most);
  end if;
  -- zakładanie i wychodzenie w kółko dzwoniłoby innym za każdym razem
  perform private.rate_take('capsule', me::text, most, interval '1 day', 'capsules');
  c.opens_at := private.wall(c.opens_on, '00:00', tz);
  insert into public.capsules as x (kind, name, theme, venue_id, room_id, on_return, opens_on, opens_at, closes_at)
  values (c.kind, c.name, coalesce(c.theme, r.theme, private.cfg_text('talk', 'firstTheme', 'evening')), c.venue_id, r.id, c.on_return, c.opens_on, c.opens_at,
    least(c.opens_at, now() + make_interval(days => private.cfg_int('capsule', 'fillDays')))) returning x.* into c;
  insert into public.capsule_people (capsule_id, user_id, owner) values (c.id, me, true);
  for one in select who where who is not null union select m.user_id from public.room_members m where m.room_id = r.id and m.user_id <> me order by 1 loop
    insert into public.capsule_people (capsule_id, user_id) values (c.id, one);
    perform private.tell(one, 'capsule_started', jsonb_build_object('capsule', c.name, 'name', private.stranger_name(me)), jsonb_build_object('to', 'friends', 'capsuleId', c.id), me);
  end loop;
  perform private.once_done(me, 'capsules.create', p, jsonb_build_object('id', c.id));
  return private.capsule_view(c, me);
end $$;
select private.expose('capsules.create', 'user');

create function public.api_capsules_put(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'capsules.put', p);
  thing jsonb := case when jsonb_typeof(p -> 'thing') = 'object' then p -> 'thing' else '{}' end;
  c public.capsules;
  t public.capsule_things;
  most integer;
begin
  if done is not null then
    return private.capsule_view(private.my_capsule(me, p), me);
  end if;
  perform private.need_flag('friends');
  c := private.my_capsule(me, p, true);
  -- dwoje, którzy nie są już znajomymi, zachowują to, co jest w środku, i nic nie dokładają
  if c.sealed_at is not null or (c.kind = 'pair' and exists (select 1 from public.capsule_people o where o.capsule_id = c.id and o.user_id <> me and not private.are_friends(me, o.user_id))) then
    perform private.not_allowed('state');
  end if;
  t.type := private.a_enum(thing, 'type', array['photo', 'voice', 'text'], true, 'thing.type');
  perform private.ok();
  if t.type <> 'text' then
    perform private.need_flag('room_photos');
  end if;
  if t.type <> 'voice' then
    t.text := private.a_text(thing, 'text', private.cfg_int('text', case t.type when 'text' then 'capsuleText' else 'caption' end), t.type = 'text', 0, 'thing.text');
    perform private.ok();
  end if;
  most := private.cfg_int('capsule', case t.type when 'photo' then 'photos' when 'voice' then 'voices' else 'texts' end);
  if (select count(*) from public.capsule_things x where x.capsule_id = c.id and x.user_id = me and x.type = t.type) >= most then
    perform private.over_limit('capsule_things', most);
  end if;
  if t.type = 'photo' then
    t.data := private.a_photo(thing, 'photo', 'capsule', me, true, 'thing.photo');
    t.file := t.data ->> 'ref';
  elsif t.type = 'voice' then
    select x.ref, x.data into t.file, t.data from private.a_voice(thing, 'voice', me, 'thing.voice') x;
  end if;
  perform private.ok();
  insert into public.capsule_things (capsule_id, user_id, at, type, text, data, file) values (c.id, me, clock_timestamp(), t.type, t.text, t.data, t.file);
  perform private.once_done(me, 'capsules.put', p, jsonb_build_object('id', c.id));
  return private.capsule_view(c, me);
end $$;
select private.expose('capsules.put', 'user');

create function public.api_capsules_take_back(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  c public.capsules;
begin
  perform private.throttle(me);
  c := private.my_capsule(me, p, true);
  if c.sealed_at is not null then
    perform private.not_allowed('state');
  end if;
  delete from public.capsule_things t where t.capsule_id = c.id and t.user_id = me;
  return private.capsule_view(c, me);
end $$;
select private.expose('capsules.takeBack', 'user');

create function public.api_capsules_seal(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  c public.capsules;
begin
  perform private.throttle(me);
  c := private.my_capsule(me, p, true);
  if not exists (select 1 from public.capsule_people m where m.capsule_id = c.id and m.user_id = me and m.owner) then
    perform private.not_allowed('role');
  -- powtórka po zgubionej odpowiedzi: jest zamknięta, a o to chodziło
  elsif c.sealed_at is null then
    if private.capsule_empty(c.id) then
      perform private.not_allowed('state');
    end if;
    update public.capsules x set sealed_at = now() where x.id = c.id returning x.* into c;
  end if;
  return private.capsule_view(c, me);
end $$;
select private.expose('capsules.seal', 'user');

create function public.api_capsules_open(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  c public.capsules;
  one uuid;
begin
  perform private.throttle(me);
  c := private.my_capsule(me, p, true);
  case private.capsule_state(c, me)
    when 'opened' then return private.capsule_view(c, me);
    when 'filling' then perform private.not_allowed('state');
    when 'sealed' then
      if c.on_return then
        perform private.not_allowed('needs_tap');
      end if;
      perform private.fail('too_soon', jsonb_build_object('nextAt', private.iso(c.opens_at)));
    else null;
  end case;
  update public.capsules x set opened_at = now() where x.id = c.id returning x.* into c;
  for one in select m.user_id from public.capsule_people m where m.capsule_id = c.id and m.user_id <> me order by m.user_id loop
    perform private.tell(one, 'capsule_opened', jsonb_build_object('capsule', c.name, 'name', private.stranger_name(me)), jsonb_build_object('to', 'friends', 'capsuleId', c.id), me);
  end loop;
  return private.capsule_view(c, me);
end $$;
select private.expose('capsules.open', 'user');

create function public.api_capsules_remove_thing(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  c public.capsules;
  whose uuid;
begin
  perform private.throttle(me);
  c := private.my_capsule(me, p, true);
  if c.opened_at is null then
    perform private.not_allowed('state');
  end if;
  select t.user_id into whose from public.capsule_things t where t.id = private.to_id(p ->> 'thingId') and t.capsule_id = c.id;
  if whose <> me then
    perform private.not_found();
  end if;
  delete from public.capsule_things t where t.id = private.to_id(p ->> 'thingId') and t.capsule_id = c.id;
  return private.capsule_view(c, me);
end $$;
select private.expose('capsules.removeThing', 'user');

create function public.api_capsules_leave(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  capsule uuid := private.a_id(p, 'capsuleId');
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.leave_capsule(capsule, me);
  return '{"ok":true}';
end $$;
select private.expose('capsules.leave', 'user');

/* ═══════════════════════════════════════════════════════ otwarte grupy ═══ */

create function private.group_lead(g uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select m.user_id from public.room_members m where m.room_id = $1 and m.owner limit 1; $$;
create function private.group_ask_fresh(at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$ select $1 > now() - make_interval(days => private.cfg_int('group', 'askDays')); $$;

/** Grupa w miejscowości dla tej osoby. Zdjętej, tej bez prowadzącego, za blokadą i tej, z której prowadzący ją wyprosił, dla niej nie ma. */
create function private.group_for(g uuid, who uuid) returns public.open_groups
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.open_groups;
  lead uuid;
begin
  select * into o from public.open_groups x where x.id = g and x.removed_at is null;
  if o.id is null or exists (select 1 from public.room_members m where m.room_id = g and m.user_id = who) then
    return o;
  end if;
  lead := private.group_lead(g);
  if not exists (select 1 from public.profiles p where p.id = lead and p.blocked_at is null) or private.is_asleep(lead) or private.is_blocked(lead, who)
     or exists (select 1 from public.talk_left l where l.room_id = g and l.user_id = who and l.by = 'owner') then
    return null;
  end if;
  return o;
end $$;

/** Prośby, które czekają na decyzję tej osoby; `g` = tylko do jednej grupy. */
create function private.group_asks_to(me uuid, g uuid default null) returns setof public.group_asks
language sql stable security definer set search_path = '' as $$
  select a.* from public.room_members m join public.open_groups o on o.id = m.room_id and o.removed_at is null join public.group_asks a on a.group_id = o.id
    join public.profiles p on p.id = a.user_id and p.blocked_at is null and p.deletion_why is distinct from 'chosen'
   where m.user_id = $1 and m.owner and ($2 is null or o.id = $2) and a.state = 'waiting' and private.group_ask_fresh(a.at) and not private.is_blocked($1, a.user_id);
$$;

create function private.group_view(o public.open_groups, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.rooms;
  n integer;
  leads boolean;
begin
  select * into r from public.rooms x where x.id = o.id;
  select count(*), bool_or(m.owner) filter (where m.user_id = me) into n, leads from public.room_members m where m.room_id = o.id;
  -- zdjęcie ekipy jest plikiem jej ludzi, miejscowość widzi rysowany znak
  return jsonb_build_object('id', o.id, 'name', r.name, 'sign', r.sign, 'theme', coalesce(r.theme, private.cfg_text('talk', 'firstTheme', 'crew')), 'topic', o.topic, 'about', o.about,
    'town', private.town_ref(o.town), 'members', n, 'full', n >= private.cfg_int('talk', 'crewMembers'),
    'my', case when leads then 'lead' when leads is not null then 'in'
      when exists (select 1 from public.group_asks a where a.group_id = o.id and a.user_id = me and a.state in ('waiting', 'refused') and private.group_ask_fresh(a.at)) then 'asked' else 'none' end,
    'asks', case when leads then (select count(*) from private.group_asks_to(me, o.id)) end);
end $$;

create function private.group_topics() returns text[]
language sql stable security definer set search_path = '' as $$ select array(select jsonb_object_keys(private.cfg('group_topics'))); $$;

create function public.api_groups_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  here text := private.a_town(p);
  subject text := private.a_enum(p, 'topic', private.group_topics(), false);
  words text := coalesce(private.a_text(p, 'text', 60), '');
  hidden uuid[] := private.talk_hidden(me);
  ids text[];
  g record;
begin
  perform private.ok();
  if not private.flag('rooms') then
    return '{"items":[],"cursor":null,"mine":[]}';
  end if;
  select array_agg(o.id::text order by n.members desc, o.id) into ids
    from public.open_groups o join public.rooms r on r.id = o.id
    cross join lateral (select count(*) as members from public.room_members m where m.room_id = o.id) n
   where o.removed_at is null and (here is null or o.town = here) and (subject is null or o.topic = subject)
     -- moje stoją wyżej, w `mine`
     and not exists (select 1 from public.room_members m where m.room_id = o.id and m.user_id = me)
     and private.has_words(private.bare(concat_ws(' ', r.name, o.about, (select string_agg(t.value, ' ') from jsonb_each_text(private.cfg('group_topics', o.topic)) t))), words)
     and (private.group_for(o.id, me)).id is not null;
  select * into g from private.page(coalesce(ids, '{}'), p);
  return jsonb_build_object('cursor', g.cursor,
    'items', coalesce((select jsonb_agg(private.group_view(o, me) order by u.i) from unnest(g.page) with ordinality u(id, i) join public.open_groups o on o.id = u.id::uuid), '[]'),
    'mine', case when p ->> 'cursor' is not null then '[]' else coalesce((
      select jsonb_agg(c.card || jsonb_build_object('open', case when o.id is not null then private.group_view(o, me) end) order by m.pinned desc, c.card ->> 'at' desc, r.id)
        from public.room_members m join public.rooms r on r.id = m.room_id and r.kind = 'crew' left join public.open_groups o on o.id = r.id and o.removed_at is null
        cross join lateral (select private.talk_card(r, me, m, hidden) as card offset 0) c
       where m.user_id = me and private.has_words(private.bare(concat_ws(' ', r.name, o.about)), words)), '[]') end);
end $$;
select private.expose('groups.list', 'user');

/** Ekipa, którą prowadzę, trzymana do końca zapisu. */
create function private.my_crew(me uuid, p jsonb) returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare r public.rooms := private.my_talk(me, p, true);
begin
  if r.kind <> 'crew' then
    perform private.not_allowed('state');
  elsif private.group_lead(r.id) is distinct from me then
    perform private.not_allowed('role');
  end if;
  return r;
end $$;

create function public.api_groups_publish(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms;
  o public.open_groups;
  most integer := private.cfg_int('group', 'perPerson');
  since timestamptz;
begin
  perform private.need_flag('rooms');
  perform private.throttle(me);
  perform private.lock_person(me);
  r := private.my_crew(me, p);
  o.topic := private.a_enum(p, 'topic', private.group_topics());
  o.about := private.a_text(p, 'about', private.cfg_int('text', 'groupAbout'));
  o.town := private.a_town(p);
  if p ->> 'town' is null then perform private.bad('town', 'required'); end if;
  perform private.ok();
  if exists (select 1 from public.open_groups x where x.id = r.id and x.removed_at is not null) then
    perform private.not_allowed('blocked');
  end if;
  select x.created_at + make_interval(days => private.cfg_int('group', 'accountDays')) into since from public.profiles x where x.id = me;
  if since > now() then
    perform private.fail('too_soon', jsonb_build_object('nextAt', private.iso(since)));
  elsif not exists (select 1 from public.open_groups x where x.id = r.id)
    and (select count(*) from public.open_groups x join public.room_members m on m.room_id = x.id and m.user_id = me and m.owner where x.removed_at is null) >= most then
    perform private.over_limit('groups', most);
  end if;
  insert into public.open_groups as x (id, topic, about, town) values (r.id, o.topic, o.about, o.town)
  on conflict (id) do update set topic = excluded.topic, about = excluded.about, town = excluded.town returning x.* into o;
  return private.group_view(o, me);
end $$;
select private.expose('groups.publish', 'user');

create function public.api_groups_unpublish(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms;
begin
  perform private.throttle(me);
  r := private.my_crew(me, p);
  -- prośby i wpisy o nich znikają z nią; zdjęta przez TAPI zostaje zdjęta
  delete from public.open_groups x where x.id = r.id and x.removed_at is null;
  return '{"ok":true}';
end $$;
select private.expose('groups.unpublish', 'user');

create function public.api_groups_ask(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  g uuid := private.to_id(p ->> 'groupId');
  words text := private.a_text(p, 'text', private.cfg_int('text', 'groupAsk'));
  most integer := private.cfg_int('group', 'asks');
  o public.open_groups;
  a public.group_asks;
begin
  perform private.need_flag('rooms');
  perform private.ok();
  perform private.throttle(me);
  -- blokada między dwiema osobami trzyma obie, więc nie wejdzie w połowie; ekipa trzyma swój skład
  perform private.lock_person(me);
  perform private.lock_room(g);
  o := private.group_for(g, me);
  if o.id is null then
    perform private.not_found();
  elsif exists (select 1 from public.room_members m where m.room_id = o.id and m.user_id = me) then
    perform private.conflict('already_member', o.id::text);
  end if;
  delete from public.group_asks x where x.group_id = o.id and x.user_id = me and not private.group_ask_fresh(x.at);
  select * into a from public.group_asks x where x.group_id = o.id and x.user_id = me;
  if a.state in ('waiting', 'refused') then
    return private.group_view(o, me);
  elsif (select count(*) from public.room_members m where m.room_id = o.id) >= private.cfg_int('talk', 'crewMembers') then
    perform private.fail('full', '{"left":0}');
  elsif private.talk_is_full(me, 'crew') then
    perform private.over_limit('talks', private.cfg_int('talk', 'crewsPerPerson'));
  elsif (select count(*) from public.group_asks x where x.user_id = me and x.state in ('waiting', 'refused') and private.group_ask_fresh(x.at)) >= most then
    perform private.over_limit('group_asks', most);
  end if;
  if a.id is not null then
    -- cofnięta i wysłana znowu czeka jak przedtem i nie dzwoni drugi raz
    update public.group_asks x set state = case x.state when 'refused_back' then 'refused' else 'waiting' end, text = words where x.id = a.id;
  else
    insert into public.group_asks (group_id, user_id, text) values (o.id, me, words);
    perform private.tell(private.group_lead(o.id), 'group_ask', jsonb_build_object('name', private.stranger_name(me), 'text', coalesce(words, ''),
      'room', (select r.name from public.rooms r where r.id = o.id)), jsonb_build_object('to', 'friends', 'groupId', o.id), me);
  end if;
  return private.group_view(o, me);
end $$;
select private.expose('groups.ask', 'user');

create function public.api_groups_cancel_ask(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  perform private.throttle(me);
  perform private.lock_person(me);
  -- odmówiona przestaje tu stać jak każda inna: że była odmowa, nie mówimy i teraz
  update public.group_asks x set state = case x.state when 'waiting' then 'taken_back' else 'refused_back' end
   where x.group_id = private.to_id(p ->> 'groupId') and x.user_id = me and x.state in ('waiting', 'refused');
  return '{"ok":true}';
end $$;
select private.expose('groups.cancelAsk', 'user');

create function public.api_groups_asks(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'group', jsonb_build_object('id', r.id, 'name', r.name),
      'person', case when private.are_friends(me, a.user_id) then private.person(a.user_id) else private.stranger(a.user_id) end,
      'handle', (select x.handle from public.profiles x where x.id = a.user_id), 'text', a.text, 'at', private.iso(a.at)) order by a.at, a.id)
    from private.group_asks_to(me, case when p ->> 'groupId' is not null then private.to_id(p ->> 'groupId') end) a join public.rooms r on r.id = a.group_id), '[]');
end $$;
select private.expose('groups.asks', 'user');

create function public.api_groups_answer(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'groups.answer', p);
  ask uuid := private.to_id(p ->> 'askId');
  yes boolean := private.a_bool(p, 'accept', true);
  a public.group_asks;
  r public.rooms;
begin
  if done is not null then return done; end if;
  perform private.need_flag('rooms');
  perform private.ok();
  perform private.throttle(me);
  select * into a from public.group_asks x where x.id = ask;
  if a.id is null or a.user_id = me then
    perform private.not_found();
  end if;
  perform private.lock_pair(me, a.user_id);
  perform private.lock_room(a.group_id);
  select x.* into a from private.group_asks_to(me, a.group_id) x where x.id = ask;
  if a.id is null then
    perform private.not_found();
  end if;
  if not yes then
    update public.group_asks x set state = 'refused' where x.id = a.id;
    return private.once_done(me, 'groups.answer', p, '{"ok":true}');
  end if;
  select * into r from public.rooms x where x.id = a.group_id;
  if (select count(*) from public.room_members m where m.room_id = r.id) >= private.cfg_int('talk', 'crewMembers') then
    perform private.fail('full', '{"left":0}');
  end if;
  delete from public.group_asks x where x.id = a.id;
  -- ktoś, kto w międzyczasie znalazł dość towarzystwa, już nie czeka
  if not private.talk_is_full(a.user_id, 'crew') then
    perform private.talk_enter(r, a.user_id);
    perform private.talk_info(r.id, a.user_id, 'joined');
    perform private.talk_changed(array[r.id]);
    perform private.notify(a.user_id, 'group_accepted', jsonb_build_object('room', r.name), jsonb_build_object('to', 'talk', 'talkId', r.id));
  end if;
  return private.once_done(me, 'groups.answer', p, '{"ok":true}');
end $$;
select private.expose('groups.answer', 'user');

/* ═════════════════════════════════════ strona znajomego i kto gdzie jest ═══ */

create function public.api_friends_page(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.to_id(p ->> 'personId');
  tz text := private.cfg_text('city', 'timezone');
  month timestamptz := private.wall(date_trunc('month', now() at time zone tz)::date, '00:00', tz);
  x public.profiles;
  -- to samo, co na liście znajomych: dzień ostatniej wizyty tylko za zgodą tej osoby
  head jsonb;
  here jsonb;
  mine integer;
begin
  perform private.need_flag('friends');
  select * into x from public.profiles o where o.id = who;
  if x.id is null or (who <> me and (not private.are_friends(me, who) or private.is_blocked(me, who))) then
    perform private.not_found();
  end if;
  head := private.friend_view(who, case when who = me then x.created_at else (select f.since from public.friends f where f.a = least(me, who) and f.b = greatest(me, who)) end);
  here := private.here_now(who, me);
  mine := private.earned(who, month);
  return jsonb_build_object('person', private.person(who), 'me', who = me, 'since', head -> 'since', 'handle', x.handle, 'level', head -> 'level',
    'places', case when x.friends_see_places then private.places_of(who) end,
    'ranking', case when x.in_friends_ranking then (
      select jsonb_build_object('place', 1 + count(*) filter (where private.earned(o.id, month) > mine), 'of', count(*), 'points', mine)
        from public.profiles o where o.id = me or (o.in_friends_ranking and o.id in (select private.friends_of(me)))) end,
    -- punkt na ulicy nigdy tu nie wchodzi, tylko lokal
    'here', case when jsonb_typeof(here -> 'venue') = 'object' then here end,
    'lastVisit', head -> 'lastVisit',
    'moments', coalesce(private.moment_ring(who, me) -> 'moments', '[]'),
    'crews', case when who = me or not private.flag('rooms') then '[]' else coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'sign', case when r.picture is null then r.sign end, 'theme', coalesce(r.theme, private.cfg_text('talk', 'firstTheme', 'crew')),
          'picture', r.picture, 'members', (select count(*) from public.room_members m where m.room_id = r.id)) order by r.name collate pg_catalog."pl-x-icu", r.id)
        from public.rooms r where r.kind = 'crew' and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = me)
          and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = who)), '[]') end,
    'capsules', case when who = me then '[]' else private.capsules_of(me, who) end,
    'talkId', case when who <> me then (select r.id from public.rooms r where r.kind = 'pair' and r.pair_a = least(me, who) and r.pair_b = greatest(me, who)) end);
end $$;
select private.expose('friends.page', 'user');

/** Pinezki lokali, w których ktoś ze znajomych sam dał znać „Jestem tu”. Kto wskazał punkt na mapie, tego tu nie ma. */
create function public.api_friends_map(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  wanted text := private.a_town(p);
begin
  perform private.ok();
  return coalesce((select jsonb_agg(v.pin order by v.newest desc, v.id) from (
    select v.id, max(w.here ->> 'since') as newest, jsonb_build_object('venue', private.venue_ref(v.id), 'lat', v.lat, 'lng', v.lng,
        'people', jsonb_agg(jsonb_build_object('person', private.person(w.id), 'since', w.here -> 'since', 'until', w.here -> 'until', 'talkId', w.here -> 'talkId',
          'messageId', w.here -> 'messageId') order by w.here ->> 'since' desc, w.id)) as pin
      from (select f as id, private.here_now(f, me) as here from private.friends_of(me) f where not private.is_blocked(me, f)) w
      join public.venues v on v.id = w.here #>> '{venue,id}' and private.is_public(v.id) and (wanted is null or v.town = wanted)
     group by v.id) v), '[]');
end $$;
select private.expose('friends.map', 'user');

/* ═══════════════════════════════════════ to, co było, wie teraz o nowym ═══ */

/* ─── znajomi, blokady, konto ─── */

select pg_temp.patch('public.api_friends_badge(jsonb)', $was$'asks', (select count(*) from private.asks_to(me)))$was$,
  $new$'asks', (select count(*) from private.asks_to(me)), 'groupAsks', (select count(*) from private.group_asks_to(me)),
    'capsules', (select count(*) from public.capsule_people m cross join lateral private.capsule_of(m.capsule_id, me) c
      where m.user_id = me and c.id is not null and private.capsule_state(c, me) = 'ready'))$new$);

-- Kto prosi o wejście do mojej grupy, tego mogę zablokować i zgłosić, choć się nie znamy.
select pg_temp.patch('private.share_room(uuid, uuid)', $was$where x.user_id = $2 and x.to_id = $1)$was$,
  $new$where x.user_id = $2 and x.to_id = $1)
      or exists (select 1 from public.group_asks x join public.room_members m on m.room_id = x.group_id and m.user_id = $1 and m.owner
                  where x.user_id = $2 and x.state in ('waiting', 'refused') and private.group_ask_fresh(x.at))$new$);

create or replace function private.block_drops_asks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.drop_asks(new.user_id, new.blocked_id);
  delete from public.group_asks a using public.room_members m where m.room_id = a.group_id and m.owner
     and ((m.user_id = new.user_id and a.user_id = new.blocked_id) or (m.user_id = new.blocked_id and a.user_id = new.user_id));
  -- słowa zablokowanej osoby znikają też ze skrzynki tej, która blokuje
  delete from public.notifications n where n.user_id = new.user_id and n.by_id = new.blocked_id;
  return null;
end $$;

select pg_temp.patch('private.leave_room(uuid, uuid, uuid)', $was$  delete from public.room_votes v where v.room_id = room and v.user_id = who;$was$,
  $new$  delete from public.room_votes v where v.room_id = room and v.user_id = who;
  -- kto wychodzi z ekipy, wychodzi też z jej kapsuł
  perform private.leave_capsules(who, room);$new$);

-- „Jesteś w grupie” żyje jak „dodaje Cię do rozmowy”: przeczytane po wejściu, nie dzwoni po fakcie, znika z ekipą.
select pg_temp.patch(f::regprocedure, $was$'talk_mention', 'talk_added')$was$, $new$'talk_mention', 'talk_added', 'group_accepted')$new$)
  from unnest(array['private.leave_room(uuid, uuid, uuid)', 'private.talk_seen(uuid, uuid, bigint)', 'public.edge_push_take(jsonb)']) f;

select pg_temp.patch('private.erase_person(uuid)', $was$  perform private.leave_all_rooms(who);$was$,
  $new$  perform private.leave_all_rooms(who);
  perform private.leave_capsules(who);
  update public.moments m set hidden_from = array_remove(m.hidden_from, who) where who = any (m.hidden_from);$new$);

select pg_temp.patch('private.me_view(uuid)', $was$'findableByHandle', p.findable)$was$, $new$'findableByHandle', p.findable, 'friendsSeePlaces', p.friends_see_places)$new$);
select pg_temp.patch('public.api_profile_update(jsonb)', $was$  found_by boolean := private.a_bool(secret, 'findableByHandle', false, 'privacy.findableByHandle');$was$,
  $new$  found_by boolean := private.a_bool(secret, 'findableByHandle', false, 'privacy.findableByHandle');
  counted boolean := private.a_bool(secret, 'friendsSeePlaces', false, 'privacy.friendsSeePlaces');$new$);
select pg_temp.patch('public.api_profile_update(jsonb)', $was$findable = coalesce(found_by, x.findable),$was$,
  $new$findable = coalesce(found_by, x.findable), friends_see_places = coalesce(counted, x.friends_see_places),$new$);
select pg_temp.patch('public.api_friends_ranking(jsonb)', $was$'places', case when here is null$was$, $new$'places', case when x.id <> me and not x.sees then null when here is null$new$);
select pg_temp.patch('public.api_friends_ranking(jsonb)', $was$select o.id, o.name, $was$, $new$select o.id, o.name, o.friends_see_places as sees, $new$);

-- Do otwarcia nawet autor nie dostaje z powrotem tego, co schował: tu stoi tylko, że to tam jest.
select pg_temp.patch('public.api_account_export(jsonb)', $was$    'photos', (select coalesce($was$, $new$    'stories', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(m.at), 'until', private.iso(m.until), 'venue', v.name, 'text', m.text, 'colour', m.theme, 'photo', m.photo -> 'ref',
        'hiddenFrom', (select coalesce(jsonb_agg(private.stranger_name(h)), '[]') from unnest(m.hidden_from) h)) order by m.at), '[]')
      from public.moments m left join public.venues v on v.id = m.venue_id where m.user_id = me and m.removed_at is null),
    'storyReactions', (select coalesce(jsonb_agg(jsonb_build_object('seenAt', private.iso(s.at), 'reaction', s.reaction) order by s.at), '[]') from public.moment_seen s where s.user_id = me),
    'storiesHiddenFrom', (select coalesce(jsonb_agg(private.stranger_name(h.hidden_id)), '[]') from public.moment_hidden h where h.user_id = me),
    'capsules', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'joinedAt', private.iso(m.joined_at), 'venue', v.name, 'opensOn', to_char(c.opens_on, 'YYYY-MM-DD'), 'opensOnReturn', c.on_return,
        'sealedAt', private.iso(private.capsule_shut(c)), 'openedAt', private.iso(c.opened_at),
        'mine', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(t.at), 'type', t.type,
            'content', case when c.opened_at is not null then jsonb_strip_nulls(jsonb_build_object('text', t.text, 'file', t.file)) end) order by t.at), '[]')
          from public.capsule_things t where t.capsule_id = c.id and t.user_id = me)) order by m.joined_at, c.id), '[]')
      from public.capsule_people m join public.capsules c on c.id = m.capsule_id left join public.venues v on v.id = c.venue_id where m.user_id = me),
    'groupRequests', (select coalesce(jsonb_agg(jsonb_build_object('group', r.name, 'text', a.text, 'at', private.iso(a.at)) order by a.at), '[]')
      from public.group_asks a join public.rooms r on r.id = a.group_id where a.user_id = me and a.state in ('waiting', 'refused')),
    'photos', (select coalesce($new$);

/* ─── zgłoszenia ─── */

select pg_temp.patch('public.api_reports_create(jsonb)', $was$'room_photo', 'person'])$was$, $new$'room_photo', 'person', 'moment', 'capsule_thing', 'group'])$new$);
select pg_temp.patch('private.can_report(text, text, uuid)', $was$    when 'room_photo' then select f.room_id$was$, $new$    when 'moment' then
      yes := exists (select 1 from public.moments m where m.id = u and m.user_id <> me and private.sees_moment(m, me));
      return;
    when 'capsule_thing' then
      yes := exists (select 1 from public.capsule_things t where t.id = u and t.user_id <> me and private.sees_thing(t, me));
      return;
    when 'group' then
      yes := me is not null and (private.group_for(u, me)).id is not null and private.group_lead(u) is distinct from me;
      return;
    when 'room_photo' then select f.room_id$new$);

select pg_temp.patch('private.adm_reported(text, text)', $was$    when 'person' then$was$, $new$    when 'moment' then
      select x.text, x.photo, x.venue_id, x.user_id into said, photo, venue, person from public.moments x where x.id = u and x.removed_at is null;
    when 'capsule_thing' then
      -- tylko to, co ktoś mógł zobaczyć i zgłosić: w zamkniętą nie zagląda nikt, także admin
      select x.text, case when x.type = 'photo' then x.data end, x.user_id into said, photo, person
        from public.capsule_things x join public.capsules c on c.id = x.capsule_id and c.opened_at is not null where x.id = u and x.removed_at is null;
    when 'group' then
      select concat_ws(E'\n', r.name, x.about), private.group_lead(x.id) into said, person from public.open_groups x join public.rooms r on r.id = x.id where x.id = u and x.removed_at is null;
    when 'person' then$new$);
-- `target` to najbliższe słowo, jakie zna panel, `social` mówi, co to naprawdę jest.
select pg_temp.patch('private.adm_queue_view(public.queue_items)', $was$jsonb_build_object('target', c.target, 'targetId'$was$,
  $new$jsonb_build_object('target', case c.target when 'moment' then 'story' when 'capsule_thing' then 'room_message' when 'group' then 'room_message' else c.target end,
        'social', case when c.target in ('moment', 'capsule_thing', 'group') then c.target end, 'targetId'$new$);
select pg_temp.patch('private.adm_lock_matter(uuid)', $was$  select * into q from public.queue_items x where x.id = i for update;$was$, $new$  if c.target = 'group' then
    perform private.lock_room(private.to_id(c.target_id));
  end if;
  select * into q from public.queue_items x where x.id = i for update;$new$);
select pg_temp.patch('private.adm_decide(public.queue_items, boolean, text, text, timestamptz)', $was$when 'review' then 'reviews' else 'room_messages' end,$was$,
  $new$when 'review' then 'reviews' when 'moment' then 'moments' when 'capsule_thing' then 'capsule_things' when 'group' then 'open_groups' else 'room_messages' end,$new$);
select pg_temp.patch('private.adm_decide(public.queue_items, boolean, text, text, timestamptz)', $was$          for who in select w.person where w.person is not null union$was$,
  $new$          if c.target = 'group' then
            -- ekipa zostaje, z miejscowości znika ona i prośby do niej
            perform private.adm_drop(d, 'group_asks', x.id::text) from public.group_asks x where x.group_id = private.to_id(c.target_id);
          end if;
          for who in select w.person where w.person is not null union$new$);

/* ─── pliki ─── */

create or replace function private.bucket_of(purpose text) returns text
language sql immutable set search_path = '' as $$
  select case when purpose in ('room', 'document', 'menu_scan', 'talk', 'talk_picture', 'moment', 'capsule') then 'private'
              when purpose in ('avatar', 'venue', 'menu', 'offer', 'story', 'event', 'spot', 'cut', 'logo') then 'public' end;
$$;

do $$
begin
  execute 'create or replace view private.media_refs as ' || rtrim(btrim(pg_get_viewdef('private.media_refs'::regclass)), ';')
    || ' union all select x.photo ->> ''ref'' from public.moments x where x.photo is not null'
    || ' union all select x.file from public.capsule_things x where x.file is not null';
end $$;

select pg_temp.patch('private.may_upload(text, text)', $was$    when purpose = 'talk' then private.flag('room_photos') and exists (select 1 from public.room_members m where m.user_id = me)$was$,
  $new$    -- głosówka do kapsuły jedzie tą samą drogą co do rozmowy, a kapsułę można mieć bez żadnej rozmowy
    when purpose = 'talk' then private.flag('room_photos') and (exists (select 1 from public.room_members m where m.user_id = me)
      or exists (select 1 from public.capsule_people m join public.capsules c on c.id = m.capsule_id where m.user_id = me and private.capsule_shut(c) is null))
    when purpose = 'moment' then private.flag('stories')
    when purpose = 'capsule' then private.flag('room_photos')$new$);
select pg_temp.patch('private.may_upload(text, text)', $was$purpose not in ('avatar', 'document', 'room', 'talk_picture')$was$, $new$purpose not in ('avatar', 'document', 'room', 'talk_picture', 'moment', 'capsule')$new$);

/** Relację otwiera ten, kto ją teraz widzi. Admin tylko zgłoszoną. */
create function private.can_open_moment_file(name text, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moments m where m.photo ->> 'ref' = 'private/' || $1
    and (private.sees_moment(m, $2) or (private.is_admin($2) and exists (select 1 from public.report_cases c where c.target = 'moment' and c.target_id = m.id::text))));
$$;
/** Zdjęcie i głosówka z kapsuły: przed otwarciem nikt, także osoba, która je wysłała. */
create function private.can_open_capsule_file(name text, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.capsule_things t where t.file = 'private/' || $1
    and (private.sees_thing(t, $2) or (private.is_admin($2) and exists (select 1 from public.report_cases c where c.target = 'capsule_thing' and c.target_id = t.id::text))));
$$;
select pg_temp.patch('private.may_open_file(text, text)', $was$    when 'talk' then private.can_open_talk_file(name, me)$was$, $new$    when 'talk' then private.can_open_talk_file(name, me) or private.can_open_capsule_file(name, me)
    when 'moment' then private.can_open_moment_file(name, me)
    when 'capsule' then private.can_open_capsule_file(name, me)$new$);

/* ─── zegar ─── */

create function private.tick_social() returns void
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  tz text := private.cfg_text('city', 'timezone');
begin
  -- Najpierw cytaty w rozmowach, potem same relacje: kto odpowiada, bierze to w tej samej kolejności.
  perform private.tend_moment_cards();
  delete from public.moments m where m.id in (
    select z.id from public.moments z where (z.until <= now() or z.removed_at <= now()) and not private.under_report('moment', z.id::text) order by z.id limit 1000 for update skip locked);
  -- zdjęte przez admina: godzina na pomyłkę, potem znikają naprawdę
  delete from public.capsule_things t where t.removed_at < now() - interval '1 hour';

  for x in select c.id, c.closes_at from public.capsules c where c.sealed_at is null and c.closes_at <= now() order by c.id limit 500 for update skip locked loop
    if private.capsule_empty(x.id) then
      delete from public.capsules c where c.id = x.id;
    else
      update public.capsules c set sealed_at = x.closes_at where c.id = x.id;
    end if;
  end loop;
  -- Każdemu raz: rano w dniu otwarcia albo zaraz po powrocie na miejsce.
  for x in
    select c.id, c.name, m.user_id from public.capsules c join public.capsule_people m on m.capsule_id = c.id and m.told_at is null
     where c.sealed_at is not null and c.opened_at is null
       and (private.wall(c.opens_on, private.cfg_text('capsule', 'ringAt'), tz) <= now() or (c.on_return and private.capsule_returned(c, m.user_id)))
     order by c.id, m.user_id limit 500
  loop
    perform 1 from public.capsules c where c.id = x.id and c.opened_at is null for no key update skip locked;
    continue when not found;
    update public.capsule_people m set told_at = now() where m.capsule_id = x.id and m.user_id = x.user_id and m.told_at is null;
    if found and (private.capsule_of(x.id, x.user_id)).id is not null then
      perform private.notify(x.user_id, 'capsule_ready', jsonb_build_object('capsule', x.name), jsonb_build_object('to', 'friends', 'capsuleId', x.id));
    end if;
  end loop;

  delete from public.group_asks a where not private.group_ask_fresh(a.at);
end $$;
select pg_temp.patch('private.tick()', $was$'talks', 'plans'$was$, $new$'talks', 'social', 'plans'$new$);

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
