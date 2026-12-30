-- Miasto: godziny, plan, wizytówki, wydarzenia i powiadomienia (wspólne dla wszystkich plików 001x),
-- a niżej metody konta, skrzynki, miasta, zapisanych, zgłoszeń i podglądu zaproszeń.

/* ─────────────────────────────────────────────────────────── osoba i słowa ── */

create function private.person(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', coalesce(p.name, ''), 'avatar', p.avatar) from public.profiles p where p.id = who;
$$;

/** Nazwy rodzajów, tylko do wyszukiwarki. Te same słowa ma VENUE_KINDS i EVENT_KINDS w business.ts. */
create function private.kind_words(k text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case k
    when 'cafe' then 'Kawiarnia Café Caffetteria' when 'sweets' then 'Słodkie i piekarnia Bakery & sweets Dolci e forno'
    when 'restaurant' then 'Restauracja Restaurant Ristorante' when 'bar' then 'Bar Pub e bar' when 'club' then 'Klub Club'
    when 'culture' then 'Kultura Culture Cultura' when 'shop' then 'Sklep i pracownia Shop & studio Negozio e bottega'
    when 'beauty' then 'Uroda Beauty Bellezza' when 'stay' then 'Nocleg Stay Alloggio'
    when 'music' then 'Muzyka Music Musica' when 'party' then 'Impreza Party Festa' when 'food' then 'Jedzenie Food Cibo'
    when 'art' then 'Sztuka Art Arte' when 'market' then 'Targ Market Mercatino' when 'film' then 'Film'
    when 'workshop' then 'Warsztaty Workshop Laboratorio' else 'Inne Other Altro' end;
$$;

/** Czy w tekście (już bez ogonków) są wszystkie słowa pytania. */
create function private.has_words(t text, q text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select not exists (select 1 from regexp_split_to_table(btrim(private.bare(q)), '\s+') w where w <> '' and strpos(t, w) = 0);
$$;

/* ─────────────────────────────────────────────────────────────── godziny ── */

/** Czy właściciel podał jakiekolwiek godziny. `w` zastępuje tydzień (godziny rezerwacji). */
create function private.has_hours(v text, w jsonb default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venues x cross join lateral jsonb_each(coalesce(w, x.week)) d where x.id = v and d.value <> '[]')
      or exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.ranges <> '[]');
$$;

/**
 * Otwarcia, które zaczynają się w podanych dniach, złączone tam, gdzie się stykają.
 * `w` zastępuje tydzień (godziny rezerwacji), `ignore_closed`: jakby nikt nie wcisnął „Zamknięte dziś”.
 */
create function private.open_spans(v text, day_from date, days integer, w jsonb default null, ignore_closed boolean default false)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with raw as (
    select private.wall(d.d, r ->> 'open', x.timezone) s,
           private.wall(case when r ->> 'close' <= r ->> 'open' then d.d + 1 else d.d end, r ->> 'close', x.timezone) e,
           case when not ignore_closed then x.closed_on end as closed, x.timezone tz
      from public.venues x
     cross join lateral (select day_from + i as d from generate_series(0, days - 1) i) d
      left join public.venue_exceptions ex on ex.venue_id = x.id and ex.date = d.d
     cross join lateral jsonb_array_elements(case when ex.venue_id is not null then ex.ranges
       else coalesce(w, x.week) -> extract(isodow from d.d)::integer::text end) r
     where x.id = v
  ), kept as (
    select s, e, coalesce(s > max(e) over (order by s, e rows between unbounded preceding and 1 preceding), true) as fresh
      from raw where case when closed is null then true else private.work_day(s, tz) <> closed end
  ), runs as (select s, e, count(*) filter (where fresh) over (order by s, e rows unbounded preceding) g from kept)
  select min(s), max(e) from runs group by g order by 1;
$$;

create function private.open_state(v text, at timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x record;
  today date;
  running timestamptz;
  next timestamptz;
  why text;
begin
  select z.timezone, z.closed_on into x from public.venues z where z.id = v;
  if x.timezone is null or not private.has_hours(v) then
    return '{"open":false,"closesAt":null,"opensAt":null,"why":"no_hours"}';
  end if;
  today := (open_state.at at time zone x.timezone)::date;
  select max(o.ends_at) filter (where o.starts_at <= open_state.at and open_state.at < o.ends_at),
         min(o.starts_at) filter (where o.starts_at > open_state.at and o.starts_at <= open_state.at + interval '7 days')
    into running, next from private.open_spans(v, today - 1, 9) o;
  why := case when running is null and x.closed_on is not null and x.closed_on = private.work_day(open_state.at, x.timezone) then 'closed_today'
    when exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.date = today) then 'exception' else 'hours' end;
  return jsonb_build_object('open', running is not null, 'why', why,
    'closesAt', case when running <= open_state.at + interval '7 days' then private.iso(running) end,
    'opensAt', case when running is null then private.iso(next) end);
end $$;

/** Otwarte przez cały czas między dwiema chwilami. */
create function private.open_through(v text, a timestamptz, b timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venues x cross join lateral private.open_spans(v, (a at time zone x.timezone)::date - 1, 3) o
    where x.id = v and o.starts_at <= a and b <= o.ends_at);
$$;

/** Otwarte teraz albo najwyżej tyle minut wcześniej lub później. */
create function private.open_around(v text, at timestamptz, margin_min integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venues x cross join lateral private.open_spans(v, (open_around.at at time zone x.timezone)::date - 1, 3) o
    where x.id = v and o.starts_at - margin_min * interval '1 minute' <= open_around.at and open_around.at <= o.ends_at + margin_min * interval '1 minute');
$$;

/** Wszystkie publiczne lokale otwarte teraz, jednym zapytaniem: mapa i lista pytają o całe miasto naraz. */
create function private.open_now() returns setof text
language sql stable security definer set search_path = '' as $$
  select distinct x.id
    from public.venues x
   cross join lateral (select (now() at time zone x.timezone)::date - i as d from generate_series(0, 1) i) d
    left join public.venue_exceptions ex on ex.venue_id = x.id and ex.date = d.d
   cross join lateral jsonb_array_elements(case when ex.venue_id is not null then ex.ranges else x.week -> extract(isodow from d.d)::integer::text end) r
   cross join lateral (select private.wall(d.d, r ->> 'open', x.timezone) s,
     private.wall(case when r ->> 'close' <= r ->> 'open' then d.d + 1 else d.d end, r ->> 'close', x.timezone) e) o
   where x.status = 'verified' and not x.hidden and x.removed_at is null and o.s <= now() and now() < o.e
     and case when x.closed_on is null then true else private.work_day(o.s, x.timezone) <> x.closed_on end;
$$;

/* ─────────────────────────────────────────────────── kto widzi, jaki plan ── */

create function private.is_public(v text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venues x where x.id = v and x.status = 'verified' and not x.hidden and x.removed_at is null);
$$;

/** Zespół i admin widzą lokal wcześniej niż reszta. */
create function private.may_see(v text, me uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venues x where x.id = v and x.removed_at is null
    and ((x.status = 'verified' and not x.hidden) or private.is_admin(me)
      or exists (select 1 from public.venue_members m where m.venue_id = x.id and m.user_id = me)));
$$;

create function private.plan_of(v text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when q.plan = 'vip' and not private.flag('vip') then 'pro' else q.plan end
    from public.plan_periods q where q.venue_id = v and q.closed_at is null and q.starts_at <= now() and now() < q.ends_at
   order by q.plan = 'vip' desc, q.ends_at desc limit 1), 'base');
$$;
create function private.limits_of(v text) returns jsonb
language sql stable security definer set search_path = '' as $$ select private.cfg('plans', private.plan_of(v)) $$;

create function private.need_flag(k text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.flag(k) then perform private.not_allowed('off'); end if;
end $$;

/* ──────────────────────────────────────────────────────────── wizytówka ── */

create function private.venue_ref(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'slug', coalesce(x.slug, x.id), 'name', x.name, 'kind', coalesce(x.kind, 'other'),
    'cover', (select f.photo from public.venue_photos f where f.venue_id = x.id order by f.pos, f.created_at, f.id limit 1))
    from public.venues x where x.id = v;
$$;

create function private.venue_contact(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.venue_ref(v) || jsonb_build_object('address', coalesce(x.address, ''), 'lat', x.lat, 'lng', x.lng, 'phone', x.phone)
    from public.venues x where x.id = v;
$$;

create function private.takes_bookings(v text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select b.enabled and private.is_public(v) and private.flag('bookings') and (private.limits_of(v) ->> 'bookings')::boolean and private.has_hours(v, b.hours)
    from public.booking_settings b where b.venue_id = v), false);
$$;

/** Oferta na wierzch: żywa i do użycia jeszcze dziś, najtańsza, potem najnowsza. */
create function private.first_offer(v text, me uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  o record;
  tz text;
  today date;
  day_end timestamptz;
  known boolean;
begin
  if not exists (select 1 from public.offers f where f.venue_id = v and f.published_at is not null and f.removed_at is null) then
    return null;
  end if;
  select x.timezone into tz from public.venues x where x.id = v;
  today := (now() at time zone tz)::date;
  day_end := private.wall(private.work_day(now(), tz) + 1, private.cfg_text('day_starts'), tz);
  known := private.has_hours(v);
  for o in
    select f.id, f.time_window from public.offers f where f.id in (select private.visible_offers(v, me)) order by f.cost, f.created_at desc, f.id desc
  loop
    if private.offer_status(o.id) = 'live' and exists (
      select 1
        from (select now() s, day_end e where o.time_window is null or o.time_window = 'null'
              union all
              select private.wall(today + i, o.time_window ->> 'from', tz),
                     private.wall(today + i + case when o.time_window ->> 'to' <= o.time_window ->> 'from' then 1 else 0 end, o.time_window ->> 'to', tz)
                from generate_series(-1, 1) i where o.time_window -> 'days' @> to_jsonb(extract(isodow from today + i)::integer)) w
        join (select now() s, day_end e where not known
              union all select h.starts_at, h.ends_at from private.open_spans(v, today - 1, 3) h where known) h
          on greatest(w.s, h.s, now()) < least(day_end, w.e, h.e)) then
      return o.id;
    end if;
  end loop;
  return null;
end $$;

/** Żywe relacje lokalu, od najstarszej, tyle, ile mieści plan. */
create function private.live_stories(v text) returns setof public.stories
language sql stable security definer set search_path = '' as $$
  select q.* from (
    select s.* from public.stories s
     where s.venue_id = v and s.removed_at is null and s.published_at <= now() and s.expires_at > now() and private.flag('stories')
     order by s.published_at desc, s.id desc limit (private.limits_of(v) ->> 'liveStories')::integer) q
   order by q.published_at, q.id;
$$;

create function private.rating_of(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) > 0 and private.flag('reviews') then jsonb_build_object('average', round(avg(r.stars), 1), 'count', count(*)) end
    from public.reviews r where r.venue_id = v and r.removed_at is null;
$$;

create function private.venue_card(v text, me uuid, lat double precision default null, lng double precision default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.venues;
  shown boolean;
  offer uuid;
  seen record;
begin
  select * into x from public.venues z where z.id = v;
  if x.id is null then
    return null;
  end if;
  shown := x.status = 'verified' and not x.hidden and x.removed_at is null;
  offer := case when shown then private.first_offer(v, me) end;
  select count(*) as n, count(w.story_id) as mine into seen
    from private.live_stories(v) s left join public.story_views w on w.story_id = s.id and w.user_id = me where shown;
  return private.venue_ref(v) || jsonb_build_object(
    'tagline', x.tagline, 'address', coalesce(x.address, ''), 'district', x.district, 'lat', x.lat, 'lng', x.lng,
    'priceLevel', x.price_level, 'moods', to_jsonb(x.moods), 'open', private.open_state(v), 'rating', private.rating_of(v),
    'distanceM', private.dist(venue_card.lat, venue_card.lng, x.lat, x.lng),
    'offer', (select jsonb_build_object('id', o.id, 'title', o.title, 'cost', o.cost) from public.offers o where o.id = offer),
    'stories', case when seen.n = 0 then 'none' when seen.n = seen.mine then 'seen' else 'new' end,
    'takesBookings', private.takes_bookings(v), 'sponsored', (private.limits_of(v) ->> 'sponsored')::boolean,
    'saved', exists (select 1 from public.saved_venues s where s.user_id = me and s.venue_id = v),
    'visits', (select count(*) from public.taps t where t.user_id = me and t.venue_id = v));
end $$;

/* ──────────────────────────────────────────────────────────── wydarzenia ── */

/** Bez podanego końca wydarzenie trwa cztery godziny. */
create function private.event_end(starts timestamptz, ends timestamptz) returns timestamptz
language sql immutable parallel safe set search_path = '' as $$ select coalesce(ends, starts + interval '4 hours') $$;

/** Widać też minione i odwołane: link do nich dalej się otwiera. */
create function private.event_visible(e uuid, me uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare x public.events;
begin
  select * into x from public.events z where z.id = e;
  if x.id is null or x.removed_at is not null then
    return false;
  elsif x.venue_id is null then
    return true;
  elsif not private.is_public(x.venue_id) then
    return false;
  elsif x.cancelled_at is not null or private.event_end(x.starts_at, x.ends_at) <= now() then
    return true;
  end if;
  -- mniejszy plan pokazuje najnowsze, reszta czeka
  return (select count(*) from public.events o where o.venue_id = x.venue_id and o.removed_at is null and o.cancelled_at is null
    and private.event_end(o.starts_at, o.ends_at) > now() and (o.created_at, o.id) > (x.created_at, x.id)) < (private.limits_of(x.venue_id) ->> 'upcomingEvents')::integer;
end $$;

create function private.event_card(e uuid, me uuid, lat double precision default null, lng double precision default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', x.id, 'title', coalesce(x.title, jsonb_build_object('pl', x.title_pl, 'en', x.title_en, 'it', x.title_it)), 'kind', coalesce(x.kind, 'other'),
    'startsAt', private.iso(x.starts_at), 'endsAt', private.iso(x.ends_at), 'priceGrosze', x.price_grosze,
    'venue', private.venue_ref(x.venue_id), 'place', p.place,
    'distanceM', private.dist(event_card.lat, event_card.lng, (p.place ->> 'lat')::double precision, (p.place ->> 'lng')::double precision),
    'cover', x.cover, 'cancelled', x.cancelled_at is not null,
    'saved', exists (select 1 from public.saved_events s where s.user_id = me and s.event_id = x.id))
    from public.events x
    left join public.venues v on v.id = x.venue_id
   cross join lateral (select case
     when x.venue_id is not null then jsonb_build_object('name', v.name, 'address', coalesce(v.address, ''), 'lat', v.lat, 'lng', v.lng)
     else jsonb_build_object('name', coalesce(x.spot ->> 'name', x.place, ''), 'address', coalesce(x.spot ->> 'address', ''),
       'lat', coalesce(x.spot -> 'lat', private.cfg('city', 'center', 'lat')), 'lng', coalesce(x.spot -> 'lng', private.cfg('city', 'center', 'lng'))) end as place) p
   where x.id = e;
$$;

/* ─────────────────────────────────────────────────────────── powiadomienia ── */

/** Wzór z {nawiasami}. Wartość w trzech językach ({pl,en,it}) trafia do odbiorcy w jego języku. */
create function private.fill(template text, vars jsonb, lang text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  rest text := template;
  done text := '';
  m text[];
  x text;
begin
  loop
    m := regexp_match(rest, '^([^{]*)\{(\w+)\}(.*)$');
    exit when m is null;
    x := coalesce(case when jsonb_typeof(vars -> m[2]) = 'object' then coalesce(nullif(vars -> m[2] ->> lang, ''), vars -> m[2] ->> 'pl') else vars ->> m[2] end, '');
    if m[2] = 'text' then
      x := btrim(regexp_replace(x, '\s+', ' ', 'g'));
      if char_length(x) > 120 then x := rtrim(left(x, 119)) || '…'; end if;
    end if;
    done := done || m[1] || x;
    rest := m[3];
  end loop;
  return btrim(regexp_replace(regexp_replace(done || rest, '\s{2,}', ' ', 'g'), '(^|\s)\.(?=\s|$)', '', 'g'));
end $$;

/** „5 sty” w trzech językach naraz, gotowe do `vars`. */
create function private.short_date(at timestamptz, tz text default 'Europe/Warsaw') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(k, extract(day from short_date.at at time zone tz) || ' '
    || (private.cfg('months', k) ->> (extract(month from short_date.at at time zone tz)::integer - 1))) from unnest(array['pl', 'en', 'it']) k;
$$;

/**
 * Wiadomość do skrzynki i dzwonek, gdy osoba go chce.
 *   v          lokal: potrzebny wiadomościom zespołu, bo każdy ma własny przełącznik na lokal
 *   show_at    kiedy ma się pokazać (decyzje admina czekają na „Cofnij”), decision = wiersz kolejki
 *   ring_until po tej chwili już nie dzwonimy
 * Z rozmowy w pokoju jest jeden wpis na pokój i jeden dzwonek, dopóki osoba nie zajrzy.
 */
create function private.notify(who uuid, kind text, vars jsonb, link jsonb, v text default null,
  show_at timestamptz default now(), decision uuid default null, ring_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  t jsonb := private.cfg('notifications', kind);
  topic text := t ->> 'topic';
  room uuid := case when link ->> 'to' = 'room' then (link ->> 'roomId')::uuid end;
  rings boolean;
  waiting boolean := false;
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
  if kind = 'room_message' then
    select z.read_at is null into waiting from public.notifications z where z.user_id = who and z.room_id = room and z.kind = 'room_message';
  end if;
  insert into public.notifications as z (user_id, kind, title, body, link, visible_at, venue_id, room_id, decision_id, expires_at)
  values (who, notify.kind, private.fill(t -> 'title' ->> p.locale, vars, p.locale), private.fill(t -> 'body' ->> p.locale, vars, p.locale),
    notify.link, show_at, v, room, decision, ring_until)
  on conflict (user_id, room_id) where kind = 'room_message' do update
     set title = excluded.title, body = excluded.body, at = now(), visible_at = excluded.visible_at, read_at = null
  returning z.id into n;
  if rings and not coalesce(waiting, false) then
    insert into public.push_outbox (notification_id, token, not_before)
    select n, k.token, show_at from public.push_tokens k where k.user_id = who;
  end if;
end $$;

/** Do wszystkich z zespołu. `owners_only`: pieniądze i decyzje o lokalu. */
create function private.notify_team(v text, kind text, vars jsonb, link jsonb, owners_only boolean default false,
  show_at timestamptz default now(), decision uuid default null) returns void
language sql volatile security definer set search_path = '' as $$
  select private.notify(m.user_id, notify_team.kind, vars, notify_team.link, v, show_at, decision)
    from public.venue_members m where m.venue_id = v and (not owners_only or m.role = 'owner');
$$;

create function private.notify_admins(queue_kind text) returns void
language sql volatile security definer set search_path = '' as $$
  select private.notify(a.user_id, 'admin_queue_new', jsonb_build_object('text', private.cfg('queue_kinds', queue_kind)), '{"to":"admin_queue"}')
    from public.app_admins a join public.profiles p on p.id = a.user_id where p.blocked_at is null;
$$;
