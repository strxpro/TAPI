-- Wizyta: stuknięcia, punkty, kupony, rezerwacje, opinie.
--
-- Kupon i prośba o stolik kończą się same, co do sekundy. Zegar sprząta co minutę, dlatego każda funkcja
-- tutaj patrzy na godzinę, a nie tylko na zapisany status: nikt nie zobaczy żywego kuponu po czasie.
-- Blokady: osoba → lokal → oferta → kupon albo rezerwacja.
-- `set jit = off` przy cięższych metodach: kompilowanie jednego zapytania trwało dłużej niż ono samo.

/* ──────────────────────────────────────────────────────────────── punkty ── */

/** Stan punktów. Koszt kuponu, któremu minął czas, liczy się od razu, choć zwrotu jeszcze nie zapisano. */
create function private.balance(who uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(l.points) from public.points_ledger l where l.user_id = who), 0)
    + coalesce((select sum(c.cost) from public.claims c where c.user_id = who and c.status = 'active' and c.expires_at <= now()), 0))::integer;
$$;

/** Punkty z samych stuknięć. Od nich zależy poziom, wydawanie go nie obniża. */
create function private.earned(who uuid, since timestamptz default null) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.points), 0)::integer from public.points_ledger l
   where l.user_id = who and l.reason in ('visit', 'first_visit', 'streak') and (since is null or l.at >= since);
$$;

/**
 * Jedyna droga do historii punktów. `ref`: przy stuknięciu jego id, przy kuponie i zwrocie id kuponu,
 * przy `adjust` słowa admina. Osoba powinna być już zablokowana; blokujemy ją także tu, na wszelki wypadek.
 */
create function private.add_points(who uuid, delta integer, reason text, v text, ref text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(delta, 0) = 0 then return; end if;
  perform private.lock_person(who);
  insert into public.points_ledger (user_id, points, reason, venue_id, tap_id, claim_id, note)
  values (who, delta, add_points.reason, v,
    case when add_points.reason in ('visit', 'first_visit', 'streak') then ref::uuid end,
    case when add_points.reason in ('claim', 'refund') then ref::uuid end,
    case when add_points.reason = 'adjust' then ref end);
end $$;

create function private.level_for(earned integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'level', coalesce(max((l ->> 'level')::integer) filter (where (l ->> 'from')::integer <= earned), 1),
    'earned', earned,
    'toNext', min((l ->> 'from')::integer) filter (where (l ->> 'from')::integer > earned) - earned)
    from jsonb_array_elements(private.cfg('levels')) l;
$$;

/** Seria: tygodnie z rzędu (poniedziałek–niedziela, czas miasta) z prawdziwą wizytą. */
create function private.streak_of(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with zone as (select private.cfg_text('city', 'timezone') z),
  cur as (select z, date_trunc('week', now() at time zone z)::date w from zone),
  weeks as (select distinct date_trunc('week', t.at at time zone z)::date w from public.taps t cross join zone where t.user_id = who and not t.test),
  runs as (select max(w) as last, count(*)::integer as n
             from (select w, w - 7 * (row_number() over (order by w))::integer as grp from weeks) s group by grp),
  latest as (select r.last, r.n from runs r order by r.last desc limit 1)
  select case when latest.last >= cur.w - 7
    then jsonb_build_object('weeks', latest.n, 'thisWeek', latest.last >= cur.w, 'best', (select max(n) from runs),
           'endsAt', private.iso(private.wall(cur.w + case when latest.last >= cur.w then 14 else 7 end, '00:00', cur.z)))
    else jsonb_build_object('weeks', 0, 'thisWeek', false, 'best', coalesce((select max(n) from runs), 0), 'endsAt', null) end
    from cur left join latest on true;
$$;

/** Co da stuknięcie w tym lokalu teraz, kawałek po kawałku. Bez konta: jak za pierwszym razem. */
create function private.tap_parts(v text, who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  parts jsonb := jsonb_build_array(jsonb_build_object('reason', 'visit', 'points', private.cfg_int('points', 'visit')));
  streak jsonb;
  weeks integer;
begin
  if who is null or not exists (select 1 from public.taps t where t.user_id = who and t.venue_id = v and not t.test) then
    parts := parts || jsonb_build_object('reason', 'first_visit', 'points', private.cfg_int('points', 'firstVisit'));
  end if;
  if who is not null then
    streak := private.streak_of(who);
    weeks := case when (streak ->> 'thisWeek')::boolean then 0 else (streak ->> 'weeks')::integer + 1 end;
    if weeks >= 2 then
      parts := parts || jsonb_build_object('reason', 'streak', 'points', least(private.cfg_int('points', 'streakMax'), private.cfg_int('points', 'streakPerWeek') * weeks));
    end if;
  end if;
  return parts;
end $$;
create function private.parts_sum(parts jsonb) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(sum((x ->> 'points')::integer), 0)::integer from jsonb_array_elements(parts) x;
$$;

/* ──────────────────────────────────────────────────────────────── oferty ── */

/** Ile sztuk zostało, null = bez limitu. Kupon po czasie oddaje sztukę od razu. */
create function private.offer_left(o uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when x.stock is not null then greatest(0, x.stock - (select count(*) from public.claims c where c.offer_id = x.id
      and (c.status = 'used' or (c.status = 'active' and c.expires_at > now()))))::integer end
    from public.offers x where x.id = o;
$$;

/** Wydana, niewstrzymana i nieskończona: taka zajmuje miejsce w planie. */
create function private.offer_holds(x public.offers) returns boolean
language sql stable set search_path = '' as $$
  select x.published_at is not null and x.paused_at is null and x.removed_at is null and (x.valid_to is null or x.valid_to > now());
$$;

create function private.offer_status(o uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare x public.offers;
begin
  select * into x from public.offers f where f.id = o;
  if x.id is null then
    return null;
  elsif x.published_at is null then
    return 'draft';
  elsif x.valid_to <= now() then
    return 'ended';
  elsif x.paused_at is not null then
    return 'paused';
  -- mniejszy plan sam wstrzymuje starsze oferty, większy je budzi
  elsif (select count(*) from public.offers f where f.venue_id = x.venue_id and private.offer_holds(f) and (f.created_at, f.id) > (x.created_at, x.id))
        >= (private.limits_of(x.venue_id) ->> 'activeOffers')::integer then
    return 'paused';
  elsif x.valid_from > now() then
    return 'scheduled';
  end if;
  return case when private.offer_left(o) = 0 then 'sold_out' else 'live' end;
end $$;

/** Co widzi gość: także wyczerpane, bo oddany kupon przywraca ofertę. Od najtańszej. */
create function private.visible_offers(v text, me uuid) returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
declare places constant integer := (private.limits_of(v) ->> 'activeOffers')::integer;
begin
  return query
    select s.id from (
      select f.id, f.cost, f.created_at, f.valid_from, row_number() over (order by f.created_at desc, f.id desc) as place
        from public.offers f where f.venue_id = v and private.offer_holds(f)) s
     where s.place <= places and (s.valid_from is null or s.valid_from <= now())
     order by s.cost, s.created_at desc, s.id desc;
end $$;

/** Chwile, w których działa okno „pn–pt od 14:00 do 17:00”, licząc od wczorajszego. */
create function private.window_spans(w jsonb, tz text, days integer default 9) returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select private.wall(d, w ->> 'from', tz), private.wall(case when w ->> 'to' <= w ->> 'from' then d + 1 else d end, w ->> 'to', tz)
    from (select (now() at time zone tz)::date - 1 + i as d from generate_series(0, days - 1) i) x
   where w -> 'days' @> to_jsonb(extract(isodow from d)::integer)
   order by 1;
$$;

/** Jedna zasada dla przycisku „przytrzymaj, żeby odebrać” i dla `coupons.claim`. `is_open`: gdy pytający już to policzył. */
create function private.claim_block(o uuid, me uuid, is_open boolean default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  tz text;
  active uuid;
  hours jsonb;
begin
  select * into x from public.offers f where f.id = o;
  select v.timezone into tz from public.venues v where v.id = x.venue_id;
  select c.offer_id into active from public.claims c where c.user_id = me and c.status = 'active' and c.expires_at > now();
  if active = o then return null; end if;
  if private.offer_left(o) = 0 then return 'sold_out'; end if;
  if is_open is null then
    hours := private.open_state(x.venue_id);
    is_open := hours ->> 'why' = 'no_hours' or (hours ->> 'open')::boolean;
  end if;
  if not is_open then return 'closed'; end if;
  if jsonb_typeof(x.time_window) = 'object' and not exists (select 1 from private.window_spans(x.time_window, tz, 2) s where s.starts_at <= now() and now() < s.ends_at) then
    return 'window';
  end if;
  if me is null then return 'sign_in'; end if;
  if active is not null then return 'other_active'; end if;
  if x.per_guest is not null and (select count(*) from public.claims c where c.user_id = me and c.offer_id = o and c.status = 'used') >= x.per_guest then
    return 'used';
  end if;
  if (select count(*) from public.claims c where c.user_id = me and c.created_at > now() - interval '24 hours') >= private.cfg_int('coupon', 'perDay') then
    return 'day_limit';
  end if;
  if x.cost = 0 and not exists (select 1 from public.taps t where t.user_id = me and t.venue_id = x.venue_id
       and t.at > now() - private.cfg_int('tap', 'againAfterHours') * interval '1 hour') then
    return 'tap';
  end if;
  return case when private.balance(me) < x.cost then 'points' end;
end $$;

create function private.offer_view(o uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.offers;
  why text := private.claim_block(o, me);
begin
  select * into x from public.offers f where f.id = o;
  return jsonb_build_object('id', x.id, 'venue', private.venue_ref(x.venue_id), 'title', x.title, 'terms', x.terms, 'reward', x.reward, 'photo', x.photo,
    'cost', x.cost, 'validTo', private.iso(x.valid_to), 'window', x.time_window, 'left', private.offer_left(o),
    'my', jsonb_build_object('canClaim', why is null, 'why', why));
end $$;

/* ──────────────────────────────────────────────────────────────── kupony ── */

create function private.claim_view(c uuid) returns jsonb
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
    'refunded', x.cost > 0 and s in ('expired', 'cancelled'));
end $$;

/**
 * Kończy niewykorzystany kupon i w tej samej chwili oddaje punkty. true = to my go zakończyliśmy.
 * Wygasić można tylko kupon po czasie: obsługa mogła go przed chwilą przedłużyć o minutę.
 */
create function private.close_claim(c uuid, status text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  x public.claims;
  ended timestamptz;
begin
  perform private.lock_person((select k.user_id from public.claims k where k.id = c));
  select * into x from public.claims k where k.id = c for update;
  if x.id is null or x.status <> 'active' or (close_claim.status = 'expired' and x.expires_at > now()) then
    return false;
  end if;
  ended := case when close_claim.status = 'expired' then x.expires_at else now() end;
  update public.claims k set status = close_claim.status, ended_at = ended, refunded = x.cost > 0 where k.id = c;
  if x.user_id is not null and x.cost > 0 then
    insert into public.points_ledger (user_id, at, points, reason, venue_id, claim_id) values (x.user_id, ended, x.cost, 'refund', x.venue_id, x.id);
  end if;
  return true;
end $$;
create function private.give_back(c uuid, status text) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.close_claim(c, give_back.status); end $$;

/** Wygasza kupony po czasie: jednej osoby (gdy sama pyta) albo wszystkie (zegar). Razem z wiadomością. */
create function private.expire_claims(who uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in select k.id, k.user_id, k.cost, k.title, k.venue_id from public.claims k
            where k.status = 'active' and k.expires_at <= now() and (who is null or k.user_id = who) order by k.user_id, k.id loop
    if private.close_claim(r.id, 'expired') then
      n := n + 1;
      if r.user_id is not null and r.cost > 0 then
        perform private.notify(r.user_id, 'claim_refunded', jsonb_build_object('points', r.cost, 'offer', r.title), '{"to":"points"}', r.venue_id);
      end if;
    end if;
  end loop;
  return n;
end $$;

/* ──────────────────────────────────────────────────────────── rezerwacje ── */

/** Status na tę chwilę: prośba, na którą nikt nie odpowiedział w porę, już wygasła. */
create function private.booking_status(b public.bookings) returns text
language sql stable set search_path = '' as $$
  select case when b.status = 'pending' and least(b.answer_by, b.starts_at) <= now() then 'expired' else b.status end;
$$;

/** Goście z rezerwacją, która nachodzi na ten czas. */
create function private.seats_taken(v text, a timestamptz, b timestamptz, except_id uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(x.party), 0)::integer from public.bookings x
   where x.venue_id = v and x.starts_at < b and x.ends_at > a and x.id is distinct from except_id
     and private.booking_status(x) in ('pending', 'confirmed', 'arrived');
$$;

create function private.booking_base(x public.bookings) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'status', private.booking_status(x), 'date', to_char(x.date, 'YYYY-MM-DD'), 'time', x.time,
    'startsAt', private.iso(x.starts_at), 'endsAt', private.iso(x.ends_at), 'party', x.party, 'name', x.name, 'phone', x.phone, 'note', x.note,
    'reason', x.reason, 'cancelledBy', x.cancelled_by, 'createdAt', private.iso(x.created_at));
$$;

create function private.booking_view(b uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x public.bookings;
begin
  select * into x from public.bookings k where k.id = b;
  return private.booking_base(x) || jsonb_build_object('venue', private.venue_contact(x.venue_id),
    'canCancel', private.booking_status(x) in ('pending', 'confirmed') and x.starts_at > now());
end $$;

/** Widok zespołu. `next` = dokąd wolno ją teraz przesunąć. */
create function private.biz_booking_view(b uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.bookings;
  tz text;
  can_correct boolean;
  before_start boolean;
  nexts text[] := '{}';
begin
  select * into x from public.bookings k where k.id = b;
  select v.timezone into tz from public.venues v where v.id = x.venue_id;
  before_start := now() < x.starts_at;
  can_correct := now() < private.wall((x.starts_at at time zone tz)::date + 1, private.cfg_text('booking', 'correctUntil'), tz);
  case private.booking_status(x)
    when 'pending' then
      if before_start then nexts := array['confirmed', 'declined']; end if;
    when 'confirmed' then
      if can_correct and now() >= x.starts_at - private.cfg_int('booking', 'arriveEarlyMin') * interval '1 minute' then nexts := nexts || 'arrived'::text; end if;
      if can_correct and not before_start then nexts := nexts || 'no_show'::text; end if;
      if before_start then nexts := nexts || 'cancelled'::text; end if;
    when 'arrived' then
      if can_correct and not before_start then nexts := array['no_show']; end if;
    when 'no_show' then
      if can_correct then nexts := array['arrived']; end if;
    when 'declined' then
      if before_start and now() < x.changed_at + private.cfg_int('booking', 'undoDeclineMin') * interval '1 minute' then nexts := array['confirmed']; end if;
    else null;
  end case;
  return private.booking_base(x) || jsonb_build_object('source', x.source, 'staffNote', x.staff_note, 'next', to_jsonb(nexts));
end $$;

/** Słowa do wszystkich wiadomości o rezerwacji. Data w trzech językach: wybiera odbiorca. */
create function private.booking_vars(b uuid, words text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.bookings;
  venue text;
  tz text;
begin
  select * into x from public.bookings k where k.id = b;
  select v.name, v.timezone into venue, tz from public.venues v where v.id = x.venue_id;
  return jsonb_build_object('venue', venue, 'time', private.hhmm(x.starts_at, tz), 'name', split_part(regexp_replace(btrim(x.name), '\s+', ' ', 'g'), ' ', 1),
    'party', x.party, 'text', coalesce(words, ''), 'date', private.short_date(x.starts_at, tz));
end $$;
create function private.booking_link(b uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('to', 'biz_bookings', 'venueId', x.venue_id, 'date', to_char(x.date, 'YYYY-MM-DD'), 'bookingId', x.id) from public.bookings x where x.id = b;
$$;

/** Odwołuje to, co osoba ma jeszcze przed sobą, i mówi o tym lokalom. */
create function private.cancel_future_bookings(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select x.id, x.venue_id from public.bookings x
            where x.user_id = who and x.starts_at > now() and private.booking_status(x) in ('pending', 'confirmed') order by x.id for update loop
    update public.bookings k set status = 'cancelled', cancelled_by = 'guest', changed_at = now() where k.id = r.id;
    perform private.notify_team(r.venue_id, 'biz_booking_cancelled', private.booking_vars(r.id), private.booking_link(r.id));
  end loop;
end $$;

/* ──────────────────────────────────────────────────────────────── opinie ── */

/** Obcy widzą tylko pierwsze słowo imienia. */
create function private.review_view(r uuid, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'stars', x.stars, 'text', x.text,
    'author', split_part(regexp_replace(btrim(coalesce(p.name, '')), '\s+', ' ', 'g'), ' ', 1),
    'visitedOn', to_char(x.visited_on, 'YYYY-MM-DD'), 'at', private.iso(x.at), 'mine', coalesce(x.user_id = me, false),
    'reply', case when x.reply_text is not null then jsonb_build_object('text', x.reply_text, 'at', private.iso(x.reply_at)) end)
    from public.reviews x left join public.profiles p on p.id = x.user_id where x.id = r;
$$;

/* ═══════════════════════════════════════════════════════════════ stuknięcia ══ */

/** Działający stojak lokalu, który jeszcze istnieje. */
create function private.stand_of(typed text) returns public.stands
language sql stable security definer set search_path = '' as $$
  select s.* from public.stands s join public.venues v on v.id = s.venue_id
   where s.code = private.clean_code(typed) and s.active and v.removed_at is null;
$$;
create function private.works_at(v text, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venue_members m where m.venue_id = v and m.user_id = who);
$$;

create function private.tap_result(t uuid, repeated boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  x public.taps;
  card jsonb;
begin
  select * into x from public.taps k where k.id = t;
  card := private.venue_card(x.venue_id, x.user_id);
  return jsonb_build_object('id', x.id, 'at', private.iso(x.at), 'venue', card, 'parts', x.parts, 'earned', x.earned, 'balance', private.balance(x.user_id),
    'level', private.level_for(private.earned(x.user_id)), 'levelUp', x.level_up, 'streak', private.streak_of(x.user_id), 'visitNo', x.visit_no,
    'fog', jsonb_build_object('cell', x.cell, 'isNew', x.cell_new),
    'offer', case when card #>> '{offer,id}' is not null then private.offer_view((card #>> '{offer,id}')::uuid, x.user_id) end,
    'test', x.test, 'repeated', tap_result.repeated);
end $$;

create function public.api_tap_preview(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.viewer();
  s public.stands := private.stand_of(p ->> 'code');
  team boolean;
  card jsonb;
  next timestamptz;
begin
  if s.id is null then perform private.not_found(); end if;
  team := private.works_at(s.venue_id, me);
  if not team then
    if not private.is_public(s.venue_id) then perform private.not_allowed('off'); end if;
    select max(t.at) + private.cfg_int('tap', 'againAfterHours') * interval '1 hour' into next from public.taps t where t.user_id = me and t.venue_id = s.venue_id;
  end if;
  card := private.venue_card(s.venue_id, me);
  return jsonb_build_object('venue', card,
    'offer', case when card #>> '{offer,id}' is not null then private.offer_view((card #>> '{offer,id}')::uuid, me) end,
    'points', case when team then 0 else private.parts_sum(private.tap_parts(s.venue_id, me)) end,
    'nextTapAt', case when next > now() then private.iso(next) end);
end $$;
select private.expose('tap.preview', 'public');

create function public.api_tap_check_in(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'tap.checkIn', p);
  code text := private.a_text(p, 'code', 80, true);
  place jsonb := private.a_place(p, 'at');
  again constant interval := private.cfg_int('tap', 'againAfterHours') * interval '1 hour';
  per_day constant integer := private.cfg_int('tap', 'maxPerDay');
  s public.stands;
  v public.venues;
  last record;
  oldest timestamptz;
  team boolean;
  parts jsonb := '[]';
  had integer;
  gets integer;
  field text;
  tap uuid := gen_random_uuid();
  part jsonb;
begin
  if out is not null then return out; end if;
  if place is not null and (jsonb_typeof(p #> '{at,accuracyM}') is distinct from 'number' or (p #>> '{at,accuracyM}')::numeric < 0) then
    perform private.bad('at', 'format');
  end if;
  perform private.ok();
  perform private.codes_left(me);
  s := private.stand_of(code);
  if s.id is null then
    return private.once_done(me, 'tap.checkIn', p, private.wrong_code(me));
  end if;
  perform private.lock_person(me);
  select * into v from public.venues x where x.id = s.venue_id;

  select t.id, t.at into last from public.taps t where t.user_id = me and t.venue_id = v.id order by t.at desc, t.id desc limit 1;
  -- telefon stuknął dwa razy: ten sam wynik, nic się nie dolicza
  if last.at + private.cfg_int('tap', 'repeatMinutes') * interval '1 minute' > now() then
    return private.once_done(me, 'tap.checkIn', p, private.tap_result(last.id, true));
  end if;

  team := private.works_at(v.id, me);
  if not team then
    if not private.is_public(v.id) then perform private.not_allowed('off'); end if;
    if last.at + again > now() then
      perform private.fail('too_soon', jsonb_build_object('nextAt', private.iso(last.at + again)));
    end if;
    select t.at into oldest from public.taps t where t.user_id = me and not t.test and t.at > now() - again order by t.at desc offset per_day - 1 limit 1;
    if oldest is not null then
      perform private.over_limit('taps', per_day, oldest + again);
    end if;
    if private.has_hours(v.id) and not private.open_around(v.id, now(), private.cfg_int('tap', 'closedMarginMinutes')) then
      perform private.fail('closed', jsonb_build_object('opensAt', private.open_state(v.id) -> 'opensAt'));
    end if;
  end if;
  if place is not null and private.dist((place ->> 'lat')::float8, (place ->> 'lng')::float8, v.lat, v.lng)
       > private.cfg_int('tap', 'maxDistanceM') + least((p #>> '{at,accuracyM}')::numeric, private.cfg_int('tap', 'maxAccuracyM')) then
    perform private.not_allowed('too_far');
  end if;

  if not team then parts := private.tap_parts(v.id, me); end if;
  gets := private.parts_sum(parts);
  had := private.earned(me);
  -- szkic bez pinezki może wypróbować tylko zespół; taka wizyta nie odsłania mapy
  field := coalesce(private.fog_cell(v.lat, v.lng), '-');
  insert into public.taps (id, user_id, venue_id, stand_id, test, first, parts, earned, visit_no, cell, cell_new, level_up)
  values (tap, me, v.id, s.id, team, last.id is null, parts, gets,
    (select count(*) + 1 from public.taps t where t.user_id = me and t.venue_id = v.id), field,
    field <> '-' and not exists (select 1 from public.taps t where t.user_id = me and t.cell = field),
    (private.level_for(had + gets) ->> 'level')::integer > (private.level_for(had) ->> 'level')::integer);
  for part in select x from jsonb_array_elements(parts) x loop
    perform private.add_points(me, (part ->> 'points')::integer, part ->> 'reason', v.id, tap::text);
  end loop;
  update public.stands x set last_tap_at = now() where x.id = s.id;
  -- pierwsze stuknięcie dowodzi, że paczka doszła
  update public.stand_orders x set status = 'delivered', updated_at = now() where x.id = s.order_id and x.status = 'shipped';
  return private.once_done(me, 'tap.checkIn', p, private.tap_result(tap, false));
end $$;
select private.expose('tap.checkIn', 'user');

create function public.api_tap_history(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  only_venue text := private.a_key(p, 'venueId', false);
  n integer := private.a_limit(p);
  c record;
  out jsonb;
begin
  select * into c from private.a_cur(p);
  perform private.ok();
  select jsonb_build_object(
      'items', coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'at', private.iso(q.at), 'venue', private.venue_ref(q.venue_id), 'earned', q.earned, 'visitNo', q.visit_no)
        order by q.i) filter (where q.i <= n), '[]'),
      'cursor', case when count(*) > n then max(private.cur(q.at, q.id::text)) filter (where q.i = n) end) into out
    from (select t.*, row_number() over (order by t.at desc, t.id desc) as i from public.taps t
           where t.user_id = me and (only_venue is null or t.venue_id = only_venue) and (c.at is null or (t.at, t.id) < (c.at, private.to_id(c.id)))
           order by t.at desc, t.id desc limit n + 1) q;
  return out;
end $$;
select private.expose('tap.history', 'user');

create function public.api_tap_fog(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  cells text[] := array(select distinct t.cell from public.taps t where t.user_id = me and t.cell <> '-' order by 1);
begin
  return jsonb_build_object('cells', to_jsonb(cells),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('venueId', v.id, 'lat', v.lat, 'lng', v.lng, 'visits', q.n, 'lastAt', private.iso(q.last)) order by q.last desc, v.id), '[]')
      from (select t.venue_id, count(*) as n, max(t.at) as last from public.taps t where t.user_id = me group by 1) q
      join public.venues v on v.id = q.venue_id where v.removed_at is null and v.lat is not null and v.lng is not null),
    'total', (select count(*) from (
      select private.fog_cell(v.lat, v.lng) from public.venues v
       where v.status = 'verified' and not v.hidden and v.removed_at is null and v.lat is not null and v.lng is not null
      union select unnest(cells)) z));
end $$;
select private.expose('tap.fog', 'user');

/* ═══════════════════════════════════════════════════════════════════ punkty ══ */

create function public.api_points_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  perform private.expire_claims(me);
  return jsonb_build_object('balance', private.balance(me), 'level', private.level_for(private.earned(me)), 'streak', private.streak_of(me))
    || (select jsonb_build_object('visits', count(*), 'places', count(distinct t.venue_id)) from public.taps t where t.user_id = me and not t.test);
end $$;
select private.expose('points.get', 'user');

create function public.api_points_ledger(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  n integer := private.a_limit(p);
  c record;
  out jsonb;
begin
  select * into c from private.a_cur(p);
  if c.id !~ '^\d{1,18}$' then perform private.bad('cursor', 'format'); end if;
  perform private.ok();
  perform private.expire_claims(me);
  select jsonb_build_object(
      'items', coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'at', private.iso(q.at), 'points', q.points, 'reason', q.reason,
        'venue', private.venue_ref(q.venue_id), 'note', case when q.reason = 'adjust' then q.note end) order by q.i) filter (where q.i <= n), '[]'),
      'cursor', case when count(*) > n then max(private.cur(q.at, q.seq::text)) filter (where q.i = n) end) into out
    from (select l.*, row_number() over (order by l.at desc, l.seq desc) as i from public.points_ledger l
           where l.user_id = me and (c.at is null or (l.at, l.seq) < (c.at, c.id::bigint))
           order by l.at desc, l.seq desc limit n + 1) q;
  return out;
end $$;
select private.expose('points.ledger', 'user');

/* ═══════════════════════════════════════════════════════════════════ kupony ══ */

create function public.api_coupons_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  me uuid := private.viewer();
  only_venue text := private.a_key(p, 'venueId', false);
  near jsonb := private.a_place(p, 'near');
  claimable boolean := coalesce(private.a_bool(p, 'claimable'), false);
  have integer := coalesce(private.balance(me), 0);
  active uuid;
  day_full boolean;
  open_ones text[] := '{}';
  tapped text[] := '{}';
  ids text[];
  page record;
begin
  perform private.ok();
  if me is not null then
    tapped := array(select t.venue_id from public.taps t where t.user_id = me and t.at > now() - private.cfg_int('tap', 'againAfterHours') * interval '1 hour');
    select c.offer_id into active from public.claims c where c.user_id = me and c.status = 'active' and c.expires_at > now();
    day_full := (select count(*) from public.claims c where c.user_id = me and c.created_at > now() - interval '24 hours') >= private.cfg_int('coupon', 'perDay');
    open_ones := array(select private.open_now());
  end if;
  -- Ta sama zasada co `claim_block` i `visible_offers`, ale liczona zbiorczo: lista dotyczy całego miasta, a pytanie
  -- po kolei o trzy tysiące ofert trwało dwie sekundy.
  with town as materialized (
    select v.id, v.timezone, v.lat, v.lng, (private.limits_of(v.id) ->> 'activeOffers')::integer as places
      from public.venues v where v.status = 'verified' and not v.hidden and v.removed_at is null and (only_venue is null or v.id = only_venue)
  ), held as (
    select f.id, f.venue_id, f.cost, f.created_at, f.valid_from, f.per_guest, f.time_window, row_number() over (partition by f.venue_id order by f.created_at desc, f.id desc) as place
      from public.offers f where private.offer_holds(f) and (only_venue is null or f.venue_id = only_venue)
  ), mine as materialized (
    select c.offer_id, count(*) as used from public.claims c where c.user_id = me and c.status = 'used' group by c.offer_id
  )
  select array_agg(q.id::text order by q.rank, q.far, q.cost, q.created_at desc, q.id desc) into ids from (
    select r.id, r.cost, r.created_at, r.far, r.can, case when r.remaining = 0 then 3 when r.can then 0 when r.cost <= have then 1 else 2 end as rank
      from (
        select f.id, f.cost, f.created_at, l.remaining,
               case when near is not null then private.dist((near ->> 'lat')::float8, (near ->> 'lng')::float8, v.lat, v.lng) else 0 end as far,
               case when me is null then false when f.id = active then true
                 when active is not null or day_full or f.cost > have or l.remaining = 0 then false
                 when m.used >= f.per_guest then false
                 when f.cost = 0 and v.id <> all (tapped) then false
                 when o.id is null and private.has_hours(v.id) then false
                 when jsonb_typeof(f.time_window) = 'object' then exists (select 1 from private.window_spans(f.time_window, v.timezone, 2) s where s.starts_at <= now() and now() < s.ends_at)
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
select private.expose('coupons.list', 'public');

create function public.api_coupons_claim(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'coupons.claim', p);
  o uuid := private.a_id(p, 'offerId');
  per_day constant integer := private.cfg_int('coupon', 'perDay');
  x public.offers;
  mine record;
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
  select c.id, c.offer_id into mine from public.claims c where c.user_id = me and c.status = 'active';
  if mine.offer_id = o then
    return private.once_done(me, 'coupons.claim', p, private.claim_view(mine.id));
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
    when 'other_active' then perform private.conflict('already_open', mine.id::text);
    when 'used' then perform private.over_limit('offer_per_guest', x.per_guest);
    when 'day_limit' then
      perform private.over_limit('claims', per_day, (select c.created_at + interval '24 hours' from public.claims c
        where c.user_id = me and c.created_at > now() - interval '24 hours' order by c.created_at desc offset per_day - 1 limit 1));
    when 'tap' then perform private.not_allowed('needs_tap');
    when 'points' then perform private.fail('no_points', jsonb_build_object('need', x.cost, 'have', private.balance(me)));
    else null;
  end case;

  -- ten sam kod nie wraca przez dobę, żeby wczorajszy zrzut ekranu nie trafił na cudzy kupon
  loop
    insert into public.claims as c (user_id, offer_id, venue_id, title, terms, reward, cost, token, code, expires_at)
    select me, x.id, x.venue_id, x.title, x.terms, x.reward, x.cost, private.token(), k.code, now() + private.cfg_int('coupon', 'minutes') * interval '1 minute'
      from (select private.code(private.cfg_int('coupon', 'codeLength')) as code) k
     where not exists (select 1 from public.claims d where d.code = k.code and d.created_at > now() - interval '24 hours')
    on conflict (code) where status = 'active' do nothing
    returning c.id into claim;
    exit when claim is not null;
  end loop;
  perform private.add_points(me, -x.cost, 'claim', x.venue_id, claim::text);
  return private.once_done(me, 'coupons.claim', p, private.claim_view(claim));
end $$;
select private.expose('coupons.claim', 'user');

create function public.api_coupons_status(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  claim uuid := private.a_id(p, 'claimId');
begin
  perform private.ok();
  perform private.expire_claims(me);
  if not exists (select 1 from public.claims c where c.id = claim and c.user_id = me) then perform private.not_found(); end if;
  return private.claim_view(claim);
end $$;
select private.expose('coupons.status', 'user');

create function public.api_coupons_cancel(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  claim uuid := private.a_id(p, 'claimId');
  x public.claims;
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.lock_person(me);
  select * into x from public.claims c where c.id = claim and c.user_id = me for update;
  if x.id is null then perform private.not_found(); end if;
  if x.status = 'used' then
    perform private.fail('already_used', jsonb_build_object('at', private.iso(x.used_at)));
  elsif x.status = 'expired' or (x.status = 'active' and x.expires_at <= now()) then
    perform private.fail('expired', jsonb_build_object('at', private.iso(x.expires_at)));
  end if;
  perform private.give_back(x.id, 'cancelled');
  return private.claim_view(x.id);
end $$;
select private.expose('coupons.cancel', 'user');

create function public.api_coupons_mine(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  only_status text := private.a_enum(p, 'status', array['active', 'used', 'expired', 'cancelled'], false);
  n integer := private.a_limit(p);
  c record;
  out jsonb;
begin
  select * into c from private.a_cur(p);
  perform private.ok();
  perform private.expire_claims(me);
  select jsonb_build_object('items', coalesce(jsonb_agg(private.claim_view(q.id) order by q.i) filter (where q.i <= n), '[]'),
      'cursor', case when count(*) > n then max(private.cur(q.created_at, q.id::text)) filter (where q.i = n) end) into out
    from (select k.id, k.created_at, row_number() over (order by k.created_at desc, k.id desc) as i from public.claims k
           where k.user_id = me and (only_status is null or k.status = only_status) and (c.at is null or (k.created_at, k.id) < (c.at, private.to_id(c.id)))
           order by k.created_at desc, k.id desc limit n + 1) q;
  return out;
end $$;
select private.expose('coupons.mine', 'user');

/* ═══════════════════════════════════════════════════════════════ rezerwacje ══ */

/** Początki stolików jednego dnia kalendarza. Dwa dni wstecz, bo lokal całodobowy trzyma rytm, w którym zaczął. */
create function private.slot_starts(v text, d date) returns table (slot text, at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.booking_settings;
  tz text;
begin
  select * into s from public.booking_settings b where b.venue_id = v;
  select x.timezone into tz from public.venues x where x.id = v;
  -- jesienią 02:30 wypada dwa razy: nazwać da się tylko pierwszą
  return query select distinct on (private.hhmm(g.t, tz)) private.hhmm(g.t, tz), g.t
    from private.open_spans(v, d - 2, 4, s.hours) o
   cross join lateral generate_series(o.starts_at, o.ends_at - private.cfg_int('booking', 'lastSlotBeforeCloseMin') * interval '1 minute', s.slot_min * interval '1 minute') g (t)
   where (g.t at time zone tz)::date = d order by private.hhmm(g.t, tz), g.t;
end $$;

create function public.api_bookings_slots(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  v text := private.a_key(p, 'venueId');
  day date := private.a_date(p, 'date');
  s public.booking_settings;
  tz text;
  guests integer;
  is_open boolean;
  slots jsonb := '[]';
begin
  if v is not null and not private.is_public(v) then
    perform private.not_found();
  end if;
  select * into s from public.booking_settings b where b.venue_id = v;
  select x.timezone into tz from public.venues x where x.id = v;
  guests := private.a_int(p, 'party', 1, coalesce(s.max_party, private.cfg_int('booking', 'settings', 'maxParty')));
  perform private.ok();
  is_open := exists (select 1 from private.open_spans(v, day - 1, 3, s.hours) o
    where (o.starts_at at time zone tz)::date <= day and ((o.ends_at - interval '1 millisecond') at time zone tz)::date >= day);
  if private.takes_bookings(v) and day <= (now() at time zone tz)::date + private.cfg_int('booking', 'daysAhead') then
    select coalesce(jsonb_agg(jsonb_build_object('time', q.slot, 'startsAt', private.iso(q.at),
        'state', case when q.remaining < 0 then 'full' when q.remaining <= private.cfg_int('booking', 'fewSeats') then 'few' else 'free' end) order by q.at), '[]') into slots
      from (select g.slot, g.at, s.seats - private.seats_taken(v, g.at, g.at + s.stay_min * interval '1 minute') - guests as remaining
              from private.slot_starts(v, day) g where g.at >= now() + s.lead_min * interval '1 minute') q;
  end if;
  return jsonb_build_object('slots', slots, 'open', is_open);
end $$;
select private.expose('bookings.slots', 'public');

create function public.api_bookings_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  out jsonb := private.once(me, 'bookings.create', p);
  v text := private.a_key(p, 'venueId');
  per_guest constant integer := private.cfg_int('booking', 'perGuest');
  s public.booking_settings;
  tz text;
  today date;
  day date;
  hour text;
  guests integer;
  who text;
  number text;
  words text;
  a timestamptz;
  b timestamptz;
  wall timestamptz;
  mine uuid;
  free integer;
  booking uuid;
begin
  if out is not null then return out; end if;
  perform private.ok();
  -- osoba → lokal: miejsca liczy naraz tylko jedno żądanie na lokal
  perform private.lock_person(me);
  perform private.lock_venue(v);
  if not private.is_public(v) then perform private.not_found(); end if;
  if not private.takes_bookings(v) then perform private.not_allowed('off'); end if;
  select * into s from public.booking_settings x where x.venue_id = v;
  select x.timezone, (now() at time zone x.timezone)::date into tz, today from public.venues x where x.id = v;

  day := private.a_date(p, 'date');
  if day > today + private.cfg_int('booking', 'daysAhead') then
    perform private.bad('date', 'too_far_ahead');
  elsif day < today then
    perform private.bad('date', 'in_past');
  end if;
  hour := private.a_time(p, 'time');
  guests := private.a_int(p, 'party', 1, s.max_party);
  who := private.a_line(p, 'name', private.cfg_int('text', 'bookingName'), true);
  number := private.a_phone(p, 'phone');
  words := private.a_text(p, 'note', private.cfg_int('text', 'bookingNote'));
  perform private.ok();

  select g.at into a from private.slot_starts(v, day) g where g.slot = hour;
  if a is null then
    -- zamknięte o tej porze czy po prostu godzina spoza listy?
    wall := private.wall(day, hour, tz);
    if private.hhmm(wall, tz) <> hour or exists (select 1 from private.open_spans(v, day - 1, 3, s.hours) o where o.starts_at <= wall and wall < o.ends_at) then
      perform private.invalid('time', 'unknown');
    end if;
    perform private.fail('closed', jsonb_build_object('opensAt', (select private.iso(min(o.starts_at)) from private.open_spans(v, day - 1, 9, s.hours) o
      where o.starts_at > wall and o.starts_at <= wall + interval '7 days')));
  elsif a < now() + s.lead_min * interval '1 minute' then
    perform private.invalid('time', 'in_past');
  end if;
  b := a + s.stay_min * interval '1 minute';

  select x.id into mine from public.bookings x where x.user_id = me and x.venue_id = v and private.booking_status(x) in ('pending', 'confirmed')
     and x.ends_at > now() and x.starts_at < b and x.ends_at > a order by x.starts_at limit 1;
  if mine is not null then perform private.conflict('already_open', mine::text); end if;
  if (select count(*) from public.bookings x where x.user_id = me and private.booking_status(x) in ('pending', 'confirmed') and x.starts_at > now()) >= per_guest then
    perform private.over_limit('bookings', per_guest);
  end if;
  free := s.seats - private.seats_taken(v, a, b);
  if free < guests then perform private.fail('full', jsonb_build_object('left', greatest(0, free))); end if;
  -- Rezerwuj i odwołaj w kółko: każdy taki obrót dzwoniłby całemu zespołowi.
  perform private.rate_take('booking_new', me::text, 20, interval '1 day', 'bookings');

  insert into public.bookings as x (venue_id, user_id, status, date, time, starts_at, ends_at, party, name, phone, note, answer_by)
  values (v, me, case when guests <= s.auto_confirm_up_to then 'confirmed' else 'pending' end, day, hour, a, b, guests, who, number, words,
    case when guests > s.auto_confirm_up_to then least(a, now() + private.cfg_int('booking', 'answerHours') * interval '1 hour') end)
  returning x.id into booking;
  perform private.notify_team(v, 'biz_booking_new', private.booking_vars(booking), private.booking_link(booking));
  return private.once_done(me, 'bookings.create', p, private.booking_view(booking));
end $$;
select private.expose('bookings.create', 'user');

create function public.api_bookings_mine(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  upcoming boolean := private.a_enum(p, 'when', array['upcoming', 'past']) = 'upcoming';
  n integer := private.a_limit(p);
  c record;
  out jsonb;
begin
  select * into c from private.a_cur(p);
  perform private.ok();
  select jsonb_build_object('items', coalesce(jsonb_agg(private.booking_view(q.id) order by q.i) filter (where q.i <= n), '[]'),
      'cursor', case when count(*) > n then max(private.cur(q.starts_at, q.id::text)) filter (where q.i = n) end) into out
    from (select k.id, k.starts_at, row_number() over (order by case when upcoming then k.starts_at end, case when upcoming then k.id end, k.starts_at desc, k.id desc) as i
            from public.bookings k
           where k.user_id = me and (private.booking_status(k) in ('pending', 'confirmed', 'arrived') and k.ends_at > now()) = upcoming
             and (c.at is null or case when upcoming then (k.starts_at, k.id) > (c.at, private.to_id(c.id)) else (k.starts_at, k.id) < (c.at, private.to_id(c.id)) end)
           order by i limit n + 1) q;
  return out;
end $$;
select private.expose('bookings.mine', 'user');

create function public.api_bookings_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  booking uuid := private.a_id(p, 'bookingId');
begin
  perform private.ok();
  if not exists (select 1 from public.bookings x where x.id = booking and x.user_id = me) then perform private.not_found(); end if;
  return private.booking_view(booking);
end $$;
select private.expose('bookings.get', 'user');

create function public.api_bookings_cancel(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  booking uuid := private.a_id(p, 'bookingId');
  x public.bookings;
begin
  perform private.ok();
  perform private.throttle(me);
  select * into x from public.bookings k where k.id = booking and k.user_id = me for update;
  if x.id is null then perform private.not_found(); end if;
  if x.status <> 'cancelled' then
    if private.booking_status(x) not in ('pending', 'confirmed') or x.starts_at <= now() then perform private.not_allowed('state'); end if;
    update public.bookings k set status = 'cancelled', cancelled_by = 'guest', changed_at = now() where k.id = x.id;
    perform private.notify_team(x.venue_id, 'biz_booking_cancelled', private.booking_vars(x.id), private.booking_link(x.id));
  end if;
  return private.booking_view(x.id);
end $$;
select private.expose('bookings.cancel', 'user');

/* ═══════════════════════════════════════════════════════════════════ opinie ══ */

create function public.api_reviews_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  v text := private.a_key(p, 'venueId');
  n integer := private.a_limit(p);
  c record;
  out jsonb;
begin
  select * into c from private.a_cur(p);
  perform private.ok();
  if not private.may_see(v, me) then perform private.not_found(); end if;
  select jsonb_build_object('items', coalesce(jsonb_agg(private.review_view(q.id, me) order by q.i) filter (where q.i <= n), '[]'),
      'cursor', case when count(*) > n then max(private.cur(q.at, q.id::text)) filter (where q.i = n) end) into out
    from (select r.id, r.at, row_number() over (order by r.at desc, r.id desc) as i from public.reviews r
           where r.venue_id = v and r.removed_at is null and private.flag('reviews') and (c.at is null or (r.at, r.id) < (c.at, private.to_id(c.id)))
           order by r.at desc, r.id desc limit n + 1) q;
  return out;
end $$;
select private.expose('reviews.list', 'public');

create function public.api_reviews_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  v text := private.a_key(p, 'venueId');
  given integer;
  words text;
  visited date;
  old public.reviews;
  review uuid;
begin
  perform private.ok();
  perform private.throttle(me);
  perform private.need_flag('reviews');
  if not private.may_see(v, me) then perform private.not_found(); end if;
  if private.works_at(v, me) then perform private.not_allowed('own_venue'); end if;
  select (max(t.at) at time zone x.timezone)::date into visited from public.taps t join public.venues x on x.id = t.venue_id
   where t.user_id = me and t.venue_id = v and not t.test group by x.timezone;
  if visited is null then perform private.not_allowed('needs_tap'); end if;
  given := private.a_int(p, 'stars', 1, 5);
  words := private.a_text(p, 'text', private.cfg_int('text', 'review'), true, private.cfg_int('text', 'reviewMin'));
  perform private.ok();

  perform private.lock_person(me);
  -- usunięta przez admina nie wraca z nową treścią: nowe słowa to nowa opinia
  delete from public.reviews r where r.venue_id = v and r.user_id = me and r.removed_at is not null;
  select * into old from public.reviews r where r.venue_id = v and r.user_id = me for update;
  if old.id is null then
    insert into public.reviews as r (venue_id, user_id, stars, text, visited_on) values (v, me, given, words, visited) returning r.id into review;
    -- Skasuj i napisz od nowa: zespół słyszy o tym raz dziennie.
    if private.rate_hit('ring_review:' || v, me::text, interval '1 day') = 1 then
      perform private.notify_team(v, 'biz_review_new', jsonb_build_object('stars', given, 'text', words), jsonb_build_object('to', 'biz_reviews', 'venueId', v));
    end if;
  else
    review := old.id;
    if old.stars <> given or old.text <> words then
      update public.reviews r set stars = given, text = words, visited_on = visited, at = now() where r.id = old.id;
    end if;
  end if;
  return private.review_view(review, me);
end $$;
select private.expose('reviews.save', 'user');

create function public.api_reviews_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  review uuid := private.a_id(p, 'reviewId');
begin
  perform private.ok();
  perform private.throttle(me);
  delete from public.reviews r where r.id = review and r.user_id = me and r.removed_at is null;
  return '{"ok":true}';
end $$;
select private.expose('reviews.remove', 'user');
