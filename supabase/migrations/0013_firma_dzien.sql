-- Dzień pracy lokalu: „Dziś”, wyniki, kupony przy barze, rezerwacje, zespół, zakładanie lokalu, powiadomienia.
--
-- Klocki z przedrostkiem `fd_` są tylko dla tego pliku. Dla innych: private.new_venue(), private.close_venue(),
-- private.biz_venue_ref(), private.booking_settings_of().

create index claims_venue_used on public.claims (venue_id, used_at) where used_at is not null;

/* ─────────────────────────────────────────────────────────────── wspólne ── */

/** Chwila, w której zaczyna się dzień pracy. */
create function private.fd_day_start(d date, tz text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select private.wall(d, private.cfg_text('day_starts'), tz);
$$;

/** Blokada lokalu przed zmianą. Gdy na nią czekaliśmy, właściciel mógł usunąć lokal albo nas z zespołu, więc sprawdzamy drugi raz. */
create function private.fd_lock(p jsonb, owner boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_venue(p ->> 'venueId');
  perform private.biz(p, owner);
end $$;

/** Zmiana admina w cudzym lokalu zostaje w dzienniku. */
create function private.fd_log(me uuid, v text, m text, is_member boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not is_member then
    perform private.audit(me, m, 'venue', v, (select x.name from public.venues x where x.id = v));
  end if;
end $$;

/** `BizVenueRef`. `access` inne niż active mają tylko prośby „to mój lokal”. */
create function private.biz_venue_ref(v text, role text, access text default 'active') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return private.venue_ref(v) || jsonb_build_object('role', role, 'access', access,
    'status', (select x.status from public.venues x where x.id = v), 'plan', private.plan_of(v));
end $$;

/** Ustawienia rezerwacji. Lokal bez wiersza ma te z konfiguracji. */
create function private.booking_settings_of(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('enabled', s.enabled, 'slotMin', s.slot_min, 'seats', s.seats, 'stayMin', s.stay_min, 'maxParty', s.max_party,
             'leadMin', s.lead_min, 'autoConfirmUpTo', s.auto_confirm_up_to, 'hours', s.hours)
      from public.booking_settings s where s.venue_id = v), private.cfg('booking', 'settings'));
$$;

/** Kto był: osoby usunięte znamy tylko z ich pierwszej wizyty. */
create function private.fd_guests(v text, a timestamptz, b timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('unique', known + gone, 'new', fresh + gone, 'returning', known - fresh)
    from (select count(distinct t.user_id) as known,
                 count(distinct t.user_id) filter (where t.visit_no = 1) as fresh,
                 count(*) filter (where t.user_id is null and t.visit_no = 1) as gone
            from public.taps t where t.venue_id = v and not t.test and t.at >= a and t.at < b) s;
$$;

/* ───────────────────────────────────────────────────────────────── „Dziś” ── */

/** Jedna rzecz, którą warto zrobić teraz, od najpilniejszej. Obsługa słyszy tylko o tym, co sama może. */
create function private.fd_hint(v text, role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place public.venues;
  plan jsonb;
  offer record;
  n integer;
  last_tap timestamptz;
begin
  select * into place from public.venues x where x.id = v;
  select count(*) into n from public.bookings b where b.venue_id = v and b.starts_at > now() and private.booking_status(b) = 'pending';
  if n > 0 then
    return jsonb_build_object('key', 'answer_bookings', 'count', n);
  end if;
  if place.status = 'pending' or exists (
       select 1 from public.venue_applications a where a.venue_id = v and a.kind in ('submit', 'appeal') and a.status = 'open') then
    return '{"key":"waiting_for_tapi"}';
  end if;
  if role <> 'owner' then
    return null;
  end if;
  if private.open_state(v) ->> 'why' = 'no_hours' then
    return '{"key":"add_hours"}';
  end if;
  if place.status <> 'verified' then
    return '{"key":"finish_card"}';
  end if;
  plan := private.plan_state(v);
  if plan ->> 'plan' <> 'base' and (plan ->> 'until')::timestamptz <= now() + make_interval(days => private.cfg_int('renewal', 'remindDaysBefore')) then
    return jsonb_build_object('key', case when plan ->> 'by' = 'trial' then 'trial_ending' else 'plan_ending' end, 'at', plan -> 'until');
  end if;
  if not exists (select 1 from public.venue_photos x where x.venue_id = v) then
    return '{"key":"add_photo"}';
  end if;
  if not exists (select 1 from public.menu_items x where x.venue_id = v) then
    return '{"key":"add_menu"}';
  end if;
  if not exists (select 1 from public.offers o where o.venue_id = v and o.published_at is not null and o.paused_at is null and o.removed_at is null
                    and (o.valid_to is null or o.valid_to > now())) then
    return '{"key":"add_offer"}';
  end if;
  select count(*) into n from public.reviews r
   where r.venue_id = v and r.removed_at is null and r.reply_text is null and r.at > now() - interval '30 days';
  if n > 0 then
    return jsonb_build_object('key', 'answer_reviews', 'count', n);
  end if;
  select o.id, o.valid_to into offer from public.offers o
   where o.venue_id = v and o.published_at is not null and o.paused_at is null and o.removed_at is null
     and o.valid_to > now() and o.valid_to <= now() + interval '2 days'
   order by o.valid_to limit 1;
  if found then
    return jsonb_build_object('key', 'offer_ending', 'offerId', offer.id, 'at', private.iso(offer.valid_to));
  end if;
  if not exists (select 1 from public.stands s where s.venue_id = v and s.type = 'stand')
     and not exists (select 1 from public.stand_orders s where s.venue_id = v and s.status in ('requested', 'accepted', 'shipped')) then
    return '{"key":"order_stand"}';
  end if;
  select coalesce(max(t.at), place.public_since) into last_tap from public.taps t where t.venue_id = v and not t.test;
  n := floor(extract(epoch from now() - last_tap) / 86400);
  if n >= private.cfg_int('limits', 'quietVenueDays') then
    return jsonb_build_object('key', 'quiet', 'days', n);
  end if;
  return null;
end $$;

create function public.api_biz_today_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  v text;
  tz text;
  closed date;
  today date;
  a timestamptz;
  b timestamptz;
  week_ago timestamptz;
  next_id uuid;
begin
  select * into who from private.biz(p);
  v := who.venue_id;
  select x.timezone, x.closed_on into tz, closed from public.venues x where x.id = v;
  today := private.work_day(now(), tz);
  a := private.fd_day_start(today, tz);
  b := private.fd_day_start(today + 1, tz);
  week_ago := private.fd_day_start(today - 7, tz);
  select x.id into next_id from public.bookings x
   where x.venue_id = v and x.starts_at >= a and x.starts_at < b and x.starts_at > now() and private.booking_status(x) in ('pending', 'confirmed')
   order by x.starts_at, x.created_at limit 1;
  return jsonb_build_object(
    'date', today,
    'open', private.open_state(v),
    'closedToday', coalesce(closed = today, false),
    'taps', jsonb_build_object(
      'today', (select count(*) from public.taps t where t.venue_id = v and not t.test and t.at >= a and t.at < b),
      -- tydzień temu do tej samej godziny, inaczej rano wyglądałoby zawsze na spadek
      'weekAgo', (select count(*) from public.taps t where t.venue_id = v and not t.test and t.at >= week_ago and t.at < week_ago + (now() - a)),
      'newGuests', private.fd_guests(v, a, b) -> 'new'),
    'bookings', (
      select jsonb_build_object('pending', count(*) filter (where private.booking_status(x) = 'pending'),
               'confirmed', count(*) filter (where x.status in ('confirmed', 'arrived')),
               'guests', coalesce(sum(x.party) filter (where x.status in ('confirmed', 'arrived')), 0),
               'next', case when next_id is null then null else private.biz_booking_view(next_id) end)
        from public.bookings x where x.venue_id = v and x.starts_at >= a and x.starts_at < b),
    'coupons', jsonb_build_object(
      'used', (select count(*) from public.claims c where c.venue_id = v and c.used_at >= a and c.used_at < b),
      'active', (select count(*) from public.claims c where c.venue_id = v and c.status = 'active' and c.expires_at > now())),
    'hint', private.fd_hint(v, who.role),
    'feed', (
      select coalesce(jsonb_agg(jsonb_build_object('at', private.iso(f.at), 'kind', f.kind) order by f.at desc), '[]')
        from (select e.at, e.kind from (
                select t.at, case when t.visit_no = 1 then 'first_tap' else 'tap' end as kind
                  from public.taps t where t.venue_id = v and not t.test and t.at >= a and t.at < b
                union all select c.used_at, 'coupon' from public.claims c where c.venue_id = v and c.used_at >= a and c.used_at < b
                union all select x.created_at, 'booking' from public.bookings x
                  where x.venue_id = v and x.source = 'app' and x.created_at >= a and x.created_at < b
                union all select r.at, 'review' from public.reviews r
                  where r.venue_id = v and r.removed_at is null and r.at >= a and r.at < b) e
               where e.at <= now() order by e.at desc limit 20) f));
end $$;
select private.expose('biz.today.get', 'user');

/* ───────────────────────────────────────────────────────────────── wyniki ── */

create function private.fd_sums(v text, a timestamptz, b timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'taps', (select count(*) from public.taps t where t.venue_id = v and not t.test and t.at >= a and t.at < b),
    'guests', private.fd_guests(v, a, b),
    'coupons', jsonb_build_object(
      'claimed', (select count(*) from public.claims c where c.venue_id = v and c.created_at >= a and c.created_at < b),
      'used', (select count(*) from public.claims c where c.venue_id = v and c.status = 'used' and c.used_at >= a and c.used_at < b)),
    'bookings', (
      select jsonb_build_object('count', count(*), 'guests', coalesce(sum(x.party) filter (where x.status <> 'no_show'), 0),
               'noShows', count(*) filter (where x.status = 'no_show'))
        from public.bookings x where x.venue_id = v and x.status in ('confirmed', 'arrived', 'no_show') and x.starts_at >= a and x.starts_at < b),
    'reviews', (
      select jsonb_build_object('count', count(*), 'average', round(avg(r.stars), 1))
        from public.reviews r where r.venue_id = v and r.removed_at is null and r.at >= a and r.at < b));
$$;

create function public.api_biz_results_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  v text;
  tz text;
  since timestamptz;
  d1 date := private.a_date(p, 'from');
  d2 date := private.a_date(p, 'to');
  last date;
  span integer;
  a timestamptz;
  b timestamptz;
  before jsonb;
begin
  select * into who from private.biz(p);
  v := who.venue_id;
  perform private.ok();
  select x.timezone, coalesce(x.public_since, x.created_at) into tz, since from public.venues x where x.id = v;
  last := private.work_day(now(), tz);
  if d2 > last then perform private.bad('to', 'too_far_ahead'); end if;
  if d1 > d2 then perform private.bad('from', 'too_big'); end if;
  perform private.ok();
  if d1 < last + 1 - (private.limits_of(v) ->> 'resultsDays')::integer then
    perform private.not_allowed('plan');
  end if;
  span := d2 - d1 + 1;
  a := private.fd_day_start(d1, tz);
  b := private.fd_day_start(d2 + 1, tz);
  if private.work_day(since, tz) <= d1 - span then
    before := private.fd_sums(v, private.fd_day_start(d1 - span, tz), a);
    before := jsonb_build_object('taps', before -> 'taps', 'guests', before #> '{guests,unique}', 'coupons', before #> '{coupons,used}',
                'bookings', before #> '{bookings,count}');
  end if;
  return private.fd_sums(v, a, b) || jsonb_build_object(
    'from', d1, 'to', d2,
    'days', (
      with t as (select private.work_day(x.at, tz) d, count(*) n from public.taps x
                  where x.venue_id = v and not x.test and x.at >= a and x.at < b group by 1),
           c as (select private.work_day(x.used_at, tz) d, count(*) n from public.claims x
                  where x.venue_id = v and x.status = 'used' and x.used_at >= a and x.used_at < b group by 1),
           r as (select private.work_day(x.starts_at, tz) d, count(*) n from public.bookings x
                  where x.venue_id = v and x.status in ('confirmed', 'arrived', 'no_show') and x.starts_at >= a and x.starts_at < b group by 1)
      select jsonb_agg(jsonb_build_object('date', g.d, 'taps', coalesce(t.n, 0), 'coupons', coalesce(c.n, 0), 'bookings', coalesce(r.n, 0)) order by g.d)
        from (select d1 + i as d from generate_series(0, span - 1) i) g
        left join t on t.d = g.d left join c on c.d = g.d left join r on r.d = g.d),
    -- pierwsza w nocy w sobotę to wciąż piątek, tu tak samo jak w dniach
    'hours', (
      select coalesce(jsonb_agg(jsonb_build_object('weekday', h.w, 'hour', h.h, 'taps', h.n) order by h.w, h.h), '[]')
        from (select extract(isodow from private.work_day(x.at, tz))::integer w, extract(hour from x.at at time zone tz)::integer h, count(*) n
                from public.taps x where x.venue_id = v and not x.test and x.at >= a and x.at < b group by 1, 2) h),
    'offers', (
      select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'used', u.n) order by u.n desc, o.created_at), '[]')
        from (select c.offer_id, count(*) n from public.claims c
               where c.venue_id = v and c.status = 'used' and c.used_at >= a and c.used_at < b group by 1) u
        join public.offers o on o.id = u.offer_id),
    'before', before);
end $$;
select private.expose('biz.results.get', 'user');

/* ─────────────────────────────────────────────────────────── kupony przy barze ── */

create function private.fd_yes(c public.claims) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'claimId', c.id, 'title', c.title, 'terms', c.terms, 'reward', c.reward,
    'guest', coalesce((select split_part(btrim(u.name), ' ', 1) from public.profiles u where u.id = c.user_id), ''), 'expiresAt', private.iso(c.expires_at));
$$;
create function private.fd_no(c public.claims) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case c.status
    when 'used' then jsonb_build_object('ok', false, 'why', 'used', 'at', private.iso(c.used_at))
    when 'cancelled' then jsonb_build_object('ok', false, 'why', 'cancelled', 'at', null)
    else jsonb_build_object('ok', false, 'why', 'expired', 'at', private.iso(c.expires_at)) end;
$$;

/** Za dużo złych kuponów z jednych rąk. Liczy tylko pomyłki. */
create function private.fd_coupons_left(me uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  most integer := private.cfg_int('coupon', 'wrongCodes');
  r record;
begin
  perform private.one_try('wrong_coupon', me);
  select * into r from private.rate('wrong_coupon', me::text, most, interval '10 minutes');
  if r.is_full then
    perform private.over_limit('code_attempts', most, r.retry_at);
  end if;
end $$;
create function private.fd_wrong_coupon(me uuid, known boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.rate_hit('wrong_coupon', me::text, interval '10 minutes');
  return jsonb_build_object('ok', false, 'why', case when known then 'other_venue' else 'unknown' end, 'at', null);
end $$;

create function public.api_biz_redeem_preview(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  typed text := btrim(left(coalesce(p ->> 'code', ''), 300));
  link text := coalesce((regexp_match(typed, '^(?:https://(?:www\.)?tapi\.app/|tapi://)[vwskzpdt]/([a-z0-9_-]{1,80})/?(?:[?#].*)?$', 'i'))[1], typed);
  letters text := private.clean_code(typed);
  c public.claims;
begin
  select * into who from private.biz(p, false, true);
  perform private.fd_coupons_left(who.me);
  select * into c from public.claims x where x.token = link for no key update;
  if c.id is null and length(letters) = private.cfg_int('coupon', 'codeLength') then
    -- litery mogą wrócić po dniu: na ekranie gościa jest ten najnowszy
    select * into c from public.claims x where x.code = letters order by x.created_at desc limit 1 for no key update;
  end if;
  if c.id is null or c.venue_id <> who.venue_id then
    return private.fd_wrong_coupon(who.me, c.id is not null);
  end if;
  if c.status <> 'active' or c.expires_at <= clock_timestamp() then
    return private.fd_no(c);
  end if;
  if not c.extended then
    update public.claims x
       set extended = true, expires_at = greatest(x.expires_at, now() + make_interval(secs => private.cfg_int('coupon', 'confirmSeconds')))
     where x.id = c.id returning * into c;
  end if;
  return private.fd_yes(c);
end $$;
select private.expose('biz.redeem.preview', 'user');

create function public.api_biz_redeem_confirm(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  out jsonb;
  c public.claims;
begin
  select * into who from private.biz(p, false, true);
  out := private.once(who.me, 'biz.redeem.confirm', p);
  if out is not null then return out; end if;
  perform private.fd_coupons_left(who.me);
  -- drugi telefon czeka tutaj, aż pierwszy skończy, i widzi już wykorzystany kupon
  select * into c from public.claims x where x.id = private.to_id(p ->> 'claimId') for no key update;
  if c.id is null or c.venue_id <> who.venue_id then
    out := private.fd_wrong_coupon(who.me, c.id is not null);
  elsif c.status = 'used' and c.used_by = who.me then
    -- te same ręce, zgubiona odpowiedź: dalej TAK
    out := private.fd_yes(c);
  elsif c.status = 'active' and c.expires_at > clock_timestamp() then
    update public.claims x set status = 'used', used_at = clock_timestamp(), ended_at = clock_timestamp(), used_by = who.me
     where x.id = c.id returning * into c;
    out := private.fd_yes(c);
  else
    out := private.fd_no(c);
  end if;
  return private.once_done(who.me, 'biz.redeem.confirm', p, out);
end $$;
select private.expose('biz.redeem.confirm', 'user');

/* ───────────────────────────────────────────────────────────── rezerwacje ── */

/** Zgłasza `full`, gdy grupa się nie zmieści. Woła się z blokadą lokalu. */
create function private.fd_need_seats(v text, a timestamptz, b timestamptz, party integer, except_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare free integer := (private.booking_settings_of(v) ->> 'seats')::integer - private.seats_taken(v, a, b, except_id);
begin
  if free < party then
    perform private.fail('full', jsonb_build_object('left', greatest(0, free)));
  end if;
end $$;

create function public.api_biz_bookings_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  d date := private.a_date(p, 'date');
  v text;
  tz text;
  settings jsonb;
begin
  select * into who from private.biz(p);
  perform private.ok();
  v := who.venue_id;
  select x.timezone into tz from public.venues x where x.id = v;
  settings := private.booking_settings_of(v);
  return jsonb_build_object(
    'date', d,
    -- godziny rezerwacji mogą być inne niż godziny otwarcia
    'open', exists (
      select 1 from private.open_spans(v, d - 1, 3, nullif(settings -> 'hours', 'null')) s
       where (s.starts_at at time zone tz)::date <= d and ((s.ends_at - interval '1 millisecond') at time zone tz)::date >= d),
    'seats', settings -> 'seats',
    'bookings', (select coalesce(jsonb_agg(private.biz_booking_view(b.id) order by b.starts_at, b.created_at), '[]')
                   from public.bookings b where b.venue_id = v and b.date = d));
end $$;
select private.expose('biz.bookings.list', 'user');

create function public.api_biz_bookings_days(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  d1 date := private.a_date(p, 'from');
  d2 date := private.a_date(p, 'to');
begin
  select * into who from private.biz(p);
  perform private.ok();
  if d2 < d1 then
    perform private.invalid('to', 'too_small');
  elsif d2 - d1 + 1 > 62 then
    perform private.invalid('to', 'too_far_ahead');
  end if;
  return (
    select jsonb_agg(jsonb_build_object('date', g.d, 'pending', coalesce(b.pending, 0), 'confirmed', coalesce(b.confirmed, 0), 'guests', coalesce(b.guests, 0)) order by g.d)
      from (select d1 + i as d from generate_series(0, d2 - d1) i) g
      left join (select x.date, count(*) filter (where private.booking_status(x) = 'pending') pending,
                        count(*) filter (where x.status in ('confirmed', 'arrived')) confirmed,
                        sum(x.party) filter (where x.status in ('confirmed', 'arrived')) guests
                   from public.bookings x where x.venue_id = who.venue_id and x.date between d1 and d2 group by x.date) b on b.date = g.d);
end $$;
select private.expose('biz.bookings.days', 'user');

create function public.api_biz_bookings_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  out jsonb;
  v text;
  tz text;
  state text;
  today date;
  d date;
  t text;
  party integer;
  name text;
  phone text;
  words text;
  a timestamptz;
  b timestamptz;
  id uuid;
begin
  select * into who from private.biz(p);
  out := private.once(who.me, 'biz.bookings.create', p);
  if out is not null then return out; end if;
  v := who.venue_id;
  perform private.need_flag('bookings');
  if not (private.limits_of(v) ->> 'bookings')::boolean then
    perform private.not_allowed('plan');
  end if;
  perform private.fd_lock(p);
  select x.timezone, x.status into tz, state from public.venues x where x.id = v;
  if state = 'suspended' then
    perform private.not_allowed('state');
  end if;
  today := (now() at time zone tz)::date;
  d := private.a_date(p, 'date');
  if d < today - 1 then perform private.bad('date', 'in_past'); end if;
  if d > today + private.cfg_int('booking', 'daysAhead') then perform private.bad('date', 'too_far_ahead'); end if;
  t := private.a_time(p, 'time');
  party := private.a_int(p, 'party', 1, private.cfg_int('booking', 'bounds', 'seats', '1'));
  name := private.a_line(p, 'name', private.cfg_int('text', 'bookingName'), true);
  phone := private.a_phone(p, 'phone');
  words := private.a_text(p, 'staffNote', private.cfg_int('text', 'bookingNote'));
  perform private.a_bool(p, 'overbook');
  perform private.ok();
  a := private.wall(d, t, tz);
  if a at time zone tz <> d + t::time then
    -- wiosną ta godzina tej nocy nie istnieje
    perform private.invalid('time', 'unknown');
  end if;
  b := a + make_interval(mins => (private.booking_settings_of(v) ->> 'stayMin')::integer);
  if (p ->> 'overbook')::boolean is not true then
    perform private.fd_need_seats(v, a, b, party);
  end if;
  insert into public.bookings (venue_id, source, status, date, time, starts_at, ends_at, party, name, phone, staff_note)
  values (v, 'manual', 'confirmed', d, t, a, b, party, name, phone, words) returning bookings.id into id;
  perform private.fd_log(who.me, v, 'biz.bookings.create', who.is_member);
  return private.once_done(who.me, 'biz.bookings.create', p, private.biz_booking_view(id));
end $$;
select private.expose('biz.bookings.create', 'user');

create function public.api_biz_bookings_set_status(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  v text;
  r public.bookings;
  words text;
  wanted text := p ->> 'status';
  current text;
  kind text;
begin
  select * into who from private.biz(p);
  perform private.throttle(who.me);
  v := who.venue_id;
  -- lokal przed rezerwacją: przywrócenie odmowy zajmuje miejsca
  perform private.fd_lock(p);
  select * into r from public.bookings b where b.id = private.to_id(p ->> 'bookingId') and b.venue_id = v for no key update;
  if r.id is null then
    perform private.not_found();
  end if;
  words := private.a_text(p, 'reason', private.cfg_int('text', 'reason'));
  perform private.ok();
  current := private.booking_status(r);
  if current = wanted then
    return private.biz_booking_view(r.id);
  end if;
  if wanted is null or not private.biz_booking_view(r.id) -> 'next' ? wanted then
    -- gość odwołał albo minął czas na odpowiedź: lista na ekranie jest stara
    if current in ('cancelled', 'expired') then
      perform private.conflict('changed', r.id::text);
    end if;
    perform private.not_allowed('state');
  end if;
  if r.status = 'declined' then
    perform private.fd_need_seats(v, r.starts_at, r.ends_at, r.party, r.id);
  end if;
  update public.bookings b
     set status = wanted, changed_at = now(),
         reason = case when wanted in ('declined', 'cancelled') then words end,
         cancelled_by = case when wanted = 'cancelled' then 'venue' end
   where b.id = r.id;
  perform private.fd_log(who.me, v, 'biz.bookings.setStatus', who.is_member);
  kind := case wanted when 'confirmed' then 'booking_confirmed' when 'declined' then 'booking_declined' when 'cancelled' then 'booking_cancelled' end;
  if kind is not null and r.user_id is not null then
    perform private.notify(r.user_id, kind, private.booking_vars(r.id, words), jsonb_build_object('to', 'booking', 'bookingId', r.id), v);
  end if;
  return private.biz_booking_view(r.id);
end $$;
select private.expose('biz.bookings.setStatus', 'user');

create function public.api_biz_bookings_set_note(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  wanted uuid := private.to_id(p ->> 'bookingId');
  words text;
begin
  select * into who from private.biz(p);
  perform private.throttle(who.me);
  perform 1 from public.bookings b where b.id = wanted and b.venue_id = who.venue_id for no key update;
  if not found then
    perform private.not_found();
  end if;
  words := private.a_text(p, 'staffNote', private.cfg_int('text', 'bookingNote'));
  perform private.ok();
  update public.bookings b set staff_note = words where b.id = wanted;
  perform private.fd_log(who.me, who.venue_id, 'biz.bookings.setNote', who.is_member);
  return private.biz_booking_view(wanted);
end $$;
select private.expose('biz.bookings.setNote', 'user');

create function public.api_biz_bookings_settings(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who record;
begin
  select * into who from private.biz(p);
  return private.booking_settings_of(who.venue_id);
end $$;
select private.expose('biz.bookings.settings', 'user');

create function public.api_biz_bookings_save_settings(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  s jsonb := case when jsonb_typeof(p -> 'settings') = 'object' then p -> 'settings' else '{}' end;
  bounds jsonb := private.cfg('booking', 'bounds');
  is_on boolean := private.a_bool(s, 'enabled', true);
  slot integer := private.a_int(s, 'slotMin', -1000000, 1000000);
  seats integer := private.a_int(s, 'seats', (bounds #>> '{seats,0}')::integer, (bounds #>> '{seats,1}')::integer);
  stay integer := private.a_int(s, 'stayMin', (bounds #>> '{stayMin,0}')::integer, (bounds #>> '{stayMin,1}')::integer);
  party integer := private.a_int(s, 'maxParty', (bounds #>> '{maxParty,0}')::integer, 
    greatest(-1, least((bounds #>> '{maxParty,1}')::numeric, case when jsonb_typeof(s -> 'seats') = 'number' then (s ->> 'seats')::numeric end))::integer);
  lead integer := private.a_int(s, 'leadMin', (bounds #>> '{leadMin,0}')::integer, (bounds #>> '{leadMin,1}')::integer);
  auto integer := private.a_int(s, 'autoConfirmUpTo', 0, (bounds #>> '{maxParty,1}')::integer);
  hours jsonb := private.a_week(s, 'hours', false);
begin
  select * into who from private.biz(p, true);
  perform private.throttle(who.me);
  if slot not in (15, 30, 60) then perform private.bad('slotMin', 'unknown'); end if;
  perform private.ok();
  if is_on and not (private.limits_of(who.venue_id) ->> 'bookings')::boolean then
    perform private.not_allowed('plan');
  end if;
  perform private.fd_lock(p, true);
  insert into public.booking_settings as b (venue_id, enabled, slot_min, seats, stay_min, max_party, lead_min, auto_confirm_up_to, hours)
  values (who.venue_id, is_on, slot, seats, stay, party, lead, auto, hours)
  on conflict (venue_id) do update set enabled = excluded.enabled, slot_min = excluded.slot_min, seats = excluded.seats, stay_min = excluded.stay_min,
    max_party = excluded.max_party, lead_min = excluded.lead_min, auto_confirm_up_to = excluded.auto_confirm_up_to, hours = excluded.hours;
  perform private.fd_log(who.me, who.venue_id, 'biz.bookings.saveSettings', who.is_member);
  return private.booking_settings_of(who.venue_id);
end $$;
select private.expose('biz.bookings.saveSettings', 'user');

/* ───────────────────────────────────────────────────────────────── zespół ── */

create function private.fd_member(m public.venue_members, me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return jsonb_build_object('id', m.id, 'person', private.person(m.user_id), 'role', m.role, 'me', m.user_id = me, 'since', private.iso(m.since));
end $$;
create function private.fd_invite(i public.team_invites) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'code', i.code, 'role', i.role, 'expiresAt', private.iso(i.expires_at));
$$;

/** Lokal musi mieć właściciela. Woła się z blokadą lokalu, bo dwóch właścicieli mogłoby odejść naraz. */
create function private.fd_keep_owner(m public.venue_members) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if m.role = 'owner' and not exists (
       select 1 from public.venue_members o where o.venue_id = m.venue_id and o.role = 'owner' and o.id <> m.id) then
    perform private.conflict('last_one', m.id::text);
  end if;
end $$;

/** Kto przestaje być właścicielem, zna kody, które widział: bez tego wróciłby jednym z nich. */
create function private.fd_close_invites(v text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.team_invites i set cancelled_at = now() where i.venue_id = v and i.used_at is null and i.cancelled_at is null;
$$;

create function public.api_biz_team_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who record;
begin
  select * into who from private.biz(p);
  -- Kod właściciela w rękach obsługi to przejęty lokal: zaproszenia widzi tylko ten, kto może je wysłać.
  return jsonb_build_object(
    'members', (select coalesce(jsonb_agg(private.fd_member(m, who.me) order by m.since, m.id), '[]') from public.venue_members m where m.venue_id = who.venue_id),
    'invites', (select coalesce(jsonb_agg(private.fd_invite(i) order by i.created_at desc, i.id), '[]') from public.team_invites i
                 where who.role = 'owner' and i.venue_id = who.venue_id and i.used_at is null and i.cancelled_at is null and i.expires_at > now()));
end $$;
select private.expose('biz.team.list', 'user');

create function public.api_biz_team_invite(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  out jsonb;
  role text;
  most integer;
  size integer;
  code text;
  i public.team_invites;
begin
  select * into who from private.biz(p, true);
  out := private.once(who.me, 'biz.team.invite', p);
  if out is not null then return out; end if;
  role := private.a_enum(p, 'role', array['owner', 'staff']);
  perform private.ok();
  perform private.fd_lock(p, true);
  most := (private.limits_of(who.venue_id) ->> 'team')::integer;
  select (select count(*) from public.venue_members m where m.venue_id = who.venue_id)
       + (select count(*) from public.team_invites x where x.venue_id = who.venue_id and x.used_at is null and x.cancelled_at is null and x.expires_at > now())
    into size;
  if size >= most then
    perform private.over_limit('team', most);
  end if;
  loop
    code := private.code(8);
    insert into public.team_invites (venue_id, role, code, created_by, expires_at)
    values (who.venue_id, role, code, who.me, now() + make_interval(days => private.cfg_int('limits', 'teamInviteDays')))
    on conflict do nothing returning * into i;
    exit when i.id is not null;
  end loop;
  perform private.fd_log(who.me, who.venue_id, 'biz.team.invite', who.is_member);
  return private.once_done(who.me, 'biz.team.invite', p, private.fd_invite(i));
end $$;
select private.expose('biz.team.invite', 'user');

create function public.api_biz_team_cancel_invite(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who record;
begin
  select * into who from private.biz(p, true);
  perform private.throttle(who.me);
  update public.team_invites i set cancelled_at = now()
   where i.id = private.to_id(p ->> 'inviteId') and i.venue_id = who.venue_id and i.used_at is null and i.cancelled_at is null;
  if found then
    perform private.fd_log(who.me, who.venue_id, 'biz.team.cancelInvite', who.is_member);
  end if;
  return '{"ok":true}';
end $$;
select private.expose('biz.team.cancelInvite', 'user');

create function public.api_biz_team_join(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb;
  v text;
  i public.team_invites;
begin
  out := private.once(me, 'biz.team.join', p);
  if out is not null then return out; end if;
  perform private.codes_left(me);
  select x.* into i from public.team_invites x join public.venues y on y.id = x.venue_id and y.removed_at is null
   where x.code = private.clean_code(p ->> 'code') and x.cancelled_at is null;
  if i.id is null then
    return private.once_done(me, 'biz.team.join', p, private.wrong_code(me));
  end if;
  v := i.venue_id;
  perform private.lock_venue(v);
  -- kod jest dla jednej osoby: czytamy go drugi raz, już z blokadą
  select * into i from public.team_invites x where x.id = i.id for update;
  if i.id is null or i.cancelled_at is not null or exists (select 1 from public.venues y where y.id = v and y.removed_at is not null) then
    return private.once_done(me, 'biz.team.join', p, private.wrong_code(me));
  end if;
  if exists (select 1 from public.venue_members m where m.venue_id = v and m.user_id = me) then
    perform private.conflict('already_member', v);
  end if;
  if i.used_at is not null or i.expires_at <= now() then
    perform private.fail('expired', jsonb_build_object('at', private.iso(coalesce(i.used_at, i.expires_at))));
  end if;
  update public.team_invites x set used_at = now(), used_by = me where x.id = i.id;
  perform private.notify_team(v, 'biz_team_joined', jsonb_build_object(
      'name', (select split_part(btrim(u.name), ' ', 1) from public.profiles u where u.id = me),
      'venue', (select y.name from public.venues y where y.id = v)),
    jsonb_build_object('to', 'biz_team', 'venueId', v), true);
  insert into public.venue_members (venue_id, user_id, role) values (v, me, i.role);
  return private.once_done(me, 'biz.team.join', p, private.biz_venue_ref(v, i.role));
end $$;
select private.expose('biz.team.join', 'user');

create function public.api_biz_team_set_role(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  m public.venue_members;
  wanted text;
begin
  select * into who from private.biz(p, true);
  perform private.throttle(who.me);
  perform private.fd_lock(p, true);
  select * into m from public.venue_members x where x.id = private.to_id(p ->> 'memberId') and x.venue_id = who.venue_id;
  if m.id is null then
    perform private.not_found();
  end if;
  wanted := private.a_enum(p, 'role', array['owner', 'staff']);
  perform private.ok();
  if m.role <> wanted then
    perform private.fd_keep_owner(m);
    update public.venue_members x set role = wanted where x.id = m.id returning * into m;
    if wanted = 'staff' then
      perform private.fd_close_invites(who.venue_id);
    end if;
    perform private.fd_log(who.me, who.venue_id, 'biz.team.setRole', who.is_member);
  end if;
  return private.fd_member(m, who.me);
end $$;
select private.expose('biz.team.setRole', 'user');

create function public.api_biz_team_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  m public.venue_members;
begin
  select * into who from private.biz(p);
  perform private.throttle(who.me);
  perform private.fd_lock(p);
  -- rola jeszcze raz: gdy czekaliśmy na blokadę, ktoś mógł ją zmienić
  select * into who from private.biz(p);
  select * into m from public.venue_members x where x.id = private.to_id(p ->> 'memberId');
  if m.user_id <> who.me and who.role <> 'owner' then
    perform private.not_allowed('role');
  end if;
  if m.venue_id = who.venue_id then
    perform private.fd_keep_owner(m);
    delete from public.venue_members x where x.id = m.id;
    if m.role = 'owner' then
      perform private.fd_close_invites(who.venue_id);
    end if;
    perform private.fd_log(who.me, who.venue_id, 'biz.team.remove', who.is_member);
  end if;
  return '{"ok":true}';
end $$;
select private.expose('biz.team.remove', 'user');

/* ───────────────────────────────────────────────────────── powiadomienia ── */

create function private.fd_prefs(m public.venue_members) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('bookings', m.notify_bookings, 'reviews', m.notify_reviews, 'weeklyReport', m.notify_weekly);
$$;

create function public.api_biz_notify_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who record;
begin
  select * into who from private.biz(p, false, true);
  return (select private.fd_prefs(m) from public.venue_members m where m.venue_id = who.venue_id and m.user_id = who.me);
end $$;
select private.expose('biz.notify.get', 'user');

create function public.api_biz_notify_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  bookings boolean := private.a_bool(p, 'bookings');
  reviews boolean := private.a_bool(p, 'reviews');
  weekly boolean := private.a_bool(p, 'weeklyReport');
  m public.venue_members;
begin
  select * into who from private.biz(p, false, true);
  perform private.throttle(who.me);
  perform private.ok();
  update public.venue_members x
     set notify_bookings = coalesce(bookings, x.notify_bookings), notify_reviews = coalesce(reviews, x.notify_reviews), notify_weekly = coalesce(weekly, x.notify_weekly)
   where x.venue_id = who.venue_id and x.user_id = who.me returning * into m;
  return private.fd_prefs(m);
end $$;
select private.expose('biz.notify.set', 'user');

/* ────────────────────────────────────────────────── skąd się bierze lokal ── */

create function private.fd_pin(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  bounds jsonb := private.cfg('city', 'bounds');
  k text;
  i integer;
begin
  -- granice miasta: południe, zachód, północ, wschód
  foreach k in array array['lat', 'lng'] loop
    i := case k when 'lat' then 0 else 1 end;
    if p -> k is null or jsonb_typeof(p -> k) <> 'number' then
      perform private.bad(k, case when p -> k is null then 'required' else 'format' end);
    elsif (p ->> k)::numeric < (bounds ->> i)::numeric then
      perform private.bad(k, 'too_small');
    elsif (p ->> k)::numeric > (bounds ->> (i + 2))::numeric then
      perform private.bad(k, 'too_big');
    end if;
  end loop;
end $$;

/** Publiczny lokal o tej samej nazwie, który już tu stoi. */
create function private.duplicate_venue(name text, lat double precision, lng double precision) returns text
language sql stable security definer set search_path = '' as $$
  select v.id from public.venues v
   where v.status = 'verified' and not v.hidden and v.removed_at is null and private.dist(v.lat, v.lng, duplicate_venue.lat, duplicate_venue.lng) <= 300
     and regexp_replace(private.bare(v.name), '[^a-z0-9]+', '', 'g') = regexp_replace(private.bare(duplicate_venue.name), '[^a-z0-9]+', '', 'g')
   order by v.created_at limit 1;
$$;

/** Nowy lokal ze wszystkim, czego potrzebuje od pierwszego dnia: adres w linkach, kod do wydruku, ustawienia rezerwacji. */
create function private.new_venue(name text, kind text, address text, lat double precision, lng double precision, phone text, week jsonb, status text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v text := gen_random_uuid()::text;
  base text := coalesce(nullif(left(regexp_replace(regexp_replace(private.bare(new_venue.name), '[^a-z0-9]+', '-', 'g'), '^-+|-+$', '', 'g'), 50), ''), 'lokal');
  word text := base;
  n integer := 1;
  s jsonb := private.cfg('booking', 'settings');
begin
  -- dwa nowe lokale o tej samej nazwie nie mogą dostać tego samego adresu; ten sam zamek bierze admin.venues.create
  perform pg_advisory_xact_lock(hashtextextended('tapi.venue_names', 0));
  while exists (select 1 from public.venues x where x.slug = word or x.id = word) loop
    n := n + 1;
    word := base || '-' || n;
  end loop;
  insert into public.venues (id, slug, name, kind, cat, cat_label, address, lat, lng, phone, week, status, timezone, public_since)
  values (v, word, new_venue.name, new_venue.kind,
    -- kolumny pierwszej wersji, nadal obowiązkowe
    (case when new_venue.kind in ('cafe', 'sweets') then 'kawa' when new_venue.kind in ('bar', 'club') then 'noc' when new_venue.kind = 'culture' then 'event' else 'gastro' end)::public.venue_cat,
    new_venue.kind, new_venue.address, new_venue.lat, new_venue.lng, new_venue.phone,
    coalesce(new_venue.week, '{"1":[],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}'), new_venue.status, private.cfg_text('city', 'timezone'),
    case when new_venue.status = 'verified' then now() end);
  insert into public.booking_settings (venue_id, enabled, slot_min, seats, stay_min, max_party, lead_min, auto_confirm_up_to, hours)
  values (v, (s ->> 'enabled')::boolean, (s ->> 'slotMin')::integer, (s ->> 'seats')::integer, (s ->> 'stayMin')::integer, (s ->> 'maxParty')::integer,
    (s ->> 'leadMin')::integer, (s ->> 'autoConfirmUpTo')::integer, nullif(s -> 'hours', 'null'));
  loop
    insert into public.stands (venue_id, type, code) values (v, 'qr', private.code(8)) on conflict do nothing;
    exit when found;
  end loop;
  return v;
end $$;

/** Wniosek: telefon, słowo od człowieka, dokument i zgoda na regulamin firmowy. */
create function private.fd_apply(p jsonb, me uuid, v text, kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  phone text := private.a_phone(p, 'phone', true);
  words text := private.a_text(p, 'message', private.cfg_int('text', 'report'));
  terms text := private.cfg_text('terms', 'biz');
  file text := p ->> 'document';
  id uuid;
begin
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
  insert into public.venue_applications (venue_id, user_id, kind, phone, message, document, terms_version)
  values (v, me, fd_apply.kind, phone, coalesce(words, ''), file, terms) returning venue_applications.id into id;
  return id;
end $$;

create function public.api_biz_venues_mine(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return (
    select coalesce(jsonb_agg(private.biz_venue_ref(x.v, x.role, x.access) order by x.since, x.v), '[]')
      from (select m.venue_id v, m.role, 'active' as access, m.since from public.venue_members m where m.user_id = me
            union all
            -- z próśb o jeden lokal liczy się ostatnia; odmowę pokazujemy przez 30 dni
            select a.venue_id, 'owner', case a.status when 'open' then 'waiting' else 'refused' end, a.created_at
              from (select distinct on (c.venue_id) c.* from public.venue_applications c
                     where c.user_id = me and c.kind = 'claim' order by c.venue_id, c.created_at desc) a
             where a.status = 'open' or (a.status = 'rejected' and a.decided_at > now() - interval '30 days')) x
      join public.venues y on y.id = x.v and y.removed_at is null);
end $$;
select private.expose('biz.venues.mine', 'user');

create function public.api_biz_venues_search(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  words text[] := array(select w from regexp_split_to_table(private.bare(left(coalesce(p ->> 'q', ''), 100)), '\s+') w where w <> '');
begin
  if cardinality(words) = 0 then
    return '[]';
  end if;
  return (
    select coalesce(jsonb_agg(private.venue_contact(f.id) || jsonb_build_object('claimable',
             not exists (select 1 from public.venue_members m where m.venue_id = f.id and (m.role = 'owner' or m.user_id = me))
             and not exists (select 1 from public.venue_applications a where a.venue_id = f.id and a.user_id = me and a.kind = 'claim' and a.status = 'open'))
             order by f.name, f.id), '[]')
      from (select v.id, v.name from public.venues v
             where v.status = 'verified' and not v.hidden and v.removed_at is null
               and not exists (select 1 from unnest(words) w where strpos(private.bare(v.name || ' ' || coalesce(v.address, '')), w) = 0)
             order by v.name, v.id limit 20) f);
end $$;
select private.expose('biz.venues.search', 'user');

create function public.api_biz_venues_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'biz.venues.create', p);
  name text;
  address text;
  kind text;
  phone text;
  week jsonb;
  most integer := private.cfg_int('limits', 'venuesPerPerson');
  same text;
  v text;
begin
  if out is not null then return out; end if;
  perform private.need_flag('biz_signup');
  name := private.a_line(p, 'name', private.cfg_int('text', 'venueName'), true);
  address := private.a_line(p, 'address', private.cfg_int('text', 'address'), true);
  kind := private.a_enum(p, 'kind', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']);
  perform private.fd_pin(p);
  phone := private.a_phone(p, 'phone');
  week := private.a_week(p, 'week', false);
  perform private.ok();
  perform private.lock_person(me);
  if (select count(*) from public.venue_members m join public.venues x on x.id = m.venue_id and x.removed_at is null
       where m.user_id = me and m.role = 'owner') >= most then
    perform private.over_limit('venues', most);
  end if;
  if p -> 'notDuplicate' is distinct from 'true' then
    same := private.duplicate_venue(name, (p ->> 'lat')::double precision, (p ->> 'lng')::double precision);
    if same is not null then
      perform private.conflict('duplicate_venue', same);
    end if;
  end if;
  -- Załóż i usuń w kółko: szkic po szkicu zostaje w bazie, choć limit żywych lokali nie drgnie.
  perform private.rate_take('venue_new', me::text, 4 * most, interval '1 day', 'venues');
  v := private.new_venue(name, kind, address, (p ->> 'lat')::double precision, (p ->> 'lng')::double precision, phone, week, 'draft');
  insert into public.venue_members (venue_id, user_id, role) values (v, me, 'owner');
  return private.once_done(me, 'biz.venues.create', p, private.biz_venue(v, 'owner'));
end $$;
select private.expose('biz.venues.create', 'user');

create function public.api_biz_venues_claim(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'biz.venues.claim', p);
  v text := private.a_key(p, 'venueId');
  most integer := private.cfg_int('limits', 'venuesPerPerson');
  open_id uuid;
begin
  if out is not null then return out; end if;
  perform private.ok();
  perform private.need_flag('biz_signup');
  if not private.is_public(v) then
    perform private.not_found();
  end if;
  perform private.lock_person(me);
  perform private.lock_venue(v);
  if not private.is_public(v) then
    perform private.not_found();
  end if;
  select a.id into open_id from public.venue_applications a where a.venue_id = v and a.user_id = me and a.kind = 'claim' and a.status = 'open';
  if open_id is not null then
    perform private.conflict('already_open', open_id::text);
  end if;
  if exists (select 1 from public.venue_members m where m.venue_id = v and m.role = 'owner') then
    perform private.conflict('already_claimed', v);
  end if;
  if (select count(*) from public.venue_applications a where a.user_id = me and a.kind = 'claim' and a.status = 'open') >= most then
    perform private.over_limit('venues', most);
  end if;
  perform private.queue_add('venue_claim', private.fd_apply(p, me, v, 'claim')::text, v, me, '{}'::jsonb, ''::text);
  return private.once_done(me, 'biz.venues.claim', p, private.biz_venue_ref(v, 'owner', 'waiting'));
end $$;
select private.expose('biz.venues.claim', 'user');

create function public.api_biz_venues_submit(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who record;
  out jsonb;
  v text;
  place public.venues;
  is_open boolean;
begin
  select * into who from private.biz(p, true);
  out := private.once(who.me, 'biz.venues.submit', p);
  if out is not null then return out; end if;
  v := who.venue_id;
  perform private.lock_person(who.me);
  perform private.fd_lock(p, true);
  select * into place from public.venues x where x.id = v;
  select count(*) > 0 into is_open from public.venue_applications a where a.venue_id = v and a.kind in ('submit', 'appeal') and a.status = 'open';
  if is_open or place.status = 'pending' then
    perform private.conflict('already_open', (select q.id::text from public.queue_items q where q.venue_id = v and q.kind = 'venue' and q.status = 'open' limit 1));
  end if;
  if place.status = 'verified' then
    perform private.not_allowed('state');
  end if;
  if private.open_state(v) ->> 'why' = 'no_hours' then
    perform private.invalid('week', 'required');
  end if;
  perform private.queue_add('venue', private.fd_apply(p, who.me, v, case place.status when 'suspended' then 'appeal' else 'submit' end)::text, v, who.me, '{}'::jsonb, ''::text);
  -- odwołanie niczego nie zmienia: lokal czeka dalej jako zawieszony
  update public.venues x set status = 'pending', statement_reason = null, statement_text = null, statement_at = null, updated_at = now()
   where x.id = v and x.status <> 'suspended';
  perform private.audit(who.me, 'biz.venues.submit', 'venue', v, place.name);
  return private.once_done(who.me, 'biz.venues.submit', p, private.biz_venue(v, who.role));
end $$;
select private.expose('biz.venues.submit', 'user');

/** Lokal znika na zawsze: goście z rezerwacją dostają wiadomość, punkty z aktywnych kuponów wracają. */
create function private.close_venue(v text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  place public.venues;
  r record;
begin
  -- osoby przed lokalem: zwrot kuponu blokuje osobę, a stuknięcie i kupon biorą blokady w tej właśnie kolejności
  perform 1 from public.profiles u where u.id in (select c.user_id from public.claims c where c.venue_id = v and c.status = 'active') order by u.id for no key update;
  perform private.lock_venue(v);
  select * into place from public.venues x where x.id = v;
  for r in select b.id, b.user_id from public.bookings b
            where b.venue_id = v and b.starts_at > now() and private.booking_status(b) in ('pending', 'confirmed') order by b.id for update loop
    update public.bookings b set status = 'cancelled', cancelled_by = 'venue', changed_at = now() where b.id = r.id;
    if r.user_id is not null then
      perform private.notify(r.user_id, 'booking_cancelled', private.booking_vars(r.id), jsonb_build_object('to', 'booking', 'bookingId', r.id), v);
    end if;
  end loop;
  for r in select c.id, c.user_id, c.cost, c.title from public.claims c where c.venue_id = v and c.status = 'active' order by c.user_id, c.id loop
    perform private.give_back(r.id, 'cancelled');
    if r.user_id is not null and r.cost > 0 then
      perform private.notify(r.user_id, 'claim_refunded', jsonb_build_object('points', r.cost, 'offer', r.title), '{"to":"points"}', v);
    end if;
  end loop;
  for r in select e.id, s.user_id, e.starts_at, coalesce(e.title, jsonb_build_object('pl', e.title_pl, 'en', e.title_en, 'it', e.title_it)) as title
             from public.events e join public.saved_events s on s.event_id = e.id
            where e.venue_id = v and e.removed_at is null and e.cancelled_at is null and private.event_end(e.starts_at, e.ends_at) > now() loop
    perform private.notify(r.user_id, 'event_cancelled', jsonb_build_object('event', r.title, 'place', place.name, 'date', private.short_date(r.starts_at, place.timezone)),
      jsonb_build_object('to', 'event', 'eventId', r.id), v);
  end loop;
  update public.offers x set removed_at = now() where x.venue_id = v and x.removed_at is null;
  update public.events x set removed_at = now() where x.venue_id = v and x.removed_at is null;
  update public.stories x set removed_at = now() where x.venue_id = v and x.removed_at is null;
  delete from public.menu_sections x where x.venue_id = v;
  update public.stands x set active = false where x.venue_id = v;
  update public.team_invites x set cancelled_at = now() where x.venue_id = v and x.used_at is null and x.cancelled_at is null;
  for r in update public.stand_orders x set status = 'cancelled', cancelled_by = 'venue', updated_at = now()
            where x.venue_id = v and x.status in ('requested', 'accepted') returning x.id loop
    perform private.queue_close('stand_order', r.id::text);
  end loop;
  for r in update public.billing_requests x set status = 'cancelled', decided_at = now() where x.venue_id = v and x.status = 'open' returning x.id loop
    perform private.queue_close('billing', r.id::text);
  end loop;
  for r in update public.venue_applications x set status = 'closed', decided_at = now() where x.venue_id = v and x.status = 'open' returning x.id, x.kind loop
    perform private.queue_close(case r.kind when 'claim' then 'venue_claim' else 'venue' end, r.id::text);
  end loop;
  perform private.queue_close('venue_change', v);
  delete from public.venue_members x where x.venue_id = v;
  update public.plan_periods x set closed_at = now() where x.venue_id = v and x.closed_at is null;
  update public.venues x
     set removed_at = now(), updated_at = now(), pending_name = null, pending_address = null, pending_lat = null, pending_lng = null
   where x.id = v;
end $$;

create function public.api_biz_venues_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  -- przed sprawdzeniem roli: po pierwszym udanym razie nie ma już ani lokalu, ani roli
  out jsonb := private.once(me, 'biz.venues.remove', p);
  who record;
  typed text := lower(regexp_replace(private.clean(coalesce(p ->> 'confirmName', '')), '\s+', ' ', 'g'));
  name text;
begin
  if out is not null then return out; end if;
  select * into who from private.biz(p, true);
  select x.name into name from public.venues x where x.id = who.venue_id;
  if typed = '' then
    perform private.invalid('confirmName', 'required');
  elsif typed <> lower(regexp_replace(private.clean(name), '\s+', ' ', 'g')) then
    perform private.invalid('confirmName', 'unknown');
  end if;
  perform private.close_venue(who.venue_id);
  perform private.audit(me, 'biz.venues.remove', 'venue', who.venue_id, name);
  return private.once_done(me, 'biz.venues.remove', p, '{"ok":true}');
end $$;
select private.expose('biz.venues.remove', 'user');

/* ──────────────────────────────────────────────────────────────── zamek ── */

do $$
declare f regprocedure;
begin
  for f in select o.oid::regprocedure from pg_catalog.pg_proc o
            where o.pronamespace = 'private'::regnamespace and (starts_with(o.proname, 'fd_')
               or o.proname in ('biz_venue_ref', 'booking_settings_of', 'duplicate_venue', 'new_venue', 'close_venue')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
