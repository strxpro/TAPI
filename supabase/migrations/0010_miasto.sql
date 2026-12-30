-- Miasto: godziny, plan, wizytówki, wydarzenia i powiadomienia (wspólne dla wszystkich plików 001x),
-- a niżej metody konta, skrzynki, miasta, zapisanych, zgłoszeń i podglądu zaproszeń.
--
-- Krótkie funkcje są w plpgsql celowo: pamięta plan zapytania. Ta sama treść w `language sql` układałaby go od nowa
-- przy każdym lokalu i lista miasta trwałaby sekundy.

/* ─────────────────────────────────────────────────────────── osoba i słowa ── */

create function private.person(who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object('id', p.id, 'name', coalesce(p.name, ''), 'avatar', p.avatar) from public.profiles p where p.id = who);
end $$;

/** Obcy widzą samo imię. */
create function private.stranger_name(who uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select coalesce((select split_part(regexp_replace(btrim(p.name), '\s+', ' ', 'g'), ' ', 1) from public.profiles p where p.id = who), ''));
end $$;

/** Nazwy rodzajów, tylko do wyszukiwarki: VENUE_KINDS i EVENT_KINDS z business.ts we wszystkich językach. */
create function private.kind_words(k text) returns text
language sql stable parallel safe set search_path = '' as $$
  select coalesce((select string_agg(distinct w.value, ' ') from public.app_config c cross join lateral jsonb_each_text(c.value -> k) w
    where c.key in ('venue_kinds', 'event_kinds') and jsonb_typeof(c.value -> k) = 'object'), '');
$$;

/** Czy w tekście (już bez ogonków) są wszystkie słowa pytania. */
create function private.has_words(t text, q text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select not exists (select 1 from regexp_split_to_table(btrim(private.bare(q)), '\s+') w where w <> '' and strpos(t, w) = 0);
$$;

/* ─────────────────────────────────────────────────────────────── godziny ── */

/** Czy właściciel podał jakiekolwiek godziny. `w` zastępuje tydzień (godziny rezerwacji). */
create function private.has_hours(v text, w jsonb default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select exists (select 1 from public.venues x cross join lateral jsonb_each(coalesce(w, x.week)) d where x.id = v and d.value <> '[]')
      or exists (select 1 from public.venue_exceptions e where e.venue_id = v and e.ranges <> '[]'));
end $$;

-- Bez `set search_path` i `security definer`, żeby Postgres wkleił ją w zapytanie: liczy się tysiące razy na listę.
/** Zakresy jednego dnia jako chwile: wyjątek zastępuje dzień tygodnia, `closed` = dzień pracy z „Zamknięte dziś”. */
create function private.day_ranges(v text, w jsonb, closed date, tz text, d date) returns table (s timestamptz, e timestamptz)
language sql stable as $$
  select o.s, o.e
    from (select 1) one
    left join public.venue_exceptions ex on ex.venue_id = v and ex.date = d
   cross join lateral jsonb_array_elements(case when ex.venue_id is not null then ex.ranges else w -> extract(isodow from d)::integer::text end) r
   cross join lateral (select private.wall(d, r ->> 'open', tz) as s,
     private.wall(case when r ->> 'close' <= r ->> 'open' then d + 1 else d end, r ->> 'close', tz) as e) o
   where case when closed is null then true else private.work_day(o.s, tz) <> closed end;
$$;

/**
 * Otwarcia, które zaczynają się w podanych dniach, złączone tam, gdzie się stykają.
 * `w` zastępuje tydzień (godziny rezerwacji), `ignore_closed`: jakby nikt nie wcisnął „Zamknięte dziś”.
 */
create function private.open_spans(v text, day_from date, days integer, w jsonb default null, ignore_closed boolean default false)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with raw as (
    select o.s, o.e from public.venues x cross join lateral generate_series(0, days - 1) i
     cross join lateral private.day_ranges(x.id, coalesce(w, x.week), case when not ignore_closed then x.closed_on end, x.timezone, day_from + i) o
     where x.id = v
  ), kept as (
    select s, e, coalesce(s > max(e) over (order by s, e rows between unbounded preceding and 1 preceding), true) as fresh from raw
  ), runs as (select s, e, count(*) filter (where fresh) over (order by s, e rows unbounded preceding) g from kept)
  select min(s), max(e) from runs group by g order by 1;
end $$;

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
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select exists (select 1 from public.venues x cross join lateral private.open_spans(v, (a at time zone x.timezone)::date - 1, 3) o
    where x.id = v and o.starts_at <= a and b <= o.ends_at));
end $$;

/** Otwarte teraz albo najwyżej tyle minut wcześniej lub później. */
create function private.open_around(v text, at timestamptz, margin_min integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select exists (select 1 from public.venues x cross join lateral private.open_spans(v, (open_around.at at time zone x.timezone)::date - 1, 3) o
    where x.id = v and o.starts_at - margin_min * interval '1 minute' <= open_around.at and open_around.at <= o.ends_at + margin_min * interval '1 minute'));
end $$;

/** Wszystkie publiczne lokale otwarte teraz, jednym zapytaniem: mapa i lista pytają o całe miasto naraz. */
create function private.open_now() returns setof text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select distinct x.id
    from public.venues x cross join lateral generate_series(0, 1) i
   cross join lateral private.day_ranges(x.id, x.week, x.closed_on, x.timezone, (now() at time zone x.timezone)::date - i) o
   where x.status = 'verified' and not x.hidden and x.removed_at is null and o.s <= now() and now() < o.e;
end $$;

/* ─────────────────────────────────────────────────── kto widzi, jaki plan ── */

create function private.is_public(v text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select exists (select 1 from public.venues x where x.id = v and x.status = 'verified' and not x.hidden and x.removed_at is null));
end $$;

/** Zespół i admin widzą lokal wcześniej niż reszta. */
create function private.may_see(v text, me uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select exists (select 1 from public.venues x where x.id = v and x.removed_at is null
    and ((x.status = 'verified' and not x.hidden) or private.is_admin(me)
      or exists (select 1 from public.venue_members m where m.venue_id = x.id and m.user_id = me))));
end $$;

create function private.plan_of(v text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select coalesce((select case when q.plan = 'vip' and not private.flag('vip') then 'pro' else q.plan end
    from public.plan_periods q where q.venue_id = v and q.closed_at is null and q.starts_at <= now() and now() < q.ends_at
   order by q.plan = 'vip' desc, q.ends_at desc limit 1), 'base'));
end $$;
create function private.limits_of(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select private.cfg('plans', private.plan_of(v)));
end $$;

create function private.need_flag(k text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.flag(k) then perform private.not_allowed('off'); end if;
end $$;

/* ──────────────────────────────────────────────────────────── wizytówka ── */

create function private.venue_ref(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object('id', x.id, 'slug', coalesce(x.slug, x.id), 'name', x.name, 'kind', coalesce(x.kind, 'other'),
    'cover', (select f.photo from public.venue_photos f where f.venue_id = x.id order by f.pos, f.created_at, f.id limit 1))
    from public.venues x where x.id = v);
end $$;

create function private.venue_contact(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select private.venue_ref(v) || jsonb_build_object('address', coalesce(x.address, ''), 'lat', x.lat, 'lng', x.lng, 'phone', x.phone)
    from public.venues x where x.id = v);
end $$;

create function private.takes_bookings(v text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select coalesce((select b.enabled and private.is_public(v) and private.flag('bookings') and (private.limits_of(v) ->> 'bookings')::boolean and private.has_hours(v, b.hours)
    from public.booking_settings b where b.venue_id = v), false));
end $$;

/**
 * Oferta na wierzch każdego lokalu: żywa i do użycia jeszcze dziś, najtańsza, potem najnowsza.
 * Liczy całe miasto jednym zapytaniem, bo mapa i lista pytają o wszystkie lokale naraz.
 */
create function private.first_offers(only_venue text default null) returns table (venue_id text, offer_id uuid)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  plans constant jsonb := private.cfg('plans');
  starts constant text := private.cfg_text('day_starts');
begin
  return query
  with town as materialized (
    select x.id, x.timezone tz, x.week, x.closed_on, private.plan_of(x.id) as plan, (now() at time zone x.timezone)::date as today,
           private.wall(private.work_day(now(), x.timezone) + 1, starts, x.timezone) as day_end
      -- całe miasto albo jeden lokal: osobne gałęzie, żeby o jeden lokal zapytać indeks, a nie czytać całe tabele
      from (select z.* from public.venues z where only_venue is null and z.status = 'verified' and not z.hidden and z.removed_at is null
            union all select z.* from public.venues z where z.id = only_venue) x
  ), held as (
    select f.id, f.venue_id, f.cost, f.created_at, f.valid_from, row_number() over (partition by f.venue_id order by f.created_at desc, f.id desc) as place
      from (select o.* from public.offers o where only_venue is null union all select o.* from public.offers o where o.venue_id = only_venue) f
     where private.offer_holds(f)
  ), ranked as (
    select t.id, t.tz, t.week, t.closed_on, t.today, t.day_end, o.ids
      from town t join (select h.venue_id, array_agg(h.id order by h.cost, h.created_at desc, h.id desc) as ids
        from held h join town x on x.id = h.venue_id
       where h.place <= (plans -> x.plan ->> 'activeOffers')::integer and (h.valid_from is null or h.valid_from <= now()) group by h.venue_id) o on o.venue_id = t.id
  )
  -- Od najtańszej, do pierwszej, którą da się dziś odebrać: zapas i godziny są drogie, więc tylko tyle, ile trzeba.
  select t.id, z.id from ranked t cross join lateral (
    select o.id from (select f.id, f.stock, nullif(f.time_window, 'null') as win, f.venue_id, t.tz, t.week, t.closed_on, t.today, t.day_end, u.n
      from unnest(t.ids) with ordinality u(id, n) join public.offers f on f.id = u.id) o
     where (o.stock is null or private.offer_left(o.id) > 0)
       and exists (
         select 1
           from (select now() s, o.day_end e where o.win is null
                 union all
                 select private.wall(o.today + i, o.win ->> 'from', o.tz),
                        private.wall(o.today + i + case when o.win ->> 'to' <= o.win ->> 'from' then 1 else 0 end, o.win ->> 'to', o.tz)
                   from generate_series(-1, 1) i where o.win -> 'days' @> to_jsonb(extract(isodow from o.today + i)::integer)) w
           join (select h.s, h.e from generate_series(-1, 1) i cross join lateral private.day_ranges(o.venue_id, o.week, o.closed_on, o.tz, o.today + i) h
                 union all select now(), o.day_end where not private.has_hours(o.venue_id)) h
             on greatest(w.s, h.s, now()) < least(o.day_end, w.e, h.e))
     order by o.n limit 1) z;
end $$;
create function private.first_offer(v text, me uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin return (select f.offer_id from private.first_offers(v) f); end $$;

/** Żywe relacje lokalu, od najstarszej, tyle, ile mieści plan. */
create function private.live_stories(v text) returns setof public.stories
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select q.* from (
    select s.* from public.stories s
     where s.venue_id = v and s.removed_at is null and s.published_at <= now() and s.expires_at > now() and private.flag('stories')
     order by s.published_at desc, s.id desc limit (private.limits_of(v) ->> 'liveStories')::integer) q
   order by q.published_at, q.id;
end $$;

create function private.rating_of(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select case when count(*) > 0 and private.flag('reviews') then jsonb_build_object('average', round(avg(r.stars), 1), 'count', count(*)) end
    from public.reviews r where r.venue_id = v and r.removed_at is null);
end $$;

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
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select jsonb_build_object(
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
   where x.id = e);
end $$;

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

/** „5 sty” w trzech językach naraz, gotowe do `vars`. Dalej niż pół roku także z rokiem: „do 30 gru” brzmi jak dziś. */
create function private.short_date(at timestamptz, tz text default 'Europe/Warsaw') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(k, extract(day from short_date.at at time zone tz) || ' '
    || (private.cfg('months', k) ->> (extract(month from short_date.at at time zone tz)::integer - 1))
    || case when abs(extract(epoch from short_date.at - now())) > 180 * 86400 then ' ' || extract(year from short_date.at at time zone tz) else '' end)
    from unnest(array['pl', 'en', 'it']) k;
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
#variable_conflict use_column
declare
  p public.profiles;
  t jsonb := private.cfg('notifications', notify.kind);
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

/* ═════════════════════════════════════════════════════════════ wyszukiwanie ═══ */

/** Słowa lokalu dla wyszukiwarki, razem z daniami z menu. */
create function private.search_words(x public.venues) returns text
language sql stable security definer set search_path = '' as $$
  select private.bare(concat_ws(' · ', x.name, private.kind_words(coalesce(x.kind, 'other')), x.district,
    x.tagline ->> 'pl', x.tagline ->> 'en', x.tagline ->> 'it',
    (select string_agg(concat_ws(' · ', i.name ->> 'pl', i.name ->> 'en', i.name ->> 'it'), ' · ') from public.menu_items i where i.venue_id = x.id)));
$$;
create function private.keep_search() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.search := private.search_words(new);
  return new;
end $$;
create trigger venues_search before insert or update of name, kind, district, tagline on public.venues
  for each row execute function private.keep_search();

-- Raz na polecenie, nie raz na danie: wczytanie karty to nawet 300 wierszy naraz.
create function private.keep_menu_search() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.venues x set search = private.search_words(x)
   where x.id in (select r.venue_id from rows r) and x.search is distinct from private.search_words(x);
  return null;
end $$;
create trigger menu_items_search_new after insert on public.menu_items
  referencing new table as rows for each statement execute function private.keep_menu_search();
create trigger menu_items_search_changed after update on public.menu_items
  referencing new table as rows for each statement execute function private.keep_menu_search();
create trigger menu_items_search_gone after delete on public.menu_items
  referencing old table as rows for each statement execute function private.keep_menu_search();
update public.venues x set search = private.search_words(x);

create index saved_venues_when on public.saved_venues (user_id, saved_at desc);
create index venues_public on public.venues (id) where status = 'verified' and not hidden and removed_at is null;

/* ═════════════════════════════════════════════════════════ konto i skrzynka ═══ */

create function private.me_view(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.person(p.id) || jsonb_build_object(
    'email', coalesce(p.email, ''), 'locale', p.locale, 'interests', to_jsonb(p.interests), 'createdAt', private.iso(p.created_at),
    'termsAccepted', p.terms_version is not distinct from private.cfg_text('terms', 'guest'), 'offersConsent', p.offers_consent,
    'privacy', jsonb_build_object('friendsSeeVisits', p.friends_see_visits, 'inFriendsRanking', p.in_friends_ranking),
    'isAdmin', private.is_admin(p.id),
    'blocked', case when p.blocked_at is not null then
      jsonb_build_object('reason', coalesce(p.blocked_reason, 'other'), 'text', coalesce(p.blocked_text, ''), 'at', private.iso(p.blocked_at)) end,
    'deletion', case when p.deletion_at is not null then
      jsonb_build_object('requestedAt', private.iso(p.deletion_at), 'dueAt', private.iso(p.deletion_due_at)) end)
    from public.profiles p where p.id = who;
$$;

create function private.unread_of(who uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.notifications n where n.user_id = who and n.read_at is null and n.visible_at <= now();
$$;

create function private.session_view(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'me', private.me_view(who),
    'hasVenues', exists (select 1 from public.venue_members m join public.venues v on v.id = m.venue_id where m.user_id = who and v.removed_at is null)
      or exists (select 1 from public.venue_applications a join public.venues v on v.id = a.venue_id where a.user_id = who and a.status = 'open' and v.removed_at is null),
    'unread', private.unread_of(who),
    'flags', (select jsonb_object_agg(f.key, f.is_on) from public.feature_flags f),
    'terms', private.cfg('terms'),
    'now', private.iso(now()));
$$;

create function public.api_session_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.viewer();
begin
  -- raz na dziesięć minut wystarczy, żeby admin wiedział, kto jeszcze zagląda
  update public.profiles x set last_seen_at = now() where x.id = me and (x.last_seen_at is null or x.last_seen_at < now() - interval '10 minutes');
  return private.session_view(me);
end $$;
select private.expose('session.get', 'public');

create function public.api_profile_accept_terms(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  lang text := private.a_enum(p, 'locale', array['pl', 'en', 'it']);
  adult boolean := private.a_bool(p, 'age16', true);
  offers boolean := private.a_bool(p, 'offersConsent', true);
  typed text;
  now_is text := private.cfg_text('terms', 'guest');
begin
  perform private.throttle(me);
  if adult = false then perform private.bad('age16', 'unknown'); end if;
  typed := private.a_line(p, 'name', private.cfg_int('text', 'personName'), not exists (select 1 from public.profiles x where x.id = me and x.name <> ''));
  perform private.ok();
  if p ->> 'version' is distinct from now_is then
    perform private.conflict('changed');
  end if;
  -- powtórka po zgubionej odpowiedzi nie dopisuje drugiej zgody
  insert into public.consents (user_id, kind, granted, version)
  select me, k.kind, k.yes, now_is from public.profiles x, (values ('terms', true), ('age16', true), ('offers', offers)) k(kind, yes)
   where x.id = me and (x.terms_version is distinct from now_is or (k.kind = 'offers' and x.offers_consent is distinct from offers));
  update public.profiles x set terms_version = now_is, terms_at = case when x.terms_version = now_is then x.terms_at else now() end,
    locale = lang, offers_consent = offers, name = coalesce(typed, x.name) where x.id = me;
  return private.session_view(me);
end $$;
select private.expose('profile.acceptTerms', 'user');

create function public.api_profile_update(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  typed text;
  lang text;
  liked text[];
  secret jsonb := case when jsonb_typeof(p -> 'privacy') = 'object' then p -> 'privacy' else '{}' end;
  sees boolean := private.a_bool(secret, 'friendsSeeVisits', false, 'privacy.friendsSeeVisits');
  ranked boolean := private.a_bool(secret, 'inFriendsRanking', false, 'privacy.inFriendsRanking');
  old text;
begin
  perform private.throttle(me);
  if p ? 'name' then typed := private.a_line(p, 'name', private.cfg_int('text', 'personName'), true); end if;
  if p ? 'locale' then lang := private.a_enum(p, 'locale', array['pl', 'en', 'it']); end if;
  if p ? 'interests' then
    liked := private.a_enums(p, 'interests', array(select jsonb_object_keys(private.cfg('interests'))));
    if liked is null then perform private.bad('interests', 'unknown'); end if;
  end if;
  perform private.ok();
  perform private.lock_person(me);
  select x.avatar into old from public.profiles x where x.id = me;
  -- to samo zdjęcie wysłane drugi raz nie jest nowe
  if p ->> 'avatar' is not null and p ->> 'avatar' is distinct from old and not coalesce(private.owns_file(p ->> 'avatar', 'avatar', me), false) then
    perform private.invalid('avatar', 'unknown');
  end if;
  update public.profiles x set name = coalesce(typed, x.name), locale = coalesce(lang, x.locale), interests = coalesce(liked, x.interests),
    friends_see_visits = coalesce(sees, x.friends_see_visits), in_friends_ranking = coalesce(ranked, x.in_friends_ranking),
    avatar = case when p ? 'avatar' then p ->> 'avatar' else x.avatar end where x.id = me;
  return private.me_view(me);
end $$;
select private.expose('profile.update', 'user');

create function public.api_profile_set_offers_consent(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  yes boolean := private.a_bool(p, 'granted', true);
begin
  perform private.throttle(me);
  perform private.ok();
  update public.profiles x set offers_consent = yes where x.id = me and x.offers_consent <> yes;
  if found then
    insert into public.consents (user_id, kind, granted, version) values (me, 'offers', yes, private.cfg_text('terms', 'guest'));
  end if;
  return private.me_view(me);
end $$;
select private.expose('profile.setOffersConsent', 'user');

create function public.api_push_register(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  phone text := private.a_line(p, 'token', 300, true, 10);
  os text := private.a_enum(p, 'platform', array['ios', 'android']);
begin
  perform private.throttle(me);
  perform private.ok();
  -- telefon zmienił właściciela: to, co czekało na poprzedniego, nie może zadzwonić u nowego
  delete from public.push_outbox o using public.notifications n
   where o.token = phone and o.state = 'waiting' and n.id = o.notification_id and n.user_id <> me;
  insert into public.push_tokens as t (token, user_id, platform) values (phone, me, os)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  -- Nikt nie ma stu telefonów, a każda wiadomość idzie na każdy z nich.
  delete from public.push_tokens t where t.user_id = me and t.token <> phone and t.token not in (
    select x.token from public.push_tokens x where x.user_id = me and x.token <> phone order by x.updated_at desc, x.token limit 9);
  return '{"ok":true}';
end $$;
select private.expose('push.register', 'user');

create function public.api_push_unregister(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(true);
begin
  delete from public.push_tokens t where t.token = p ->> 'token' and t.user_id = me;
  return '{"ok":true}';
end $$;
select private.expose('push.unregister', 'user');

create function public.api_inbox_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  c record := private.a_cur(p);
  size integer := private.a_limit(p);
  items jsonb;
  cursor text;
begin
  perform private.ok();
  with found as (
    select n.*, row_number() over (order by n.visible_at desc, n.id desc) i from public.notifications n
     where n.user_id = me and n.visible_at <= now() and (c.at is null or (n.visible_at, n.id) < (c.at, private.to_id(c.id)))
     order by n.visible_at desc, n.id desc limit size + 1)
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'title', f.title, 'body', f.body, 'at', private.iso(f.visible_at),
           'read', f.read_at is not null, 'link', f.link) order by f.i) filter (where f.i <= size), '[]'),
         case when count(*) > size then max(private.cur(f.visible_at, f.id::text)) filter (where f.i = size) end
    into items, cursor from found f;
  return jsonb_build_object('items', items, 'cursor', cursor);
end $$;
select private.expose('inbox.list', 'user');

create function public.api_inbox_mark_read(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(true);
begin
  perform private.throttle(me);
  if jsonb_typeof(p -> 'ids') = 'array' then
    update public.notifications n set read_at = now() where n.user_id = me and n.read_at is null and n.visible_at <= now()
       and n.id in (select private.to_id(x) from jsonb_array_elements_text(p -> 'ids') x);
  elsif p ->> 'ids' = 'all' then
    update public.notifications n set read_at = now() where n.user_id = me and n.read_at is null and n.visible_at <= now();
  else
    perform private.invalid('ids', 'format');
  end if;
  return jsonb_build_object('unread', private.unread_of(me));
end $$;
select private.expose('inbox.markRead', 'user');

create function private.prefs_of(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('bookings', x.notify_bookings, 'points', x.notify_points, 'social', x.notify_social) from public.profiles x where x.id = who;
$$;
create function public.api_inbox_prefs(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin return private.prefs_of(private.me()); end $$;
select private.expose('inbox.prefs', 'user');

create function public.api_inbox_set_prefs(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  b boolean := private.a_bool(p, 'bookings');
  t boolean := private.a_bool(p, 'points');
  s boolean := private.a_bool(p, 'social');
begin
  perform private.throttle(me);
  perform private.ok();
  update public.profiles x set notify_bookings = coalesce(b, x.notify_bookings), notify_points = coalesce(t, x.notify_points),
    notify_social = coalesce(s, x.notify_social) where x.id = me;
  return private.prefs_of(me);
end $$;
select private.expose('inbox.setPrefs', 'user');

/* ═══════════════════════════════════════════════════════════════════ miasto ═══ */

create function private.lat(place jsonb) returns double precision
language sql immutable parallel safe as $$ select (place ->> 'lat')::double precision $$;
create function private.lng(place jsonb) returns double precision
language sql immutable parallel safe as $$ select (place ->> 'lng')::double precision $$;

/** Liczba z filtra. 0 i brak znaczą „bez filtra”. */
create function private.a_filter(p jsonb, k text) returns numeric
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p -> k) = 'number' then nullif((p ->> k)::numeric, 0) end;
$$;

/**
 * Kolejność „Miasta”: otwarte, to, co osoba lubi, oferta, blisko. Wyróżniony (płatny) lokal stoi tylko
 * na początku strony, najwyżej jeden; pozostałe płatne idą zwyczajnie, gdy skończą się inne.
 */
create function private.smart_order(paid text[], rest text[], size integer, out ids text[], out marked text[])
language plpgsql immutable set search_path = '' as $$
declare
  a integer := 1;
  b integer := 1;
  n integer := 0;
  total integer := cardinality(paid) + cardinality(rest);
begin
  ids := '{}';
  marked := '{}';
  while n < total loop
    if a <= cardinality(paid) and n % size = 0 then
      ids := ids || paid[a];
      marked := marked || paid[a];
      a := a + 1;
    elsif b <= cardinality(rest) then
      ids := ids || rest[b];
      b := b + 1;
    else
      ids := ids || paid[a];
      a := a + 1;
    end if;
    n := n + 1;
  end loop;
end $$;

create function public.api_venues_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  way text := coalesce(private.a_enum(p, 'sort', array['smart', 'near', 'rating', 'new'], false), 'smart');
  kinds text[] := nullif(private.a_enums(p, 'kinds', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']), '{}');
  tastes text[] := nullif(private.a_enums(p, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']), '{}');
  within numeric := private.a_filter(p, 'withinM');
  dear numeric := private.a_filter(p, 'maxPriceLevel');
  q text := left(coalesce(p ->> 'q', ''), 100);
  only_open boolean := coalesce(p -> 'openNow' = 'true', false);
  only_offer boolean := coalesce(p -> 'hasOffer' = 'true', false);
  only_booking boolean := coalesce(p -> 'takesBookings' = 'true', false);
  liked text[];
  paid text[];
  rest text[];
  ids text[];
  marked text[];
  pg record;
begin
  if way = 'near' and near is null then perform private.bad('near', 'required'); end if;
  perform private.ok();
  select x.interests into liked from public.profiles x where x.id = me;
  with city as (
    select x.id, x.kind, x.lat, x.lng, coalesce(x.public_since, x.created_at) as since,
           private.dist(private.lat(near), private.lng(near), x.lat, x.lng) as far
      from public.venues x
     where x.status = 'verified' and not x.hidden and x.removed_at is null
       and (kinds is null or x.kind = any (kinds)) and (tastes is null or x.moods && tastes)
       and (dear is null or x.price_level <= dear) and private.has_words(x.search, q)
  ), found as materialized (
    select c.*, c.id in (select private.open_now()) as is_open,
           c.id in (select f.venue_id from private.first_offers() f where way = 'smart' or only_offer) as offers
      from city c where (within is null or near is null or c.far <= within)
  ), kept as (
    select f.*, way = 'smart' and (private.limits_of(f.id) ->> 'sponsored')::boolean as ad,
      case way
        when 'near' then f.far::numeric
        when 'new' then -extract(epoch from f.since)
        -- jedna piątka nie wygrywa z długim rzędem dobrych opinii
        when 'rating' then (select case when r.v is null then 0 else -((r.v ->> 'average')::numeric * (r.v ->> 'count')::numeric + 12) / ((r.v ->> 'count')::numeric + 3) end
          from (select private.rating_of(f.id) v) r)
        else -(case when f.is_open then 100 else 0 end
          + 10 * (select count(*) from unnest(liked) l where private.cfg('interests', l, 'kinds') ? f.kind)
          + case when f.offers then 5 else 0 end - coalesce(least(20, f.far / 250.0), 0)) end as rank
      from found f where (not only_open or f.is_open) and (not only_offer or f.offers) and (not only_booking or private.takes_bookings(f.id))
  )
  select coalesce(array_agg(k.id order by k.rank, k.id) filter (where k.ad), '{}'), coalesce(array_agg(k.id order by k.rank, k.id) filter (where not k.ad), '{}')
    into paid, rest from kept k;
  if way = 'smart' then
    select s.ids, s.marked into ids, marked from private.smart_order(paid, rest, private.a_limit(p)) s;
  else
    ids := rest;
  end if;
  pg := private.page(ids, p);
  return jsonb_build_object('cursor', pg.cursor, 'items', coalesce((
    select jsonb_agg(private.venue_card(u.id, me, private.lat(near), private.lng(near))
      || case when way = 'smart' then jsonb_build_object('sponsored', u.id = any (marked)) else '{}' end order by u.i)
      from unnest(pg.page) with ordinality u(id, i)), '[]'));
end $$;
select private.expose('venues.list', 'public');

create function public.api_venues_pins(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.viewer();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'kind', coalesce(x.kind, 'other'), 'lat', x.lat, 'lng', x.lng,
        'open', o.id is not null, 'offer', f.venue_id is not null,
        'sponsored', (private.limits_of(x.id) ->> 'sponsored')::boolean,
        'visited', exists (select 1 from public.taps t where t.user_id = me and t.venue_id = x.id)) order by x.id)
      from (select * from public.venues z where z.status = 'verified' and not z.hidden and z.removed_at is null order by z.id limit 1000) x
      left join (select private.open_now() as id) o on o.id = x.id
      left join private.first_offers() f on f.venue_id = x.id), '[]');
end $$;
select private.expose('venues.pins', 'public');

create function private.venue_detail(v text, me uuid, near jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.venues;
  today date;
  working boolean := exists (select 1 from public.venue_members m where m.venue_id = v and m.user_id = me);
  lim jsonb := private.limits_of(v);
  last timestamptz;
  next timestamptz;
begin
  select * into x from public.venues z where z.id = v;
  today := (now() at time zone x.timezone)::date;
  select max(t.at) into last from public.taps t where t.user_id = me and t.venue_id = v;
  next := last + private.cfg_int('tap', 'againAfterHours') * interval '1 hour';
  return private.venue_card(v, me, private.lat(near), private.lng(near)) || jsonb_build_object(
    'about', x.about, 'phone', x.phone, 'timezone', x.timezone, 'week', x.week,
    'links', jsonb_build_object('website', x.website, 'instagram', x.instagram, 'facebook', x.facebook, 'googleReview', x.google_review),
    'photos', coalesce((select jsonb_agg(f.photo order by f.pos, f.created_at, f.id)
      from (select * from public.venue_photos z where z.venue_id = v order by z.pos, z.created_at, z.id limit (lim ->> 'photos')::integer) f), '[]'),
    'exceptions', coalesce((select jsonb_agg(jsonb_build_object('date', to_char(e.date, 'YYYY-MM-DD'), 'ranges', e.ranges, 'note', e.note) order by e.date)
      from public.venue_exceptions e where e.venue_id = v and e.date >= today and e.date < today + 30), '[]'),
    'offers', coalesce((select jsonb_agg(private.offer_view(f.id, me) order by f.cost, f.created_at desc, f.id desc)
      from public.offers f where f.id in (select private.visible_offers(v, me))), '[]'),
    'events', coalesce((select jsonb_agg(private.event_card(e.id, me, private.lat(near), private.lng(near)) order by e.starts_at, e.id)
      from (select z.id, z.starts_at from public.events z where z.venue_id = v and z.cancelled_at is null
        and private.event_end(z.starts_at, z.ends_at) > now() and private.event_visible(z.id, me) order by z.starts_at, z.id limit 5) e), '[]'),
    'hasMenu', exists (select 1 from public.menu_items i where i.venue_id = v),
    'booking', case when private.takes_bookings(v) then (select jsonb_build_object('maxParty', b.max_party,
      'lastDate', to_char(today + private.cfg_int('booking', 'daysAhead'), 'YYYY-MM-DD')) from public.booking_settings b where b.venue_id = v) end,
    'preview', not private.is_public(v),
    'my', jsonb_build_object('lastVisitAt', private.iso(last), 'nextTapAt', case when not working and next > now() then private.iso(next) end,
      'canReview', not working and private.flag('reviews') and exists (select 1 from public.taps t where t.user_id = me and t.venue_id = v and not t.test),
      'review', (select private.review_view(r.id, me) from public.reviews r where r.venue_id = v and r.user_id = me and r.removed_at is null)));
end $$;

create function public.api_venues_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  v text;
begin
  perform private.ok();
  if p ->> 'venueId' is not null then
    v := p ->> 'venueId';
  else
    select x.id into v from public.venues x where x.slug = p ->> 'slug' order by x.removed_at is not null limit 1;
    -- lokale z pierwszej wersji bez własnego adresu otwierają się po identyfikatorze
    v := coalesce(v, (select x.id from public.venues x where x.id = p ->> 'slug' and x.slug is null));
  end if;
  if not private.may_see(v, me) then perform private.not_found(); end if;
  return private.venue_detail(v, me, near);
end $$;
select private.expose('venues.get', 'public');

create function private.guest_menu(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'note', i.note, 'priceGrosze', i.price_grosze,
        'discount', case when i.regular_grosze is not null then jsonb_build_object('regularGrosze', i.regular_grosze, 'lowest30Grosze', i.lowest30_grosze) end,
        'allergens', to_jsonb(i.allergens), 'diet', to_jsonb(i.diet), 'photo', i.photo, 'available', i.available, 'alcohol', i.alcohol) order by i.pos, i.id)
      from public.menu_items i where i.section_id = s.id), '[]')) order by s.pos, s.id), '[]')
    from public.menu_sections s where s.venue_id = v;
$$;
create function public.api_venues_menu(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.may_see(p ->> 'venueId', private.viewer()) then perform private.not_found(); end if;
  return private.guest_menu(p ->> 'venueId');
end $$;
select private.expose('venues.menu', 'public');

create function public.api_venues_surprise(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  kinds text[] := nullif(private.a_enums(p, 'kinds', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']), '{}');
  drawn text;
begin
  perform private.ok();
  -- ze znanym miejscem losujemy z pięciu najbliższych, inaczej los gnałby ludzi przez całe miasto
  select c.id into drawn from (
    select x.id from public.venues x
     where x.id in (select private.open_now()) and (kinds is null or x.kind = any (kinds))
       and not (case when jsonb_typeof(p -> 'notIds') = 'array' then p -> 'notIds' else '[]' end) ? x.id
     order by private.dist(private.lat(near), private.lng(near), x.lat, x.lng), x.id limit case when near is not null then 5 end) c
   order by random() limit 1;
  return coalesce(private.venue_card(drawn, me, private.lat(near), private.lng(near)), 'null');
end $$;
select private.expose('venues.surprise', 'public');

create function public.api_events_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  d1 date := private.a_date(p, 'from', false);
  d2 date := private.a_date(p, 'to', false);
  kinds text[] := nullif(private.a_enums(p, 'kinds', array['music', 'party', 'food', 'art', 'market', 'film', 'workshop', 'other']), '{}');
  q text := left(coalesce(p ->> 'q', ''), 100);
  tz text := private.cfg_text('city', 'timezone');
  ids text[];
  pg record;
begin
  perform private.ok();
  -- to samo co `event_visible`, tylko dla wszystkich naraz: pytane po kolei o dwa tysiące wydarzeń trwało najdłużej
  with coming as materialized (
    select x.id, x.venue_id, row_number() over (partition by x.venue_id order by x.created_at desc, x.id desc) as place
      from public.events x where x.cancelled_at is null and x.removed_at is null and private.event_end(x.starts_at, x.ends_at) > now()
  ), room as materialized (
    select z.id, (private.limits_of(z.id) ->> 'upcomingEvents')::integer as most from public.venues z where z.id in (select c.venue_id from coming c) and private.is_public(z.id)
  ), shown as materialized (
    select c.id from coming c left join room on room.id = c.venue_id where c.venue_id is null or c.place <= room.most
  )
  select array_agg(e.id::text order by e.starts_at, e.id) into ids
    from shown join public.events e on e.id = shown.id left join public.venues v on v.id = e.venue_id
   -- to, co zaczęło się wcześniej i jeszcze trwa, też należy do tych dni
   where (d1 is null or private.event_end(e.starts_at, e.ends_at) > private.wall(d1, '00:00', tz))
     and (d2 is null or e.starts_at < private.wall(d2 + 1, '00:00', tz))
     and (kinds is null or e.kind = any (kinds)) and (p -> 'free' is distinct from 'true' or e.price_grosze = 0)
     and (btrim(q) = '' or private.has_words(private.bare(concat_ws(' · ', e.title ->> 'pl', e.title ->> 'en', e.title ->> 'it',
       case when e.title is null then concat_ws(' · ', e.title_pl, e.title_en, e.title_it) end,
       coalesce(v.name, e.spot ->> 'name', e.place), private.kind_words(coalesce(e.kind, 'other')))), q));
  pg := private.page(ids, p);
  return jsonb_build_object('cursor', pg.cursor, 'items', coalesce((
    select jsonb_agg(private.event_card(u.id::uuid, me, private.lat(near), private.lng(near)) order by u.i) from unnest(pg.page) with ordinality u(id, i)), '[]'));
end $$;
select private.expose('events.list', 'public');

create function public.api_events_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
  e uuid := private.to_id(p ->> 'eventId');
begin
  perform private.ok();
  if not private.event_visible(e, me) then perform private.not_found(); end if;
  return private.event_card(e, me, private.lat(near), private.lng(near))
    || (select jsonb_build_object('about', x.about, 'ticketUrl', x.ticket_url) from public.events x where x.id = e);
end $$;
select private.expose('events.get', 'public');

/** Przycisk pod relacją działa, dopóki trwa to, do czego prowadzi. */
create function private.story_view(s public.stories, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  works boolean := false;
  thing uuid := private.to_id(s.action ->> 'id');
begin
  if s.action ->> 'to' = 'offer' then
    works := exists (select 1 from public.offers o where o.id = thing and o.removed_at is null) and private.offer_status(thing) = 'live';
  elsif s.action ->> 'to' = 'event' then
    works := exists (select 1 from public.events e where e.id = thing and e.cancelled_at is null) and private.event_visible(thing, me);
  end if;
  return jsonb_build_object('id', s.id, 'photo', s.photo, 'text', s.text, 'action', case when works then s.action end,
    'publishedAt', private.iso(s.published_at), 'expiresAt', private.iso(s.expires_at),
    'seen', exists (select 1 from public.story_views w where w.story_id = s.id and w.user_id = me));
end $$;

create function public.api_stories_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  near jsonb := private.a_place(p, 'near');
begin
  perform private.ok();
  return coalesce((
    select jsonb_agg(jsonb_build_object('venue', private.venue_ref(r.id), 'stories', r.stories, 'allSeen', r.seen) order by r.seen, r.far, r.newest desc, r.id)
      from (
        select x.id, jsonb_agg(w.view order by s.published_at, s.id) as stories, bool_and((w.view ->> 'seen')::boolean) as seen, max(s.published_at) as newest,
               private.dist(private.lat(near), private.lng(near), x.lat, x.lng) as far
          from (select z.id, z.lat, z.lng from public.venues z where z.status = 'verified' and not z.hidden and z.removed_at is null
            and (p ->> 'venueId' is null or z.id = p ->> 'venueId')
            and exists (select 1 from public.stories k where k.venue_id = z.id and k.removed_at is null and k.expires_at > now())) x
         cross join lateral private.live_stories(x.id) s
         cross join lateral (select private.story_view(s, me) as view) w
         group by x.id, x.lat, x.lng
         order by 3, 5, 4 desc, 1 limit 30) r), '[]');
end $$;
select private.expose('stories.list', 'public');

create function public.api_stories_seen(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.viewer();
begin
  if me is not null and jsonb_typeof(p -> 'storyIds') = 'array' then
    perform private.throttle(me);
    insert into public.story_views (story_id, user_id)
    select s.id, me from public.stories s
     where s.id in (select private.to_id(x) from jsonb_array_elements_text(p -> 'storyIds') with ordinality u(x, i) where i <= 100)
     order by s.id
    on conflict do nothing;
  end if;
  return '{"ok":true}';
end $$;
select private.expose('stories.seen', 'public');

create function public.api_saves_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  near jsonb := private.a_place(p, 'near');
begin
  perform private.ok();
  return jsonb_build_object(
    'venues', coalesce((select jsonb_agg(private.venue_card(s.venue_id, me, private.lat(near), private.lng(near)) order by s.saved_at desc, s.venue_id)
      from public.saved_venues s where s.user_id = me and private.is_public(s.venue_id)), '[]'),
    'events', coalesce((select jsonb_agg(private.event_card(e.id, me, private.lat(near), private.lng(near)) order by e.starts_at, e.id)
      from public.saved_events s join public.events e on e.id = s.event_id
     where s.user_id = me and private.event_end(e.starts_at, e.ends_at) > now() and private.event_visible(e.id, me)), '[]'));
end $$;
select private.expose('saves.list', 'user');

create function public.api_saves_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  what text := private.a_enum(p, 'type', array['venue', 'event']);
  yes boolean := private.a_bool(p, 'saved', true);
  thing text := private.a_key(p, 'id');
begin
  perform private.throttle(me);
  perform private.ok();
  if not yes then
    if what = 'venue' then
      delete from public.saved_venues s where s.user_id = me and s.venue_id = thing;
    else
      delete from public.saved_events s where s.user_id = me and s.event_id = private.to_id(thing);
    end if;
    return '{"saved":false}';
  end if;
  if what = 'venue' and private.may_see(thing, me) then
    insert into public.saved_venues (user_id, venue_id) values (me, thing) on conflict do nothing;
  elsif what = 'event' and private.event_visible(private.to_id(thing), me) then
    insert into public.saved_events (user_id, event_id) values (me, private.to_id(thing)) on conflict do nothing;
  else
    perform private.not_found();
  end if;
  return '{"saved":true}';
end $$;
select private.expose('saves.set', 'user');

/* ═════════════════════════════════════════════════════ zaproszenia, zgłoszenia ═══ */

create function public.api_invites_preview(p jsonb default '{}') returns jsonb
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
    select * into r from public.rooms x where x.code = k;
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
select private.expose('invites.preview', 'public');

/** Czy zgłaszana rzecz istnieje dla tej osoby. `v` = lokal, do którego należy. */
create function private.can_report(target text, target_id text, me uuid, out yes boolean, out v text)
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
    when 'room_message' then select m.room_id into r from public.room_messages m where m.id = u and m.removed_at is null;
    when 'room_photo' then select f.room_id into r from public.room_photos f where f.id = u;
    else
      yes := me is not null and me <> u and exists (select 1 from public.profiles x where x.id = u) and (private.are_friends(me, u) or private.share_room(me, u));
      return;
  end case;
  if target in ('room_message', 'room_photo') then
    yes := exists (select 1 from public.room_members m where m.room_id = r and m.user_id = me);
  else
    yes := v is not null and private.may_see(v, me);
  end if;
end $$;

/** Skąd przyszło żądanie bez konta: skrót adresu, sam adres nigdzie nie zostaje. */
create function private.caller() returns text
language plpgsql stable set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  role text := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'role';
  -- plan-day pyta w imieniu gościa ze swojego adresu, więc podaje jego. Wierzymy tylko naszej funkcji: gość wpisałby co chce.
  ip text := btrim(coalesce(case when role = 'service_role' then h ->> 'x-guest-address' end,
    h ->> 'cf-connecting-ip', h ->> 'x-real-ip', split_part(h ->> 'x-forwarded-for', ',', 1)));
begin
  -- Jedno łącze IPv6 to 2^64 adresów: liczy się cała sieć /64.
  if pg_input_is_valid(ip, 'inet') and family(ip::inet) = 6 then
    ip := network(set_masklen(ip::inet, 64))::text;
  end if;
  return coalesce('ip:' || left(encode(sha256(convert_to(nullif(ip, ''), 'UTF8')), 'hex'), 32), 'nobody');
end $$;

create function public.api_reports_create(p jsonb default '{}') returns jsonb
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
select private.expose('reports.create', 'public');

/* ══════════════════════════════════════════════════════ dane i usunięcie konta ═══ */

create function public.api_account_export(p jsonb default '{}') returns jsonb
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
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('room', r.name, 'joinedAt', private.iso(m.joined_at), 'owner', m.owner) order by m.joined_at), '[]')
      from public.room_members m join public.rooms r on r.id = m.room_id where m.user_id = me),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(m.at), 'room', r.name, 'content', jsonb_strip_nulls(jsonb_build_object(
        'type', case when m.removed_at is null then m.type else 'removed' end, 'text', m.text, 'info', m.info, 'venueId', m.venue_id, 'planId', m.plan_id))) order by m.no), '[]')
      from public.room_messages m join public.rooms r on r.id = m.room_id where m.user_id = me),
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
select private.expose('account.export', 'user');

/** Lokale, które po odejściu tej osoby zostałyby bez nikogo. */
create function private.sole_owner_of(who uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select m.venue_id from public.venue_members m join public.venues v on v.id = m.venue_id and v.removed_at is null
   where m.user_id = who and m.role = 'owner'
     and not exists (select 1 from public.venue_members o where o.venue_id = m.venue_id and o.role = 'owner' and o.user_id <> who)
   order by 1;
$$;

create function public.api_account_delete(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me(true);
  sure boolean := private.a_bool(p, 'confirm', true);
  x public.profiles;
begin
  if sure = false then perform private.bad('confirm', 'unknown'); end if;
  perform private.ok();
  perform private.lock_person(me);
  -- dwoje właścicieli odchodzi w tej samej chwili: drugie musi już widzieć, że zostało samo
  perform 1 from public.venues v where v.id in (select m.venue_id from public.venue_members m where m.user_id = me and m.role = 'owner') order by v.id for no key update;
  select * into x from public.profiles z where z.id = me;
  if x.id is null then
    perform private.fail('not_signed_in');
  elsif x.deletion_at is not null then
    return jsonb_build_object('status', 'scheduled', 'dueAt', private.iso(x.deletion_due_at));
  elsif private.is_admin(me) then
    lock table public.app_admins in share row exclusive mode;
    if not exists (select 1 from public.app_admins a join public.profiles o on o.id = a.user_id where a.user_id <> me and o.blocked_at is null) then
      perform private.conflict('last_one');
    end if;
  end if;
  if not exists (select private.sole_owner_of(me)) then
    perform private.erase_person(me);
    return '{"status":"deleted"}';
  end if;
  update public.profiles z set deletion_at = now(), deletion_due_at = now() + private.cfg_int('limits', 'deletionDays') * interval '1 day'
   where z.id = me returning * into x;
  perform private.queue_add('account_deletion', me::text, null, me, '{}', '');
  return jsonb_build_object('status', 'scheduled', 'dueAt', private.iso(x.deletion_due_at));
end $$;
select private.expose('account.delete', 'user');

create function public.api_account_keep(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(true);
begin
  perform private.lock_person(me);
  if exists (select 1 from public.profiles x where x.id = me and x.deletion_at is not null) then
    perform 1 from public.queue_items q where q.kind = 'account_deletion' and q.ref_id = me::text and q.status = 'open' for update;
    -- admin już się zgodził: te sekundy, które zostały, należą do niego
    if not found then perform private.conflict('too_late'); end if;
    perform private.queue_close('account_deletion', me::text);
    update public.profiles x set deletion_at = null, deletion_due_at = null where x.id = me;
  end if;
  return private.me_view(me);
end $$;
select private.expose('account.keep', 'user');
