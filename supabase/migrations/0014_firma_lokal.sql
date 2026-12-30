-- Firma: wizytówka, godziny, zdjęcia, menu, oferty, relacje, wydarzenia, opinie, stojak, plan.
--
-- Funkcje `private.lok_*` służą tylko temu plikowi. Wspólne dla innych plików są:
-- biz_venue, stand_view, stand_order_view, plan_state, founder_places, pro_month.

/* ────────────────────────────────────────────── plan i pieniądze ── */

/** Ile miejsc założycieli jeszcze jest. */
create function private.founder_places() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  return greatest(0, private.cfg_int('prices', 'founder', 'places') - (select count(distinct x.venue_id) from public.plan_periods x where x.founder))::integer;
end $$;

/** Miesiąc PRO dla tego lokalu dziś: cena założyciela trwa rok od pierwszej wpłaty. */
create function private.pro_month(v text) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz;
  tz text;
  cheaper boolean;
begin
  select min(x.starts_at) into since from public.plan_periods x where x.venue_id = v and x.founder;
  if since is null then
    cheaper := private.founder_places() > 0;
  else
    select x.timezone into tz from public.venues x where x.id = v;
    cheaper := ((since at time zone tz) + make_interval(months => private.cfg_int('prices', 'founder', 'months'))) at time zone tz > now();
  end if;
  return private.cfg_int('prices', case when cheaper then 'founder' else 'pro' end, 'month');
end $$;

/** Ile miejsc planu jest zajętych. `skip`: bez tej jednej rzeczy, bo właśnie ją zmieniamy. */
create function private.lok_used(v text, what text, skip uuid default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  return case what
    when 'offers' then (select count(*) from public.offers o where o.venue_id = v and private.offer_holds(o) and o.id is distinct from skip)
    when 'stories' then (select count(*) from public.stories s where s.venue_id = v and s.removed_at is null and s.published_at <= now() and s.expires_at > now())
    when 'events' then (select count(*) from public.events e where e.venue_id = v and e.removed_at is null and e.cancelled_at is null
      and private.event_end(e.starts_at, e.ends_at) > now() and e.id is distinct from skip)
    when 'photos' then (select count(*) from public.venue_photos x where x.venue_id = v)
    when 'team' then (select count(*) from public.venue_members m where m.venue_id = v)
      + (select count(*) from public.team_invites i where i.venue_id = v and i.used_at is null and i.cancelled_at is null and i.expires_at > now())
  end;
end $$;

create function private.plan_state(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  now_plan text := private.plan_of(v);
  span public.plan_periods;
  venue public.venues;
  until timestamptz;
  r public.billing_requests;
begin
  select * into venue from public.venues x where x.id = v;
  if now_plan <> 'base' then
    select * into span from public.plan_periods x
     where x.venue_id = v and x.closed_at is null and x.starts_at <= now() and x.ends_at > now() order by x.plan = 'vip' desc, x.ends_at desc limit 1;
    -- opłacone z góry przedłużenie stoi w osobnym wierszu
    select max(x.ends_at) into until from public.plan_periods x where x.venue_id = v and x.closed_at is null and x.ends_at > now() and x.plan = span.plan;
  end if;
  select * into r from public.billing_requests x where x.venue_id = v order by (x.status = 'open') desc, x.created_at desc limit 1;
  -- odmowa stoi na ekranie przez miesiąc razem z powodem
  if r.status not in ('open', 'rejected') or (r.status = 'rejected' and r.created_at <= now() - interval '30 days') then
    r := null;
  end if;
  return jsonb_build_object(
    'plan', now_plan,
    'by', case when now_plan = 'base' then 'free' else coalesce(span."by", 'paid') end,
    'until', private.iso(until),
    'trialAvailable', venue.trial_used_at is null and venue.status = 'verified' and now_plan = 'base',
    'proMonthGrosze', private.pro_month(v),
    'founderPlaces', private.founder_places(),
    'limits', private.limits_of(v),
    'used', jsonb_build_object('activeOffers', private.lok_used(v, 'offers'), 'liveStories', private.lok_used(v, 'stories'),
      'upcomingEvents', private.lok_used(v, 'events'), 'photos', private.lok_used(v, 'photos'), 'team', private.lok_used(v, 'team')),
    'request', case when r.id is null then null else jsonb_build_object('id', r.id, 'plan', r.plan, 'period', r.period, 'priceGrosze', r.price_grosze,
      'invoice', r.invoice, 'status', r.status, 'createdAt', private.iso(r.created_at), 'reason', r.reason) end);
end $$;

/* ─────────────────────────────────────────────────────── wspólne widoki ── */

create function private.lok_photos(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.photo order by x.pos, x.created_at, x.id), '[]') from public.venue_photos x where x.venue_id = v;
$$;

create function private.biz_venue(v text, role text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.venues;
  photos jsonb := private.lok_photos(v);
begin
  select * into x from public.venues y where y.id = v;
  return private.venue_ref(v) || jsonb_build_object(
    'role', role, 'access', 'active', 'status', x.status, 'plan', private.plan_of(v),
    'tagline', x.tagline, 'about', x.about, 'address', coalesce(x.address, ''), 'district', x.district, 'lat', x.lat, 'lng', x.lng, 'timezone', x.timezone,
    'phone', x.phone, 'links', jsonb_build_object('website', x.website, 'instagram', x.instagram, 'facebook', x.facebook, 'googleReview', x.google_review),
    'priceLevel', x.price_level, 'moods', to_jsonb(x.moods), 'photos', photos, 'week', x.week,
    'exceptions', (select coalesce(jsonb_agg(jsonb_build_object('date', d.date, 'ranges', d.ranges, 'note', d.note) order by d.date), '[]')
      from public.venue_exceptions d where d.venue_id = v and d.date >= (now() at time zone x.timezone)::date),
    'closedToday', x.closed_on is not distinct from private.work_day(now(), x.timezone),
    'open', private.open_state(v), 'hidden', x.hidden,
    'inReview', exists (select 1 from public.venue_applications a where a.venue_id = v and a.status = 'open' and a.kind in ('submit', 'appeal')),
    'statement', case when x.statement_reason is null then null
      else jsonb_build_object('reason', x.statement_reason, 'text', coalesce(x.statement_text, ''), 'at', private.iso(x.statement_at)) end,
    'pendingChange', case when num_nonnulls(x.pending_name, x.pending_address, x.pending_lat, x.pending_lng) = 0 then null
      else jsonb_build_object('name', x.pending_name, 'address', x.pending_address, 'lat', x.pending_lat, 'lng', x.pending_lng) end,
    'done', jsonb_build_object('photo', photos <> '[]', 'hours', private.has_hours(v),
      'menu', exists (select 1 from public.menu_items i where i.venue_id = v),
      'offer', exists (select 1 from public.offers o where o.venue_id = v and o.published_at is not null and o.removed_at is null),
      'about', btrim(x.about ->> 'pl') <> ''));
end $$;

create function private.stand_view(s uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'type', x.type, 'code', x.code, 'active', x.active, 'lastTapAt', private.iso(x.last_tap_at))
    from public.stands x where x.id = s;
$$;

create function private.stand_order_view(o uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'status', x.status, 'quantity', x.quantity, 'design', jsonb_build_object('color', x.color, 'caption', x.caption),
      'delivery', x.delivery, 'address', x.address, 'itemsGrosze', x.items_grosze, 'shippingGrosze', x.shipping_grosze, 'paid', x.paid,
      'tracking', x.tracking, 'reason', x.reason, 'createdAt', private.iso(x.created_at), 'updatedAt', private.iso(x.updated_at))
    from public.stand_orders x where x.id = o;
$$;

/* ─────────────────────────────────────────── początek i koniec zmiany ── */

create type private.lok_call as (me uuid, v text, role text, is_member boolean, method text, p jsonb, once boolean, done jsonb);

/** Kto pyta, powtórka, hamulec, blokada lokalu. `done` = gotowy wynik powtórki. */
create function private.lok_write(m text, p jsonb, once boolean default false, owner boolean default true) returns private.lok_call
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  c private.lok_call;
begin
  select * into b from private.biz(p, owner);
  c.me := b.me; c.v := b.venue_id; c.role := b.role; c.is_member := b.is_member; c.method := m; c.p := p; c.once := once;
  if once then
    c.done := private.once(c.me, m, p);
  else
    perform private.throttle(c.me);
  end if;
  if c.done is null then
    perform private.lock_venue(c.v);
    -- Czekaliśmy na blokadę: w tym czasie właściciel mógł usunąć lokal albo nas z zespołu.
    select * into b from private.biz(p, owner);
    c.role := b.role; c.is_member := b.is_member;
  end if;
  return c;
end $$;

/** Zmiana admina w cudzym lokalu zostaje w dzienniku. `always`: wpis dla każdego. */
create function private.lok_end(c private.lok_call, r jsonb, always boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if always or not c.is_member then
    perform private.audit(c.me, c.method, 'venue', c.v, (select x.name from public.venues x where x.id = c.v));
  end if;
  return case when c.once then private.once_done(c.me, c.method, c.p, r) else r end;
end $$;

create function private.lok_text_max(k text) returns integer
language sql stable security definer set search_path = '' as $$ select private.cfg_int('text', k) $$;

/** Zagnieżdżony obiekt z argumentów; coś innego niż obiekt = nic nie podano. */
create function private.lok_obj(p jsonb, k text) returns jsonb
language sql immutable set search_path = '' as $$ select case when jsonb_typeof(p -> k) = 'object' then p -> k else '{}' end $$;

/** Jedna z wymienionych wartości, także liczba. */
create function private.lok_pick(p jsonb, k text, allowed jsonb, required boolean default true, field text default null) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if p -> k is null or p -> k = 'null' then
    if required then perform private.bad(coalesce(field, k), 'required'); end if;
    return null;
  elsif jsonb_typeof(p -> k) in ('array', 'object') or not allowed @> jsonb_build_array(p -> k) then
    perform private.bad(coalesce(field, k), 'unknown');
    return null;
  end if;
  return p -> k;
end $$;

/** Miejsce na mapie: tylko w granicach miasta. */
create function private.lok_coord(v jsonb, field text, low numeric, high numeric) returns double precision
language plpgsql set search_path = '' as $$
begin
  if v is null or v = 'null' then
    perform private.bad(field, 'required');
  elsif jsonb_typeof(v) <> 'number' then
    perform private.bad(field, 'format');
  elsif (v #>> '{}')::numeric < low then
    perform private.bad(field, 'too_small');
  elsif (v #>> '{}')::numeric > high then
    perform private.bad(field, 'too_big');
  else
    return (v #>> '{}')::double precision;
  end if;
  return null;
end $$;

/** Zdjęcie przy zmianie: nie podano albo to samo = zostaje, null = znika, nowe = podpinamy. */
create function private.lok_photo(p jsonb, k text, purpose text, who uuid, old jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ready jsonb;
begin
  if not p ? k or (old is not null and p -> k ->> 'ref' = old ->> 'ref') then
    return old;
  end if;
  ready := private.a_photo(p, k, purpose, who);
  perform private.ok();
  return ready;
end $$;

/* ─────────────────────────────────────────────────────────── wizytówka ── */

create function public.api_biz_venue_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from private.biz(p);
  return private.biz_venue(b.venue_id, b.role);
end $$;
select private.expose('biz.venue.get', 'user');

create function public.api_biz_venue_update(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.venue.update', p);
  x public.venues;
  n public.venues;
  t jsonb := p -> 'patch';
  links jsonb;
  box jsonb := private.cfg('city', 'bounds');
  waits boolean;
begin
  if jsonb_typeof(t) is distinct from 'object' then
    perform private.invalid('patch', 'required');
  end if;
  select * into x from public.venues y where y.id = c.v;
  n := x;
  if t ? 'name' then n.name := private.a_line(t, 'name', private.lok_text_max('venueName'), true); end if;
  if t ? 'kind' then
    n.kind := private.a_enum(t, 'kind', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']);
  end if;
  if t ? 'tagline' then n.tagline := private.a_l10n(t, 'tagline', private.lok_text_max('tagline')); end if;
  if t ? 'about' then n.about := private.a_l10n(t, 'about', private.lok_text_max('about')); end if;
  if t ? 'address' then n.address := private.a_line(t, 'address', private.lok_text_max('address'), true); end if;
  if t ? 'district' then n.district := private.a_line(t, 'district', private.lok_text_max('personName')); end if;
  if t ? 'lat' or t ? 'lng' then
    n.lat := private.lok_coord(coalesce(nullif(t -> 'lat', 'null'), to_jsonb(x.lat)), 'lat', (box ->> 0)::numeric, (box ->> 2)::numeric);
    n.lng := private.lok_coord(coalesce(nullif(t -> 'lng', 'null'), to_jsonb(x.lng)), 'lng', (box ->> 1)::numeric, (box ->> 3)::numeric);
  end if;
  if t ? 'phone' then n.phone := private.a_phone(t, 'phone'); end if;
  if t ? 'links' then
    links := t -> 'links';
    if jsonb_typeof(links) <> 'object' then
      perform private.bad('links', 'format');
    else
      if links ? 'website' then n.website := private.a_link(links, 'website', null, 'links.website'); end if;
      if links ? 'instagram' then n.instagram := private.a_link(links, 'instagram', 'instagram', 'links.instagram'); end if;
      if links ? 'facebook' then n.facebook := private.a_link(links, 'facebook', 'facebook', 'links.facebook'); end if;
      if links ? 'googleReview' then n.google_review := private.a_link(links, 'googleReview', 'googleReview', 'links.googleReview'); end if;
    end if;
  end if;
  if t ? 'priceLevel' then n.price_level := (private.lok_pick(t, 'priceLevel', '[1, 2, 3]', false) #>> '{}')::numeric::smallint; end if;
  if t ? 'moods' then
    n.moods := private.a_enums(t, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']);
    if n.moods is null then perform private.bad('moods', 'format'); end if;
  end if;
  if t ? 'hidden' then n.hidden := private.a_bool(t, 'hidden', true); end if;
  perform private.ok();

  -- Nazwa, adres i pinezka wizytówki, którą goście już widzą, czekają na admina.
  waits := x.status in ('verified', 'suspended') and not private.is_admin(c.me);
  if t ? 'name' then
    n.pending_name := case when waits and n.name <> x.name then n.name end;
    if waits then n.name := x.name; end if;
  end if;
  if t ? 'address' then
    n.pending_address := case when waits and n.address is distinct from x.address then n.address end;
    if waits then n.address := x.address; end if;
  end if;
  if t ? 'lat' or t ? 'lng' then
    n.pending_lat := case when waits and n.lat is distinct from x.lat then n.lat end;
    n.pending_lng := case when waits and n.lng is distinct from x.lng then n.lng end;
    if waits then n.lat := x.lat; n.lng := x.lng; end if;
  end if;

  update public.venues y set
    name = n.name, kind = n.kind, tagline = n.tagline, about = n.about, address = n.address, district = n.district, lat = n.lat, lng = n.lng, phone = n.phone,
    website = n.website, instagram = n.instagram, facebook = n.facebook, google_review = n.google_review, price_level = n.price_level, moods = n.moods,
    hidden = n.hidden, pending_name = n.pending_name, pending_address = n.pending_address, pending_lat = n.pending_lat, pending_lng = n.pending_lng, updated_at = now()
   where y.id = c.v;

  if num_nonnulls(n.pending_name, n.pending_address, n.pending_lat, n.pending_lng) = 0 then
    if num_nonnulls(x.pending_name, x.pending_address, x.pending_lat, x.pending_lng) > 0 then
      perform private.queue_close('venue_change', c.v);
    end if;
  else
    perform private.queue_add('venue_change', c.v, c.v, c.me);
  end if;
  return private.lok_end(c, private.biz_venue(c.v, c.role));
end $$;
select private.expose('biz.venue.update', 'user');

/* ───────────────────────────────────────────────────────────── godziny ── */

create function public.api_biz_hours_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.hours.save', p);
  days jsonb := private.a_week(p, 'week');
  today date;
  d record;
  day date;
  clean jsonb := '[]';
  seen date[] := '{}';
begin
  if jsonb_typeof(p -> 'exceptions') is distinct from 'array' then
    perform private.bad('exceptions', 'required');
  elsif jsonb_array_length(p -> 'exceptions') > 60 then
    perform private.bad('exceptions', 'too_big');
  end if;
  perform private.ok();
  for d in select x as v, 'exceptions.' || (i - 1) as f from jsonb_array_elements(p -> 'exceptions') with ordinality u(x, i) loop
    day := private.a_date(d.v, 'date', true, d.f || '.date');
    if day = any (seen) then perform private.bad(d.f || '.date', 'format'); end if;
    seen := seen || day;
    clean := clean || jsonb_build_object('date', day, 'ranges', private.a_ranges(d.v -> 'ranges', d.f || '.ranges'),
      'note', case when jsonb_typeof(d.v -> 'note') is distinct from 'null' and d.v ? 'note' then private.a_l10n(d.v, 'note', private.lok_text_max('tagline'), false, d.f || '.note') end);
  end loop;
  perform private.ok();
  select (now() at time zone x.timezone)::date into today from public.venues x where x.id = c.v;
  update public.venues x set week = days, updated_at = now() where x.id = c.v;
  -- Wczorajszy wyjątek zostaje: jego noc może jeszcze trwać.
  delete from public.venue_exceptions x where x.venue_id = c.v and x.date >= today;
  insert into public.venue_exceptions (venue_id, date, ranges, note)
    select c.v, (e ->> 'date')::date, e -> 'ranges', nullif(e -> 'note', 'null') from jsonb_array_elements(clean) e where (e ->> 'date')::date >= today;
  return private.lok_end(c, private.biz_venue(c.v, c.role));
end $$;
select private.expose('biz.hours.save', 'user');

create function public.api_biz_hours_set_today(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.hours.setToday', p, false, false);
  closed boolean := private.a_bool(p, 'closed', true);
begin
  perform private.ok();
  update public.venues x set closed_on = case when closed then private.work_day(now(), x.timezone) end, updated_at = now() where x.id = c.v;
  return private.lok_end(c, private.biz_venue(c.v, c.role));
end $$;
select private.expose('biz.hours.setToday', 'user');

/* ───────────────────────────────────────────────────────────── zdjęcia ── */

create function public.api_biz_photos_add(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.photos.add', p, true);
  top integer;
  photo jsonb;
begin
  if c.done is not null then return c.done; end if;
  top := (private.limits_of(c.v) ->> 'photos')::integer;
  if private.lok_used(c.v, 'photos') >= top then
    perform private.over_limit('photos', top);
  end if;
  photo := private.a_photo(p, 'photo', 'venue', c.me, true);
  perform private.ok();
  insert into public.venue_photos (id, venue_id, photo, pos)
    values ((photo ->> 'id')::uuid, c.v, photo, (select coalesce(max(x.pos), 0) + 1 from public.venue_photos x where x.venue_id = c.v));
  return private.lok_end(c, private.lok_photos(c.v));
end $$;
select private.expose('biz.photos.add', 'user');

create function public.api_biz_photos_arrange(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.photos.arrange', p);
  ids text[];
begin
  if jsonb_typeof(p -> 'photoIds') is distinct from 'array' then
    perform private.invalid('photoIds', 'required');
  end if;
  ids := array(select x from jsonb_array_elements_text(p -> 'photoIds') with ordinality u(x, i) order by i);
  if cardinality(ids) <> (select count(*) from public.venue_photos x where x.venue_id = c.v and x.photo ->> 'id' = any (ids)) then
    perform private.conflict('changed');
  end if;
  delete from public.venue_photos x where x.venue_id = c.v and not x.photo ->> 'id' = any (ids);
  update public.venue_photos x set pos = array_position(ids, x.photo ->> 'id') where x.venue_id = c.v;
  return private.lok_end(c, private.lok_photos(c.v));
end $$;
select private.expose('biz.photos.arrange', 'user');

/* ──────────────────────────────────────────────────────────────── menu ── */

create function private.lok_menu(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'items', (
      select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'note', i.note, 'priceGrosze', i.price_grosze,
          'discount', case when i.regular_grosze is null then null else jsonb_build_object('regularGrosze', i.regular_grosze, 'lowest30Grosze', i.lowest30_grosze) end,
          'allergens', to_jsonb(i.allergens), 'diet', to_jsonb(i.diet), 'photo', i.photo, 'available', i.available, 'alcohol', i.alcohol) order by i.pos, i.id), '[]')
        from public.menu_items i where i.section_id = s.id)) order by s.pos, s.id), '[]')
    from public.menu_sections s where s.venue_id = v;
$$;

create function private.lok_next_pos(v text, section uuid default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if section is null then
    return (select coalesce(max(s.pos), 0) + 1 from public.menu_sections s where s.venue_id = v);
  end if;
  return (select coalesce(max(i.pos), 0) + 1 from public.menu_items i where i.section_id = section);
end $$;

/** Pozycja menu bez zdjęcia. Alkohol może stać w karcie, ale nikt nie zrobi z niego okazji. */
create function private.lok_item(p jsonb) returns public.menu_items
language plpgsql security definer set search_path = '' as $$
declare
  i public.menu_items;
  d jsonb := private.lok_obj(p, 'discount');
  words text[];
  most constant integer := 10000000;
begin
  i.name := private.a_l10n(p, 'name', private.lok_text_max('menuItem'), true);
  i.note := private.a_l10n(p, 'note', private.lok_text_max('menuNote'));
  i.price_grosze := private.a_int(p, 'priceGrosze', 0, most, false);
  if d <> '{}' then
    i.regular_grosze := private.a_int(d, 'regularGrosze', 1, most, true, 'discount.regularGrosze');
    i.lowest30_grosze := private.a_int(d, 'lowest30Grosze', 1, most, true, 'discount.lowest30Grosze');
    if i.price_grosze is null then
      perform private.bad('priceGrosze', 'required');
    elsif i.price_grosze >= i.regular_grosze then
      perform private.bad('priceGrosze', 'too_big');
    end if;
    if i.lowest30_grosze > i.regular_grosze then perform private.bad('discount.lowest30Grosze', 'too_big'); end if;
  end if;
  i.allergens := private.a_enums(p, 'allergens', array['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk', 'nuts',
    'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs']);
  i.diet := coalesce(private.a_enums(p, 'diet', array['vegetarian', 'vegan', 'gluten_free', 'spicy']), '{}');
  i.available := private.a_bool(p, 'available', true);
  i.alcohol := private.a_bool(p, 'alcohol', true);
  perform private.ok();
  if i.regular_grosze is not null then
    words := private.find_alcohol(concat_ws(' · ', i.name ->> 'pl', i.name ->> 'en', i.name ->> 'it', i.note ->> 'pl', i.note ->> 'en', i.note ->> 'it'));
    if i.alcohol or cardinality(words) > 0 then
      perform private.fail('alcohol', jsonb_build_object('field', 'discount', 'words', to_jsonb(words)));
    end if;
  end if;
  return i;
end $$;

create function public.api_biz_menu_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from private.biz(p);
  return private.lok_menu(b.venue_id);
end $$;
select private.expose('biz.menu.get', 'user');

create function public.api_biz_menu_save_section(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.saveSection', p, true);
  words jsonb;
  s uuid := private.a_id(p, 'sectionId', false);
begin
  if c.done is not null then return c.done; end if;
  words := private.a_l10n(p, 'name', private.lok_text_max('menuSection'), true);
  if s is null and (select count(*) from public.menu_sections x where x.venue_id = c.v) >= private.cfg_int('limits', 'menuItems') then
    perform private.bad('name', 'too_big');
  end if;
  perform private.ok();
  if s is null then
    insert into public.menu_sections (venue_id, name, pos) values (c.v, words, private.lok_next_pos(c.v));
  else
    update public.menu_sections x set name = words where x.id = s and x.venue_id = c.v;
    if not found then perform private.not_found(); end if;
  end if;
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.saveSection', 'user');

create function public.api_biz_menu_remove_section(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.removeSection', p);
  ref uuid := private.a_id(p, 'sectionId');
begin
  delete from public.menu_sections x where x.id = ref and x.venue_id = c.v;
  perform private.ok();
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.removeSection', 'user');

create function public.api_biz_menu_save_item(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.saveItem', p, true);
  s uuid := private.a_id(p, 'sectionId');
  item_id uuid := private.a_id(p, 'itemId', false);
  old public.menu_items;
  i public.menu_items;
  top integer := private.cfg_int('limits', 'menuItems');
begin
  if c.done is not null then return c.done; end if;
  perform private.ok();
  select * into old from public.menu_items x where x.id = item_id and x.venue_id = c.v;
  if not exists (select 1 from public.menu_sections x where x.id = s and x.venue_id = c.v) or (item_id is not null and old.id is null) then
    perform private.not_found();
  end if;
  i := private.lok_item(private.lok_obj(p, 'item'));
  if old.id is null and (select count(*) from public.menu_items x where x.venue_id = c.v) >= top then
    perform private.over_limit('menu_items', top);
  end if;
  i.photo := private.lok_photo(private.lok_obj(p, 'item'), 'photo', 'menu', c.me, old.photo);
  if old.id is null then
    insert into public.menu_items (venue_id, section_id, name, note, price_grosze, regular_grosze, lowest30_grosze, allergens, diet, photo, available, alcohol, pos)
      values (c.v, s, i.name, i.note, i.price_grosze, i.regular_grosze, i.lowest30_grosze, i.allergens, i.diet, i.photo, i.available, i.alcohol, private.lok_next_pos(c.v, s));
  else
    update public.menu_items x set
      pos = case when x.section_id = s then x.pos else private.lok_next_pos(c.v, s) end, section_id = s, name = i.name, note = i.note,
      price_grosze = i.price_grosze, regular_grosze = i.regular_grosze, lowest30_grosze = i.lowest30_grosze, allergens = i.allergens, diet = i.diet,
      photo = i.photo, available = i.available, alcohol = i.alcohol
     where x.id = old.id;
  end if;
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.saveItem', 'user');

/** Dziś nie ma albo znowu jest. Cały zespół: pierwszy wie ten, kto podaje. */
create function public.api_biz_menu_set_available(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.setAvailable', p, false, false);
  ref uuid := private.a_id(p, 'itemId');
begin
  if jsonb_typeof(p -> 'available') is distinct from 'boolean' then
    perform private.invalid('available', 'format');
  end if;
  perform private.ok();
  update public.menu_items x set available = (p ->> 'available')::boolean where x.id = ref and x.venue_id = c.v;
  if not found then perform private.not_found(); end if;
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.setAvailable', 'user');

create function public.api_biz_menu_remove_item(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.removeItem', p);
  ref uuid := private.a_id(p, 'itemId');
begin
  delete from public.menu_items x where x.id = ref and x.venue_id = c.v;
  perform private.ok();
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.removeItem', 'user');

create function public.api_biz_menu_arrange(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.arrange', p);
  o jsonb := p -> 'sections';
begin
  if jsonb_typeof(o) is distinct from 'array' then
    perform private.invalid('sections', 'format');
  elsif exists (select 1 from jsonb_array_elements(o) x where jsonb_typeof(x -> 'itemIds') is distinct from 'array') then
    perform private.invalid('sections', 'format');
  end if;
  -- Porównanie posortowanych list łapie też powtórzenia. Ktoś zmienił menu w międzyczasie = zacznij od nowa.
  if array(select x ->> 'id' from jsonb_array_elements(o) x order by 1)
       is distinct from array(select s.id::text from public.menu_sections s where s.venue_id = c.v order by 1)
     or array(select i from jsonb_array_elements(o) x, jsonb_array_elements_text(x -> 'itemIds') i order by 1)
       is distinct from array(select i.id::text from public.menu_items i where i.venue_id = c.v order by 1) then
    perform private.conflict('changed');
  end if;
  update public.menu_sections s set pos = u.n from jsonb_array_elements(o) with ordinality u(x, n) where s.id = (u.x ->> 'id')::uuid;
  update public.menu_items m set pos = k.n, section_id = (u.x ->> 'id')::uuid
    from jsonb_array_elements(o) u(x), jsonb_array_elements_text(u.x -> 'itemIds') with ordinality k(id, n) where m.id = k.id::uuid;
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.arrange', 'user');

create function public.api_biz_menu_import(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.menu.import', p, true);
  d jsonb := p #> '{draft,sections}';
  top integer := private.cfg_int('limits', 'menuItems');
  s record;
  i record;
  added jsonb := '[]';
  items jsonb;
  section uuid;
begin
  if c.done is not null then return c.done; end if;
  if jsonb_typeof(d) is distinct from 'array' then
    perform private.invalid('draft', 'format');
  elsif exists (select 1 from jsonb_array_elements(d) x where jsonb_typeof(x -> 'items') is distinct from 'array') then
    perform private.invalid('draft', 'format');
  elsif jsonb_array_length(d) > top then
    perform private.invalid('draft', 'too_big');
  elsif (select sum(jsonb_array_length(x -> 'items')) from jsonb_array_elements(d) x) > top then
    -- przed pętlą: każda pozycja to kilka sprawdzeń, a na liście może ich być sto tysięcy
    perform private.over_limit('menu_items', top);
  end if;
  for s in select x, 'sections.' || (n - 1) as f from jsonb_array_elements(d) with ordinality u(x, n) loop
    items := '[]';
    for i in select x, s.f || '.items.' || (n - 1) as f from jsonb_array_elements(s.x -> 'items') with ordinality u(x, n) loop
      items := items || jsonb_build_object('name', private.a_l10n(i.x, 'name', private.lok_text_max('menuItem'), true, i.f || '.name'),
        'note', private.a_l10n(i.x, 'note', private.lok_text_max('menuNote'), false, i.f || '.note'),
        'price', private.a_int(i.x, 'priceGrosze', 0, 10000000, false, i.f || '.priceGrosze'), 'alcohol', coalesce(i.x -> 'alcohol' = 'true', false));
    end loop;
    added := added || jsonb_build_object('name', private.a_l10n(s.x, 'name', private.lok_text_max('menuSection'), true, s.f || '.name'), 'items', items);
  end loop;
  perform private.ok();
  if (select count(*) from public.menu_items x where x.venue_id = c.v) + (select coalesce(sum(jsonb_array_length(x -> 'items')), 0) from jsonb_array_elements(added) x) > top then
    perform private.over_limit('menu_items', top);
  end if;
  for s in select x from jsonb_array_elements(added) with ordinality u(x, n) order by n loop
    insert into public.menu_sections (venue_id, name, pos) values (c.v, s.x -> 'name', private.lok_next_pos(c.v)) returning id into section;
    insert into public.menu_items (venue_id, section_id, name, note, price_grosze, alcohol, pos)
      select c.v, section, u.x -> 'name', u.x -> 'note', (u.x ->> 'price')::integer, (u.x ->> 'alcohol')::boolean, u.n
        from jsonb_array_elements(s.x -> 'items') with ordinality u(x, n);
  end loop;
  return private.lok_end(c, private.lok_menu(c.v));
end $$;
select private.expose('biz.menu.import', 'user');

/* ─────────────────────────────────────────────────────────────── oferty ── */

create function private.lok_offer(o uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  n record;
begin
  select * into x from public.offers f where f.id = o;
  select count(*) as claimed, count(*) filter (where c.status = 'used') as used into n from public.claims c where c.offer_id = o;
  return jsonb_build_object('id', x.id, 'title', x.title, 'terms', x.terms, 'reward', x.reward, 'photo', x.photo, 'cost', x.cost, 'stock', x.stock,
    'perGuest', x.per_guest, 'validFrom', private.iso(x.valid_from), 'validTo', private.iso(x.valid_to), 'window', x.time_window,
    'status', private.offer_status(o), 'left', private.offer_left(o), 'claimed', n.claimed, 'used', n.used, 'createdAt', private.iso(x.created_at));
end $$;

create function private.lok_reward(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := private.lok_obj(p, 'reward');
  kind text := private.a_enum(r, 'type', array['gift', 'price', 'percent'], true, 'reward.type');
  regular integer;
  price integer;
  lowest integer;
begin
  if kind = 'percent' then
    return jsonb_build_object('type', kind, 'percent', private.a_int(r, 'percent', 1, private.cfg_int('offer', 'maxPercent'), true, 'reward.percent'));
  elsif kind = 'price' then
    regular := private.a_int(r, 'regularGrosze', 1, 10000000, true, 'reward.regularGrosze');
    price := private.a_int(r, 'priceGrosze', 0, 10000000, true, 'reward.priceGrosze');
    lowest := private.a_int(r, 'lowest30Grosze', 1, 10000000, true, 'reward.lowest30Grosze');
    if price >= regular then perform private.bad('reward.priceGrosze', 'too_big'); end if;
    if lowest > regular then perform private.bad('reward.lowest30Grosze', 'too_big'); end if;
    return jsonb_build_object('type', kind, 'regularGrosze', regular, 'priceGrosze', price, 'lowest30Grosze', lowest);
  end if;
  return '{"type":"gift"}';
end $$;

create function private.lok_window(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  w jsonb := private.lok_obj(p, 'window');
  days jsonb;
begin
  if w = '{}' then
    if jsonb_typeof(p -> 'window') not in ('null', 'object') then perform private.bad('window', 'format'); end if;
    if jsonb_typeof(p -> 'window') is distinct from 'object' then return null; end if;
  end if;
  if jsonb_typeof(w -> 'days') is distinct from 'array' or w -> 'days' = '[]' then
    perform private.bad('window.days', 'required');
  elsif not '[1, 2, 3, 4, 5, 6, 7]'::jsonb @> (w -> 'days') then
    perform private.bad('window.days', 'unknown');
  else
    select jsonb_agg(d order by d) into days from (select distinct x::numeric::integer as d from jsonb_array_elements_text(w -> 'days') x) u;
  end if;
  return jsonb_build_object('days', days, 'from', private.a_time(w, 'from', true, 'window.from'), 'to', private.a_time(w, 'to', true, 'window.to'));
end $$;

/** Miejsce w planie dla oferty, która zaraz zacznie działać. */
create function private.lok_offer_place(v text, o uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare top integer := (private.limits_of(v) ->> 'activeOffers')::integer;
begin
  if private.lok_used(v, 'offers', o) >= top then
    perform private.over_limit('offers', top);
  end if;
end $$;

create function public.api_biz_offers_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from private.biz(p);
  return (select coalesce(jsonb_agg(private.lok_offer(o.id) order by o.created_at desc, o.id desc), '[]')
    from public.offers o where o.venue_id = b.venue_id and o.removed_at is null);
end $$;
select private.expose('biz.offers.list', 'user');

create function public.api_biz_offers_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.offers.save', p, true);
  offer_id uuid := private.a_id(p, 'offerId', false);
  t jsonb := private.lok_obj(p, 'offer');
  old public.offers;
  n public.offers;
  live boolean;
  taken integer;
  step integer := private.cfg_int('offer', 'costStep');
begin
  if c.done is not null then return c.done; end if;
  if offer_id is not null then
    select * into old from public.offers x where x.id = offer_id and x.venue_id = c.v and x.removed_at is null for update;
    if old.id is null then perform private.not_found(); end if;
  end if;
  live := old.published_at is not null or p -> 'publish' = 'true';
  n := old;
  n.title := private.a_l10n(t, 'title', private.lok_text_max('offerTitle'), true);
  n.terms := private.a_l10n(t, 'terms', private.lok_text_max('offerTerms'));
  n.reward := private.lok_reward(t);
  n.cost := private.a_int(t, 'cost', private.cfg_int('offer', 'minCost'), private.cfg_int('offer', 'maxCost'));
  if n.cost % step <> 0 then perform private.bad('cost', 'format'); end if;
  select count(*) into taken from public.claims x where x.offer_id = old.id and x.status in ('active', 'used');
  n.stock := private.a_int(t, 'stock', greatest(1, taken), private.cfg_int('offer', 'maxStock'), false);
  n.per_guest := private.a_int(t, 'perGuest', 1, private.cfg_int('offer', 'maxStock'), false);
  n.valid_from := private.a_at(t, 'validFrom', false);
  n.valid_to := private.a_at(t, 'validTo', false);
  if n.valid_to <= n.valid_from then
    perform private.bad('validTo', 'too_small');
  elsif live and n.valid_to <= now() and private.iso(n.valid_to) is distinct from private.iso(old.valid_to) then
    perform private.bad('validTo', 'in_past');
  end if;
  n.time_window := private.lok_window(t);
  perform private.ok();
  perform private.no_alcohol(n.title, 'title');
  perform private.no_alcohol(n.terms, 'terms');
  if live and old.published_at is null then
    if (select x.status from public.venues x where x.id = c.v) = 'suspended' then perform private.not_allowed('state'); end if;
    n.published_at := now();
  end if;
  n.photo := private.lok_photo(t, 'photo', 'offer', c.me, old.photo);
  -- Zmiana oferty, która i tak czeka na większy plan, nikomu miejsca nie zabiera.
  if private.offer_holds(n) and (old.id is null or not private.offer_holds(old)) then
    perform private.lok_offer_place(c.v, old.id);
  end if;
  if old.id is null then
    insert into public.offers (venue_id, title, terms, reward, photo, cost, stock, per_guest, valid_from, valid_to, time_window, published_at)
      values (c.v, n.title, n.terms, n.reward, n.photo, n.cost, n.stock, n.per_guest, n.valid_from, n.valid_to, n.time_window, n.published_at)
      returning offers.id into n.id;
  else
    update public.offers x set title = n.title, terms = n.terms, reward = n.reward, photo = n.photo, cost = n.cost, stock = n.stock, per_guest = n.per_guest,
      valid_from = n.valid_from, valid_to = n.valid_to, time_window = n.time_window, published_at = n.published_at
     where x.id = old.id;
  end if;
  return private.lok_end(c, private.lok_offer(n.id));
end $$;
select private.expose('biz.offers.save', 'user');

create function public.api_biz_offers_set_paused(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.offers.setPaused', p);
  ref uuid := private.a_id(p, 'offerId');
  o public.offers;
  paused boolean;
begin
  select * into o from public.offers x where x.id = ref and x.venue_id = c.v and x.removed_at is null for update;
  if o.id is null then perform private.ok(); perform private.not_found(); end if;
  paused := private.a_bool(p, 'paused', true);
  perform private.ok();
  if o.published_at is null then
    perform private.not_allowed('state');
  end if;
  if (o.paused_at is not null) <> paused then
    o.paused_at := case when paused then now() end;
    if private.offer_holds(o) then perform private.lok_offer_place(c.v, o.id); end if;
    update public.offers x set paused_at = o.paused_at where x.id = o.id;
  end if;
  return private.lok_end(c, private.lok_offer(o.id));
end $$;
select private.expose('biz.offers.setPaused', 'user');

/** Kupony, które goście już mają, zostają ważne do końca. */
create function public.api_biz_offers_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.offers.remove', p);
  ref uuid := private.a_id(p, 'offerId');
begin
  update public.offers x set removed_at = now() where x.id = ref and x.venue_id = c.v and x.removed_at is null;
  perform private.ok();
  return private.lok_end(c, '{"ok":true}');
end $$;
select private.expose('biz.offers.remove', 'user');

/* ───────────────────────────────────────────────────────────── relacje ── */

create function private.lok_story(s uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.stories;
begin
  select * into x from public.stories y where y.id = s;
  return jsonb_build_object('id', x.id, 'photo', x.photo, 'text', x.text, 'action', x.action, 'publishedAt', private.iso(x.published_at),
    'expiresAt', private.iso(x.expires_at), 'live', exists (select 1 from private.live_stories(x.venue_id) l where l.id = s),
    -- `views` to licznik ze starej wersji: liczył te same osoby, więc nie dodajemy
    'views', greatest(x.views, (select count(*) from public.story_views w where w.story_id = s)));
end $$;

create function public.api_biz_stories_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from private.biz(p);
  return (select coalesce(jsonb_agg(private.lok_story(s.id) order by s.published_at desc, s.id desc), '[]') from public.stories s
    where s.venue_id = b.venue_id and s.removed_at is null and s.published_at > now() - interval '30 days' and s.published_at <= now());
end $$;
select private.expose('biz.stories.list', 'user');

create function public.api_biz_stories_publish(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.stories.publish', p, true, false);
  t jsonb := private.lok_obj(p, 'story');
  a jsonb := private.lok_obj(t, 'action');
  words jsonb;
  hours integer;
  goes text;
  top integer;
  photo jsonb;
  s uuid;
begin
  if c.done is not null then return c.done; end if;
  perform private.need_flag('stories');
  words := private.a_l10n(t, 'text', private.lok_text_max('story'), jsonb_typeof(t -> 'photo') is distinct from 'object');
  hours := (private.lok_pick(t, 'hours', private.cfg('limits', 'storyHours')) #>> '{}')::numeric::integer;
  if jsonb_typeof(t -> 'action') = 'object' then
    goes := private.a_enum(a, 'to', array['offer', 'event'], true, 'action');
  end if;
  perform private.ok();
  perform private.no_alcohol(words, 'text');
  if (select x.status from public.venues x where x.id = c.v) <> 'verified' then
    perform private.not_allowed('state');
  end if;
  top := (private.limits_of(c.v) ->> 'liveStories')::integer;
  if top = 0 then
    perform private.not_allowed('plan');
  elsif private.lok_used(c.v, 'stories') >= top then
    perform private.over_limit('stories', top);
  end if;
  if (goes = 'offer' and not exists (select 1 from public.offers o where o.id = private.to_id(a ->> 'id') and o.venue_id = c.v and o.removed_at is null))
     or (goes = 'event' and not exists (select 1 from public.events e where e.id = private.to_id(a ->> 'id') and e.venue_id = c.v
       and e.removed_at is null and e.cancelled_at is null and private.event_end(e.starts_at, e.ends_at) > now())) then
    perform private.not_found();
  end if;
  photo := private.lok_photo(t, 'photo', 'story', c.me, null);
  insert into public.stories (venue_id, photo, text, action, published_at, expires_at, created_by)
    values (c.v, photo, words, case when goes is not null then jsonb_build_object('to', goes, 'id', private.to_id(a ->> 'id')) end,
      now(), now() + make_interval(hours => hours), c.me)
    returning id into s;
  return private.lok_end(c, private.lok_story(s));
end $$;
select private.expose('biz.stories.publish', 'user');

create function public.api_biz_stories_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.stories.remove', p, false, false);
  ref uuid := private.a_id(p, 'storyId');
begin
  update public.stories x set removed_at = now() where x.id = ref and x.venue_id = c.v and x.removed_at is null;
  perform private.ok();
  return private.lok_end(c, '{"ok":true}');
end $$;
select private.expose('biz.stories.remove', 'user');

/* ────────────────────────────────────────────────────────── wydarzenia ── */

create function private.lok_event(e uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.event_card(e, me) || (select jsonb_build_object('about', x.about, 'ticketUrl', x.ticket_url) from public.events x where x.id = e);
end $$;

create function public.api_biz_events_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  ahead boolean;
  ids text[];
  q record;
begin
  select * into b from private.biz(p);
  ahead := private.a_enum(p, 'when', array['upcoming', 'past']) = 'upcoming';
  perform private.ok();
  ids := array(select e.id::text from public.events e where e.venue_id = b.venue_id and e.removed_at is null
      and (private.event_end(e.starts_at, e.ends_at) > now()) = ahead
    order by case when ahead then e.starts_at end, case when not ahead then e.starts_at end desc, e.id);
  select * into q from private.page(ids, p);
  return jsonb_build_object('items', (select coalesce(jsonb_agg(private.lok_event(u.x::uuid, b.me) order by u.n), '[]')
    from unnest(q.page) with ordinality u(x, n)), 'cursor', q.cursor);
end $$;
select private.expose('biz.events.list', 'user');

create function public.api_biz_events_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.events.save', p, true);
  event_id uuid := private.a_id(p, 'eventId', false);
  t jsonb := private.lok_obj(p, 'event');
  old public.events;
  n public.events;
  top integer;
begin
  if c.done is not null then return c.done; end if;
  if event_id is not null then
    select * into old from public.events x where x.id = event_id and x.venue_id = c.v and x.removed_at is null for update;
    if old.id is null then perform private.not_found(); end if;
  end if;
  n := old;
  n.title := private.a_l10n(t, 'title', private.lok_text_max('eventTitle'), true);
  n.about := private.a_l10n(t, 'about', private.lok_text_max('eventAbout'));
  n.kind := private.a_enum(t, 'kind', array['music', 'party', 'food', 'art', 'market', 'film', 'workshop', 'other']);
  n.starts_at := private.a_at(t, 'startsAt');
  if n.starts_at <= now() and private.iso(n.starts_at) is distinct from private.iso(old.starts_at) then
    perform private.bad('startsAt', 'in_past');
  elsif n.starts_at > now() + make_interval(days => private.cfg_int('limits', 'eventDaysAhead')) then
    perform private.bad('startsAt', 'too_far_ahead');
  end if;
  n.ends_at := private.a_at(t, 'endsAt', false);
  if n.ends_at <= n.starts_at then perform private.bad('endsAt', 'too_small'); end if;
  n.price_grosze := private.a_int(t, 'priceGrosze', 0, 10000000, false);
  n.ticket_url := private.a_link(t, 'ticketUrl');
  perform private.ok();
  perform private.no_alcohol(n.title, 'title');
  perform private.no_alcohol(n.about, 'about');
  if old.cancelled_at is not null or (select x.status from public.venues x where x.id = c.v) = 'suspended' then
    perform private.not_allowed('state');
  end if;
  top := (private.limits_of(c.v) ->> 'upcomingEvents')::integer;
  if top = 0 then
    perform private.not_allowed('plan');
  elsif private.lok_used(c.v, 'events', old.id) >= top then
    perform private.over_limit('events', top);
  end if;
  n.cover := private.lok_photo(t, 'cover', 'event', c.me, old.cover);
  if old.id is null then
    -- `title_*` to kolumny starej wersji, wymagane przez tabelę
    insert into public.events (venue_id, starts_at, ends_at, title, about, kind, price_grosze, ticket_url, cover, title_pl, title_en, title_it)
      values (c.v, n.starts_at, n.ends_at, n.title, n.about, n.kind, n.price_grosze, n.ticket_url, n.cover, n.title ->> 'pl', n.title ->> 'en', n.title ->> 'it')
      returning events.id into n.id;
  else
    update public.events x set starts_at = n.starts_at, ends_at = n.ends_at, title = n.title, about = n.about, kind = n.kind, price_grosze = n.price_grosze,
      ticket_url = n.ticket_url, cover = n.cover, title_pl = n.title ->> 'pl', title_en = n.title ->> 'en', title_it = n.title ->> 'it'
     where x.id = old.id;
  end if;
  return private.lok_end(c, private.lok_event(n.id, c.me));
end $$;
select private.expose('biz.events.save', 'user');

create function public.api_biz_events_cancel(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.events.cancel', p);
  ref uuid := private.a_id(p, 'eventId');
  e public.events;
  vars jsonb;
begin
  select * into e from public.events x where x.id = ref and x.venue_id = c.v and x.removed_at is null for update;
  perform private.ok();
  if e.id is null then
    perform private.not_found();
  elsif e.cancelled_at is null then
    if private.event_end(e.starts_at, e.ends_at) <= now() then
      perform private.not_allowed('state');
    end if;
    select jsonb_build_object('event', e.title, 'place', x.name, 'date', private.short_date(e.starts_at, x.timezone)) into vars from public.venues x where x.id = c.v;
    perform private.notify(s.user_id, 'event_cancelled', vars, jsonb_build_object('to', 'event', 'eventId', e.id)) from public.saved_events s where s.event_id = e.id;
    update public.events x set cancelled_at = now() where x.id = e.id;
  end if;
  return private.lok_end(c, private.lok_event(e.id, c.me));
end $$;
select private.expose('biz.events.cancel', 'user');

/* ────────────────────────────────────────────────────────────── opinie ── */

create function public.api_biz_reviews_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  q record;
begin
  select * into b from private.biz(p);
  select * into q from private.page(array(select r.id::text from public.reviews r where r.venue_id = b.venue_id and r.removed_at is null
      and (p -> 'unanswered' is distinct from 'true' or r.reply_text is null) order by r.at desc, r.id desc), p);
  return jsonb_build_object('items', (select coalesce(jsonb_agg(private.review_view(u.x::uuid, b.me) order by u.n), '[]')
    from unnest(q.page) with ordinality u(x, n)), 'cursor', q.cursor);
end $$;
select private.expose('biz.reviews.list', 'user');

create function public.api_biz_reviews_reply(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.reviews.reply', p);
  ref uuid := private.a_id(p, 'reviewId');
  r public.reviews;
  words text;
begin
  select * into r from public.reviews x where x.id = ref and x.venue_id = c.v and x.removed_at is null for update;
  if r.id is null then perform private.ok(); perform private.not_found(); end if;
  if p -> 'text' = 'null' then
    update public.reviews x set reply_text = null, reply_at = null where x.id = r.id;
  else
    words := private.a_text(p, 'text', private.lok_text_max('reply'), true);
    perform private.ok();
    if r.reply_text is distinct from words then
      update public.reviews x set reply_text = words, reply_at = now() where x.id = r.id;
      -- Poprawiona odpowiedź nie dzwoni drugi raz, skasowana i dodana od nowa też nie.
      if r.reply_text is null and private.rate_hit('ring_reply', r.id::text, interval '7 days') = 1 then
        perform private.notify(r.user_id, 'review_reply', jsonb_build_object('venue', (select x.name from public.venues x where x.id = c.v), 'text', words),
          jsonb_build_object('to', 'venue', 'venueId', c.v));
      end if;
    end if;
  end if;
  return private.lok_end(c, private.review_view(r.id, c.me));
end $$;
select private.expose('biz.reviews.reply', 'user');

/* ───────────────────────────────────────────────────────────── stojaki ── */

create function public.api_biz_stands_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from private.biz(p, true);
  return jsonb_build_object(
    'stands', (select coalesce(jsonb_agg(private.stand_view(s.id) order by s.created_at, s.id), '[]') from public.stands s where s.venue_id = b.venue_id),
    'orders', (select coalesce(jsonb_agg(private.stand_order_view(o.id) order by o.created_at desc, o.id desc), '[]') from public.stand_orders o where o.venue_id = b.venue_id));
end $$;
select private.expose('biz.stands.list', 'user');

/** Prośba, nie płatność. Cenę liczy baza. */
create function public.api_biz_stands_order(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.stands.order', p, true);
  design jsonb := private.lok_obj(p, 'design');
  a jsonb := private.lok_obj(p, 'address');
  quantity integer;
  delivery text;
  color text;
  caption text;
  address jsonb;
  top integer := private.cfg_int('limits', 'openStandOrders');
  o uuid;
begin
  if c.done is not null then return c.done; end if;
  quantity := (private.lok_pick(p, 'quantity', '[1, 3]') #>> '{}')::numeric::integer;
  delivery := private.a_enum(p, 'delivery', array['courier', 'handover']);
  color := private.a_enum(design, 'color', array['black', 'white'], true, 'design.color');
  caption := coalesce(private.a_line(design, 'caption', private.lok_text_max('standCaption'), false, 0, 'design.caption'), '');
  address := jsonb_build_object(
    'name', private.a_line(a, 'name', private.lok_text_max('venueName'), true, 0, 'address.name'),
    'street', private.a_line(a, 'street', private.lok_text_max('address'), true, 0, 'address.street'),
    'postCode', private.a_line(a, 'postCode', 10, true, 0, 'address.postCode'),
    'city', private.a_line(a, 'city', private.lok_text_max('personName'), true, 0, 'address.city'),
    'phone', private.a_phone(a, 'phone', true, 'address.phone'));
  if address ->> 'postCode' !~ '^\d{2}-\d{3}$' then perform private.bad('address.postCode', 'format'); end if;
  perform private.ok();
  perform private.no_alcohol(to_jsonb(caption), 'design.caption');
  if (select count(*) from public.stand_orders x where x.venue_id = c.v and x.status in ('requested', 'accepted')) >= top then
    perform private.over_limit('requests', top);
  end if;
  insert into public.stand_orders (venue_id, user_id, quantity, color, caption, delivery, address, items_grosze, shipping_grosze)
    values (c.v, c.me, quantity, color, caption, delivery, address,
      private.cfg_int('prices', 'stand', case quantity when 3 then 'three' else 'one' end), private.cfg_int('prices', 'stand', delivery))
    returning id into o;
  perform private.queue_add('stand_order', o::text, c.v, c.me);
  return private.lok_end(c, private.stand_order_view(o));
end $$;
select private.expose('biz.stands.order', 'user');

create function public.api_biz_stands_cancel_order(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.stands.cancelOrder', p);
  ref uuid := private.a_id(p, 'orderId');
  o public.stand_orders;
begin
  select * into o from public.stand_orders x where x.id = ref and x.venue_id = c.v for update;
  perform private.ok();
  if o.id is null then
    perform private.not_found();
  elsif o.status in ('requested', 'accepted') then
    -- Kody odwołanego zamówienia nigdy nie działały.
    delete from public.stands s where s.order_id = o.id;
    update public.stand_orders x set status = 'cancelled', cancelled_by = 'venue', updated_at = now() where x.id = o.id;
    perform private.queue_close('stand_order', o.id::text);
  elsif o.status <> 'cancelled' then
    perform private.not_allowed('state');
  end if;
  return private.lok_end(c, private.stand_order_view(o.id));
end $$;
select private.expose('biz.stands.cancelOrder', 'user');

create function public.api_biz_stands_replace_code(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.stands.replaceCode', p, true);
  ref uuid := private.a_id(p, 'standId');
  s public.stands;
  fresh text;
begin
  if c.done is not null then return c.done; end if;
  select * into s from public.stands x where x.id = ref and x.venue_id = c.v for update;
  perform private.ok();
  if s.id is null then
    perform private.not_found();
  elsif s.type <> 'qr' then
    -- kod naszego stojaka jest na nim wydrukowany i wgrany do chipa
    perform private.not_allowed('state');
  end if;
  perform private.rate_take('stand_code', c.v, private.cfg_int('limits', 'standCodeChangesPerDay'), interval '1 day', 'requests');
  loop
    fresh := private.code(8);
    exit when not exists (select 1 from public.stands x where x.code = fresh);
  end loop;
  update public.stands x set code = fresh, last_tap_at = null where x.id = s.id;
  return private.lok_end(c, private.stand_view(s.id));
end $$;
select private.expose('biz.stands.replaceCode', 'user');

/* ──────────────────────────────────────────────────────────────── plan ── */

create function public.api_biz_plan_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from private.biz(p, true);
  return private.plan_state(b.venue_id);
end $$;
select private.expose('biz.plan.get', 'user');

create function public.api_biz_plan_start_trial(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.plan.startTrial', p, true);
  x public.venues;
begin
  if c.done is not null then return c.done; end if;
  select * into x from public.venues y where y.id = c.v;
  if x.trial_used_at is not null then
    perform private.conflict('trial_used');
  elsif x.status <> 'verified' or private.plan_of(c.v) <> 'base' then
    perform private.not_allowed('state');
  end if;
  insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at)
    values (c.v, private.cfg_text('trial', 'plan'), 'trial', now(), now() + make_interval(days => private.cfg_int('trial', 'days')));
  update public.venues y set trial_used_at = now() where y.id = c.v;
  return private.lok_end(c, private.plan_state(c.v), true);
end $$;
select private.expose('biz.plan.startTrial', 'user');

/** Ostatnia cyfra NIP sprawdza dziewięć pozostałych. */
create function private.lok_nip(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(t ~ '^\d{10}$' and (select sum(w * substr(t, n::integer, 1)::integer) from unnest(array[6, 5, 7, 2, 3, 4, 5, 6, 7]) with ordinality u(w, n)) % 11
    = right(t, 1)::integer, false);
$$;

/** Prośba o plan. Niczego nie pobiera: odzywamy się z fakturą. */
create function public.api_biz_plan_request(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.plan.request', p, true);
  i jsonb := private.lok_obj(p, 'invoice');
  plan text;
  period text;
  nip text;
  invoice jsonb;
  price integer;
  open_one uuid;
  r uuid;
begin
  if c.done is not null then return c.done; end if;
  plan := private.a_enum(p, 'plan', array['pro', 'vip']);
  period := private.a_enum(p, 'period', array['month', 'year']);
  nip := regexp_replace(regexp_replace(private.a_line(i, 'nip', 20, true, 0, 'invoice.nip'), '^PL', '', 'i'), '[\s-]', '', 'g');
  if nip is not null and not private.lok_nip(nip) then perform private.bad('invoice.nip', 'format'); end if;
  invoice := jsonb_build_object('company', private.a_line(i, 'company', private.lok_text_max('address'), true, 0, 'invoice.company'), 'nip', nip,
    'address', private.a_line(i, 'address', private.lok_text_max('address'), true, 0, 'invoice.address'), 'email', private.a_email(i, 'email', true, 'invoice.email'));
  perform private.ok();
  if plan = 'vip' then perform private.need_flag('vip'); end if;
  price := case when period = 'year' then private.cfg_int('prices', plan, 'year') when plan = 'pro' then private.pro_month(c.v) else private.cfg_int('prices', plan, 'month') end;
  if price is null then
    perform private.invalid('period', 'unknown');
  end if;
  select b.id into open_one from public.billing_requests b where b.venue_id = c.v and b.status = 'open';
  if open_one is not null then
    perform private.conflict('already_open', open_one::text);
  end if;
  insert into public.billing_requests (venue_id, user_id, plan, period, price_grosze, founder, invoice)
    values (c.v, c.me, plan, period, price, plan = 'pro' and period = 'month' and price = private.cfg_int('prices', 'founder', 'month'), invoice)
    returning id into r;
  perform private.queue_add('billing', r::text, c.v, c.me);
  return private.lok_end(c, private.plan_state(c.v));
end $$;
select private.expose('biz.plan.request', 'user');

create function public.api_biz_plan_cancel_request(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c private.lok_call := private.lok_write('biz.plan.cancelRequest', p);
  ref uuid := private.a_id(p, 'requestId');
  r public.billing_requests;
begin
  select * into r from public.billing_requests x where x.id = ref and x.venue_id = c.v for update;
  perform private.ok();
  if r.id is null then
    perform private.not_found();
  elsif r.status in ('accepted', 'rejected') then
    perform private.not_allowed('state');
  elsif r.status = 'open' then
    update public.billing_requests x set status = 'cancelled', decided_at = now() where x.id = r.id;
    perform private.queue_close('billing', r.id::text);
  end if;
  return private.lok_end(c, private.plan_state(c.v));
end $$;
select private.expose('biz.plan.cancelRequest', 'user');

/* ──────────────────────────────────────────────────── ostatnia linia obrony ── */

create trigger offers_no_alcohol before insert or update on public.offers for each row execute function private.guard_alcohol('title', 'terms');
create trigger stories_no_alcohol before insert or update on public.stories for each row execute function private.guard_alcohol('text');
create trigger events_no_alcohol before insert or update on public.events for each row execute function private.guard_alcohol('title', 'about');
create trigger stand_orders_no_alcohol before insert or update on public.stand_orders for each row execute function private.guard_alcohol('caption');
