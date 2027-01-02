-- „Idę” przy wydarzeniu i „Dziś dla Ciebie”: najwyżej pięć kart na dzień. Reguła jest ta sama co w pokazie
-- (src/view/api/demo/rules/today.ts); zgodność pilnują tests/backend/miasto-zgodnosc i supabase/tests/dzis.sql.

/* ─────────────────────────────────────────────── „Idę” ── */

-- Kto idzie, ten ma wydarzenie zapisane, więc to jedna kolumna przy zapisie: wyeksportuje się i skasuje razem z nim.
alter table public.saved_events add column going_at timestamptz;
comment on column public.saved_events.going_at is 'Od kiedy ktoś mówi „Idę”. null = tylko zapisane. Kto idzie, widzą jego znajomi; reszta widzi samą liczbę.';

create or replace function public.api_saves_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  what text := private.a_enum(p, 'type', array['venue', 'event']);
  yes boolean := private.a_bool(p, 'saved', true);
  thing text := private.a_key(p, 'id');
  bell boolean := private.a_bool(p, 'remind');
  coming boolean := private.a_bool(p, 'going');
  x public.events;
begin
  perform private.throttle(me);
  perform private.ok();
  if not yes then
    if what = 'venue' then
      delete from public.saved_venues s where s.user_id = me and s.venue_id = thing;
      return '{"saved":false,"remindAt":null}';
    end if;
    delete from public.saved_events s where s.user_id = me and s.event_id = private.to_id(thing);
    return '{"saved":false,"remindAt":null,"going":false}';
  end if;
  if what = 'venue' and private.may_see(thing, me) then
    insert into public.saved_venues (user_id, venue_id) values (me, thing) on conflict do nothing;
    return '{"saved":true,"remindAt":null}';
  elsif what = 'event' and private.event_visible(private.to_id(thing), me) then
    select * into x from public.events e where e.id = private.to_id(thing);
    if coming and (x.cancelled_at is not null or private.event_end(x.starts_at, x.ends_at) <= now()) then
      perform private.fail('expired', jsonb_build_object('at', case when x.cancelled_at is null then private.iso(private.event_end(x.starts_at, x.ends_at)) end));
    end if;
    insert into public.saved_events as s (user_id, event_id, remind, going_at) values (me, x.id, coalesce(bell, true), case when coming then now() end)
    on conflict (user_id, event_id) do update set remind = coalesce(bell, s.remind),
      going_at = case when coming is null then s.going_at when coming then coalesce(s.going_at, now()) end;
  else
    perform private.not_found();
  end if;
  return jsonb_build_object('saved', true, 'remindAt', private.iso(private.remind_of(me, x.id)),
    'going', (select s.going_at is not null from public.saved_events s where s.user_id = me and s.event_id = x.id));
end $$;
select private.expose('saves.set', 'user');

/** Znajomi, którzy mówią „Idę”, najpierw pierwszy. */
create function private.friends_going(e uuid, me uuid) returns table (id uuid, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.going_at from public.saved_events s
   where friends_going.me is not null and s.event_id = friends_going.e and s.going_at is not null
     and private.are_friends(friends_going.me, s.user_id) and not private.is_blocked(friends_going.me, s.user_id)
   order by s.going_at, s.user_id;
$$;
revoke all on function private.friends_going(uuid, uuid) from public, anon, authenticated;

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;
select pg_temp.patch('private.event_card(uuid, uuid, double precision, double precision)', '''remindAt'', private.iso(private.remind_of(me, x.id)))', $new$'remindAt', private.iso(private.remind_of(me, x.id)),
    'going', exists (select 1 from public.saved_events s where s.user_id = me and s.event_id = x.id and s.going_at is not null),
    'goingCount', (select count(*) from public.saved_events s where s.event_id = x.id and s.going_at is not null),
    'friendsGoing', coalesce((select jsonb_agg(private.person(q.id) order by q.at, q.id) from (select g.id, g.at from private.friends_going(x.id, me) g limit 3) q), '[]'))$new$);
select pg_temp.patch('public.api_account_export(jsonb)', '''remind'', z.remind)', '''remind'', z.remind, ''goingSince'', private.iso(z.going_at))');
drop function pg_temp.patch(regprocedure, text, text);

/* ─────────────────────────────────────────────── „Dziś dla Ciebie” ── */

/** Los dnia: z identyfikatora i daty, więc jest taki sam dla każdego i nikt nie kupi sobie lepszego. Ta sama liczba co `lotOf` w pokazie. */
create function private.lot(what text) returns bigint
language plpgsql immutable strict set search_path = '' as $$
declare
  h bigint := 2166136261;
  one text;
begin
  foreach one in array string_to_array(what, null) loop
    h := h # ascii(one);
    -- razy 16777619 = 2^24 + 403, modulo 2^32
    h := (h * 403 + ((h & 255) << 24)) & 4294967295;
  end loop;
  h := h # (h >> 15);
  h := (h * (2246822519 & 65535) + (((h * (2246822519 >> 16)) & 65535) << 16)) & 4294967295;
  h := h # (h >> 13);
  h := (h * (3266489917 & 65535) + (((h * (3266489917 >> 16)) & 65535) << 16)) & 4294967295;
  return h # (h >> 16);
end $$;
revoke all on function private.lot(text) from public, anon, authenticated;

create function public.api_today_cards(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  here text := private.a_town(p);
  lat double precision := private.lat(near);
  lng double precision := private.lng(near);
  tz text := private.zone_in(here);
  today date := (now() at time zone tz)::date;
  stamp text := to_char(today, 'YYYY-MM-DD');
  tomorrow timestamptz := private.wall(today + 1, '00:00', tz);
  likes text[] := array(select i from public.profiles z cross join unnest(z.interests) i where z.id = me order by i collate "C");
  places text[];
  used text[] := '{}';
  coming uuid[];
  later uuid[];
  cards jsonb := '[]';
  x record;
begin
  perform private.ok();
  -- alkoholu nikomu sami nie podsuwamy
  places := array(select v.id from public.venues v where not v.alcohol and v.status = 'verified' and not v.hidden and v.removed_at is null and (here is null or v.town = here)
    order by private.lot(stamp || ':' || v.id));
  coming := array(select e.id from private.coming_events() s join public.events e on e.id = s.id left join public.venues v on v.id = e.venue_id
    where (here is null or coalesce(v.town, e.town) = here) and e.starts_at < private.wall(today + 15, '00:00', tz) order by e.starts_at, e.id);

  -- znajomi: gdzie ktoś jest teraz, a gdy nikt nie mówi, na co się wybiera
  if me is not null then
    with seen as materialized (
      select f.id, n.now ->> 'since' as since, n.now -> 'venue' ->> 'id' as venue
        from private.friends_of(me) f(id) cross join lateral (select private.here_now(f.id, me) as now offset 0) n
       where not private.is_blocked(me, f.id) and private.is_public(n.now -> 'venue' ->> 'id')
         and (here is null or exists (select 1 from public.venues v where v.id = n.now -> 'venue' ->> 'id' and v.town = here))
    )
    select s.id, s.venue, (select count(*) - 1 from seen o where o.venue = s.venue) as others into x from seen s order by s.since desc, s.id limit 1;
    if x.id is not null then
      used := used || x.venue;
      cards := cards || jsonb_build_object('why', 'friends', 'person', private.person(x.id), 'others', x.others, 'venue', private.venue_card(x.venue, me, lat, lng), 'event', null);
    else
      select e.id, e.venue_id as venue, g.id as who, g.others into x
        from unnest(coming) with ordinality c(id, i) join public.events e on e.id = c.id
       cross join lateral (select f.id, count(*) over () - 1 as others from private.friends_going(c.id, me) f order by f.at, f.id limit 1) g
       order by c.i limit 1;
      if x.id is not null then
        used := array_remove(used || x.id::text || x.venue, null);
        cards := cards || jsonb_build_object('why', 'friends', 'person', private.person(x.who), 'others', x.others, 'venue', null, 'event', private.event_card(x.id, me, lat, lng));
      end if;
    end if;
  end if;

  -- wolny stolik dla dwojga: pierwszy od 18:00, a gdy takiego nie ma, pierwszy, jaki dziś został
  for x in select v.id, (now() at time zone v.timezone)::date as day, s.seats, s.stay_min, s.lead_min
             from unnest(places) with ordinality l(id, i) join public.venues v on v.id = l.id join public.booking_settings s on s.venue_id = v.id
            where s.enabled and s.max_party >= 2 and v.id <> all (used) order by l.i
  loop
    continue when not private.takes_bookings(x.id);
    cards := cards || coalesce((select jsonb_build_object('why', 'table', 'venue', private.venue_card(x.id, me, lat, lng), 'date', to_char(x.day, 'YYYY-MM-DD'), 'time', g.slot, 'party', 2)
      from private.slot_starts(x.id, x.day) g
     where g.at >= now() + x.lead_min * interval '1 minute' and x.seats - private.seats_taken(x.id, g.at, g.at + x.stay_min * interval '1 minute') >= 2
     order by g.slot >= '18:00' desc, g.at limit 1), '[]'::jsonb);
    if cards @> '[{"why":"table"}]' then
      used := used || x.id;
      exit;
    end if;
  end loop;

  -- wydarzenie z najbliższych dni: dzisiejsze, a gdy ich nie ma, to najbliższe, stoją już na górze ekranu
  later := array(select e.id from unnest(coming) with ordinality c(id, i) join public.events e on e.id = c.id where e.starts_at >= tomorrow order by c.i);
  if cardinality(later) = cardinality(coming) then later := later[2:]; end if;
  select e.id, e.venue_id as venue into x from public.events e
   where e.id = any (later) and e.id::text <> all (used) and (e.venue_id is null or e.venue_id <> all (used)) order by private.lot(stamp || ':' || e.id) limit 1;
  if x.id is not null then
    used := array_remove(used || x.venue, null);
    cards := cards || jsonb_build_object('why', 'event', 'event', private.event_card(x.id, me, lat, lng));
  end if;

  select v.id into x from unnest(places) with ordinality l(id, i) join public.venues v on v.id = l.id
   where v.listing is null and private.is_fresh(v.public_since) and v.id <> all (used) order by l.i limit 1;
  if x.id is not null then
    used := used || x.id;
    cards := cards || jsonb_build_object('why', 'new', 'venue', private.venue_card(x.id, me, lat, lng));
  end if;

  select v.id into x from unnest(places) with ordinality l(id, i) join public.venues v on v.id = l.id left join (select private.open_now() as id) o on o.id = v.id
   where num_nonnulls(v.phone, v.website, v.instagram, v.facebook, v.google_profile, case when v.email_public then v.email end) > 0 and v.id <> all (used)
   order by o.id is null, l.i limit 1;
  if x.id is not null then
    used := used || x.id;
    cards := cards || jsonb_build_object('why', 'address', 'venue', private.venue_card(x.id, me, lat, lng));
  end if;

  -- czegoś dziś brakuje: to, co lubi, a gdy nic takiego nie ma, co goście oceniają najlepiej
  if jsonb_array_length(cards) < 5 then
    select v.id, k.interest into x from unnest(places) with ordinality l(id, i) join public.venues v on v.id = l.id
     cross join lateral (select (select i from unnest(likes) with ordinality u(i, n) where private.cfg('interests', i, 'kinds') ? v.kind order by n limit 1) as interest, private.rating_of(v.id) as rating offset 0) k
     where v.id <> all (used) and (k.interest is not null or ((k.rating ->> 'average')::numeric >= 4.5 and (k.rating ->> 'count')::integer >= 3))
     order by k.interest is null, l.i limit 1;
    if x.id is not null then
      used := used || x.id;
      cards := cards || jsonb_build_object('why', 'liked', 'interest', x.interest, 'venue', private.venue_card(x.id, me, lat, lng));
    end if;
  end if;

  -- spokojna miejscowość: jeszcze dobre adresy, do trzech kart, każdy innego rodzaju
  while jsonb_array_length(cards) < 3 loop
    select v.id into x from unnest(places) with ordinality l(id, i) join public.venues v on v.id = l.id left join (select private.open_now() as id) o on o.id = v.id
     where num_nonnulls(v.phone, v.website, v.instagram, v.facebook, v.google_profile, case when v.email_public then v.email end) > 0 and v.id <> all (used)
       and not exists (select 1 from public.venues u where u.id = any (used) and u.kind = v.kind)
     order by o.id is null, l.i limit 1;
    exit when x.id is null;
    used := used || x.id;
    cards := cards || jsonb_build_object('why', 'address', 'venue', private.venue_card(x.id, me, lat, lng));
  end loop;

  return jsonb_build_object('date', stamp, 'cards', coalesce((select jsonb_agg(c order by private.lot(stamp || ':' || (c ->> 'why')), i) from jsonb_array_elements(cards) with ordinality e(c, i)), '[]'));
end $$;
select private.expose('today.cards', 'public');
