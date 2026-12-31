-- Firma, część druga, funkcje: dla kogo kupon i jak długo ważny, naklejki, wyświetlenia, porównania i ranga, dane do faktury,
-- „nie przedłużaj”, zbiorcze stuknięcia i raport miesiąca. Kolumny i liczby są w 0029.
--
-- Funkcje, które należą też do innych części aplikacji (wizytówka, eksport danych, zegar, usunięcie konta), zmieniamy tu
-- po kawałku: `pg_temp.patch` bierze ich obecną treść i podmienia jedno miejsce. Gdy miejsca już nie ma, migracja staje.

create function pg_temp.patch(f regprocedure, old text, new text) returns void
language plpgsql as $$
declare
  body text := pg_get_functiondef(f);
  times integer := (length(body) - length(replace(body, old, ''))) / length(old);
begin
  if times <> 1 then
    raise exception 'Zmiana % nie pasuje (% razy): %', f, times, old;
  end if;
  execute replace(body, old, new);
end $$;

/* ═══════════════════════════════════════════════════ dla kogo i jak długo ═══ */

create function private.audience_of(x public.offers) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(x.audience, jsonb_build_object('type', case when x.cost > 0 then 'points' else 'every_tap' end));
$$;

/** Stuknięcia jednej osoby w jednym lokalu, bez prób zespołu na własnym stojaku. */
create function private.visits_of(v text, who uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.taps t where t.user_id = who and t.venue_id = v and not t.test;
$$;

/** Do kiedy byłby ważny kupon wzięty teraz: 15 minut, do zamknięcia albo tydzień. Nigdy dłużej niż oferta. */
create function private.claim_until(o uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  tz text;
  short constant timestamptz := now() + private.cfg_int('coupon', 'minutes') * interval '1 minute';
  night timestamptz;
  last timestamptz;
  until timestamptz := short;
begin
  select * into x from public.offers f where f.id = o;
  if x.keep = 'week' then
    until := now() + private.cfg_int('coupon', 'weekDays') * interval '24 hours';
  elsif x.keep = 'today' then
    select v.timezone into tz from public.venues v where v.id = x.venue_id;
    night := private.wall(private.work_day(now(), tz) + 1, private.cfg_text('day_starts'), tz);
    if private.has_hours(x.venue_id) then
      select s.ends_at into last from private.open_spans(x.venue_id, (now() at time zone tz)::date - 1, 3) s
       where s.ends_at > now() and s.starts_at < night order by s.starts_at desc limit 1;
    end if;
    -- otwarte całą dobę: nie ma zamknięcia, więc dzień kończy się, gdy zaczyna się następny
    until := greatest(short, case when last <= now() + interval '24 hours' then last else night end);
  end if;
  return least(until, x.valid_to);
end $$;

/** Czy między dwiema chwilami jest taka, w której lokal jest otwarty i działa okno oferty. */
create function private.usable_between(v text, w jsonb, a timestamptz, b timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := (select x.timezone from public.venues x where x.id = v);
  timed constant boolean := coalesce(jsonb_typeof(w) = 'object', false);
  timetable constant boolean := private.has_hours(v);
begin
  return exists (
    select 1 from (select s.starts_at, s.ends_at from private.window_spans(case when timed then w end, tz, 10) s union all select a, b where not timed) x
      cross join (select s.starts_at, s.ends_at from private.open_spans(v, (a at time zone tz)::date - 1, 10) s where timetable union all select a, b where not timetable) o
     where greatest(x.starts_at, o.starts_at, a) < least(x.ends_at, o.ends_at, b));
end $$;
create function private.window_on(w jsonb, tz text, at timestamptz default now()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.window_spans(w, tz, 2) s where s.starts_at <= window_on.at and window_on.at < s.ends_at);
$$;

/** Czy gość jest tym, dla kogo jest oferta. Jedno stuknięcie to jeden kupon z oferty. */
create function private.audience_block(x public.offers, me uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  a constant jsonb := private.audience_of(x);
  kind constant text := a ->> 'type';
  last timestamptz;
  visits integer;
  fresh boolean;
begin
  if kind = 'points' then
    return null;
  end if;
  select max(t.at), count(*) filter (where not t.test) into last, visits from public.taps t where t.user_id = me and t.venue_id = x.venue_id;
  fresh := coalesce(last > now() - private.cfg_int('tap', 'againAfterHours') * interval '1 hour', false);
  if kind = 'first_tap' and (visits > 1 or (visits = 1 and not fresh)) then
    return 'first_only';
  -- „stuknij” pomaga tylko wtedy, gdy następne stuknięcie będzie tym właściwym
  elsif kind = 'visits' and visits + (not fresh)::integer < (a ->> 'from')::integer then
    return 'visits';
  elsif not fresh then
    return 'tap';
  elsif exists (select 1 from public.claims c where c.user_id = me and c.offer_id = x.id and c.status = 'used' and c.created_at >= last) then
    return case kind when 'first_tap' then 'first_only' else 'tap' end;
  end if;
  return null;
end $$;

create or replace function private.claim_block(o uuid, me uuid, is_open boolean default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  tz text;
  until timestamptz;
  hours jsonb;
  mine record;
  why text;
begin
  select * into x from public.offers f where f.id = o;
  select v.timezone into tz from public.venues v where v.id = x.venue_id;
  select coalesce(bool_or(c.offer_id = o), false) as same, coalesce(bool_or(c.keep = 'short'), false) as short into mine
    from public.claims c where c.user_id = me and c.status = 'active' and c.expires_at > now();
  if mine.same then return null; end if;
  if private.offer_left(o) = 0 then return 'sold_out'; end if;
  if x.keep = 'short' then
    if is_open is null then
      hours := private.open_state(x.venue_id);
      is_open := hours ->> 'why' = 'no_hours' or (hours ->> 'open')::boolean;
    end if;
    if not is_open then return 'closed'; end if;
    if jsonb_typeof(x.time_window) = 'object' and not private.window_on(x.time_window, tz) then return 'window'; end if;
  else
    -- dłuższy kupon można wziąć o każdej porze, byle była jeszcze jakaś, w której zadziała
    until := private.claim_until(o);
    if not private.usable_between(x.venue_id, null, now(), until) then return 'closed'; end if;
    if jsonb_typeof(x.time_window) = 'object' and not private.usable_between(x.venue_id, x.time_window, now(), until) then return 'window'; end if;
  end if;
  if me is null then return 'sign_in'; end if;
  if x.keep = 'short' and mine.short then return 'other_active'; end if;
  if x.per_guest is not null and (select count(*) from public.claims c where c.user_id = me and c.offer_id = o and c.status = 'used') >= x.per_guest then
    return 'used';
  end if;
  if (select count(*) from public.claims c where c.user_id = me and c.created_at > now() - interval '24 hours') >= private.cfg_int('coupon', 'perDay') then
    return 'day_limit';
  end if;
  why := private.audience_block(x, me);
  return coalesce(why, case when private.balance(me) < x.cost then 'points' end);
end $$;

create or replace function private.offer_view(o uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  why text := private.claim_block(o, me);
begin
  select * into x from public.offers f where f.id = o;
  return jsonb_build_object('id', x.id, 'venue', private.venue_ref(x.venue_id), 'title', x.title, 'terms', x.terms, 'reward', x.reward, 'photo', x.photo,
    'cost', x.cost, 'validTo', private.iso(x.valid_to), 'window', x.time_window, 'audience', private.audience_of(x), 'keep', x.keep, 'left', private.offer_left(o),
    'my', jsonb_build_object('canClaim', why is null, 'why', why, 'visits', private.visits_of(x.venue_id, me)));
end $$;

create or replace function private.claim_view(c uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.claims;
  s text;
begin
  select * into x from public.claims k where k.id = c;
  s := case when x.status = 'active' and x.expires_at <= now() then 'expired' else x.status end;
  return jsonb_build_object('id', x.id, 'status', s, 'offerId', x.offer_id, 'title', x.title, 'terms', x.terms, 'reward', x.reward,
    'venue', private.venue_ref(x.venue_id), 'cost', x.cost, 'token', case when s = 'active' then x.token end, 'code', case when s = 'active' then x.code end,
    'createdAt', private.iso(x.created_at), 'expiresAt', private.iso(x.expires_at), 'usedAt', private.iso(x.used_at),
    'refunded', x.cost > 0 and s in ('expired', 'cancelled'), 'keep', x.keep, 'window', x.time_window, 'crew', x.crew);
end $$;

create or replace function public.api_coupons_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.viewer();
  only_venue text := private.a_key(p, 'venueId', false);
  near jsonb := private.a_place(p, 'near');
  claimable boolean := coalesce(private.a_bool(p, 'claimable'), false);
  have integer := coalesce(private.balance(me), 0);
  active uuid[] := '{}';
  short_one boolean := false;
  day_full boolean;
  open_ones text[] := '{}';
  tapped text[] := '{}';
  known text[] := '{}';
  ids text[];
  page record;
begin
  perform private.ok();
  if me is not null then
    tapped := array(select t.venue_id from public.taps t where t.user_id = me and t.at > now() - private.cfg_int('tap', 'againAfterHours') * interval '1 hour');
    known := array(select distinct t.venue_id from public.taps t where t.user_id = me and not t.test);
    select coalesce(array_agg(c.offer_id), '{}'), coalesce(bool_or(c.keep = 'short'), false) into active, short_one
      from public.claims c where c.user_id = me and c.status = 'active' and c.expires_at > now();
    day_full := (select count(*) from public.claims c where c.user_id = me and c.created_at > now() - interval '24 hours') >= private.cfg_int('coupon', 'perDay');
    open_ones := array(select private.open_now());
  end if;
  -- Ta sama zasada co `claim_block` i `visible_offers`, ale liczona zbiorczo: lista dotyczy całego miasta, a pytanie
  -- po kolei o trzy tysiące ofert trwało dwie sekundy. O to, czego nie da się policzyć zbiorczo (kto był który raz,
  -- czy dłuższy kupon jeszcze gdzieś zadziała), pytamy `claim_block` tylko tam, gdzie reszta już pozwala.
  with town as materialized (
    select v.id, v.timezone, v.lat, v.lng, (private.limits_of(v.id) ->> 'activeOffers')::integer as places
      from public.venues v where v.status = 'verified' and not v.hidden and v.removed_at is null and (only_venue is null or v.id = only_venue)
  ), held as (
    select f.id, f.venue_id, f.cost, f.created_at, f.valid_from, f.per_guest, f.time_window, f.keep, private.audience_of(f) ->> 'type' as who,
           row_number() over (partition by f.venue_id order by f.created_at desc, f.id desc) as place
      from public.offers f where private.offer_holds(f) and (only_venue is null or f.venue_id = only_venue)
  ), mine as materialized (
    select c.offer_id, count(*) as used from public.claims c where c.user_id = me and c.status = 'used' group by c.offer_id
  )
  select array_agg(q.id::text order by q.rank, q.far, q.cost, q.created_at desc, q.id desc) into ids from (
    select r.id, r.cost, r.created_at, r.far, r.can, case when r.remaining = 0 or r.missed then 3 when r.can then 0 when r.cost <= have then 1 else 2 end as rank
      from (
        select f.id, f.cost, f.created_at, l.remaining,
               f.who = 'first_tap' and v.id = any (known) and private.claim_block(f.id, me) = 'first_only' as missed,
               case when near is not null then private.dist((near ->> 'lat')::float8, (near ->> 'lng')::float8, v.lat, v.lng) else 0 end as far,
               case when me is null then false when f.id = any (active) then true
                 when (short_one and f.keep = 'short') or day_full or f.cost > have or l.remaining = 0 then false
                 when m.used >= f.per_guest then false
                 when f.who <> 'points' and v.id <> all (tapped) then false
                 when f.who <> 'points' or (f.keep <> 'short' and (o.id is null or jsonb_typeof(f.time_window) = 'object')) then private.claim_block(f.id, me) is null
                 when o.id is null and private.has_hours(v.id) then false
                 when jsonb_typeof(f.time_window) = 'object' then private.window_on(f.time_window, v.timezone)
                 else true end as can
          from town v
          join held f on f.venue_id = v.id and f.place <= v.places and (f.valid_from is null or f.valid_from <= now())
          left join mine m on m.offer_id = f.id
          left join unnest(open_ones) o (id) on o.id = v.id
         -- `offset 0`: zapas policzony raz, a nie w każdym warunku z osobna
         cross join lateral (select private.offer_left(f.id) as remaining offset 0) l offset 0) r) q
   where q.can or not claimable;
  select * into page from private.page(ids, p);
  return jsonb_build_object('items', (select coalesce(jsonb_agg(private.offer_view(x::uuid, me) order by i), '[]') from unnest(page.page) with ordinality u(x, i)), 'cursor', page.cursor);
end $$;

create or replace function public.api_coupons_claim(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'coupons.claim', p);
  o uuid := private.a_id(p, 'offerId');
  per_day constant integer := private.cfg_int('coupon', 'perDay');
  x public.offers;
  mine uuid;
  state text;
  claim uuid;
begin
  if out is not null then return out; end if;
  perform private.ok();
  perform private.lock_person(me);
  perform private.expire_claims(me);
  -- ostatnia sztuka: kto pierwszy zablokuje ofertę
  select * into x from public.offers f where f.id = o for no key update;
  if x.id is null or x.removed_at is not null or not private.is_public(x.venue_id) then perform private.not_found(); end if;
  select c.id into mine from public.claims c where c.user_id = me and c.status = 'active' and c.offer_id = o;
  if mine is not null then
    return private.once_done(me, 'coupons.claim', p, private.claim_view(mine));
  end if;
  state := private.offer_status(o);
  if state = 'ended' then
    perform private.fail('expired', jsonb_build_object('at', private.iso(x.valid_to)));
  elsif state not in ('live', 'sold_out') then
    perform private.not_found();
  end if;

  case private.claim_block(o, me)
    when 'sold_out' then perform private.fail('full', '{"left":0}');
    when 'closed' then perform private.fail('closed', jsonb_build_object('opensAt', private.open_state(x.venue_id) -> 'opensAt'));
    when 'window' then
      perform private.fail('closed', jsonb_build_object('opensAt', (select private.iso(min(s.starts_at))
        from public.venues v cross join lateral private.window_spans(x.time_window, v.timezone) s where v.id = x.venue_id and s.starts_at > now())));
    when 'other_active' then
      perform private.conflict('already_open', (select c.id::text from public.claims c where c.user_id = me and c.status = 'active' and c.keep = 'short'));
    when 'used' then perform private.over_limit('offer_per_guest', x.per_guest);
    when 'day_limit' then
      perform private.over_limit('claims', per_day, (select c.created_at + interval '24 hours' from public.claims c
        where c.user_id = me and c.created_at > now() - interval '24 hours' order by c.created_at desc offset per_day - 1 limit 1));
    when 'tap' then perform private.not_allowed('needs_tap');
    when 'first_only' then perform private.not_allowed('audience');
    when 'visits' then perform private.not_allowed('audience');
    when 'points' then perform private.fail('no_points', jsonb_build_object('need', x.cost, 'have', private.balance(me)));
    else null;
  end case;

  -- Ten sam kod nie wraca dłużej, niż żyje najdłuższy kupon, żeby stary zrzut ekranu nie trafił na cudzy.
  loop
    insert into public.claims as c (user_id, offer_id, venue_id, title, terms, reward, cost, keep, time_window, crew, token, code, expires_at)
    select me, x.id, x.venue_id, x.title, x.terms, x.reward, x.cost, x.keep, x.time_window,
           case when x.audience ->> 'type' = 'crew' then (x.audience ->> 'people')::smallint end, private.token(), k.code, private.claim_until(x.id)
      from (select private.code(private.cfg_int('coupon', 'codeLength')) as code) k
     where not exists (select 1 from public.claims d where d.code = k.code and d.created_at > now() - (private.cfg_int('coupon', 'weekDays') + 1) * interval '24 hours')
    on conflict (code) where status = 'active' do nothing
    returning c.id into claim;
    exit when claim is not null;
  end loop;
  perform private.add_points(me, -x.cost, 'claim', x.venue_id, claim::text);
  return private.once_done(me, 'coupons.claim', p, private.claim_view(claim));
end $$;

/* ─────────────────────────────────────────────────────── oferty w panelu ── */

create or replace function private.lok_offer(o uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  n record;
begin
  select * into x from public.offers f where f.id = o;
  select count(*) as claimed, count(*) filter (where c.status = 'used') as used,
         count(*) filter (where c.status = 'active' and c.expires_at > now()) as out, max(c.expires_at) filter (where c.status = 'active') as last
    into n from public.claims c where c.offer_id = o;
  return jsonb_build_object('id', x.id, 'title', x.title, 'terms', x.terms, 'reward', x.reward, 'photo', x.photo, 'cost', x.cost, 'stock', x.stock,
    'perGuest', x.per_guest, 'validFrom', private.iso(x.valid_from), 'validTo', private.iso(x.valid_to), 'window', x.time_window,
    'audience', private.audience_of(x), 'keep', x.keep,
    -- u gości w ręku: wstrzymanie ani usunięcie oferty nikomu ich nie zabiera
    'out', case when n.out > 0 then jsonb_build_object('count', n.out, 'lastUntil', private.iso(n.last)) end,
    'status', private.offer_status(o), 'left', private.offer_left(o), 'claimed', n.claimed, 'used', n.used, 'createdAt', private.iso(x.created_at));
end $$;

/** Dla kogo: za punkty albo za to, że się przyszło. Nigdy jedno i drugie. */
create function private.lok_audience(p jsonb, cost integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := private.lok_obj(p, 'audience');
  kind text;
  bounds jsonb;
begin
  if p ? 'audience' then
    kind := private.a_enum(a, 'type', array['points', 'every_tap', 'first_tap', 'visits', 'crew'], true, 'audience.type');
  else
    kind := case when cost > 0 then 'points' else 'every_tap' end;
  end if;
  if kind = 'points' and cost = 0 then perform private.bad('cost', 'too_small'); end if;
  if kind <> 'points' and cost > 0 then perform private.bad('cost', 'too_big'); end if;
  if kind = 'visits' then
    bounds := private.cfg('offer', 'visitsFrom');
    return jsonb_build_object('type', kind, 'from', private.a_int(a, 'from', (bounds ->> 0)::integer, (bounds ->> 1)::integer, true, 'audience.from'));
  elsif kind = 'crew' then
    bounds := private.cfg('offer', 'crew');
    return jsonb_build_object('type', kind, 'people', private.a_int(a, 'people', (bounds ->> 0)::integer, (bounds ->> 1)::integer, true, 'audience.people'));
  end if;
  return jsonb_build_object('type', kind);
end $$;

select pg_temp.patch('public.api_biz_offers_save(jsonb)', '  n.time_window := private.lok_window(t);
', '  n.time_window := private.lok_window(t);
  n.audience := private.lok_audience(t, n.cost);
  n.keep := coalesce(private.a_enum(t, ''keep'', array[''short'', ''today'', ''week''], false), ''short'');
');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', 'valid_from, valid_to, time_window, published_at)', 'valid_from, valid_to, time_window, audience, keep, published_at)');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', 'n.valid_from, n.valid_to, n.time_window, n.published_at)', 'n.valid_from, n.valid_to, n.time_window, n.audience, n.keep, n.published_at)');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', 'time_window = n.time_window,', 'time_window = n.time_window, audience = n.audience, keep = n.keep,');

/* ═════════════════════════════════════════════════════ dzień pracy i wyniki ═══ */

-- O stojak pytamy, gdy nie ma go nawet w drodze. Naklejki to co innego.
select pg_temp.patch('private.fd_hint(text,text)', 's.venue_id = v and s.status in (''requested'', ''accepted'', ''shipped'')',
  's.venue_id = v and s.kind = ''stand'' and s.status in (''requested'', ''accepted'', ''shipped'')');

-- Kto wyłączył podpowiedzi, słyszy już tylko to, na co ktoś czeka: tyle samo co obsługa.
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'private.fd_hint(v, who.role)',
  'private.fd_hint(v, case when exists (select 1 from public.venue_members m where m.venue_id = v and m.user_id = who.me and not m.notify_hints) then ''staff'' else who.role end)');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'c.status = ''active'' and c.expires_at > now())),',
  'c.status = ''active'' and c.expires_at > now()),
      ''claimed'', (select count(*) from public.claims c where c.venue_id = v and c.created_at >= a and c.created_at < b)),
    ''points'', (select coalesce(sum(t.earned), 0) from public.taps t where t.venue_id = v and not t.test and t.at >= a and t.at < b),');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'jsonb_build_object(''at'', private.iso(f.at), ''kind'', f.kind)',
  'jsonb_build_object(''at'', private.iso(f.at), ''kind'', f.kind) || case when f.title is null then ''{}'' else jsonb_build_object(''title'', f.title) end');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'from (select e.at, e.kind from (', 'from (select e.at, e.kind, e.title from (');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'then ''first_tap'' else ''tap'' end as kind', 'then ''first_tap'' else ''tap'' end as kind, null::jsonb as title');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'union all select c.used_at, ''coupon'' from public.claims c where c.venue_id = v and c.used_at >= a and c.used_at < b',
  'union all select c.used_at, ''coupon'', c.title from public.claims c where c.venue_id = v and c.used_at >= a and c.used_at < b
                union all select c.created_at, ''claim'', c.title from public.claims c where c.venue_id = v and c.created_at >= a and c.created_at < b
                union all select s.published_at, ''story'', null from public.stories s where s.venue_id = v and s.removed_at is null and s.published_at >= a and s.published_at < b');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'union all select x.created_at, ''booking'' from', 'union all select x.created_at, ''booking'', null from');
select pg_temp.patch('public.api_biz_today_get(jsonb)', 'union all select r.at, ''review'' from', 'union all select r.at, ''review'', null from');

/** Znak lokalu ze wszystkich jego stuknięć i próg, od którego zaczyna się następny. */
create function private.venue_rank(taps bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (select x ->> 'key' as key, (x ->> 'from')::integer as since from jsonb_array_elements(private.cfg('venue_ranks')) x)
  select jsonb_build_object('taps', taps, 'key', (select r.key from r where r.since <= taps order by r.since desc limit 1),
    'next', (select jsonb_build_object('key', r.key, 'from', r.since) from r where r.since > taps order by r.since limit 1));
$$;
create function private.fd_views(v text, d1 date, d2 date) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(x.count), 0)::bigint from public.venue_views x where x.venue_id = v and x.date between d1 and d2;
$$;

select pg_temp.patch('public.api_biz_results_get(jsonb)', 'before := jsonb_build_object(''taps'', before -> ''taps'', ''guests'', before #> ''{guests,unique}'', ''coupons'', before #> ''{coupons,used}'',
                ''bookings'', before #> ''{bookings,count}'');', 'before := jsonb_build_object(''taps'', before -> ''taps'', ''guests'', before #> ''{guests,unique}'', ''newGuests'', before #> ''{guests,new}'',
      ''returning'', before #> ''{guests,returning}'', ''coupons'', before #> ''{coupons,used}'', ''claimed'', before #> ''{coupons,claimed}'',
      ''bookings'', before #> ''{bookings,count}'', ''bookedGuests'', before #> ''{bookings,guests}'', ''noShows'', before #> ''{bookings,noShows}'',
      ''views'', private.fd_views(v, d1 - span, d1 - 1), ''reviews'', before #> ''{reviews,count}'', ''average'', before #> ''{reviews,average}'');');
select pg_temp.patch('public.api_biz_results_get(jsonb)', '''from'', d1, ''to'', d2,', '''from'', d1, ''to'', d2,
    ''views'', private.fd_views(v, d1, d2),
    -- pieniądze to sprawa właściciela, także w zespole
    ''averageBillGrosze'', case when who.role = ''owner'' then (select x.average_bill_grosze from public.venues x where x.id = v) end,
    ''rank'', private.venue_rank((select count(*) from public.taps t where t.venue_id = v and not t.test)),');

create function public.api_biz_results_set_bill(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  c private.lok_call := private.lok_write('biz.results.setBill', p);
  bounds jsonb := private.cfg('limits', 'averageBillGrosze');
  bill integer;
begin
  if p -> 'averageBillGrosze' is distinct from 'null' then
    bill := private.a_int(p, 'averageBillGrosze', (bounds ->> 0)::integer, (bounds ->> 1)::integer);
  end if;
  perform private.ok();
  update public.venues x set average_bill_grosze = bill where x.id = c.v;
  return private.lok_end(c, jsonb_build_object('averageBillGrosze', bill));
end $$;
select private.expose('biz.results.setBill', 'user');

/** Wizytówka otwarta. Zostaje sama liczba na dzień: kto patrzył, nie dowie się nikt. */
create function public.api_venues_viewed(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.viewer();
  v text := private.a_key(p, 'venueId');
  tz text;
begin
  perform private.ok();
  select x.timezone into tz from public.venues x where x.id = v and x.removed_at is null;
  if tz is null then perform private.not_found(); end if;
  -- Własny lokal się nie liczy, a sto dwadzieścia otwarć na minutę to już skrypt, nie goście.
  if private.is_public(v) and not (me is not null and (private.is_admin(me) or private.works_at(v, me))) and private.rate_hit('views', v, interval '1 minute') <= 120 then
    insert into public.venue_views as w (venue_id, date, count) values (v, private.work_day(now(), tz), 1)
    on conflict (venue_id, date) do update set count = w.count + 1;
  end if;
  return '{"ok":true}';
end $$;
select private.expose('venues.viewed', 'public');

/* ─────────────────────────────────────────────────────── kupony przy barze ── */

create or replace function private.fd_yes(c public.claims) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'claimId', c.id, 'title', c.title, 'terms', c.terms, 'reward', c.reward,
    'guest', coalesce((select split_part(btrim(u.name), ' ', 1) from public.profiles u where u.id = c.user_id), ''), 'expiresAt', private.iso(c.expires_at),
    'visits', private.visits_of(c.venue_id, c.user_id), 'crew', c.crew);
$$;

/** Kupon, który czekał, ktoś może pokazać o złej porze. Krótki był wzięty o dobrej. null = działa teraz. */
create function private.fd_later(c public.claims, grace interval default '0') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare tz text;
begin
  if c.keep = 'short' or jsonb_typeof(c.time_window) is distinct from 'object' then
    return null;
  end if;
  select x.timezone into tz from public.venues x where x.id = c.venue_id;
  if private.window_on(c.time_window, tz) or private.window_on(c.time_window, tz, now() - grace) then
    return null;
  end if;
  return jsonb_build_object('ok', false, 'why', 'not_now', 'at',
    (select private.iso(min(s.starts_at)) from private.window_spans(c.time_window, tz, 10) s where s.starts_at > now() and s.starts_at < c.expires_at));
end $$;

select pg_temp.patch('public.api_biz_redeem_preview(jsonb)', '  if not c.extended then', '  if private.fd_later(c) is not null then
    return private.fd_later(c);
  end if;
  if not c.extended then');
select pg_temp.patch('public.api_biz_redeem_confirm(jsonb)', '  elsif c.status = ''active'' and c.expires_at > clock_timestamp() then
', '  elsif c.status = ''active'' and c.expires_at > clock_timestamp() and private.fd_later(c) is not null
    -- pora, która minęła przed chwilą, jeszcze się liczy: gość stoi przy barze
    and private.fd_later(c, make_interval(secs => private.cfg_int(''coupon'', ''confirmSeconds''))) is not null then
    out := private.fd_later(c);
  elsif c.status = ''active'' and c.expires_at > clock_timestamp() then
    if c.crew is not null and p -> ''crewHere'' is distinct from ''true'' then
      perform private.invalid(''crewHere'', ''required'');
    end if;
');

create function public.api_biz_redeem_recent(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  who record;
  n integer := private.a_limit(p);
  c record;
  out jsonb;
begin
  select * into who from private.biz(p);
  select * into c from private.a_cur(p);
  perform private.ok();
  select jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'at', private.iso(q.used_at), 'offerId', q.offer_id, 'title', q.title,
        'by', (select split_part(btrim(u.name), ' ', 1) from public.profiles u where u.id = q.used_by)) order by q.i) filter (where q.i <= n), '[]'),
      'cursor', case when count(*) > n then max(private.cur(q.used_at, q.id::text)) filter (where q.i = n) end) into out
    from (select k.*, row_number() over (order by k.used_at desc, k.id desc) as i from public.claims k
           where k.venue_id = who.venue_id and k.status = 'used' and (c.at is null or (k.used_at, k.id) < (c.at, private.to_id(c.id)))
           order by k.used_at desc, k.id desc limit n + 1) q;
  return out;
end $$;
select private.expose('biz.redeem.recent', 'user');

/* ═══════════════════════════════════════════════════════ stojaki i naklejki ═══ */

/** Cena zamówienia: ta sama zasada co `orderBill()` w config/orders.ts. Plan liczy się tylko opłacony i tylko wtedy, gdy wychodzi taniej. */
create function private.order_bill(kind text, quantity integer, delivery text, plan text, paid boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  prices constant jsonb := private.cfg('prices');
  own constant text := case when paid then plan else 'base' end;
  s constant jsonb := prices -> 'stickers';
  items integer;
  shipping integer;
  base_items integer;
  base_shipping integer;
  tens integer;
begin
  if kind = 'stand' then
    base_items := (prices -> 'stand' ->> case quantity when 3 then 'three' else 'one' end)::integer;
    items := round(base_items * (100 - (prices -> 'standOffPercent' ->> own)::integer) / 100.0);
    shipping := (prices -> 'stand' ->> delivery)::integer;
    base_shipping := shipping;
  else
    tens := quantity / private.cfg_int('sticker_order', 'step');
    base_items := greatest(0, tens - (s -> 'firstTenFree' ->> 'base')::boolean::integer) * (s -> 'ten' ->> 'base')::integer;
    items := greatest(0, tens - (s -> 'firstTenFree' ->> own)::boolean::integer) * (s -> 'ten' ->> own)::integer;
    base_shipping := case delivery when 'courier' then (s -> 'courier' ->> 'base')::integer else (s ->> 'handover')::integer end;
    shipping := case delivery when 'courier' then (s -> 'courier' ->> own)::integer else (s ->> 'handover')::integer end;
  end if;
  if items + shipping >= base_items + base_shipping then
    return jsonb_build_object('items', base_items, 'shipping', base_shipping, 'discount', 0, 'plan', 'base');
  end if;
  return jsonb_build_object('items', items, 'shipping', shipping, 'discount', base_items + base_shipping - items - shipping, 'plan', own);
end $$;

create or replace function private.stand_order_view(o uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'kind', x.kind, 'status', x.status, 'quantity', x.quantity, 'stickers', x.stickers,
      'design', jsonb_build_object('color', x.color, 'caption', x.caption), 'delivery', x.delivery, 'address', x.address,
      'itemsGrosze', x.items_grosze, 'shippingGrosze', x.shipping_grosze, 'discountGrosze', x.discount_grosze, 'plan', x.plan, 'paid', x.paid,
      'tracking', x.tracking, 'reason', x.reason, 'createdAt', private.iso(x.created_at), 'updatedAt', private.iso(x.updated_at))
    from public.stand_orders x where x.id = o;
$$;

/** Prośba, nie płatność: odpisujemy z fakturą i dopiero po przelewie cokolwiek powstaje. */
create function private.place_order(c private.lok_call, kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p constant jsonb := c.p;
  design jsonb := private.lok_obj(p, 'design');
  a jsonb := private.lok_obj(p, 'address');
  quantity integer;
  delivery text;
  color text;
  caption text;
  address jsonb;
  top integer := private.cfg_int('limits', 'openStandOrders');
  plan constant text := private.plan_of(c.v);
  bill jsonb;
  o uuid;
begin
  if kind = 'stand' then
    quantity := (private.lok_pick(p, 'quantity', '[1, 3]') #>> '{}')::numeric::integer;
  else
    quantity := private.a_int(p, 'quantity', private.cfg_int('sticker_order', 'min'), private.cfg_int('sticker_order', 'max'));
    if quantity % private.cfg_int('sticker_order', 'step') <> 0 then perform private.bad('quantity', 'format'); end if;
  end if;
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
  if (select count(*) from public.stand_orders x where x.venue_id = c.v and x.kind = place_order.kind and x.status in ('requested', 'accepted')) >= top then
    perform private.over_limit('requests', top);
  end if;
  bill := private.order_bill(kind, quantity, delivery, plan, plan <> 'base' and coalesce((private.adm_period(c.v)).by, 'paid') = 'paid');
  -- Plan się skończył albo cena się zmieniła, gdy formularz był otwarty: nikt nie zamawia za sumę, której nie widział.
  if p ? 'expectGrosze' and p -> 'expectGrosze' is distinct from to_jsonb((bill ->> 'items')::integer + (bill ->> 'shipping')::integer) then
    perform private.conflict('changed');
  end if;
  insert into public.stand_orders (venue_id, user_id, kind, quantity, stickers, color, caption, delivery, address, items_grosze, shipping_grosze, discount_grosze, plan)
    values (c.v, c.me, kind, quantity, case kind when 'stand' then private.cfg_int('sticker_order', 'withStand') else quantity end, color, caption, delivery, address,
      (bill ->> 'items')::integer, (bill ->> 'shipping')::integer, (bill ->> 'discount')::integer, bill ->> 'plan')
    returning id into o;
  perform private.queue_add('stand_order', o::text, c.v, c.me);
  return private.lok_end(c, private.stand_order_view(o));
end $$;

create or replace function public.api_biz_stands_order(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare c private.lok_call := private.lok_write('biz.stands.order', p, true);
begin
  return coalesce(c.done, private.place_order(c, 'stand'));
end $$;
create function public.api_biz_stickers_order(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare c private.lok_call := private.lok_write('biz.stickers.order', p, true);
begin
  return coalesce(c.done, private.place_order(c, 'stickers'));
end $$;
select private.expose('biz.stickers.order', 'user');

-- kody z jednej paczki powstają w tej samej chwili: najpierw stojaki, potem naklejki
select pg_temp.patch('public.api_biz_stands_list(jsonb)', 'order by s.created_at, s.id', 'order by s.created_at, s.type, s.id');

create or replace function private.adm_order(o uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.stand_order_view(o) || (select jsonb_build_object('venue', private.venue_ref(x.venue_id),
      'codes', (select coalesce(jsonb_agg(s.code order by s.created_at, s.code), '[]') from public.stands s where s.order_id = o and s.type = 'stand'),
      'stickerCode', (select s.code from public.stands s where s.order_id = o and s.type = 'sticker' limit 1))
    from public.stand_orders x where x.id = o);
end $$;

create or replace function private.adm_move_order(d uuid, o uuid, next text, said text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x public.stand_orders;
  s text;
  c text;
  link jsonb;
  vars jsonb;
  t text;
begin
  select * into x from public.stand_orders y where y.id = o for update;
  if not coalesce(next = any (case x.status when 'requested' then array['accepted', 'cancelled'] when 'accepted' then array['shipped', 'cancelled'] when 'shipped' then array['delivered'] end), false) then
    perform private.not_allowed('state');
  end if;
  link := jsonb_build_object('to', 'biz_stands', 'venueId', x.venue_id);
  vars := jsonb_build_object('venue', (select v.name from public.venues v where v.id = x.venue_id), 'what', private.cfg('order_names', x.kind));
  perform private.adm_set(d, 'stand_orders', o::text, jsonb_build_object('status', next, 'updated_at', now(),
    'reason', case when next = 'cancelled' then said else x.reason end, 'cancelled_by', case when next = 'cancelled' then 'admin' else x.cancelled_by end));
  if next = 'accepted' then
    -- Każdy stojak ma swój kod, a wszystkie naklejki z paczki jeden: drukują się na jednym arkuszu.
    foreach t in array array_fill('stand'::text, array[case x.kind when 'stand' then x.quantity::integer else 0 end]) || case when x.stickers > 0 then array['sticker'] else '{}' end loop
      loop
        c := private.code(8);
        insert into public.stands (venue_id, type, code, active, order_id) values (x.venue_id, t, c, false, o) on conflict (code) do nothing returning id::text into s;
        exit when found;
      end loop;
      perform private.adm_made(d, 'stands', s);
    end loop;
    perform private.notify_team(x.venue_id, 'biz_stand_accepted', vars, link, true);
  elsif next = 'shipped' then
    perform private.adm_set(d, 'stands', y.id::text, '{"active":true}') from public.stands y where y.order_id = o;
    perform private.notify_team(x.venue_id, 'biz_stand_shipped', vars || jsonb_build_object('text', coalesce(x.tracking, '')), link, true);
  elsif next = 'cancelled' then
    perform private.adm_drop(d, 'stands', y.id::text) from public.stands y where y.order_id = o;
    perform private.notify_team(x.venue_id, 'biz_stand_cancelled', vars || jsonb_build_object('text', coalesce(said, '')), link, true);
  end if;
  perform private.queue_close('stand_order', o::text);
  -- Wpłata przyszła przed przyjęciem: zamówienie od razu wraca do kolejki, gotowe do wysłania.
  if next = 'accepted' and x.paid then
    s := private.queue_add('stand_order', o::text, x.venue_id, null)::text;
    perform private.adm_made(d, 'queue_items', s);
  end if;
end $$;

/* ═══════════════════════════════════════════════════════════ plan i faktury ═══ */

/** NIP bez „PL”, spacji i kresek albo nic, gdy ostatnia cyfra nie zgadza się z resztą. */
create function private.clean_nip(typed text) returns text
language sql immutable set search_path = '' as $$
  select case when private.lok_nip(n) and n !~ '^0+$' then n end from (select regexp_replace(regexp_replace(btrim(typed), '^PL', '', 'i'), '[\s-]', '', 'g') as n) x;
$$;

/** Dane do faktury z pola `invoice`. */
create function private.a_invoice(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  i jsonb := private.lok_obj(p, 'invoice');
  typed text := private.a_line(i, 'nip', 20, true, 0, 'invoice.nip');
  company text := private.a_line(i, 'company', private.lok_text_max('address'), true, 0, 'invoice.company');
  address text := private.a_line(i, 'address', private.lok_text_max('address'), true, 0, 'invoice.address');
  email text := private.a_email(i, 'email', true, 'invoice.email');
begin
  if typed is not null and private.clean_nip(typed) is null then perform private.bad('invoice.nip', 'format'); end if;
  return jsonb_build_object('company', company, 'nip', private.clean_nip(typed), 'address', address, 'email', email);
end $$;

create or replace function public.api_biz_plan_request(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  c private.lok_call := private.lok_write('biz.plan.request', p, true);
  plan text;
  period text;
  papers jsonb;
  price integer;
  open_one uuid;
  r uuid;
begin
  if c.done is not null then return c.done; end if;
  plan := private.a_enum(p, 'plan', array['pro', 'vip']);
  period := private.a_enum(p, 'period', array['month', 'year']);
  papers := private.a_invoice(p);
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
    values (c.v, c.me, plan, period, price, plan = 'pro' and period = 'month' and price = private.cfg_int('prices', 'founder', 'month'), papers)
    returning id into r;
  -- raz wpisane, następnym razem już stoi w formularzu
  update public.venues x set invoice = papers where x.id = c.v;
  perform private.queue_add('billing', r::text, c.v, c.me);
  return private.lok_end(c, private.plan_state(c.v));
end $$;

select pg_temp.patch('private.plan_state(text)', '''until'', private.iso(until),', '''until'', private.iso(until), ''renew'', coalesce(span.renew, true),');

/** „Nie przedłużaj”: plan działa do końca opłaconego czasu i niczego już nie przypominamy. */
create function public.api_biz_plan_set_renewal(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  c private.lok_call := private.lok_write('biz.plan.setRenewal', p);
  on_again boolean := private.a_bool(p, 'renew', true);
begin
  perform private.ok();
  if private.plan_of(c.v) = 'base' or (private.adm_period(c.v)).by is distinct from 'paid' then
    perform private.not_allowed('state');
  end if;
  update public.plan_periods x set renew = on_again where x.venue_id = c.v and x.by = 'paid' and x.closed_at is null and x.ends_at > now();
  return private.lok_end(c, private.plan_state(c.v));
end $$;
select private.expose('biz.plan.setRenewal', 'user');

create function private.invoice_row(i text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'what', jsonb_build_object('type', 'plan', 'plan', b.plan, 'period', b.period), 'totalGrosze', b.price_grosze,
      'status', b.status, 'paid', b.status = 'accepted', 'invoice', b.invoice, 'createdAt', private.iso(b.created_at), 'reason', b.reason)
    from public.billing_requests b where b.id::text = i
  union all
  select jsonb_build_object('id', o.id, 'what', jsonb_build_object('type', o.kind, 'quantity', o.quantity), 'totalGrosze', o.items_grosze + o.shipping_grosze,
      'status', case o.status when 'requested' then 'open' when 'cancelled' then 'cancelled' else 'accepted' end, 'paid', o.paid, 'invoice', null,
      'createdAt', private.iso(o.created_at), 'reason', o.reason)
    from public.stand_orders o where o.id::text = i;
$$;

/** Wszystko, o co lokal prosił i za co płacił, od najnowszego. */
create function public.api_biz_invoices_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  who record;
  g record;
begin
  select * into who from private.biz(p, true);
  perform private.ok();
  select * into g from private.page(array(select x.id::text from (select b.id, b.created_at from public.billing_requests b where b.venue_id = who.venue_id
    union all select o.id, o.created_at from public.stand_orders o where o.venue_id = who.venue_id) x order by x.created_at desc, x.id desc), p);
  return jsonb_build_object('cursor', g.cursor, 'items', (select coalesce(jsonb_agg(private.invoice_row(i) order by n), '[]') from unnest(g.page) with ordinality u(i, n)));
end $$;
select private.expose('biz.invoices.list', 'user');

create function private.invoice_data(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('invoice', x.invoice, 'nip', x.nip) from public.venues x where x.id = v;
$$;
create function public.api_biz_invoices_data(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare who record;
begin
  select * into who from private.biz(p, true);
  return private.invoice_data(who.venue_id);
end $$;
select private.expose('biz.invoices.data', 'user');

create function public.api_biz_invoices_save_data(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  c private.lok_call := private.lok_write('biz.invoices.saveData', p);
  papers jsonb;
begin
  -- `null` = zapomnij te dane
  if p -> 'invoice' is distinct from 'null' then
    papers := private.a_invoice(p);
  end if;
  perform private.ok();
  update public.venues x set invoice = papers where x.id = c.v;
  return private.lok_end(c, private.invoice_data(c.v));
end $$;
select private.expose('biz.invoices.saveData', 'user');

/* ══════════════════════════════════════════════════ wizytówka, wniosek, admin ═══ */

select pg_temp.patch('private.venue_detail(text,uuid,jsonb)', '''phone'', x.phone,', '''phone'', x.phone, ''email'', case when x.email_public then x.email end,');
select pg_temp.patch('private.biz_venue(text,text)', '''phone'', x.phone,', '''phone'', x.phone, ''email'', x.email, ''emailPublic'', x.email_public,');
select pg_temp.patch('public.api_biz_venue_update(jsonb)', 'if t ? ''phone'' then n.phone := private.a_phone(t, ''phone''); end if;',
  'if t ? ''phone'' then n.phone := private.a_phone(t, ''phone''); end if;
  if t ? ''email'' then n.email := private.a_email(t, ''email''); end if;
  if t ? ''emailPublic'' then n.email_public := private.a_bool(t, ''emailPublic'', true); end if;');
select pg_temp.patch('public.api_biz_venue_update(jsonb)', 'phone = n.phone,', 'phone = n.phone, email = n.email, email_public = n.email_public,');

create or replace function private.fd_apply(p jsonb, me uuid, v text, kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  phone text := private.a_phone(p, 'phone', true);
  words text := private.a_text(p, 'message', private.cfg_int('text', 'report'));
  terms text := private.cfg_text('terms', 'biz');
  file text := p ->> 'document';
  typed text := private.a_line(p, 'nip', 20);
  proof text := private.a_enum(p, 'proofBy', array['document', 'phone', 'visit'], false);
  id uuid;
begin
  if typed is not null and private.clean_nip(typed) is null then perform private.bad('nip', 'format'); end if;
  if proof = 'document' and file is null then perform private.bad('document', 'required'); end if;
  perform private.ok();
  if p ->> 'termsVersion' is distinct from terms then
    perform private.conflict('changed');
  end if;
  if file is not null and not coalesce(private.owns_file(file, 'document', me), false) then
    perform private.invalid('document', 'unknown');
  end if;
  insert into public.consents (user_id, kind, granted, version)
  select me, 'biz_terms', true, terms from public.profiles u where u.id = me and u.biz_terms_version is distinct from terms;
  update public.profiles u set biz_terms_version = terms, biz_terms_at = now() where u.id = me and u.biz_terms_version is distinct from terms;
  insert into public.venue_applications (venue_id, user_id, kind, phone, message, document, terms_version, nip, proof_by)
  values (v, me, fd_apply.kind, phone, coalesce(words, ''), file, terms, private.clean_nip(typed), proof) returning venue_applications.id into id;
  -- NIP z prośby „to mój lokal” trafia na lokal dopiero z decyzją
  if fd_apply.kind <> 'claim' and typed is not null then
    update public.venues x set nip = private.clean_nip(typed) where x.id = v;
  end if;
  return id;
end $$;
select pg_temp.patch('private.adm_decide(public.queue_items,boolean,text,text,timestamptz)',
  'perform private.notify(a.user_id, ''biz_venue_verified'', jsonb_build_object(''venue'', v.name), jsonb_build_object(''to'', ''biz_today'', ''venueId'', v.id), v.id);',
  'if a.nip is not null then
        perform private.adm_set(d, ''venues'', v.id, jsonb_build_object(''nip'', a.nip));
      end if;
      perform private.notify(a.user_id, ''biz_venue_verified'', jsonb_build_object(''venue'', v.name), jsonb_build_object(''to'', ''biz_today'', ''venueId'', v.id), v.id);');
select pg_temp.patch('private.adm_queue_view(public.queue_items)', '''document'', a.document)', '''document'', a.document, ''nip'', a.nip, ''proofBy'', a.proof_by)');

select pg_temp.patch('private.adm_business()', '''until'', private.iso(z.ends)) order by z.ends)', '''until'', private.iso(z.ends), ''renew'', z.renew) order by z.ends)');
select pg_temp.patch('private.adm_business()', '(n.x).ends_at as ends', '(n.x).ends_at as ends, (n.x).renew as renew');

/* ═════════════════════════════════════════════════════════ powiadomienia ═══ */

create or replace function private.fd_prefs(m public.venue_members) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('bookings', m.notify_bookings, 'reviews', m.notify_reviews, 'weeklyReport', m.notify_weekly,
    'taps', m.notify_taps, 'hints', m.notify_hints, 'orders', m.notify_orders);
$$;

create or replace function public.api_biz_notify_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  who record;
  bookings boolean := private.a_bool(p, 'bookings');
  reviews boolean := private.a_bool(p, 'reviews');
  weekly boolean := private.a_bool(p, 'weeklyReport');
  taps boolean := private.a_bool(p, 'taps');
  hints boolean := private.a_bool(p, 'hints');
  orders boolean := private.a_bool(p, 'orders');
  m public.venue_members;
begin
  select * into who from private.biz(p, false, true);
  perform private.throttle(who.me);
  perform private.ok();
  update public.venue_members x
     set notify_bookings = coalesce(bookings, x.notify_bookings), notify_reviews = coalesce(reviews, x.notify_reviews), notify_weekly = coalesce(weekly, x.notify_weekly),
         notify_taps = coalesce(taps, x.notify_taps), notify_hints = coalesce(hints, x.notify_hints), notify_orders = coalesce(orders, x.notify_orders),
         -- kto włącza stuknięcia, dowie się o następnym, a nie o całym dniu do tej pory
         told_taps_at = case when taps and not x.notify_taps then now() else x.told_taps_at end
   where x.venue_id = who.venue_id and x.user_id = who.me returning * into m;
  return private.fd_prefs(m);
end $$;

select pg_temp.patch('private.notify(uuid,text,jsonb,jsonb,text,timestamptz,uuid,timestamptz)', 'when ''biz.reviews'' then m.notify_reviews',
  'when ''biz.reviews'' then m.notify_reviews when ''biz.taps'' then m.notify_taps when ''biz.orders'' then m.notify_orders');

/* ──────────────────────────────────────────────────────────────── zegar ── */

-- „Nie przedłużaj” wyłącza przypomnienie. O samym końcu planu dalej piszemy.
select pg_temp.patch('private.tick_plans()', 'x.reminded_at is null and x.starts_at <= now()', 'x.reminded_at is null and (x.renew or x.by = ''trial'') and x.starts_at <= now()');

/** Pierwszego o dziesiątej: miesiąc, który się właśnie skończył, dla planów, które mogą go otworzyć w wynikach. Tydzień po czasie już nie piszemy. */
create function private.tick_months() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
  at timestamptz;
  a timestamptz;
  b timestamptz;
  n record;
begin
  for v in
    select x.id, x.name, x.timezone, date_trunc('month', now() at time zone x.timezone)::date as month from public.venues x
     where x.status = 'verified' and not x.hidden and x.removed_at is null
       and x.reported_month is distinct from date_trunc('month', now() at time zone x.timezone)::date
       and extract(day from now() at time zone x.timezone) <= 8
     order by x.id
  loop
    at := private.wall(v.month, '10:00', v.timezone);
    continue when now() < at or now() > at + interval '7 days' or (private.limits_of(v.id) ->> 'resultsDays')::integer < 31;
    update public.venues x set reported_month = v.month where x.id = v.id;
    a := private.wall((v.month - interval '1 month')::date, private.cfg_text('day_starts'), v.timezone);
    b := private.wall(v.month, private.cfg_text('day_starts'), v.timezone);
    select count(*) as taps, private.fd_guests(v.id, a, b) ->> 'new' as fresh,
           (select count(*) from public.claims c where c.venue_id = v.id and c.used_at >= a and c.used_at < b) as coupons
      into n from public.taps t where t.venue_id = v.id and not t.test and t.at >= a and t.at < b;
    perform private.notify(m.user_id, 'biz_month_report', jsonb_build_object('venue', v.name, 'taps', n.taps, 'newGuests', n.fresh, 'coupons', n.coupons),
        jsonb_build_object('to', 'biz_results', 'venueId', v.id), v.id)
       from public.venue_members m where m.venue_id = v.id and m.since < at;
  end loop;
end $$;

/** Stuknięcia dla tych, którzy o nie poprosili: pierwsze od razu, następne razem, nie częściej niż co kwadrans. */
create function private.tick_taps() returns void
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  g jsonb;
  n bigint;
begin
  for m in
    select x.id, x.user_id, x.venue_id, coalesce(x.told_taps_at, x.since) as told, v.name from public.venue_members x join public.venues v on v.id = x.venue_id
     where x.notify_taps and v.removed_at is null and coalesce(x.told_taps_at, x.since) <= now() - private.cfg_int('limits', 'tapsDigestMin') * interval '1 minute'
       and exists (select 1 from public.taps t where t.venue_id = x.venue_id and not t.test and t.at > coalesce(x.told_taps_at, x.since) and t.at <= now())
     order by x.id for no key update of x skip locked
  loop
    -- `fd_guests` liczy od podanej chwili włącznie, a o tej już mówiliśmy
    g := private.fd_guests(m.venue_id, m.told + interval '1 microsecond', now() + interval '1 microsecond');
    select count(*) into n from public.taps t where t.venue_id = m.venue_id and not t.test and t.at > m.told and t.at <= now();
    update public.venue_members x set told_taps_at = now() where x.id = m.id;
    perform private.notify(m.user_id, 'biz_taps', jsonb_build_object('venue', m.name, 'taps', n, 'newGuests', g -> 'new',
        'coupons', (select count(*) from public.claims c where c.venue_id = m.venue_id and c.created_at > m.told and c.created_at <= now())),
      jsonb_build_object('to', 'biz_today', 'venueId', m.venue_id), m.venue_id);
  end loop;
end $$;

select pg_temp.patch('private.tick()', '''reports'', ''sweep''', '''reports'', ''months'', ''taps'', ''sweep''');

/* ══════════════════════════════════════════════ znika razem z właścicielem ═══ */

select pg_temp.patch('private.close_venue(text)', 'set removed_at = now(), updated_at = now(), pending_name = null,',
  'set removed_at = now(), updated_at = now(), email = null, email_public = false, nip = null, invoice = null, average_bill_grosze = null, pending_name = null,');
select pg_temp.patch('private.erase_person(uuid)', 'hidden = x.hidden or x.public_since is not null',
  'hidden = x.hidden or x.public_since is not null,
           email = null, email_public = false, nip = null, invoice = null, average_bill_grosze = null');
select pg_temp.patch('public.api_account_export(jsonb)',
  'jsonb_build_object(''venue'', v.name, ''role'', m.role, ''access'', ''active'', ''since'', private.iso(m.since)) order by m.since)',
  'jsonb_build_object(''venue'', v.name, ''role'', m.role, ''access'', ''active'', ''since'', private.iso(m.since), ''notifications'', private.fd_prefs(m))
        || case when m.role = ''owner'' then jsonb_build_object(''email'', v.email, ''nip'', v.nip, ''invoice'', v.invoice, ''averageBillGrosze'', v.average_bill_grosze) else ''{}'' end order by m.since)');
select pg_temp.patch('public.api_account_export(jsonb)', '''message'', a.message, ''status'', a.status,', '''message'', a.message, ''status'', a.status, ''nip'', a.nip, ''proofBy'', a.proof_by,');

/* ═════════════════════════════════════════════════ karta menu w pliku PDF ═══ */

-- Tylko do odczytu karty i tylko w prywatnym kuble. Plik znika w nocy, jak każdy, którego nikt nie używa.
select pg_temp.patch('private.owns_file(text,text,uuid)', '(?:jpg|jpeg|png|webp))$'');', '(?:jpg|jpeg|png|webp|pdf))$'');');
select pg_temp.patch('private.owns_file(text,text,uuid)', 'm[3] = purpose', 'm[3] = purpose and (purpose = ''menu_scan'' or ref !~ ''\.pdf$'')');
select pg_temp.patch('private.may_upload(text,text)', '  if purpose is null or bucket is distinct from', '  if purpose is null and name ~ ''^menu_scan/[0-9a-zA-Z_-]{16,64}\.pdf$'' then
    purpose := ''menu_scan'';
  end if;
  if purpose is null or bucket is distinct from');
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Nie ma magazynu plików: PDF z kartą menu pominięty.';
    return;
  end if;
  update storage.buckets b set allowed_mime_types = b.allowed_mime_types || array['application/pdf'],
      file_size_limit = greatest(b.file_size_limit, private.cfg_int('menu_scan', 'pdfBytes'))
   where b.id = 'private' and not 'application/pdf' = any (b.allowed_mime_types);
end $$;

drop function pg_temp.patch(regprocedure, text, text);
