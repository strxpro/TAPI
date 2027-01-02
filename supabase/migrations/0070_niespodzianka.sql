-- Niespodzianka dnia: każdy dostaje coś co dzień, za darmo i bez zakupu. Ustala ją baza, raz na osobę i dzień, przy pierwszym
-- dotknięciu zdrapki; zdrapywanie tylko ją pokazuje. Pokaz robi to samo w src/view/api/demo/rules/daily.ts, liczby są w `app_config.daily`.
--
-- Kolejność: siódmy dzień z rzędu → punkty; potem jeden rzut na cały dzień: kupon lokalu, który sam dorzucił ofertę,
-- albo wizyta liczona podwójnie, albo kilka punktów. Blokady jak wszędzie: osoba → oferta → kupon. Oferta blokowana jest tylko jedna:
-- gdy w tej chwili ktoś wziął ostatnią sztukę, zostają punkty.

create or replace function pg_temp.patch(f regprocedure, was text, becomes text) returns void
language plpgsql as $$
declare body text := pg_get_functiondef(f);
begin
  if length(body) - length(replace(body, was, '')) <> length(was) then
    raise exception 'W % nie ma dokładnie jednego: %', f, was;
  end if;
  execute replace(body, was, becomes);
end $$;

/* ──────────────────────────────────────────────────────────────── tabele ── */

alter table public.points_ledger drop constraint points_ledger_reason_check;
alter table public.points_ledger add constraint points_ledger_reason_check
  check (reason in ('visit', 'first_visit', 'streak', 'claim', 'refund', 'adjust', 'daily'));
-- Ile sztuk dziennie lokal dorzuca do zdrapki, null = żadnej.
alter table public.offers add column daily smallint check (daily > 0);
create index offers_daily on public.offers (venue_id) where daily is not null and removed_at is null;
-- Dzień, w którym kupon wyszedł ze zdrapki, null = wzięty za punkty albo za wizytę.
alter table public.claims add column daily date;
create index claims_daily on public.claims (offer_id, daily) where daily is not null;

/** Jeden wiersz na osobę i dzień: dwa telefony jednej osoby spotykają się w nim. */
create table public.daily_prizes (
  user_id  uuid not null references public.profiles on delete cascade,
  date     date not null,
  at       timestamptz not null default now(),
  -- który to dzień z rzędu, liczony także po siódmym
  run      integer not null check (run > 0),
  kind     text not null check (kind in ('points', 'double', 'offer')),
  points   integer not null default 0 check (points >= 0),
  claim_id uuid references public.claims on delete cascade,
  -- „double”: kiedy przyszła ta wizyta
  used_at  timestamptz,
  primary key (user_id, date),
  check ((kind = 'offer') = (claim_id is not null))
);
create index daily_prizes_claim on public.daily_prizes (claim_id) where claim_id is not null;
alter table public.daily_prizes enable row level security;
revoke all on table public.daily_prizes from public, anon, authenticated;

/* ──────────────────────────────────────────────────────────────── zasady ── */

/** FNV-1a: ta sama liczba tutaj i w pokazie, żeby oba dało się zapytać o to samo. */
create function private.roll(t text, sides integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare h bigint := 2166136261;
begin
  for i in 1 .. length(t) loop
    h := ((h # ascii(substr(t, i, 1))) * 16777619) & 4294967295;
  end loop;
  return (h % sides)::integer;
end $$;

/** Dzień niespodzianki: jeden zegar dla wszystkich, także dla tego, kto przekracza granicę. */
create function private.daily_date() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone private.cfg_text('city', 'timezone'))::date;
$$;
create function private.daily_small(k text) returns integer
language sql stable security definer set search_path = '' as $$
  select (c ->> private.roll(k || '|points', jsonb_array_length(c)))::integer from private.cfg('daily', 'points') c;
$$;

/** Co już wyszło ze zdrapki. Oddany kupon też się liczy: tego dnia był wydany. */
create function private.daily_out(o uuid, day date, out today integer, out given integer, out used integer)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where c.daily = day)::integer, count(*)::integer, count(*) filter (where c.status = 'used')::integer
    from public.claims c where c.offer_id = o and c.daily is not null;
$$;
/** Kupon ze zdrapki żyje tydzień, nigdy dłużej niż jego oferta. */
create function private.daily_until(x public.offers) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select least(now() + private.cfg_int('coupon', 'weekDays') * interval '24 hours', x.valid_to);
$$;

/** Oferty dorzucone do zdrapki, z których ta osoba może dziś coś dostać. Od najstarszej. */
create function private.daily_offers(me uuid, here text, day date) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from public.claims c where c.user_id = me and c.created_at > now() - interval '24 hours') >= private.cfg_int('coupon', 'perDay') then
    return '{}';
  end if;
  return array(
    with card as materialized (
      select f from public.offers f join public.venues v on v.id = f.venue_id
       where f.daily is not null and f.removed_at is null and f.published_at is not null and (here is null or v.town = here)
    )
    select (f).id from card
     where private.is_public((f).venue_id) and private.audience_of(f) ->> 'type' in ('points', 'every_tap')
       and private.offer_status((f).id) = 'live' and (select n.today from private.daily_out((f).id, day) n) < (f).daily
       and not exists (select 1 from public.claims c where c.user_id = me and c.offer_id = (f).id and c.status = 'active' and c.expires_at > now())
       and ((f).per_guest is null or (select count(*) from public.claims c where c.user_id = me and c.offer_id = (f).id and c.status = 'used') < (f).per_guest)
       and private.usable_between((f).venue_id, (f).time_window, now(), private.daily_until(f))
     order by (f).created_at, (f).id);
end $$;

/** Kupon z tej oferty za darmo, o ile sztuka nadal jest. null = ktoś był szybszy. Osoba jest już zablokowana. */
create function private.daily_claim(o uuid, me uuid, day date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  x public.offers;
  claim uuid;
begin
  select * into x from public.offers f where f.id = o for no key update;
  if x.removed_at is not null or x.daily is null or private.offer_status(o) <> 'live' or (select n.today from private.daily_out(o, day) n) >= x.daily then
    return null;
  end if;
  loop
    insert into public.claims as c (user_id, offer_id, venue_id, title, terms, reward, cost, keep, time_window, daily, token, code, expires_at)
    select me, x.id, x.venue_id, x.title, x.terms, x.reward, 0, 'week', x.time_window, day, private.token(), k.code, private.daily_until(x)
      from (select private.code(private.cfg_int('coupon', 'codeLength')) as code) k
     where not exists (select 1 from public.claims d where d.code = k.code and d.created_at > now() - (private.cfg_int('coupon', 'weekDays') + 1) * interval '24 hours')
    on conflict (code) where status = 'active' do nothing
    returning c.id into claim;
    exit when claim is not null;
  end loop;
  return claim;
end $$;

/** Odkrywa dzisiejszą. Odkryta wcześniej, także na drugim telefonie, zostaje jaka była. */
create function private.daily_reveal(me uuid, here text, as_guest boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  day constant date := private.daily_date();
  k constant text := day || '|' || me;
  n integer;
  share integer;
  offers uuid[];
  prize text := 'points';
  gives integer := 0;
  claim uuid;
begin
  perform private.lock_person(me);
  if exists (select 1 from public.daily_prizes d where d.user_id = me and d.date = day) then
    return;
  end if;
  n := coalesce((select d.run from public.daily_prizes d where d.user_id = me and d.date = day - 1), 0) + 1;
  if as_guest then
    -- co pokazaliśmy przed założeniem konta, to konto dostaje
    gives := private.daily_small(day || '|guest');
  elsif n % private.cfg_int('daily', 'days') = 0 then
    gives := private.cfg_int('daily', 'seventh');
  else
    share := private.roll(k || '|what', 100);
    if share < private.cfg_int('daily', 'offerShare') then
      perform private.expire_claims(me);
      offers := private.daily_offers(me, here, day);
      if cardinality(offers) > 0 then
        claim := private.daily_claim(offers[1 + private.roll(k || '|offer', cardinality(offers))], me, day);
      end if;
      if claim is not null then prize := 'offer'; end if;
    elsif share < private.cfg_int('daily', 'offerShare') + private.cfg_int('daily', 'doubleShare')
      -- kto już dziś gdzieś był, dostałby obietnicę, z której trudno skorzystać
      and not exists (select 1 from public.taps t where t.user_id = me and not t.test and (t.at at time zone private.cfg_text('city', 'timezone'))::date = day) then
      prize := 'double';
      gives := private.cfg_int('points', 'visit');
    end if;
    if prize = 'points' then gives := private.daily_small(k); end if;
  end if;
  insert into public.daily_prizes (user_id, date, run, kind, points, claim_id) values (me, day, n, prize, gives, claim);
  if prize = 'points' then
    perform private.add_points(me, gives, 'daily', null, null);
  end if;
end $$;

create function private.daily_view(me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  day constant date := private.daily_date();
  days constant integer := private.cfg_int('daily', 'days');
  x public.daily_prizes;
  done integer := 0;
begin
  if me is not null then
    select * into x from public.daily_prizes d where d.user_id = me and d.date = day;
    done := case when x.user_id is not null then (x.run - 1) % days + 1
      else coalesce((select d.run from public.daily_prizes d where d.user_id = me and d.date = day - 1), 0) % days end;
  end if;
  return jsonb_build_object('date', to_char(day, 'YYYY-MM-DD'), 'waits', me is null, 'done', done,
    'nextAt', private.iso(private.wall(day + 1, '00:00', private.cfg_text('city', 'timezone'))),
    'prize', case x.kind
      when 'points' then jsonb_build_object('kind', 'points', 'points', x.points)
      when 'double' then jsonb_build_object('kind', 'double', 'points', x.points, 'usedAt', private.iso(x.used_at))
      when 'offer' then jsonb_build_object('kind', 'offer', 'claim', private.claim_view(x.claim_id)) end);
end $$;

/* ──────────────────────────────────────────────────────────────── metody ── */

create function public.api_daily_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.a_town(p);
  perform private.ok();
  return private.daily_view(private.viewer());
end $$;
select private.expose('daily.get', 'public');

create function public.api_daily_open(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.viewer();
  here text := private.a_town(p);
  as_guest boolean := coalesce(private.a_bool(p, 'guest'), false);
  out jsonb;
begin
  -- kto ma konto, przechodzi przez te same drzwi co przy kuponach i stuknięciach
  if me is not null then me := private.me(); end if;
  perform private.ok();
  if me is not null then
    perform private.daily_reveal(me, coalesce(here, (select z.town from public.profiles z where z.id = me)), as_guest);
    return private.daily_view(me);
  end if;
  out := private.daily_view(null);
  return out || jsonb_build_object('done', 1, 'prize', jsonb_build_object('kind', 'points', 'points', private.daily_small((out ->> 'date') || '|guest')));
end $$;
select private.expose('daily.open', 'public');

/* ───────────────────────────────────────── „wizyta liczy się podwójnie” ── */

/** Ile dołoży najbliższa dzisiejsza wizyta, null = nic. */
create function private.daily_double(who uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select d.points from public.daily_prizes d where d.user_id = who and d.date = private.daily_date() and d.kind = 'double' and d.used_at is null;
$$;
select pg_temp.patch('private.tap_parts(text, uuid)', '    end if;
  end if;
  return parts;', '    end if;
    if private.daily_double(who) is not null then
      parts := parts || jsonb_build_object(''reason'', ''daily'', ''points'', private.daily_double(who));
    end if;
  end if;
  return parts;');
select pg_temp.patch('private.add_points(uuid, integer, text, text, text)', 'add_points.reason in (''visit'', ''first_visit'', ''streak'')', 'add_points.reason in (''visit'', ''first_visit'', ''streak'', ''daily'')');
-- Niespodzianka podnosi stan punktów, nie poziom.
select pg_temp.patch('public.api_tap_check_in(jsonb)', '(private.level_for(had + gets) ->> ''level'')', '(private.level_for(had + gets - coalesce((select (x ->> ''points'')::integer from jsonb_array_elements(parts) x where x ->> ''reason'' = ''daily''), 0)) ->> ''level'')');
select pg_temp.patch('public.api_tap_check_in(jsonb)', '  for part in select x from jsonb_array_elements(parts) x loop
', '  if parts @> ''[{"reason":"daily"}]'' then
    update public.daily_prizes d set used_at = now() where d.user_id = me and d.date = private.daily_date() and d.kind = ''double'';
  end if;
  for part in select x from jsonb_array_elements(parts) x loop
');

/* ─────────────────────────────────────── „Dorzuć do zdrapki” w panelu ── */

select pg_temp.patch('private.lok_offer(uuid)', '''claimed'', n.claimed,', '''claimed'', n.claimed, ''daily'', x.daily,
    ''dailyOut'', (select to_jsonb(d) from private.daily_out(o, private.daily_date()) d),');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', '  n.keep := coalesce(private.a_enum(t, ''keep'', array[''short'', ''today'', ''week''], false), ''short'');
', '  n.keep := coalesce(private.a_enum(t, ''keep'', array[''short'', ''today'', ''week''], false), ''short'');
  n.daily := private.a_int(t, ''daily'', private.cfg_int(''daily'', ''perDay'', ''0''), private.cfg_int(''daily'', ''perDay'', ''1''), false);
  -- nagroda za trzecią wizytę albo dla całego stołu nie jest dla każdego
  if t ->> ''daily'' is not null and coalesce(n.audience ->> ''type'', '''') not in (''points'', ''every_tap'') then perform private.bad(''daily'', ''unknown''); end if;
');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', 'audience, keep, published_at)', 'audience, keep, daily, published_at)');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', 'n.audience, n.keep, n.published_at)', 'n.audience, n.keep, n.daily, n.published_at)');
select pg_temp.patch('public.api_biz_offers_save(jsonb)', 'keep = n.keep,', 'keep = n.keep, daily = n.daily,');

/* ───────────────────────────────────────────────── moje dane i uprawnienia ── */

select pg_temp.patch('public.api_account_export(jsonb)', '    ''coupons'', (select', '    ''surprises'', (select coalesce(jsonb_agg(jsonb_build_object(''date'', to_char(d.date, ''YYYY-MM-DD''), ''kind'', d.kind, ''points'', d.points) order by d.date), ''[]'')
      from public.daily_prizes d where d.user_id = me),
    ''coupons'', (select');

do $$
declare f regprocedure;
begin
  foreach f in array array['private.roll(text, integer)', 'private.daily_date()', 'private.daily_small(text)', 'private.daily_out(uuid, date)', 'private.daily_until(public.offers)',
    'private.daily_offers(uuid, text, date)', 'private.daily_claim(uuid, uuid, date)', 'private.daily_reveal(uuid, text, boolean)', 'private.daily_view(uuid)', 'private.daily_double(uuid)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
drop function pg_temp.patch(regprocedure, text, text);
