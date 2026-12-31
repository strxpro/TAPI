-- Rozmowy: metody `talks.*`. Tabele i wyzwalacze są w 0019, zasady w docs/KONTRAKT.md, „Rozmowa”.
--
-- `hidden` w parametrach to osoby, które blokuję. Czytamy je raz na pytanie, a nie przy każdej wiadomości.

/* ─────────────────────────────────────────────────────────── kto i dokąd ── */

create function private.talk_hidden(me uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(select b.blocked_id from public.friend_blocks b where b.user_id = $1);
$$;

create function private.talk_member(talk uuid, who uuid) returns public.room_members
language sql stable security definer set search_path = '' as $$
  select m from public.room_members m where m.room_id = $1 and m.user_id = $2;
$$;

/** Rozmowa, w której jestem. Dla wszystkich innych jej nie ma, a we dwoje także po blokadzie, z której strony by nie była. */
create function private.my_talk(me uuid, p jsonb, keep boolean default false) returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  talk uuid := private.a_id(p, 'talkId');
  r public.rooms;
begin
  perform private.ok();
  if keep then
    perform private.lock_room(talk);
  end if;
  select x.* into r from public.rooms x join public.room_members m on m.room_id = x.id and m.user_id = me where x.id = talk;
  if r.id is null or (r.kind = 'pair' and private.is_blocked(r.pair_a, r.pair_b)) then
    perform private.not_found();
  end if;
  return r;
end $$;

/** Zanim ktokolwiek zmieni coś, co widzą inni. */
create function private.talk_write(r public.rooms) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if r.kind = 'pair' then
    perform private.need_flag('friends');
    if not private.are_friends(r.pair_a, r.pair_b) then perform private.not_allowed('state'); end if;
  else
    perform private.need_flag('rooms');
  end if;
end $$;

/* ──────────────────────────────────────────────────────── słowa w wiadomości ── */

/** Rodzaj, który widzi telefon. Plan, który autor skasował, i lokal, którego już nie ma, nie mają czego pokazać. */
create function private.talk_type(m public.room_messages) returns text
language sql immutable set search_path = '' as $$
  select case when m.removed_at is not null or (m.type = 'venue' and m.venue_id is null) or (m.type = 'plan' and m.plan_id is null)
    or (m.type = 'sticker' and m.venue_id is null and not coalesce(m.data ? 'key', false)) then 'removed' else m.type end;
$$;

create function private.talk_cut(t text) returns text
language sql immutable set search_path = '' as $$
  select case when x = '' then null when char_length(x) > 120 then rtrim(left(x, 119)) || '…' else x end
    from (select btrim(regexp_replace(t, '\s+', ' ', 'g')) as x) c;
$$;

/** Cudze słowa bez żadnego naszego. Ta sama zasada co `wordsOf` w src/view/api/talk.ts. */
create function private.talk_words(m public.room_messages) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.talk_cut(case private.talk_type(m)
    when 'text' then m.text when 'photo' then m.text when 'poll' then m.text
    when 'venue' then (select v.name from public.venues v where v.id = m.venue_id)
    when 'here' then (select v.name from public.venues v where v.id = m.venue_id)
    when 'plan' then (select x.name from public.plans x where x.id = m.plan_id) end);
end $$;

/** Wiadomość jako jedna linia, w języku czytającego: powiadomienie, stare `rooms.messages`, zgłoszenie u admina. */
create function private.talk_line(m public.room_messages, lang text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  k text := private.talk_type(m);
  venue text;
  vars jsonb := '{}';
begin
  if k in ('removed', 'info') then
    return null;
  elsif k = 'text' or (k = 'photo' and m.text is not null) then
    return m.text;
  end if;
  if m.venue_id is not null then
    select v.name into venue from public.venues v where v.id = m.venue_id;
  end if;
  case k
    when 'voice' then vars := jsonb_build_object('length', ((m.data ->> 'seconds')::integer / 60) || ':' || lpad(((m.data ->> 'seconds')::integer % 60)::text, 2, '0'));
    when 'venue' then vars := jsonb_build_object('venue', venue);
    when 'plan' then vars := jsonb_build_object('plan', (select x.name from public.plans x where x.id = m.plan_id));
    when 'poll' then vars := jsonb_build_object('question', coalesce(to_jsonb(m.text), private.cfg('poll_questions', m.data ->> 'topic')));
    when 'eta' then
      if m.data ->> 'arrivedAt' is not null then
        k := 'arrived';
      else
        vars := jsonb_build_object('time', private.hhmm((m.data ->> 'arriveAt')::timestamptz, private.cfg_text('city', 'timezone')));
      end if;
    when 'here' then
      if venue is null then k := 'point'; else vars := jsonb_build_object('venue', venue); end if;
    when 'sticker' then vars := jsonb_build_object('sticker', coalesce(private.cfg('stickers', m.data ->> 'key'), to_jsonb(venue)));
    else null;
  end case;
  return private.fill(private.cfg_text('talk_lines', k, lang), vars, lang);
end $$;

/* ────────────────────────────────────────────────────────────── widoki ── */

create function private.talk_poll(m public.room_messages, me uuid, owner boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object('topic', m.data ->> 'topic', 'question', m.text, 'many', m.data -> 'many',
    'options', (select jsonb_agg(jsonb_build_object('id', o.v ->> 'id', 'venue', x.venue, 'at', o.v -> 'at',
        -- lokal zniknął z TAPI: zostaje jego nazwa, bo ludzie na nią głosowali
        'text', case when x.venue is null then coalesce(o.v ->> 'text', o.v ->> 'name') end,
        'votes', coalesce((select jsonb_agg(jsonb_build_object('personId', v.user_id, 'name', private.stranger_name(v.user_id)) order by v.at, v.user_id)
          from public.talk_votes v where v.message_id = m.id and v.option_id = o.v ->> 'id'), '[]'),
        'mine', exists (select 1 from public.talk_votes v where v.message_id = m.id and v.option_id = o.v ->> 'id' and v.user_id = me)) order by o.i)
      from jsonb_array_elements(m.data -> 'options') with ordinality o(v, i)
      cross join lateral (select case when o.v ? 'venueId' then private.venue_ref(o.v ->> 'venueId') end as venue) x),
    'voters', (select count(distinct v.user_id) from public.talk_votes v where v.message_id = m.id),
    'closedAt', m.data -> 'closedAt', 'canClose', m.data ->> 'closedAt' is null and (m.user_id = me or owner));
end $$;

create function private.talk_content(m public.room_messages, me uuid, owner boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  k text := private.talk_type(m);
  venue jsonb := case when m.venue_id is not null and k <> 'removed' then private.venue_ref(m.venue_id) end;
begin
  return jsonb_build_object('type', k) || case k
    when 'removed' then jsonb_build_object('by', case when m.removed_at is not null then coalesce(m.removed_by, 'tapi') when m.type = 'plan' then 'author' else 'tapi' end)
    when 'text' then jsonb_build_object('text', m.text)
    when 'photo' then jsonb_build_object('photo', m.data, 'text', m.text)
    when 'voice' then jsonb_build_object('voice', jsonb_build_object('ref', m.file, 'seconds', m.data -> 'seconds', 'wave', m.data -> 'wave'))
    when 'venue' then jsonb_build_object('venue', venue)
    when 'plan' then jsonb_build_object('plan', private.plan_card(m.plan_id))
    when 'poll' then jsonb_build_object('poll', private.talk_poll(m, me, owner))
    when 'eta' then jsonb_build_object('eta', jsonb_build_object('arriveAt', m.data -> 'arriveAt', 'moved', m.data -> 'moved', 'arrivedAt', m.data -> 'arrivedAt', 'venue', venue))
    -- zegar kasuje punkt najdalej minutę później, więc po czasie nie pokazujemy go od razu
    when 'here' then jsonb_build_object('here', jsonb_build_object('venue', venue, 'until', m.data -> 'until',
      'point', case when (m.data ->> 'until')::timestamptz > now() then m.data -> 'point' end))
    when 'sticker' then jsonb_build_object('sticker', jsonb_build_object('key', m.data -> 'key', 'venue', venue))
    when 'draw' then jsonb_build_object('draw', jsonb_build_object('what', m.data -> 'what', 'winner', m.data -> 'winner', 'pool', (
      select jsonb_agg(jsonb_build_object('id', o.v -> 'id', 'name', coalesce(x.one ->> 'name', o.v ->> 'name', '—'),
          'venue', case when m.data ->> 'what' = 'venues' then x.one end, 'person', case when m.data ->> 'what' = 'people' then x.one end) order by o.i)
        from jsonb_array_elements(m.data -> 'pool') with ordinality o(v, i)
        cross join lateral (select case m.data ->> 'what' when 'venues' then private.venue_ref(o.v ->> 'id') else private.person((o.v ->> 'id')::uuid) end as one) x)))
    when 'info' then jsonb_build_object('info', m.info, 'person', case when m.person_id is not null then private.person(m.person_id) end, 'venue', venue, 'text', m.text) end;
end $$;

/** Wiadomość dla jednej osoby. `mine` = jej miejsce w rozmowie. */
create function private.talk_message(m public.room_messages, me uuid, mine public.room_members, hidden uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  gone boolean := private.talk_type(m) = 'removed';
  q public.room_messages;
  seen boolean;
  k text;
  reply jsonb;
begin
  if not gone and m.reply_id is not null then
    select * into q from public.room_messages x where x.id = m.reply_id;
    if q.id is not null then
      k := private.talk_type(q);
      -- nie to, co powstało przed moim wejściem, i nie słowa osoby, którą blokuję
      seen := q.no > mine.from_no and q.user_id <> all (hidden);
      reply := jsonb_build_object('id', q.id, 'author', private.person(q.user_id), 'type', k,
        'text', case when seen then private.talk_words(q) end, 'photo', case when seen and k = 'photo' then q.data end);
    end if;
  end if;
  return jsonb_build_object('id', m.id, 'no', m.no, 'at', private.iso(m.at), 'author', private.person(m.user_id), 'me', m.user_id = me,
    'key', case when m.user_id = me then m.key end, 'content', private.talk_content(m, me, mine.owner), 'reply', reply,
    'effect', case when not gone then m.effect end, 'editedAt', case when not gone then private.iso(m.edited_at) end,
    'reactions', case when gone then '[]' else coalesce((
      select jsonb_agg(jsonb_build_object('personId', x.user_id, 'name', private.stranger_name(x.user_id), 'me', x.user_id = me, 'key', x.key) order by x.at, x.user_id)
        from public.talk_reactions x where x.message_id = m.id and x.user_id <> all (hidden)), '[]') end,
    -- konto, którego już nie ma, nikogo nie woła
    'mentions', case when gone or m.mentions is null then '[]' else coalesce((
      select jsonb_agg(o.v order by o.i) from jsonb_array_elements(m.mentions) with ordinality o(v, i)
       where exists (select 1 from public.profiles x where x.id = (o.v ->> 'personId')::uuid)), '[]') end);
end $$;

/** Ta sama wiadomość po numerze, świeżo z bazy: tak kończy się każda metoda, która ją zmienia. */
create function private.talk_said(msg uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.room_messages;
begin
  select * into m from public.room_messages x where x.id = msg;
  if m.id is null then
    perform private.not_found();
  end if;
  return private.talk_message(m, me, private.talk_member(m.room_id, me), private.talk_hidden(me));
end $$;

create function private.talk_silent(m public.room_members) returns boolean
language sql stable set search_path = '' as $$ select m.muted and (m.muted_until is null or m.muted_until > now()); $$;

create function private.talk_leading(room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select private.venue_ref(t.venue_id) from private.room_tally(room) t where t.pos = 1 and cardinality(t.voters) > 0);
end $$;

create function private.talk_card(r public.rooms, me uuid, mine public.room_members, hidden uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  other uuid := case when r.kind = 'pair' then case me when r.pair_a then r.pair_b else r.pair_a end end;
  -- wszystko, czego nie widziałem albo co wyczyściłem, jest za tym numerem
  since bigint := greatest(mine.read_no, mine.from_no);
  l public.room_messages;
begin
  select * into l from public.room_messages x
   where x.room_id = r.id and x.no > mine.from_no and x.user_id <> all (hidden) order by x.no desc limit 1;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'name', case when other is null then r.name else (select p.name from public.profiles p where p.id = other) end,
    'picture', r.picture, 'sign', case when r.kind = 'crew' and r.picture is null then r.sign end, 'theme', r.theme,
    'faces', coalesce((select jsonb_agg(private.person(x.user_id) order by x.wrote_no desc, x.joined_at, x.user_id) from (
        select m.user_id, m.wrote_no, m.joined_at from public.room_members m where m.room_id = r.id and m.user_id <> me and m.user_id <> all (hidden)
         order by m.wrote_no desc, m.joined_at, m.user_id limit 4) x), '[]'),
    'members', (select count(*) from public.room_members m where m.room_id = r.id),
    'evening', case when r.kind = 'evening' then jsonb_build_object('startsAt', private.iso(r.starts_at), 'revealAt', private.iso(r.reveal_at), 'leading', private.talk_leading(r.id)) end,
    'last', case when l.id is not null then jsonb_build_object('at', private.iso(l.at), 'author', private.person(l.user_id), 'me', l.user_id = me,
        'type', private.talk_type(l), 'info', case when l.type = 'info' then l.info end, 'text', private.talk_words(l)) end,
    'at', private.iso(coalesce(l.at, r.created_at)),
    -- dalej niż do tysiąca nikt nie liczy
    'unread', (select count(*) from (select 1 from public.room_messages x where x.room_id = r.id and x.no > since and x.user_id <> me
        and x.type <> 'info' and x.removed_at is null and x.user_id <> all (hidden) limit 1000) u),
    'called', exists (select 1 from public.room_messages x where x.room_id = r.id and x.no > since and x.calls is not null and me = any (x.calls)
        and x.removed_at is null and x.user_id <> me and x.user_id <> all (hidden)),
    'muted', case when private.talk_silent(mine) then jsonb_build_object('until', private.iso(mine.muted_until)) end,
    'pinned', mine.pinned);
end $$;

create function private.talk_view(talk uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.rooms;
  mine public.room_members := private.talk_member(talk, me);
  hidden uuid[] := private.talk_hidden(me);
  is_open boolean;
  pin public.room_messages;
begin
  select * into r from public.rooms x where x.id = talk;
  if r.id is null or mine.user_id is null then
    perform private.not_found();
  end if;
  is_open := r.kind <> 'pair' or private.are_friends(r.pair_a, r.pair_b);
  select * into pin from public.room_messages x where x.id = r.pin_id and x.no > mine.from_no and x.user_id <> all (hidden);
  if pin.id is not null and private.talk_type(pin) = 'removed' then
    pin := null;
  end if;
  return private.talk_card(r, me, mine, hidden) || jsonb_build_object(
    'people', (select jsonb_agg(private.person(m.user_id) || jsonb_build_object('owner', m.owner, 'me', m.user_id = me) order by m.joined_at, m.user_id)
        from public.room_members m where m.room_id = r.id),
    'code', case when r.kind = 'crew' or r.reveal_at > now() then r.code end,
    'can', jsonb_build_object('write', is_open, 'add', r.kind = 'crew' or coalesce(r.reveal_at > now(), false),
        'edit', r.kind = 'crew' or (r.kind = 'evening' and mine.owner), 'removePeople', r.kind <> 'pair' and mine.owner),
    'closed', case when not is_open then 'not_friends' end,
    'pin', case when pin.id is not null then private.talk_message(pin, me, mine, hidden) end,
    'receipts', mine.receipts, 'mentionsRing', mine.mentions_ring);
end $$;

/* ─────────────────────────────────────────────────────────────── zapis ── */

/**
 * Jedyne miejsce, w którym powstaje wiadomość. Własne słowa są przeczytane, ale tylko gdy ktoś był na bieżąco.
 * `d` to wiersz z wypełnionymi polami treści; numer, chwilę i identyfikator daje baza.
 */
create function private.talk_put(d public.room_messages) returns public.room_messages
language plpgsql security definer set search_path = '' as $$
declare
  before bigint;
  m public.room_messages;
begin
  perform private.lock_room(d.room_id);
  select coalesce(max(x.no), 0) into before from public.room_messages x where x.room_id = d.room_id;
  insert into public.room_messages (room_id, user_id, type, text, info, venue_id, plan_id, key, data, file, person_id, reply_id, effect, mentions, calls)
  values (d.room_id, d.user_id, d.type, d.text, d.info, d.venue_id, d.plan_id, d.key, d.data, d.file, d.person_id, d.reply_id, d.effect, d.mentions, d.calls)
  returning * into m;
  update public.room_members x
     set read_no = case when x.read_no >= before then m.no else x.read_no end, wrote_no = case when m.type = 'info' then x.wrote_no else m.no end,
         doing = null, doing_at = null
   where x.room_id = d.room_id and x.user_id = d.user_id;
  return m;
end $$;

/**
 * Linia „ktoś coś zrobił”. Pięć razy ten sam kolor pod rząd to jedna linia, nie pięć. Kto przypina, przemalowuje albo głosuje
 * w kółko, robi to dalej, ale linii ma na minutę najwyżej tyle co wiadomości: ta sama mówi wtedy to, co jest teraz.
 */
create function private.talk_info(room uuid, who uuid, what text, words text default null, person uuid default null, venue text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.room_messages;
  d public.room_messages;
  mine uuid[];
begin
  perform private.lock_room(room);
  if what in ('renamed', 'picture', 'theme') then
    select * into l from public.room_messages x where x.room_id = room order by x.no desc limit 1;
    if l.type = 'info' and l.info = what and l.user_id = who then
      -- nie now(): to początek zapisu, a ktoś mógł w tym czasie coś dopisać
      update public.room_messages x set text = words, at = clock_timestamp() where x.id = l.id;
      return;
    end if;
  end if;
  if what in ('renamed', 'picture', 'theme', 'pinned', 'voted') then
    mine := array(select x.id from public.room_messages x
      where x.user_id = who and x.room_id = room and x.type = 'info' and x.at > now() - interval '1 minute' order by (x.info = what) desc, x.no desc);
    if cardinality(mine) >= private.cfg_int('talk', 'messagesPerMinute') then
      update public.room_messages x set text = words, venue_id = venue where x.id = mine[1] and x.info = what;
      return;
    end if;
  end if;
  d.room_id := room; d.user_id := who; d.type := 'info'; d.info := what; d.text := words; d.person_id := person; d.venue_id := venue;
  perform private.talk_put(d);
end $$;

/** Treść znika na dobre: z wiersza, z reakcji i głosów, a plik zabierze clean-files. Ślad zostaje. */
create function private.talk_wipe(msg uuid, who text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.talk_reactions x where x.message_id = msg;
  delete from public.talk_votes x where x.message_id = msg;
  update public.room_messages m
     set removed_at = coalesce(m.removed_at, now()), removed_by = who, text = null, venue_id = null, plan_id = null, data = null, file = null,
         person_id = null, reply_id = null, effect = null, mentions = null, calls = null, edited_at = null
   where m.id = msg;
  update public.rooms r set pin_id = null where r.pin_id = msg;
end $$;

/** Własna wiadomość, także po wyjściu z rozmowy. Cudza i nieznana: nic się nie dzieje i nikt się o tym nie dowiaduje. */
create function private.talk_unsay(room uuid, msg uuid, me uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_room(room);
  if exists (select 1 from public.room_messages m where m.id = msg and m.room_id = room and m.user_id = me and m.type <> 'info' and m.removed_at is null) then
    perform private.talk_wipe(msg, 'author');
  end if;
end $$;

/** Wiadomość, na której wolno coś zrobić: widzę ją, nie jest usunięta i nie jest linią `info`. */
create function private.talk_target(r public.rooms, me uuid, msg uuid) returns public.room_messages
language plpgsql stable security definer set search_path = '' as $$
declare m public.room_messages;
begin
  select x.* into m from public.room_messages x join public.room_members o on o.room_id = x.room_id and o.user_id = me
   where x.id = msg and x.room_id = r.id and x.no > o.from_no and x.type <> 'info';
  if m.id is null or private.talk_type(m) = 'removed' or private.blocks(me, m.user_id) then
    perform private.not_found();
  end if;
  return m;
end $$;

/* ────────────────────────────────────────────────────────── powiadomienia ── */

/** Czy ta osoba ma teraz ciszę nocną, w czasie miasta. Od i do równe = cała doba. */
create function private.talk_is_night(night jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select (n.v ->> 'on')::boolean and case when n.v ->> 'from' < n.v ->> 'to' then t.t >= n.v ->> 'from' and t.t < n.v ->> 'to'
      else t.t >= n.v ->> 'from' or t.t < n.v ->> 'to' end
    from (select coalesce(night, private.cfg('talk', 'night')) as v) n, (select private.hhmm(now(), private.cfg_text('city', 'timezone')) as t) t;
$$;

/** Dzwonek w rozmowie nie może czekać na zegar, który budzi `push` co minutę. Bez zegara (supabase/cron.sql) nic nie robi. */
create function private.talk_wake() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('private.wake_edge(text)') is not null then
    execute 'select private.wake_edge($1)' using 'push';
  end if;
exception when others then
  -- powiadomienie i tak wyjdzie z zegarem, a wiadomość ma się zapisać
  raise warning 'push nie obudzony: %', sqlerrm;
end $$;

/**
 * Jedna rozmowa = jeden wpis w skrzynce i jedno powiadomienie, które się podmienia. Dzwoni raz, aż ktoś zajrzy;
 * następne i nocne przychodzą po cichu, a nocne nie zużywa dzwonka. Woła się pod blokadą rozmowy.
 */
create function private.talk_ring(r public.rooms, m public.room_messages) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  x record;
  t jsonb;
  k text;
  vars jsonb;
  called boolean;
  rings boolean;
  night boolean;
  rang boolean;
  n uuid;
  loud boolean := false;
begin
  for x in
    select y as mine, p.id as who, p.locale, p.notify_social, p.talk_night from public.room_members y join public.profiles p on p.id = y.user_id
     where y.room_id = r.id and y.user_id <> m.user_id
       -- „Jestem” dotyczy wiadomości sprzed kwadransa: kto wszedł po niej, ten jej nie widzi
       and y.from_no < m.no
       -- kto ma ją na ekranie, ten widzi
       and (y.seen_at is null or y.seen_at <= now() - make_interval(secs => private.cfg_int('talk', 'presentSeconds')))
       and not exists (select 1 from public.friend_blocks b where b.user_id = y.user_id and b.blocked_id = m.user_id)
     order by y.user_id
  loop
    called := coalesce(x.who = any (m.calls), false);
    continue when private.talk_silent(x.mine) and not (called and (x.mine).mentions_ring);
    k := case when r.kind = 'pair' then 'pair_message' when called then 'talk_mention' when r.kind = 'crew' then 'crew_message' else 'room_message' end;
    t := private.cfg('notifications', k);
    vars := jsonb_build_object('room', r.name, 'name', private.stranger_name(m.user_id), 'text', private.talk_line(m, x.locale));
    rings := (t ->> 'push')::boolean and x.notify_social;
    night := private.talk_is_night(x.talk_night);
    select z.rang into rang from public.notifications z
     where z.user_id = x.who and z.room_id = r.id and z.kind in ('room_message', 'pair_message', 'crew_message', 'talk_mention') and z.read_at is null;
    rang := coalesce(rang, false);
    insert into public.notifications as z (user_id, kind, title, body, link, room_id, message_id, rang)
    values (x.who, k, private.fill(t -> 'title' ->> x.locale, vars, x.locale), private.fill(t -> 'body' ->> x.locale, vars, x.locale),
      case k when 'room_message' then jsonb_build_object('to', 'room', 'roomId', r.id) else jsonb_build_object('to', 'talk', 'talkId', r.id) end,
      r.id, m.id, rang or (rings and not night))
    on conflict (user_id, room_id) where kind in ('room_message', 'pair_message', 'crew_message', 'talk_mention') do update
       set kind = excluded.kind, title = excluded.title, body = excluded.body, link = excluded.link, message_id = excluded.message_id,
           at = now(), visible_at = excluded.visible_at, read_at = null, rang = excluded.rang
    returning z.id into n;
    continue when not rings;
    -- to, co jeszcze nie wyszło, zabierze już nową treść: drugi wiersz byłby tym samym powiadomieniem drugi raz
    update public.push_outbox o set silent = o.silent and (rang or night) where o.notification_id = n and o.state = 'waiting';
    insert into public.push_outbox (notification_id, token, silent)
    select n, k2.token, rang or night from public.push_tokens k2
     where k2.user_id = x.who and not exists (select 1 from public.push_outbox o where o.notification_id = n and o.token = k2.token and o.state = 'waiting');
    loud := loud or (found and not rang and not night);
  end loop;
  if loud then
    perform private.talk_wake();
  end if;
end $$;

/** Po edycji wpis w skrzynce mówi to samo co wiadomość, także przeczytany: autor po coś te słowa zmienił. Bez nowego powiadomienia. */
create function private.talk_reword(m public.room_messages) returns void
language sql volatile security definer set search_path = '' as $$
  update public.notifications n
     set body = private.fill(private.cfg_text('notifications', n.kind, 'body', p.locale), jsonb_build_object('name', private.stranger_name(m.user_id), 'text', private.talk_line(m, p.locale)), p.locale)
    from public.profiles p where p.id = n.user_id and n.message_id = m.id;
$$;

/** Zajrzałem. Wpis o wiadomości, której jeszcze nie widziałem, zostaje. */
create function private.talk_seen(talk uuid, me uuid, upto bigint) returns void
language sql volatile security definer set search_path = '' as $$
  update public.notifications n set read_at = now()
   where n.user_id = me and n.room_id = talk and n.read_at is null and n.kind in ('room_message', 'pair_message', 'crew_message', 'talk_mention', 'talk_added')
     and not exists (select 1 from public.room_messages m where m.id = n.message_id and m.no > upto);
$$;

/* ─────────────────────────────────────────────────────── wejście i wyjście ── */

/** Nowa osoba w środku. W ekipie widzi od tej chwili, w wieczorze wszystko. Woła się pod blokadą osoby i rozmowy. */
create function private.talk_enter(r public.rooms, who uuid, nth integer default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare top bigint;
begin
  select coalesce(max(x.no), 0) into top from public.room_messages x where x.room_id = r.id;
  insert into public.room_members (room_id, user_id, joined_at, read_no, from_no, epoch)
  values (r.id, who, now() + nth * interval '1 microsecond', top, case r.kind when 'crew' then top else 0 end,
    coalesce((select x.epoch + 1 from public.talk_left x where x.room_id = r.id and x.user_id = who), 0));
  delete from public.talk_left x where x.room_id = r.id and x.user_id = who;
end $$;

/** Ile grup danego rodzaju wolno mieć naraz i czy ta osoba ma już tyle. */
create function private.talk_is_full(who uuid, kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.room_members m join public.rooms r on r.id = m.room_id
           where m.user_id = who and r.kind = $2 and ($2 = 'crew' or r.reveal_at > now()))
    >= case $2 when 'crew' then private.cfg_int('talk', 'crewsPerPerson') else private.cfg_int('room', 'perPerson') end;
$$;

/* ─────────────────────────────────────────────────────── sprawdzanie danych ── */

/** Lista bez powtórzeń, w kolejności podania. `strict`: powtórzenie to błąd. */
create function private.talk_list(p jsonb, k text, field text, low integer, high integer, strict boolean default false) returns text[]
language plpgsql set search_path = '' as $$
declare
  v jsonb := p -> k;
  found text[];
begin
  if v is null or jsonb_typeof(v) = 'null' then
    perform private.bad(field, 'required');
    return '{}';
  elsif jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string') then
    perform private.bad(field, 'format');
    return '{}';
  end if;
  select coalesce(array_agg(x order by first), '{}') into found
    from (select left(x, 80) as x, min(i) as first from jsonb_array_elements_text(v) with ordinality u(x, i) group by 1) s;
  if strict and cardinality(found) < jsonb_array_length(v) then
    perform private.bad(field, 'format');
  elsif cardinality(found) < low then
    perform private.bad(field, 'too_small');
  elsif cardinality(found) > high then
    perform private.bad(field, 'too_big');
  end if;
  return found;
end $$;

/** Czy w tekście stoi „@imię”: przed małpą i za imieniem nie ma litery ani cyfry. Ta sama zasada co `mentionsIn`. */
create function private.talk_calls(words text, called text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select exists (select 1 from generate_series(1, char_length(words)) i
    where substr(words, i, 1) = '@' and substr(words, i + 1, char_length(called)) = called
      and (i = 1 or substr(words, i - 1, 1) !~ '[[:alnum:]]') and substr(words, i + 1 + char_length(called), 1) !~ '[[:alnum:]]');
$$;

/** Wzmianki, które się zgadzają: osoba jest w środku, a jej imię stoi w tekście. Reszta odpada bez błędu. */
create function private.talk_mentions(room uuid, me uuid, words text, v jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x jsonb;
  who uuid;
  called text;
  most integer := private.cfg_int('talk', 'mentions');
  done jsonb := '[]';
begin
  if words is null or jsonb_typeof(v) is distinct from 'array' then
    return null;
  end if;
  for x in select e from jsonb_array_elements(v) with ordinality u(e, i) where i <= 50 and jsonb_typeof(e) = 'object' order by i loop
    who := private.to_id(x ->> 'personId');
    called := x ->> 'name';
    continue when who = me or coalesce(called, '') = '' or jsonb_array_length(done) >= most
      or exists (select 1 from jsonb_array_elements(done) y where y ->> 'personId' = who::text)
      or not exists (select 1 from public.room_members m join public.profiles p on p.id = m.user_id
                      where m.room_id = room and m.user_id = who and called in (p.name, private.stranger_name(who)))
      or not private.talk_calls(words, called);
    done := done || jsonb_build_object('personId', who, 'name', called);
  end loop;
  return nullif(done, '[]');
end $$;

/** Kogo ta wiadomość woła: wspomnianych i autora, któremu odpowiada. */
create function private.talk_called(room uuid, me uuid, mentions jsonb, reply uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select nullif(array(
    select (x ->> 'personId')::uuid from jsonb_array_elements(coalesce(mentions, '[]')) x
    union
    select q.user_id from public.room_messages q join public.room_members m on m.room_id = q.room_id and m.user_id = q.user_id
     where q.id = reply and q.room_id = room and q.user_id <> me), '{}');
$$;

/** Głosówka: plik wysłała ta osoba i nikt go jeszcze nie użył, długość i kształt fali w granicach. */
create function private.a_voice(p jsonb, k text, who uuid, field text, out ref text, out data jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := p -> k;
  bars integer := private.cfg_int('talk', 'waveBars');
  s numeric;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    perform private.bad(field, 'required');
    return;
  elsif jsonb_typeof(v) <> 'object' then
    perform private.bad(field, 'format');
    return;
  end if;
  if jsonb_typeof(v -> 'seconds') is distinct from 'number' or length(v ->> 'seconds') > 40 then
    perform private.bad(field, 'format');
  else
    s := round((v ->> 'seconds')::numeric);
    if s < 1 then perform private.bad(field, 'too_small');
    elsif s > private.cfg_int('talk', 'voiceSeconds') then perform private.bad(field, 'too_big'); end if;
  end if;
  if jsonb_typeof(v -> 'wave') is distinct from 'array' or jsonb_array_length(v -> 'wave') <> bars
     or exists (select 1 from jsonb_array_elements(v -> 'wave') x where jsonb_typeof(x) <> 'number' or length(x::text) > 40 or not (x::text)::numeric between 0 and 100) then
    perform private.bad(field, 'format');
  end if;
  if not coalesce(private.owns_voice(v ->> 'ref', who), false) then
    perform private.bad(field || '.ref', 'unknown');
  elsif (select (o.metadata ->> 'size')::numeric > private.cfg_int('talk', 'voiceBytes') from storage.objects o
          where o.bucket_id = 'private' and 'private/' || o.name = v ->> 'ref') then
    perform private.bad(field || '.ref', 'too_big');
  end if;
  perform private.ok();
  ref := v ->> 'ref';
  data := jsonb_build_object('seconds', s, 'wave', (select jsonb_agg(round((x::text)::numeric) order by i) from jsonb_array_elements(v -> 'wave') with ordinality u(x, i)));
end $$;

/** Moment dojazdu: do trzech godzin naprzód. Wstecz tyle samo, bo wiadomość mogła czekać na zasięg. */
create function private.a_arrival(p jsonb, k text, field text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  at timestamptz := private.a_at(p, k, true, field);
  most interval := make_interval(mins => private.cfg_int('talk', 'etaMaxMin'));
begin
  if at < now() - most then
    perform private.bad(field, 'in_past');
  -- zegar telefonu, który spieszy się o minutę, nie jest powodem do odmowy
  elsif at > now() + most + interval '1 minute' then
    perform private.bad(field, 'too_far_ahead');
  end if;
  return at;
end $$;

create function private.need_public(v text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.is_public(v), false) then perform private.not_found(); end if;
  return v;
end $$;

/** Miejsca, których naklejkę ma ta osoba: prawdziwe stuknięcie, lokal publiczny, bez alkoholu w nazwie. */
create function private.talk_stickers(me uuid) returns table (venue_id text, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.venue_id, max(t.at) from public.taps t join public.venues v on v.id = t.venue_id
   where t.user_id = me and not t.test and v.status = 'verified' and not v.hidden and v.removed_at is null
   group by t.venue_id, v.name having cardinality(private.find_alcohol(v.name)) = 0
   order by 2 desc, 1 limit private.cfg_int('talk', 'stickerVenues');
$$;

/** Równa szansa dla każdego: bajty z górnej, niepełnej części odrzucamy. */
create function private.draw_one(n integer) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare b integer;
begin
  loop
    b := get_byte(private.random_bytes(1), 0);
    exit when b < 256 - 256 % n;
  end loop;
  return b % n;
end $$;

/**
 * Kolejność blokad ta sama co wszędzie: plan, potem rozmowy po numerze. Wysłanie planu włącza jego link,
 * a to zmienia każdą rozmowę, w której już jest.
 */
create function private.talk_lock_plan(me uuid, plan uuid, talk uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.plans x where x.id = plan and x.user_id = me for no key update;
  if found then
    perform 1 from public.rooms r where r.id = talk or r.id in (select m.room_id from public.room_messages m where m.plan_id = plan) order by r.id for no key update;
  end if;
end $$;

/** TalkDraft → treść wiersza. Wszystko, co da się policzyć w bazie, liczy baza. */
create function private.talk_draft(r public.rooms, me uuid, c jsonb) returns public.room_messages
language plpgsql security definer set search_path = '' as $$
declare
  d public.room_messages;
  k text := c ->> 'type';
  o jsonb;
  ids text[];
  one text;
  lims jsonb := private.cfg('talk');
  seen jsonb := '[]';
  done jsonb := '[]';
begin
  if jsonb_typeof(c) is distinct from 'object' or k is null
     or k not in ('text', 'photo', 'voice', 'venue', 'plan', 'poll', 'eta', 'here', 'sticker', 'draw') then
    perform private.invalid('content', 'unknown');
  end if;
  d.type := k;
  case k
    when 'text' then
      d.text := private.a_text(c, 'text', private.cfg_int('text', 'message'), true, 0, 'content.text');

    when 'photo' then
      perform private.need_flag('room_photos');
      d.data := private.a_photo(c, 'photo', 'talk', me, true, 'content.photo');
      d.file := d.data ->> 'ref';
      d.text := private.a_text(c, 'text', private.cfg_int('text', 'caption'), false, 0, 'content.text');
      perform private.ok();
      perform private.rate_take('talk_photo', me::text, (lims ->> 'photosPerDay')::integer, interval '1 day', 'photos');

    when 'voice' then
      perform private.need_flag('room_photos');
      select x.ref, x.data into d.file, d.data from private.a_voice(c, 'voice', me, 'content.voice') x;
      perform private.rate_take('talk_voice', me::text, (lims ->> 'voicesPerDay')::integer, interval '1 day', 'messages');

    when 'venue' then
      d.venue_id := private.need_public(c ->> 'venueId');

    when 'plan' then
      -- wysłany plan musi się dać otworzyć, więc link włącza się sam
      update public.plans x set share_code = coalesce(x.share_code, private.token())
       where x.id = private.to_id(c ->> 'planId') and x.user_id = me returning x.id into d.plan_id;
      if not found then perform private.not_found(); end if;

    when 'poll' then
      one := private.a_enum(c, 'topic', array['where', 'when', 'own'], true, 'content.topic');
      d.text := case one when 'own' then private.a_line(c, 'question', private.cfg_int('text', 'pollQuestion'), true, 0, 'content.question') end;
      d.data := jsonb_build_object('topic', one, 'many', private.a_bool(c, 'many', true, 'content.many'), 'closedAt', null);
      if c -> 'options' is null or jsonb_typeof(c -> 'options') = 'null' then
        perform private.bad('content.options', 'required');
      elsif jsonb_typeof(c -> 'options') <> 'array' then
        perform private.bad('content.options', 'format');
      elsif jsonb_array_length(c -> 'options') < (lims #>> '{pollOptions,0}')::integer then
        perform private.bad('content.options', 'too_small');
      elsif jsonb_array_length(c -> 'options') > (lims #>> '{pollOptions,1}')::integer then
        perform private.bad('content.options', 'too_big');
      end if;
      perform private.ok();
      for o in select e from jsonb_array_elements(c -> 'options') with ordinality u(e, i) order by i loop
        if jsonb_typeof(o) = 'object' and o ->> 'venueId' is not null and one = 'where' then
          o := jsonb_build_object('venueId', private.need_public(o ->> 'venueId'), 'name', (select v.name from public.venues v where v.id = o ->> 'venueId'));
        elsif jsonb_typeof(o) = 'object' and o ->> 'at' is not null and one = 'when' then
          o := jsonb_build_object('at', private.iso(private.a_at(o, 'at', true, 'content.options')));
        elsif jsonb_typeof(o) = 'object' and o ->> 'text' is not null then
          o := jsonb_build_object('text', private.a_line(o, 'text', private.cfg_int('text', 'pollOption'), true, 0, 'content.options'));
        else
          perform private.bad('content.options', 'format');
        end if;
        perform private.ok();
        if seen @> jsonb_build_array(o) then
          perform private.invalid('content.options', 'format');
        end if;
        seen := seen || jsonb_build_array(o);
        done := done || jsonb_build_array(o || jsonb_build_object('id', (jsonb_array_length(done) + 1)::text));
      end loop;
      d.data := d.data || jsonb_build_object('options', done);

    when 'eta' then
      d.data := jsonb_build_object('arriveAt', private.iso(private.a_arrival(c, 'arriveAt', 'content.arriveAt')), 'moved', false, 'arrivedAt', null);
      perform private.ok();
      if c ->> 'venueId' is not null then d.venue_id := private.need_public(c ->> 'venueId'); end if;

    when 'here' then
      d.data := jsonb_build_object('until', private.iso(now() + make_interval(hours => (lims ->> 'hereKeepHours')::integer)));
      if c ->> 'venueId' is not null then
        d.venue_id := private.need_public(c ->> 'venueId');
        -- „Jestem tu” o lokalu znaczy, że naprawdę: stuknięcie w stojak przed chwilą
        if not exists (select 1 from public.taps t where t.user_id = me and t.venue_id = d.venue_id and not t.test
             and t.at > now() - make_interval(mins => (lims ->> 'hereAfterTapMin')::integer)) then
          perform private.not_allowed('needs_tap');
        end if;
      else
        d.data := d.data || jsonb_build_object('point', private.a_place(jsonb_build_object('content.point', c -> 'point'), 'content.point', true));
      end if;

    when 'sticker' then
      if c ->> 'venueId' is not null then
        select s.venue_id into d.venue_id from private.talk_stickers(me) s where s.venue_id = c ->> 'venueId';
        if not found then perform private.not_found(); end if;
      else
        d.data := jsonb_build_object('key', private.a_enum(c, 'key', private.talk_keys('sticker'), true, 'content.key'));
      end if;

    when 'draw' then
      one := case when c ->> 'personIds' is not null and c ->> 'venueIds' is null then 'people' else 'venues' end;
      ids := private.talk_list(c, case one when 'people' then 'personIds' else 'venueIds' end, case one when 'people' then 'content.personIds' else 'content.venueIds' end,
        (lims #>> '{drawEntries,0}')::integer, (lims #>> '{drawEntries,1}')::integer, true);
      perform private.ok();
      if one = 'venues' then
        perform private.need_public(x) from unnest(ids) x;
        done := (select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name) order by u.i) from unnest(ids) with ordinality u(x, i) join public.venues v on v.id = u.x);
      else
        -- imienia nie zapisujemy: po usunięciu konta nie zostaje nawet tu
        select jsonb_agg(jsonb_build_object('id', m.user_id) order by u.i) into done
          from unnest(ids) with ordinality u(x, i) join public.room_members m on m.room_id = r.id and m.user_id = private.to_id(u.x);
        if coalesce(jsonb_array_length(done), 0) < cardinality(ids) then perform private.not_found(); end if;
        if (select count(distinct x) from jsonb_array_elements(done) x) < cardinality(ids) then perform private.invalid('content.personIds', 'format'); end if;
      end if;
      d.data := jsonb_build_object('what', one, 'pool', done, 'winner', done -> private.draw_one(cardinality(ids)) -> 'id');
  end case;
  perform private.ok();
  return d;
end $$;

/** Ile wiadomości na minutę wolno jednej osobie w jednej rozmowie. Linie „ktoś coś zrobił” się nie liczą. */
create function private.talk_pace(talk uuid, me uuid, most integer) returns void
language plpgsql security definer set search_path = '' as $$
declare oldest timestamptz;
begin
  select x.at into oldest from public.room_messages x
   where x.user_id = me and x.room_id = talk and x.type <> 'info' and x.at > now() - interval '1 minute' order by x.at desc offset most - 1 limit 1;
  if found then
    perform private.over_limit('messages', most, oldest + interval '1 minute');
  end if;
end $$;

/* ═══════════════════════════════════════════════════════════════ czytanie ═══ */

create function public.api_talks_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  hidden uuid[] := private.talk_hidden(me);
  -- we dwoje blokada z którejkolwiek strony zamyka rozmowę obu osobom
  shut uuid[] := hidden || array(select b.user_id from public.friend_blocks b where b.blocked_id = me);
  ids text[];
  n integer;
  g record;
begin
  with mine as (
    select r.id, r.created_at, m.pinned, greatest(m.read_no, m.from_no) as since, m.muted and (m.muted_until is null or m.muted_until > now()) as silent, l.at, r.kind, m.from_no
      from public.room_members m join public.rooms r on r.id = m.room_id
      left join lateral (select x.at from public.room_messages x where x.room_id = r.id and x.no > m.from_no and x.user_id <> all (hidden) order by x.no desc limit 1) l on true
     where m.user_id = me and (r.kind <> 'pair' or (r.pair_a <> all (shut) and r.pair_b <> all (shut)))
  ), shown as (
    select * from mine x where x.kind <> 'pair' or exists (select 1 from public.room_messages y where y.room_id = x.id and y.no > x.from_no and y.type <> 'info')
  )
  select array_agg(x.id::text order by x.pinned desc, coalesce(x.at, x.created_at) desc, x.id),
         count(*) filter (where exists (select 1 from public.room_messages y where y.room_id = x.id and y.no > x.since and y.user_id <> me and y.type <> 'info'
           and y.removed_at is null and y.user_id <> all (hidden) and (not x.silent or (y.calls is not null and me = any (y.calls)))))
    into ids, n from shown x;
  select * into g from private.page(coalesce(ids, '{}'), p);
  return jsonb_build_object('cursor', g.cursor, 'unread', n, 'items', coalesce((
    select jsonb_agg(private.talk_card(r, me, private.talk_member(r.id, me), hidden) order by u.i)
      from unnest(g.page) with ordinality u(id, i) join public.rooms r on r.id = u.id::uuid), '[]'));
end $$;
select private.expose('talks.list', 'user');

create function public.api_talks_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
begin
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.get', 'user');

/** Strona wiadomości od najnowszych, starszych niż `before`, i kursor do następnej. */
create function private.talk_page(talk uuid, me uuid, mine public.room_members, before bigint, n integer, out messages jsonb, out cursor text)
language plpgsql stable security definer set search_path = '' as $$
declare
  hidden uuid[] := private.talk_hidden(me);
  rows public.room_messages[];
begin
  select array_agg(x order by x.no desc) into rows from (
    select m.* from public.room_messages m
     where m.room_id = talk and m.no > mine.from_no and (before is null or m.no < before) and m.user_id <> all (hidden) order by m.no desc limit n + 1) x;
  if cardinality(rows) > n then
    cursor := private.cur(rows[n].at, rows[n].no::text);
  end if;
  messages := coalesce((select jsonb_agg(private.talk_message(x, me, mine, hidden) order by x.no desc) from unnest(rows[1:n]) x), '[]');
end $$;

create function public.api_talks_messages(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
  c record;
  g record;
begin
  select * into c from private.a_cur(p);
  if c.id !~ '^\d{1,18}$' then
    perform private.bad('cursor', 'format');
  end if;
  perform private.ok();
  select * into g from private.talk_page(r.id, me, private.talk_member(r.id, me), c.id::bigint, private.a_limit(p));
  return jsonb_build_object('cursor', g.cursor, 'items', g.messages);
end $$;
select private.expose('talks.messages', 'user');

/**
 * Pytanie, które otwarta rozmowa powtarza co dwie sekundy, więc bez zmian czyta kilka wierszy po kluczu.
 *
 * Kursor to `<numer zmiany>.<epoka>.<numer moich przełączników>`. Numer czytamy PRZED wiadomościami: to, co ktoś
 * dopisze pomiędzy, najwyżej przyjdzie dwa razy, a nigdy nie zginie.
 */
create function public.api_talks_sync(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
  what text := private.a_enum(p, 'doing', array['typing', 'recording'], false);
  c text[] := regexp_match(p ->> 'since', '^(\d{1,15})\.(\d{1,9})\.(\d{1,9})$');
  mine public.room_members;
  hidden uuid[] := private.talk_hidden(me);
  since bigint;
  upto bigint;
  top bigint;
  most integer := private.cfg_int('talk', 'syncMax');
  fresh boolean;
  ids uuid[];
  g record;
  older text;
  messages jsonb := '[]';
begin
  if p ->> 'readTo' is not null then
    if jsonb_typeof(p -> 'readTo') <> 'number' or p ->> 'readTo' !~ '^\d{1,18}$' then
      perform private.bad('readTo', 'format');
    else
      upto := (p ->> 'readTo')::bigint;
    end if;
  end if;
  perform private.ok();
  if what is not null and r.kind = 'pair' and not private.are_friends(r.pair_a, r.pair_b) then
    -- nie może nic napisać, więc niczego nie pisze
    what := null;
  end if;
  mine := private.talk_member(r.id, me);
  -- wyproszenie między tymi dwoma odczytami
  if mine.user_id is null then perform private.not_found(); end if;
  since := c[1]::bigint;
  -- numer z innej epoki, z przyszłości albo nieczytelny: telefon zaczyna od nowa
  fresh := c is null or c[2]::integer <> mine.epoch or since > r.change_no;

  if not fresh and since < r.change_no then
    ids := array(
      select x.id from (
        select m.id from public.room_messages m where m.room_id = r.id and m.change_no > since and m.no > mine.from_no and m.user_id <> all (hidden)
        union
        -- także te, które cytują zmienioną
        select q.id from public.room_messages m join public.room_messages q on q.reply_id = m.id
         where m.room_id = r.id and m.change_no > since and q.room_id = r.id and q.no > mine.from_no and q.user_id <> all (hidden)) x
       limit most + 1);
    fresh := cardinality(ids) > most;
  end if;
  if fresh then
    select * into g from private.talk_page(r.id, me, mine, null, private.cfg_int('talk', 'page'));
    messages := g.messages;
    older := g.cursor;
  elsif cardinality(ids) > 0 then
    messages := coalesce((select jsonb_agg(private.talk_message(m, me, mine, hidden) order by m.no desc) from public.room_messages m where m.id = any (ids)), '[]');
  end if;

  if upto > mine.read_no then
    select least(upto, max(x.no)) into top from public.room_messages x where x.room_id = r.id;
  end if;
  if coalesce(top, 0) > mine.read_no or what is distinct from mine.doing or (what is not null and mine.doing_at < now() - interval '1 second')
     or mine.seen_at is null or mine.seen_at < now() - interval '5 seconds' then
    update public.room_members m
       set read_no = greatest(m.read_no, coalesce(top, 0)), seen_at = now(), doing = what, doing_at = case when what is not null then now() end
     where m.room_id = r.id and m.user_id = me;
  end if;
  if upto is not null then
    -- także bez nowych numerów: „Jestem” woła wiadomością, którą ta osoba już przeczytała
    perform private.talk_seen(r.id, me, greatest(mine.read_no, coalesce(top, 0)));
  end if;

  return jsonb_build_object('cursor', concat_ws('.', r.change_no, mine.epoch, mine.prefs_no), 'fresh', fresh, 'messages', messages, 'older', older,
    'talk', case when fresh or r.talk_no > since or c[3]::integer <> mine.prefs_no then private.talk_view(r.id, me) end,
    'reads', case when not mine.receipts then '[]' else coalesce((
      select jsonb_agg(jsonb_build_object('personId', m.user_id, 'no', m.read_no) order by m.joined_at, m.user_id) from public.room_members m
       where m.room_id = r.id and m.user_id <> me and m.receipts and m.user_id <> all (hidden)), '[]') end,
    'readTo', mine.read_no,
    'doing', coalesce((
      select jsonb_agg(jsonb_build_object('personId', m.user_id, 'what', m.doing) order by m.joined_at, m.user_id) from public.room_members m
       where m.room_id = r.id and m.user_id <> me and m.doing is not null and m.doing_at > now() - make_interval(secs => private.cfg_int('talk', 'doingSeconds'))
         and m.user_id <> all (hidden)), '[]'));
end $$;
select private.expose('talks.sync', 'user');

create function public.api_talks_preview(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.viewer();
  r public.rooms;
  host uuid;
begin
  perform private.need_flag('rooms');
  select * into r from public.rooms x where x.code = private.clean_code(p ->> 'code') and x.kind = 'crew';
  select m.user_id into host from public.room_members m where m.room_id = r.id and m.owner limit 1;
  if host is null or (me is not null and private.is_blocked(me, host)) then
    perform private.not_found();
  end if;
  return jsonb_build_object('host', private.stranger_name(host), 'name', r.name, 'sign', case when r.picture is null then r.sign end, 'theme', r.theme,
    'members', (select count(*) from public.room_members m where m.room_id = r.id));
end $$;
select private.expose('talks.preview', 'public');

create function public.api_talks_stickers(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare me uuid := private.me();
begin
  return coalesce((select jsonb_agg(private.venue_ref(s.venue_id) order by s.last_at desc, s.venue_id) from private.talk_stickers(me) s), '[]');
end $$;
select private.expose('talks.stickers', 'user');

create function private.talk_night(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.cfg('talk', 'night') || coalesce(x.talk_night, '{}') from public.profiles x where x.id = who;
$$;
create function public.api_talks_night(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin return private.talk_night(private.me()); end $$;
select private.expose('talks.night', 'user');

create function public.api_talks_set_night(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  wish jsonb := jsonb_strip_nulls(jsonb_build_object('on', private.a_bool(p, 'on'), 'from', private.a_time(p, 'from', false), 'to', private.a_time(p, 'to', false)));
begin
  perform private.ok();
  perform private.throttle(me);
  update public.profiles x set talk_night = private.talk_night(me) || wish where x.id = me;
  return private.talk_night(me);
end $$;
select private.expose('talks.setNight', 'user');

/* ═════════════════════════════════════════════════════ zakładanie i ludzie ═══ */

create function public.api_talks_open_pair(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
  talk uuid;
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.need_flag('friends');
  -- obie osoby naciskają „Napisz” w tej samej chwili: druga czeka tu na pierwszą i dostaje jej rozmowę
  perform private.lock_pair(me, who);
  if who = me or not private.are_friends(me, who) then
    perform private.not_found();
  end if;
  insert into public.rooms (kind, name, pair_a, pair_b, theme) values ('pair', '', least(me, who), greatest(me, who), private.cfg_text('talk', 'firstTheme', 'pair'))
  on conflict (pair_a, pair_b) where kind = 'pair' do nothing;
  select r.id into talk from public.rooms r where r.kind = 'pair' and r.pair_a = least(me, who) and r.pair_b = greatest(me, who);
  insert into public.room_members (room_id, user_id) values (talk, least(me, who)), (talk, greatest(me, who)) on conflict do nothing;
  return private.talk_view(talk, me);
end $$;
select private.expose('talks.openPair', 'user');

create function public.api_talks_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'talks.create', p);
  title text;
  who uuid[];
  mark text;
  colour text;
  picture jsonb;
  most integer := private.cfg_int('talk', 'crewMembers');
  r public.rooms;
  x record;
begin
  if out is not null then
    return private.talk_view((out ->> 'id')::uuid, me);
  end if;
  perform private.need_flag('rooms');
  title := private.a_line(p, 'name', private.cfg_int('text', 'roomName'), true);
  who := array(select private.to_id(y) from unnest(private.talk_list(p, 'personIds', 'personIds', 0, 1000)) with ordinality u(y, i) group by private.to_id(y) order by min(i));
  who := array_remove(who, me);
  mark := private.a_enum(p, 'sign', private.talk_keys('sign'), false);
  colour := private.a_enum(p, 'theme', private.talk_keys('theme'), false);
  if jsonb_typeof(p -> 'picture') <> 'null' then
    perform private.need_flag('room_photos');
    picture := private.a_photo(p, 'picture', 'talk_picture', me);
  end if;
  perform private.ok();
  if cardinality(who) >= most then
    perform private.over_limit('members', most);
  end if;
  -- limit ekip liczy się u każdej z tych osób, więc każda czeka na swoją kolej; zawsze po numerze
  perform 1 from public.profiles z where z.id = any (who || me) order by z.id for no key update;
  if exists (select 1 from unnest(who) y where not private.are_friends(me, y)) then
    perform private.not_found();
  elsif private.talk_is_full(me, 'crew') then
    perform private.over_limit('talks', private.cfg_int('talk', 'crewsPerPerson'));
  end if;
  -- Załóż i wyjdź w kółko: tak samo jak przy wieczorach.
  perform private.rate_take('talk_new', me::text, 4 * private.cfg_int('talk', 'crewsPerPerson'), interval '1 day', 'talks');
  insert into public.rooms (kind, code, name, theme, sign, picture)
  values ('crew', private.room_code(), title, coalesce(colour, private.cfg_text('talk', 'firstTheme', 'crew')), mark, picture) returning * into r;
  insert into public.room_members (room_id, user_id, owner) values (r.id, me, true);
  perform private.talk_info(r.id, me, 'created');
  -- kto jest od początku, ten widzi od początku; komu ekip już wystarczy, tego pomijamy
  for x in select y.id, y.i from unnest(who) with ordinality y(id, i) where not private.talk_is_full(y.id, 'crew') order by y.i loop
    insert into public.room_members (room_id, user_id, joined_at) values (r.id, x.id, now() + x.i * interval '1 microsecond');
    perform private.notify(x.id, 'talk_added', jsonb_build_object('room', r.name, 'name', private.stranger_name(me)), jsonb_build_object('to', 'talk', 'talkId', r.id));
  end loop;
  perform private.once_done(me, 'talks.create', p, jsonb_build_object('id', r.id));
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.create', 'user');

create function public.api_talks_join(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  c text := private.clean_code(p ->> 'code');
  talk uuid;
  r public.rooms;
begin
  perform private.need_flag('rooms');
  perform private.throttle(me);
  perform private.codes_left(me);
  perform private.lock_person(me);
  select x.id into talk from public.rooms x where x.code = c and x.kind = 'crew';
  perform private.lock_room(talk);
  -- pod blokadą jeszcze raz: kod zmienia się razem z wyproszeniem, a ostatnia osoba mogła zamknąć rozmowę
  select * into r from public.rooms x where x.id = talk and x.code = c;
  if r.id is null then
    return private.wrong_code(me);
  elsif exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = me) then
    return private.talk_view(r.id, me);
  elsif exists (select 1 from public.room_members m where m.room_id = r.id and m.owner and private.is_blocked(me, m.user_id))
     -- kogo usunął założyciel, tego dodaje tylko on: nowy link od kogoś innego nie wystarczy
     or exists (select 1 from public.talk_left l where l.room_id = r.id and l.user_id = me and l.by = 'owner') then
    return private.wrong_code(me);
  elsif (select count(*) from public.room_members m where m.room_id = r.id) >= private.cfg_int('talk', 'crewMembers') then
    perform private.fail('full', '{"left":0}');
  elsif private.talk_is_full(me, 'crew') then
    perform private.over_limit('talks', private.cfg_int('talk', 'crewsPerPerson'));
  end if;
  perform private.talk_enter(r, me);
  perform private.talk_info(r.id, me, 'joined');
  perform private.talk_changed(array[r.id]);
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.join', 'user');

create function public.api_talks_add_people(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  who uuid[] := array(select private.to_id(y) from unnest(private.talk_list(p, 'personIds', 'personIds', 0, 1000)) with ordinality u(y, i) group by private.to_id(y) order by min(i));
  r public.rooms;
  host uuid;
  free integer;
  x record;
begin
  perform private.throttle(me);
  -- osoby przed rozmową, bo limit grup liczy się u każdej z nich
  perform 1 from public.profiles z where z.id = any (who || me) order by z.id for no key update;
  r := private.my_talk(me, p, true);
  if r.kind = 'pair' then
    perform private.not_allowed('state');
  end if;
  perform private.talk_write(r);
  if r.reveal_at <= now() then
    perform private.fail('expired', jsonb_build_object('at', private.iso(r.reveal_at)));
  end if;
  who := array(select y from unnest(who) with ordinality u(y, i) where not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = y) order by i);
  if exists (select 1 from unnest(who) y where not private.are_friends(me, y)) then
    perform private.not_found();
  end if;
  select m.user_id into host from public.room_members m where m.room_id = r.id and m.owner limit 1;
  -- Kto wyszedł sam, wraca tylko linkiem. Kogo usunął założyciel, tego dodaje tylko on.
  who := array(select y from unnest(who) with ordinality u(y, i)
    where not exists (select 1 from public.talk_left l where l.room_id = r.id and l.user_id = y and (l.by = 'self' or host is distinct from me))
      and not private.talk_is_full(y, r.kind) and not private.is_blocked(y, host) order by i);
  free := private.cfg_int(case r.kind when 'crew' then 'talk' else 'room' end, case r.kind when 'crew' then 'crewMembers' else 'members' end)
    - (select count(*) from public.room_members m where m.room_id = r.id);
  if cardinality(who) > free then
    perform private.fail('full', jsonb_build_object('left', greatest(0, free)));
  end if;
  for x in select y.id, y.i::integer as i from unnest(who) with ordinality y(id, i) order by y.i loop
    perform private.talk_enter(r, x.id, x.i);
    perform private.talk_info(r.id, me, 'added', null, x.id);
    -- „dodaj i usuń” w kółko dzwoniłoby tej osobie co sekundę: z jednej rozmowy najwyżej trzy razy na dobę
    if private.rate_hit('talk_added', x.id || ':' || r.id, interval '1 day') <= 3 then
      perform private.notify(x.id, 'talk_added', jsonb_build_object('room', r.name, 'name', private.stranger_name(me)), jsonb_build_object('to', 'talk', 'talkId', r.id));
    end if;
  end loop;
  if cardinality(who) > 0 then
    perform private.talk_changed(array[r.id]);
  end if;
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.addPeople', 'user');

/**
 * Osoby, którą założyciel usuwa, już nie ma: to powtórka po zgubionej odpowiedzi albo wyszła sekundę wcześniej, żeby wrócić
 * starym linkiem. W obu razach obowiązuje to, czego chciał założyciel.
 */
create function private.talk_shut(room uuid, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.talk_left x set by = 'owner', at = now() where x.room_id = room and x.user_id = who and x.by = 'self';
  if found then
    update public.rooms x set code = private.room_code() where x.id = room;
    perform private.talk_changed(array[room]);
  end if;
end $$;

create function public.api_talks_remove_person(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
  r public.rooms;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  if r.kind = 'pair' or not (private.talk_member(r.id, me)).owner then
    perform private.not_allowed('role');
  elsif who = me then
    perform private.invalid('personId', 'unknown');
  elsif (private.talk_member(r.id, who)).user_id is null then
    perform private.talk_shut(r.id, who);
    return private.talk_view(r.id, me);
  end if;
  perform private.leave_room(r.id, who, me);
  update public.rooms x set code = private.room_code() where x.id = r.id;
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.removePerson', 'user');

create function public.api_talks_renew_code(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'talks.renewCode', p);
  r public.rooms;
begin
  if out is null then
    r := private.my_talk(me, p, true);
    if r.kind = 'pair' or not (private.talk_member(r.id, me)).owner then
      perform private.not_allowed('role');
    end if;
    perform private.talk_write(r);
    if r.reveal_at <= now() then
      perform private.not_allowed('state');
    end if;
    update public.rooms x set code = private.room_code() where x.id = r.id;
    perform private.talk_changed(array[r.id]);
    out := private.once_done(me, 'talks.renewCode', p, jsonb_build_object('id', r.id));
  end if;
  return private.talk_view((out ->> 'id')::uuid, me);
end $$;
select private.expose('talks.renewCode', 'user');

create function public.api_talks_leave(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  talk uuid := private.a_id(p, 'talkId');
  r public.rooms;
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.lock_room(talk);
  select * into r from public.rooms x where x.id = talk;
  if r.kind = 'pair' then
    -- moja strona się czyści, druga osoba zachowuje swoją; jej następna wiadomość przywróci rozmowę
    update public.room_members m set from_no = x.top, read_no = x.top, epoch = m.epoch + 1, pinned = false, doing = null, doing_at = null
      from (select coalesce(max(y.no), 0) as top from public.room_messages y where y.room_id = talk) x
     where m.room_id = talk and m.user_id = me;
    if found then
      delete from public.notifications n where n.user_id = me and n.room_id = talk;
    end if;
  else
    perform private.leave_room(talk, me);
  end if;
  return '{"ok":true}';
end $$;
select private.expose('talks.leave', 'user');

/* ═══════════════════════════════════════════════════════════════ ustawienia ═══ */

create function public.api_talks_update(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  title text := private.a_line(p, 'name', private.cfg_int('text', 'roomName'), p ->> 'name' is not null);
  mark text := private.a_enum(p, 'sign', private.talk_keys('sign'), false);
  colour text := private.a_enum(p, 'theme', private.talk_keys('theme'), false);
  has_picture boolean := p ? 'picture';
  photo jsonb;
  r public.rooms;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  if (r.kind = 'pair' and (title is not null or has_picture or mark is not null)) or (r.kind = 'evening' and mark is not null) then
    perform private.not_allowed('state');
  elsif r.kind = 'evening' and (title is not null or has_picture) and not (private.talk_member(r.id, me)).owner then
    perform private.not_allowed('role');
  end if;
  if p #>> '{picture,ref}' = r.picture ->> 'ref' then
    -- to samo zdjęcie drugi raz: powtórka po zgubionej odpowiedzi
    has_picture := false;
  elsif p ->> 'picture' is not null then
    perform private.need_flag('room_photos');
    photo := private.a_photo(p, 'picture', 'talk_picture', me);
    perform private.ok();
  end if;

  if title is not null and title <> r.name then
    update public.rooms x set name = title where x.id = r.id;
    perform private.talk_info(r.id, me, 'renamed', title);
  end if;
  if (has_picture and (photo is not null or r.picture is not null)) or (mark is not null and mark is distinct from r.sign) then
    update public.rooms x set picture = case when has_picture then photo else x.picture end, sign = coalesce(mark, x.sign) where x.id = r.id;
    perform private.talk_info(r.id, me, 'picture');
  end if;
  if colour is not null and colour <> r.theme then
    update public.rooms x set theme = colour where x.id = r.id;
    perform private.talk_info(r.id, me, 'theme');
  end if;
  if exists (select 1 from public.rooms x where x.id = r.id and x.change_no > r.change_no) then
    perform private.talk_changed(array[r.id]);
  end if;
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.update', 'user');

create function public.api_talks_set_prefs(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  how text := private.a_enum(p, 'mute', array['hour', 'morning', 'always'], false);
  pin boolean := private.a_bool(p, 'pinned');
  show boolean := private.a_bool(p, 'receipts');
  ring boolean := private.a_bool(p, 'mentionsRing');
  tz text := private.cfg_text('city', 'timezone');
  most integer := private.cfg_int('talk', 'pinnedPerPerson');
  dawn timestamptz;
  r public.rooms;
begin
  perform private.ok();
  perform private.throttle(me);
  -- dwa przypięcia naraz nie przeskoczą limitu
  perform private.lock_person(me);
  r := private.my_talk(me, p);
  if pin and not (private.talk_member(r.id, me)).pinned and (select count(*) from public.room_members m where m.user_id = me and m.pinned) >= most then
    perform private.over_limit('talks', most);
  end if;
  dawn := private.wall((now() at time zone tz)::date, private.cfg_text('talk', 'morning'), tz);
  if dawn <= now() then
    dawn := private.wall((now() at time zone tz)::date + 1, private.cfg_text('talk', 'morning'), tz);
  end if;
  update public.room_members m
     set muted = case when p ? 'mute' then how is not null else m.muted end,
         muted_until = case when p ? 'mute' then case how when 'hour' then now() + interval '1 hour' when 'morning' then dawn end else m.muted_until end,
         pinned = coalesce(pin, m.pinned), receipts = coalesce(show, m.receipts), mentions_ring = coalesce(ring, m.mentions_ring), prefs_no = m.prefs_no + 1
   where m.room_id = r.id and m.user_id = me;
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.setPrefs', 'user');

create function public.api_talks_mark_read(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
  top bigint;
begin
  perform private.throttle(me);
  select coalesce(max(x.no), 0) into top from public.room_messages x where x.room_id = r.id;
  update public.room_members m set read_no = top where m.room_id = r.id and m.user_id = me and m.read_no < top;
  perform private.talk_seen(r.id, me, top);
  return '{"ok":true}';
end $$;
select private.expose('talks.markRead', 'user');

/* ═══════════════════════════════════════════════════════════════ wiadomości ═══ */

/** Moja wiadomość z tym kluczem już tu jest. `once` pamięta dobę, a telefon potrafi wrócić z nią później. */
create function private.talk_sent(room uuid, me uuid, k text) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.room_messages m where m.user_id = $2 and m.key = private.to_id($3) and m.room_id = $1 order by m.no limit 1;
$$;

create function public.api_talks_send(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'talks.send', p);
  effect text;
  talk uuid;
  r public.rooms;
  reply uuid;
  d public.room_messages;
  m public.room_messages;
begin
  -- pamiętamy sam numer: treść usuniętej wiadomości nie może zostać w pamięci powtórek
  if out is not null then
    -- wiadomość jest moja, ale pod nią są reakcje i głosy innych: tylko dla kogoś, kto dalej jest w środku
    select m0.room_id into talk from public.room_messages m0 where m0.id = (out ->> 'id')::uuid;
    if talk is null then perform private.not_found(); end if;
    perform private.my_talk(me, jsonb_build_object('talkId', talk));
    return private.talk_said((out ->> 'id')::uuid, me);
  end if;
  effect := private.a_enum(p, 'effect', private.talk_keys('effect'), false);
  if p #>> '{content,type}' = 'plan' then
    perform private.talk_lock_plan(me, private.to_id(p #>> '{content,planId}'), private.to_id(p ->> 'talkId'));
  end if;
  r := private.my_talk(me, p, true);
  m.id := private.talk_sent(r.id, me, p ->> 'onceKey');
  if m.id is not null then
    perform private.once_done(me, 'talks.send', p, jsonb_build_object('id', m.id));
    return private.talk_said(m.id, me);
  end if;
  perform private.talk_write(r);
  perform private.talk_pace(r.id, me, private.cfg_int('talk', 'messagesPerMinute'));
  if p ->> 'replyTo' is not null then
    reply := (private.talk_target(r, me, private.to_id(p ->> 'replyTo'))).id;
  end if;
  d := private.talk_draft(r, me, p -> 'content');
  d.room_id := r.id;
  d.user_id := me;
  d.key := case when p ->> 'onceKey' is not null then private.to_id(p ->> 'onceKey') end;
  d.reply_id := reply;
  d.effect := effect;
  if d.type in ('text', 'photo') then
    d.mentions := private.talk_mentions(r.id, me, d.text, p -> 'mentions');
  end if;
  d.calls := private.talk_called(r.id, me, d.mentions, reply);
  m := private.talk_put(d);
  perform private.talk_ring(r, m);
  perform private.once_done(me, 'talks.send', p, jsonb_build_object('id', m.id));
  return private.talk_said(m.id, me);
end $$;
select private.expose('talks.send', 'user');

create function public.api_talks_edit(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  msg uuid := private.a_id(p, 'messageId');
  r public.rooms;
  m public.room_messages;
  words text;
  named jsonb;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  m := private.talk_target(r, me, msg);
  if m.user_id <> me then
    perform private.not_found();
  elsif m.type not in ('text', 'photo') then
    perform private.not_allowed('state');
  elsif m.at < now() - make_interval(mins => private.cfg_int('talk', 'editMin')) then
    perform private.conflict('too_late', m.id::text);
  end if;
  words := private.a_text(p, 'text', private.cfg_int('text', case m.type when 'text' then 'message' else 'caption' end), m.type = 'text');
  if p ->> 'text' is null then perform private.bad('text', 'required'); end if;
  perform private.ok();
  named := private.talk_mentions(r.id, me, words, p -> 'mentions');
  if words is distinct from m.text or named is distinct from m.mentions then
    update public.room_messages x
       set text = words, mentions = named, calls = private.talk_called(r.id, me, named, m.reply_id), edited_at = now()
     where x.id = m.id returning * into m;
    perform private.talk_reword(m);
  end if;
  return private.talk_said(m.id, me);
end $$;
select private.expose('talks.edit', 'user');

create function public.api_talks_remove_message(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  talk uuid := private.a_id(p, 'talkId');
  msg uuid := private.a_id(p, 'messageId');
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.talk_unsay(talk, msg, me);
  return '{"ok":true}';
end $$;
select private.expose('talks.removeMessage', 'user');

create function public.api_talks_react(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  msg uuid := private.a_id(p, 'messageId');
  k text := private.a_enum(p, 'key', private.talk_keys('reaction'), false);
  r public.rooms;
  m public.room_messages;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  m := private.talk_target(r, me, msg);
  if k is null then
    delete from public.talk_reactions x where x.message_id = m.id and x.user_id = me;
  else
    -- inna zastępuje poprzednią na jej miejscu
    insert into public.talk_reactions as x (message_id, user_id, key) values (m.id, me, k)
    on conflict (message_id, user_id) do update set key = excluded.key where x.key <> excluded.key;
  end if;
  if found then
    update public.room_messages x set change_no = 0 where x.id = m.id;
  end if;
  return private.talk_said(m.id, me);
end $$;
select private.expose('talks.react', 'user');

create function public.api_talks_pin(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  msg uuid := private.a_id(p, 'messageId', false);
  r public.rooms;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  if msg is not null then
    msg := (private.talk_target(r, me, msg)).id;
  end if;
  if msg is distinct from r.pin_id then
    update public.rooms x set pin_id = msg where x.id = r.id;
    if msg is not null then
      perform private.talk_info(r.id, me, 'pinned');
    end if;
    perform private.talk_changed(array[r.id]);
  end if;
  return private.talk_view(r.id, me);
end $$;
select private.expose('talks.pin', 'user');

/** Ankieta albo „Będę o”, na której wolno coś zrobić. */
create function private.talk_live(r public.rooms, me uuid, msg uuid, kind text) returns public.room_messages
language plpgsql stable security definer set search_path = '' as $$
declare m public.room_messages := private.talk_target(r, me, msg);
begin
  if m.type <> kind then perform private.not_found(); end if;
  return m;
end $$;

create function public.api_talks_vote_poll(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  msg uuid := private.a_id(p, 'messageId');
  mine text[] := private.talk_list(p, 'optionIds', 'optionIds', 0, 100);
  r public.rooms;
  m public.room_messages;
  gone integer;
  came integer;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  m := private.talk_live(r, me, msg, 'poll');
  if m.data ->> 'closedAt' is not null then
    perform private.not_allowed('state');
  elsif exists (select 1 from unnest(mine) x where not m.data -> 'options' @> jsonb_build_array(jsonb_build_object('id', x))) then
    perform private.invalid('optionIds', 'unknown');
  elsif cardinality(mine) > 1 and not (m.data ->> 'many')::boolean then
    perform private.invalid('optionIds', 'too_big');
  end if;
  delete from public.talk_votes v where v.message_id = m.id and v.user_id = me and v.option_id <> all (mine);
  get diagnostics gone = row_count;
  insert into public.talk_votes (message_id, user_id, option_id) select m.id, me, x from unnest(mine) x on conflict do nothing;
  get diagnostics came = row_count;
  if gone + came > 0 then
    update public.room_messages x set change_no = 0 where x.id = m.id;
  end if;
  return private.talk_said(m.id, me);
end $$;
select private.expose('talks.votePoll', 'user');

create function public.api_talks_close_poll(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  msg uuid := private.a_id(p, 'messageId');
  r public.rooms;
  m public.room_messages;
begin
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  m := private.talk_live(r, me, msg, 'poll');
  if m.user_id <> me and not (private.talk_member(r.id, me)).owner then
    perform private.not_allowed('role');
  elsif m.data ->> 'closedAt' is null then
    update public.room_messages x set data = x.data || jsonb_build_object('closedAt', private.iso(now())) where x.id = m.id;
  end if;
  return private.talk_said(m.id, me);
end $$;
select private.expose('talks.closePoll', 'user');

create function public.api_talks_set_eta(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  msg uuid := private.a_id(p, 'messageId');
  here boolean := p ->> 'arriveAt' is null;
  soon timestamptz := case when p ->> 'arriveAt' is not null then private.a_arrival(p, 'arriveAt', 'arriveAt') end;
  r public.rooms;
  m public.room_messages;
begin
  if not p ? 'arriveAt' then perform private.bad('arriveAt', 'required'); end if;
  perform private.throttle(me);
  r := private.my_talk(me, p, true);
  perform private.talk_write(r);
  m := private.talk_live(r, me, msg, 'eta');
  if m.user_id <> me then
    perform private.not_found();
  elsif m.data ->> 'arrivedAt' is not null then
    -- „jestem” jest na stałe; drugie „jestem” to powtórka po zgubionej odpowiedzi
    if not here then perform private.not_allowed('state'); end if;
  elsif here then
    update public.room_messages x set data = x.data || jsonb_build_object('arrivedAt', private.iso(now())) where x.id = m.id returning * into m;
    perform private.talk_ring(r, m);
  elsif private.iso(soon) <> m.data ->> 'arriveAt' then
    update public.room_messages x set data = x.data || jsonb_build_object('arriveAt', private.iso(soon), 'moved', true) where x.id = m.id returning * into m;
    perform private.talk_reword(m);
  end if;
  return private.talk_said(m.id, me);
end $$;
select private.expose('talks.setEta', 'user');
