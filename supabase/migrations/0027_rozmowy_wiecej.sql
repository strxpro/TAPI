-- Rozmowy, ciąg dalszy: karta wydarzenia, oferty i stolika, przekazywanie dalej, szukanie słowa, wszystkie zdjęcia,
-- „Jestem tu” znajomych w jednym miejscu i „idę do ciebie”, liczba przy zakładce Znajomi.
--
-- Karta jest odnośnikiem: treść czytamy w chwili otwarcia, więc odwołane wydarzenie i wycofana oferta mówią o sobie prawdę.

/** Jak w 0026: zmieniamy tylko swoje zdanie w tym, co akurat jest w bazie, i zatrzymujemy migrację, gdy go nie ma. */
create function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

-- Te klucze mają też inne części aplikacji: dokładamy swoje pola, reszty nie ruszamy.
update public.app_config c set value = c.value || n.value::jsonb, updated_at = now()
  from (values
  ('talk', $cfg${"hereShownHours":3,"searchMin":2,"around":15,"forwardTo":5}$cfg$),
  ('talk_lines', $cfg${"event":{"pl":"Wydarzenie: {event}","en":"Event: {event}","it":"Evento: {event}"},"offer":{"pl":"Oferta: {offer}","en":"Offer: {offer}","it":"Offerta: {offer}"},"booking":{"pl":"Stolik: {venue}, {date} o {time}","en":"A table: {venue}, {date} at {time}","it":"Un tavolo: {venue}, {date} alle {time}"}}$cfg$)
  ) n (key, value) where n.key = c.key;

/* ───────────────────────────────────────────────────────────── tabela ── */

alter table public.room_messages
  add column event_id   uuid references public.events on delete set null,
  add column offer_id   uuid references public.offers on delete set null,
  add column booking_id uuid references public.bookings on delete set null,
  add column forwarded  boolean not null default false,
  -- skrót tego, co karta pokazywała ostatnio: po nim zegar poznaje, że trzeba ją odświeżyć u tych, którzy mają rozmowę otwartą
  add column card       text;
alter table public.room_messages drop constraint room_messages_type_check;
alter table public.room_messages add constraint room_messages_type_check check (type in
  ('text', 'photo', 'voice', 'venue', 'plan', 'poll', 'eta', 'here', 'sticker', 'draw', 'event', 'offer', 'booking', 'info'));
create index room_messages_event on public.room_messages (event_id) where event_id is not null;
create index room_messages_offer on public.room_messages (offer_id) where offer_id is not null;
create index room_messages_booking on public.room_messages (booking_id) where booking_id is not null;
create index room_messages_here on public.room_messages (user_id, no desc) where type = 'here';
create index room_messages_photos on public.room_messages (room_id, no desc) where type = 'photo';
-- Przekazane zdjęcie i głosówka to ten sam plik w kilku rozmowach. Znika, gdy zniknie ostatnia.
drop index public.room_messages_file;
create index room_messages_file on public.room_messages (file) where file is not null;

/* ───────────────────────────────────────────────────────────── karty ── */

create or replace function private.talk_type(m public.room_messages) returns text
language sql immutable set search_path = '' as $$
  select case when m.removed_at is not null or (m.type = 'venue' and m.venue_id is null) or (m.type = 'plan' and m.plan_id is null)
    or (m.type = 'event' and m.event_id is null) or (m.type = 'offer' and m.offer_id is null) or (m.type = 'booking' and m.booking_id is null)
    or (m.type = 'sticker' and m.venue_id is null and not coalesce(m.data ? 'key', false)) then 'removed' else m.type end;
$$;

create function private.event_title(x public.events) returns jsonb
language sql immutable set search_path = '' as $$ select coalesce(x.title, jsonb_build_object('pl', x.title_pl, 'en', x.title_en, 'it', x.title_it)); $$;
create function private.event_place(x public.events) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select v.name from public.venues v where v.id = x.venue_id), x.spot ->> 'name', x.place, '');
$$;

create function private.event_ref(e uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'title', private.event_title(x), 'startsAt', private.iso(x.starts_at), 'endsAt', private.iso(x.ends_at), 'place', private.event_place(x),
    'venue', private.venue_ref(x.venue_id), 'cover', x.cover, 'cancelled', x.cancelled_at is not null, 'gone', not private.event_visible(x.id, null)) from public.events x where x.id = $1;
$$;
create function private.offer_is_live(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.offers x where x.id = $1 and x.removed_at is null and private.is_public(x.venue_id) and private.offer_status(x.id) = 'live');
$$;
create function private.offer_ref(o uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'title', x.title, 'venue', private.venue_ref(x.venue_id), 'photo', x.photo, 'reward', x.reward, 'cost', x.cost,
    'validTo', private.iso(x.valid_to), 'live', private.offer_is_live(x.id)) from public.offers x where x.id = $1;
$$;
/** „Mamy stolik”: kiedy, gdzie i na ile osób. Nazwisko, telefon i uwagi zostają między gościem a lokalem. */
create function private.booking_ref(b uuid, mine boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', case when mine then x.id end, 'venue', private.venue_ref(x.venue_id), 'startsAt', private.iso(x.starts_at),
      'date', to_char(x.date, 'YYYY-MM-DD'), 'time', x.time, 'party', x.party,
      'state', case when private.booking_status(x) in ('declined', 'cancelled', 'expired', 'no_show') then 'off'
        when private.booking_status(x) = 'pending' then 'waiting' when x.ends_at > now() then 'on' else 'past' end) from public.bookings x where x.id = $1;
$$;

select pg_temp.patch('private.talk_content(public.room_messages, uuid, boolean)', 'when m.type = ''plan'' then ''author''', 'when m.type in (''plan'', ''booking'') then ''author''');
select pg_temp.patch('private.talk_content(public.room_messages, uuid, boolean)', '    when ''info'' then jsonb_build_object(', $new$    when 'event' then jsonb_build_object('event', private.event_ref(m.event_id))
    when 'offer' then jsonb_build_object('offer', private.offer_ref(m.offer_id))
    when 'booking' then jsonb_build_object('booking', private.booking_ref(m.booking_id, coalesce(m.user_id = me, false)))
    when 'info' then jsonb_build_object($new$);

create function private.talk_mark(m public.room_messages) returns text
language sql stable security definer set search_path = '' as $$
  select case when m.type in ('event', 'offer', 'booking') then md5(private.talk_content(m, null, false)::text) end;
$$;

-- Tytuł wydarzenia i oferty zna trzy języki, więc jedna linijka zależy od tego, kto czyta.
drop function private.talk_words(public.room_messages);
create function private.talk_words(m public.room_messages, me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  k text := private.talk_type(m);
  title jsonb;
begin
  if k = 'event' then
    select private.event_title(x) into title from public.events x where x.id = m.event_id;
  elsif k = 'offer' then
    select x.title into title from public.offers x where x.id = m.offer_id;
  end if;
  return private.talk_cut(case k
    when 'text' then m.text when 'photo' then m.text when 'poll' then m.text
    when 'venue' then (select v.name from public.venues v where v.id = m.venue_id)
    when 'here' then (select v.name from public.venues v where v.id = m.venue_id)
    when 'plan' then (select x.name from public.plans x where x.id = m.plan_id)
    when 'booking' then (select v.name from public.bookings b join public.venues v on v.id = b.venue_id where b.id = m.booking_id)
    else coalesce(nullif(title ->> (select p.locale from public.profiles p where p.id = me), ''), title ->> 'pl') end);
end $$;
select pg_temp.patch('private.talk_message(public.room_messages, uuid, public.room_members, uuid[])', 'private.talk_words(q)', 'private.talk_words(q, me)');
select pg_temp.patch('private.talk_card(public.rooms, uuid, public.room_members, uuid[])', 'private.talk_words(l)', 'private.talk_words(l, me)');
select pg_temp.patch('private.talk_message(public.room_messages, uuid, public.room_members, uuid[])',
  'where x.id = (o.v ->> ''personId'')::uuid)), ''[]'') end);', 'where x.id = (o.v ->> ''personId'')::uuid)), ''[]'') end)
    || case when m.forwarded and not gone then ''{"forwarded":true}'' else ''{}'' end::jsonb;');

select pg_temp.patch('private.talk_line(public.room_messages, text)', '    when ''sticker'' then vars :=', $new$    when 'event' then vars := jsonb_build_object('event', (select private.event_title(x) from public.events x where x.id = m.event_id));
    when 'offer' then vars := jsonb_build_object('offer', (select x.title from public.offers x where x.id = m.offer_id));
    when 'booking' then vars := (select jsonb_build_object('venue', v.name, 'date', private.short_date(b.starts_at, v.timezone), 'time', b.time)
      from public.bookings b join public.venues v on v.id = b.venue_id where b.id = m.booking_id);
    when 'sticker' then vars :=$new$);

/* ────────────────────────────────────────────────────────── wysyłanie ── */

/** Wydarzenie, na które jeszcze można pójść. */
create function private.need_event(typed text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare e uuid;
begin
  select x.id into e from public.events x where x.id = private.to_id(typed) and x.cancelled_at is null and private.event_end(x.starts_at, x.ends_at) > now()
    and private.event_visible(x.id, null);
  if e is null then
    perform private.not_found();
  end if;
  return e;
end $$;

select pg_temp.patch('private.talk_draft(public.rooms, uuid, jsonb)', '''here'', ''sticker'', ''draw'') then', '''here'', ''sticker'', ''draw'', ''event'', ''offer'', ''booking'') then');
select pg_temp.patch('private.talk_draft(public.rooms, uuid, jsonb)', '    when ''draw'' then', $new$    when 'event' then
      d.event_id := private.need_event(c ->> 'eventId');

    when 'offer' then
      select x.id into d.offer_id from public.offers x where x.id = private.to_id(c ->> 'offerId') and private.offer_is_live(x.id);
      if not found then perform private.not_found(); end if;

    when 'booking' then
      -- tylko własny stolik i tylko taki, który jest przed nami
      select x.id into d.booking_id from public.bookings x where x.id = private.to_id(c ->> 'bookingId') and x.user_id = me and x.starts_at > now()
        and private.booking_status(x) in ('pending', 'confirmed');
      if not found then perform private.not_found(); end if;

    when 'draw' then$new$);

select pg_temp.patch('private.talk_put(public.room_messages)', 'reply_id, effect, mentions, calls)', 'reply_id, effect, mentions, calls, event_id, offer_id, booking_id, forwarded, card)');
select pg_temp.patch('private.talk_put(public.room_messages)', 'd.effect, d.mentions, d.calls)', 'd.effect, d.mentions, d.calls,
    d.event_id, d.offer_id, d.booking_id, coalesce(d.forwarded, false), private.talk_mark(d))');
select pg_temp.patch('private.talk_wipe(uuid, text)', 'venue_id = null, plan_id = null,', 'venue_id = null, plan_id = null, event_id = null, offer_id = null, booking_id = null, card = null, forwarded = false,');
select pg_temp.patch('public.api_account_export(jsonb)', '''venueId'', m.venue_id, ''planId'', m.plan_id,', '''venueId'', m.venue_id, ''planId'', m.plan_id, ''eventId'', m.event_id, ''offerId'', m.offer_id, ''bookingId'', m.booking_id,');

/* ─────────────────────────────────────────────────────── „Jestem tu” ── */

/** Rozmowy, w których ktoś mówi teraz, gdzie jest. */
create function private.here_rooms(me uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.room_id from public.room_messages m
   where m.user_id = $1 and m.type = 'here' and m.removed_at is null and m.at > now() - make_interval(hours => private.cfg_int('talk', 'hereKeepHours')) and (m.data ->> 'until')::timestamptz > now();
$$;
/** „Już mnie tu nie ma”, wszędzie naraz, oprócz tego samego miejsca, co w `stays`. Rozmowy są już zablokowane po kolei. */
create function private.end_here(me uuid, stays public.room_messages default null) returns void
language sql volatile security definer set search_path = '' as $$
  update public.room_messages m set data = (m.data - 'point') || jsonb_build_object('until', private.iso(now()))
   where m.user_id = $1 and m.type = 'here' and m.removed_at is null and m.at > now() - make_interval(hours => private.cfg_int('talk', 'hereKeepHours')) and (m.data ->> 'until')::timestamptz > now()
     and (stays is null or stays.type is null or m.venue_id is distinct from stays.venue_id or m.data -> 'point' is distinct from stays.data -> 'point');
$$;

/** Gdzie `who` jest teraz, o ile sama to powiedziała w rozmowie, w której jest `me`. Po trzech godzinach już nie „teraz”. */
create function private.here_now(who uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x record;
begin
  for x in
    select m.id, m.room_id, m.at, m.data -> 'point' as point, v.id as venue, v.lat, v.lng, private.is_public(v.id) as open,
           least((m.data ->> 'until')::timestamptz, m.at + make_interval(hours => private.cfg_int('talk', 'hereShownHours'))) as until
      from public.room_messages m join public.room_members i on i.room_id = m.room_id and i.user_id = me and m.no > i.from_no
      join public.rooms r on r.id = m.room_id left join public.venues v on v.id = m.venue_id
     where m.user_id = who and m.type = 'here' and m.removed_at is null and m.at > now() - make_interval(hours => private.cfg_int('talk', 'hereShownHours'))
       and (m.data ->> 'until')::timestamptz > now() and (r.kind <> 'pair' or not private.is_blocked(r.pair_a, r.pair_b))
     order by m.no desc
  loop
    if coalesce(x.open, false) or jsonb_typeof(x.point) = 'object' then
      return jsonb_build_object('talkId', x.room_id, 'messageId', x.id, 'venue', case when x.venue is not null then private.venue_ref(x.venue) end,
        'lat', case when coalesce(x.open, false) then to_jsonb(x.lat) else x.point -> 'lat' end, 'lng', case when coalesce(x.open, false) then to_jsonb(x.lng) else x.point -> 'lng' end,
        'since', private.iso(x.at), 'until', private.iso(x.until));
    end if;
  end loop;
  return null;
end $$;

create function public.api_friends_here(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return jsonb_build_object('mine', private.here_now(me, me), 'friends', coalesce((
    select jsonb_agg(x.here || jsonb_build_object('person', private.person(x.id)) order by x.here ->> 'since' desc, x.id) from (
      select o.id, private.here_now(o.id, me) as here from public.friends f cross join lateral (select case when f.a = me then f.b else f.a end as id) o
       where me in (f.a, f.b) and private.are_friends(f.a, f.b) and not private.is_blocked(me, o.id)) x where x.here is not null), '[]'));
end $$;
select private.expose('friends.here', 'user');

create function public.api_friends_end_here(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  perform private.throttle(me);
  perform private.talk_lock(array(select private.here_rooms(me)));
  perform private.end_here(me);
  return '{"ok":true}';
end $$;
select private.expose('friends.endHere', 'user');

-- Nikt nie jest w dwóch miejscach naraz: nowe „Jestem tu” kończy poprzednie, także w innej rozmowie.
select pg_temp.patch('public.api_talks_send(jsonb)', '  r := private.my_talk(me, p, true);', $new$  if p #>> '{content,type}' = 'here' then
    perform private.talk_lock(array(select private.here_rooms(me)) || private.to_id(p ->> 'talkId'));
  end if;
  r := private.my_talk(me, p, true);$new$);
select pg_temp.patch('public.api_talks_send(jsonb)', '  m := private.talk_put(d);', $new$  if d.type = 'here' then
    perform private.end_here(me, d);
  end if;
  m := private.talk_put(d);$new$);

/** „Idę do ciebie”: we dwoje, z godziną, jako odpowiedź na „Jestem tu”, jeśli padło w tej samej rozmowie. */
create function public.api_friends_come_over(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  who uuid := private.a_id(p, 'personId');
  talk uuid;
  said uuid;
  here jsonb;
begin
  perform private.a_at(p, 'arriveAt', true);
  perform private.ok();
  if who = me or not private.are_friends(me, who) or private.is_blocked(me, who) then
    perform private.not_found();
  end if;
  select r.id into talk from public.rooms r where r.kind = 'pair' and r.pair_a = least(me, who) and r.pair_b = greatest(me, who);
  -- powtórka po zgubionej odpowiedzi: ta osoba mogła już wyjść, a wiadomość dawno poszła
  if talk is not null and p ->> 'onceKey' is not null then
    said := private.talk_sent(talk, me, p ->> 'onceKey');
  end if;
  if said is null then
    here := private.here_now(who, me);
    if here is null then
      perform private.fail('expired', '{"at":null}');
    end if;
    talk := (public.api_talks_open_pair(jsonb_build_object('personId', who)) ->> 'id')::uuid;
    return jsonb_build_object('talkId', talk, 'message', public.api_talks_send(jsonb_strip_nulls(jsonb_build_object('talkId', talk, 'onceKey', p ->> 'onceKey',
      'content', jsonb_strip_nulls(jsonb_build_object('type', 'eta', 'arriveAt', p ->> 'arriveAt', 'venueId', here #>> '{venue,id}')),
      'replyTo', case when here ->> 'talkId' = talk::text then here ->> 'messageId' end))));
  end if;
  return jsonb_build_object('talkId', talk, 'message', private.talk_said(said, me));
end $$;
select private.expose('friends.comeOver', 'user');

/** Liczba przy zakładce: rozmowy, w których coś czeka, i prośby. Wyciszona liczy się tylko, gdy ktoś mnie woła. */
create function public.api_friends_badge(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  hidden uuid[] := private.talk_hidden(me);
  shut uuid[] := hidden || array(select b.user_id from public.friend_blocks b where b.blocked_id = me);
  loud integer;
  calls boolean;
begin
  select count(*) filter (where x.waits and (not x.silent or x.called)), coalesce(bool_or(x.called), false) into loud, calls from (
    select private.talk_silent(m) as silent,
           exists (select 1 from public.room_messages y where y.room_id = r.id and y.no > greatest(m.read_no, m.from_no) and y.user_id <> me and y.type <> 'info'
             and y.removed_at is null and y.user_id <> all (hidden)) as waits,
           exists (select 1 from public.room_messages y where y.room_id = r.id and y.no > greatest(m.read_no, m.from_no) and y.user_id <> me and y.calls is not null
             and me = any (y.calls) and y.removed_at is null and y.user_id <> all (hidden)) as called
      from public.room_members m join public.rooms r on r.id = m.room_id
     where m.user_id = me and (r.kind <> 'pair' or (r.pair_a <> all (shut) and r.pair_b <> all (shut)))) x;
  return jsonb_build_object('talks', loud, 'called', calls, 'asks', (select count(*) from private.asks_to(me)));
end $$;
select private.expose('friends.badge', 'user');

/* ────────────────────────────────────────────────── szukanie i zdjęcia ── */

/** Wszystko, po czym da się znaleźć wiadomość. */
create function private.talk_found_by(m public.room_messages) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.bare(coalesce(case m.type
    when 'text' then m.text when 'photo' then m.text
    when 'plan' then (select x.name from public.plans x where x.id = m.plan_id)
    when 'poll' then concat_ws(' ', m.text, (select string_agg(coalesce(o ->> 'text', v.name, o ->> 'name'), ' ') from jsonb_array_elements(m.data -> 'options') o
      left join public.venues v on v.id = o ->> 'venueId'))
    when 'draw' then case when m.data ->> 'what' = 'venues' then (select string_agg(coalesce(v.name, o ->> 'name'), ' ') from jsonb_array_elements(m.data -> 'pool') o
      left join public.venues v on v.id = o ->> 'id') end
    when 'event' then (select concat_ws(' ', t ->> 'pl', t ->> 'en', t ->> 'it', private.event_place(x)) from public.events x, private.event_title(x) t where x.id = m.event_id)
    when 'offer' then (select concat_ws(' ', x.title ->> 'pl', x.title ->> 'en', x.title ->> 'it', v.name) from public.offers x join public.venues v on v.id = x.venue_id where x.id = m.offer_id)
    when 'booking' then (select v.name from public.bookings b join public.venues v on v.id = b.venue_id where b.id = m.booking_id)
    when 'sticker' then null
    else (select v.name from public.venues v where v.id = m.venue_id) end, ''));
end $$;

/** Wspólne dla list z jednej rozmowy: od najnowszej, bez tego sprzed mojego wejścia i bez osób, które blokuję. */
create function private.a_no(p jsonb) returns bigint
language plpgsql set search_path = '' as $$
declare c record;
begin
  select * into c from private.a_cur(p);
  if c.id !~ '^\d{1,18}$' then
    perform private.bad('cursor', 'format');
    return null;
  end if;
  return c.id::bigint;
end $$;

create function public.api_talks_search(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
  mine public.room_members := private.talk_member(r.id, me);
  hidden uuid[] := private.talk_hidden(me);
  wanted text := private.a_text(p, 'text', private.cfg_int('text', 'message'), true, private.cfg_int('talk', 'searchMin'));
  before bigint := private.a_no(p);
  n integer := private.a_limit(p);
  rows public.room_messages[];
begin
  perform private.ok();
  select array_agg(x order by x.no desc) into rows from (
    select m.* from public.room_messages m
     where m.room_id = r.id and m.no > mine.from_no and (before is null or m.no < before) and m.type <> 'info' and m.removed_at is null and m.user_id <> all (hidden)
       and private.has_words(private.talk_found_by(m), wanted)
     order by m.no desc limit n + 1) x;
  return jsonb_build_object('cursor', case when cardinality(rows) > n then private.cur(rows[n].at, rows[n].no::text) end,
    'items', coalesce((select jsonb_agg(private.talk_message(x, me, mine, hidden) order by x.no desc) from unnest(rows[1:n]) x), '[]'));
end $$;
select private.expose('talks.search', 'user');

/** Miejsce, w którym padła: kilkanaście wiadomości przed nią i po niej, od najstarszej. */
create function public.api_talks_around(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
  mine public.room_members := private.talk_member(r.id, me);
  hidden uuid[] := private.talk_hidden(me);
  n integer := private.cfg_int('talk', 'around');
  here bigint;
begin
  select m.no into here from public.room_messages m where m.id = private.to_id(p ->> 'messageId') and m.room_id = r.id and m.no > mine.from_no and m.user_id <> all (hidden);
  if here is null then
    perform private.not_found();
  end if;
  return (select jsonb_agg(private.talk_message(m, me, mine, hidden) order by m.no) from public.room_messages m where m.id in (
    (select x.id from public.room_messages x where x.room_id = r.id and x.no > mine.from_no and x.no <= here and x.user_id <> all (hidden) order by x.no desc limit n + 1)
    union all
    (select x.id from public.room_messages x where x.room_id = r.id and x.no > greatest(here, mine.from_no) and x.user_id <> all (hidden) order by x.no limit n)));
end $$;
select private.expose('talks.around', 'user');

create function public.api_talks_photos(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r public.rooms := private.my_talk(me, p);
  mine public.room_members := private.talk_member(r.id, me);
  hidden uuid[] := private.talk_hidden(me);
  before bigint := private.a_no(p);
  n integer := private.a_limit(p);
  rows public.room_messages[];
begin
  perform private.ok();
  select array_agg(x order by x.no desc) into rows from (
    select m.* from public.room_messages m where m.room_id = r.id and m.type = 'photo' and m.no > mine.from_no and (before is null or m.no < before)
       and m.removed_at is null and m.user_id <> all (hidden) order by m.no desc limit n + 1) x;
  return jsonb_build_object('cursor', case when cardinality(rows) > n then private.cur(rows[n].at, rows[n].no::text) end,
    'items', coalesce((select jsonb_agg(jsonb_build_object('messageId', x.id, 'no', x.no, 'at', private.iso(x.at), 'author', private.person(x.user_id), 'me', x.user_id = me,
      'photo', x.data, 'text', x.text) order by x.no desc) from unnest(rows[1:n]) x), '[]'));
end $$;
select private.expose('talks.photos', 'user');

/* ──────────────────────────────────────────────────────── przekazywanie ── */

/** `canForward` z src/view/api/talk.ts. Cudze zdjęcie i cudzy głos były dla tych ludzi, stolik i ankieta należą do tej rozmowy. */
create function private.talk_copy(m public.room_messages, me uuid) returns public.room_messages
language plpgsql security definer set search_path = '' as $$
declare d public.room_messages;
begin
  if not (m.type in ('text', 'venue', 'event') or (m.type = 'offer' and private.offer_is_live(m.offer_id)) or (m.type in ('photo', 'voice') and m.user_id = me)
      or (m.type = 'sticker' and coalesce(m.data ? 'key', false))
      or (m.type = 'plan' and exists (select 1 from public.plans x where x.id = m.plan_id and (x.user_id = me or x.share_code is not null)))) then
    perform private.not_allowed('state');
  end if;
  d.type := m.type;
  d.text := m.text;
  d.data := m.data;
  d.file := m.file;
  d.venue_id := case when m.venue_id is not null then private.need_public(m.venue_id) end;
  d.plan_id := m.plan_id;
  d.event_id := case when m.event_id is not null then private.need_event(m.event_id::text) end;
  d.offer_id := m.offer_id;
  d.user_id := me;
  d.forwarded := true;
  if m.type = 'plan' then
    update public.plans x set share_code = private.token() where x.id = m.plan_id and x.user_id = me and x.share_code is null;
  end if;
  return d;
end $$;

create function public.api_talks_forward(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  done jsonb := private.once(me, 'talks.forward', p);
  source public.rooms;
  m public.room_messages;
  d public.room_messages;
  r public.rooms;
  ids text[];
  one text;
  what text;
begin
  if done is not null then return done; end if;
  source := private.my_talk(me, p);
  m := private.talk_target(source, me, private.to_id(p ->> 'messageId'));
  if jsonb_typeof(p -> 'to') is distinct from 'array' or exists (select 1 from jsonb_array_elements(p -> 'to') e where jsonb_typeof(e) <> 'string') then
    perform private.invalid('to', 'format');
  end if;
  ids := array(select e from (select e, min(i) as i from jsonb_array_elements_text(p -> 'to') with ordinality u(e, i) group by e) x order by i);
  if cardinality(ids) = 0 then
    perform private.invalid('to', 'required');
  elsif cardinality(ids) > private.cfg_int('talk', 'forwardTo') then
    perform private.invalid('to', 'too_big');
  end if;
  -- najpierw wszystkie blokady po kolei: włączenie linku do planu dotyka każdej rozmowy, w której ten plan już jest
  if m.type = 'plan' then
    perform 1 from public.plans x where x.id = m.plan_id and x.user_id = me for no key update;
  end if;
  perform private.talk_lock(array(select private.to_id(x) from unnest(ids) x) || case when m.type = 'plan' then array(select y.room_id from public.room_messages y where y.plan_id = m.plan_id) end);
  d := private.talk_copy(m, me);
  what := case d.type when 'photo' then 'photos' when 'voice' then 'messages' end;
  foreach one in array ids loop
    r := private.my_talk(me, jsonb_build_object('talkId', one), true);
    perform private.talk_write(r);
  end loop;
  if what is not null then
    perform private.need_flag('room_photos');
  end if;
  foreach one in array ids loop
    r := private.my_talk(me, jsonb_build_object('talkId', one), true);
    perform private.talk_pace(r.id, me, private.cfg_int('talk', 'messagesPerMinute'));
    if what is not null then
      perform private.rate_take(case d.type when 'photo' then 'talk_photo' else 'talk_voice' end, me::text,
        private.cfg_int('talk', case d.type when 'photo' then 'photosPerDay' else 'voicesPerDay' end), interval '1 day', what);
    end if;
    d.room_id := r.id;
    d.key := case when p ->> 'onceKey' is not null then private.to_id(p ->> 'onceKey') end;
    d.calls := private.talk_called(r.id, me, null, null);
    perform private.talk_ring(r, private.talk_put(d));
  end loop;
  return private.once_done(me, 'talks.forward', p, jsonb_build_object('talkIds', to_jsonb(ids)));
end $$;
select private.expose('talks.forward', 'user');

/* ─────────────────────────────────────────────────────────────── zegar ── */

/**
 * Karty mówią prawdę przy każdym otwarciu. To tutaj jest dla tych, którzy mają rozmowę przed oczami: co minutę numer dostaje
 * wiadomość, której karta pokazuje już co innego. Bez wyzwalaczy na wydarzeniach, ofertach i rezerwacjach, bo te tabele
 * mają własną kolejność blokad. Dzień po końcu nic się w nich nie zmienia, więc przestajemy patrzeć.
 */
create function private.tend_cards() returns void
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  recent timestamptz := now() - interval '1 day';
begin
  for x in
    with things as (
      select e.id, md5(jsonb_build_object('type', 'event', 'event', private.event_ref(e.id))::text) as mark from public.events e
       where exists (select 1 from public.room_messages m where m.event_id = e.id) and private.event_end(e.starts_at, e.ends_at) > recent
      union all
      select o.id, md5(jsonb_build_object('type', 'offer', 'offer', private.offer_ref(o.id))::text) from public.offers o
       where exists (select 1 from public.room_messages m where m.offer_id = o.id) and coalesce(o.valid_to, now()) > recent and coalesce(o.removed_at, now()) > recent
      union all
      select b.id, md5(jsonb_build_object('type', 'booking', 'booking', private.booking_ref(b.id, false))::text) from public.bookings b
       where exists (select 1 from public.room_messages m where m.booking_id = b.id) and b.ends_at > recent
    )
    select m.id, m.room_id, t.mark from things t join public.room_messages m on m.event_id = t.id or m.offer_id = t.id or m.booking_id = t.id
     where m.removed_at is null and m.card is distinct from t.mark order by m.room_id, m.no limit 2000
  loop
    perform private.lock_room(x.room_id);
    update public.room_messages m set card = x.mark where m.id = x.id and m.removed_at is null;
  end loop;
end $$;
select pg_temp.patch('private.tick_talks()', '  -- „Jestem tu” z mapy:', $new$  perform private.tend_cards();
  -- prośby po terminie i nicki, na które już nikt nie czeka
  delete from public.friend_asks a where a.at < now() - make_interval(days => private.cfg_int('friends', 'askDays'));
  delete from public.handle_holds h where h.until < now();
  -- „Jestem tu” z mapy:$new$);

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
