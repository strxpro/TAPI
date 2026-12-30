-- Wszystkie tabele kontraktu: gość, firma, admin.
--
-- Zasady: pieniądze w groszach, chwile w timestamptz (UTC), dni i godziny w strefie lokalu.
-- Teksty właściciela to jsonb {pl,en,it}. Zdjęcie to jsonb w kształcie `Photo` z kontraktu.
-- Osoba kasuje konto: jej rzeczy znikają (cascade), a to, co należy do wyników lokalu
-- (stuknięcia, rezerwacje, kupony), zostaje bez osoby (set null).

/* ────────────────────────────────────────────────────────── kształty jsonb ── */

create function private.is_l10n(v jsonb) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'object' and jsonb_typeof(v -> 'pl') = 'string'
    and jsonb_typeof(v -> 'en') = 'string' and jsonb_typeof(v -> 'it') = 'string', false);
$$;

create function private.is_photo(v jsonb) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'object' and v ->> 'ref' ~ '^(public|private|asset)/' and jsonb_typeof(v -> 'id') = 'string'
    and jsonb_typeof(v -> 'width') = 'number' and jsonb_typeof(v -> 'height') = 'number'
    and v ->> 'color' ~ '^#[0-9a-f]{6}$' and jsonb_typeof(v #> '{focal,x}') = 'number' and jsonb_typeof(v #> '{focal,y}') = 'number', false);
$$;

/** Tydzień: klucze 1–7, w każdym najwyżej 3 zakresy {open, close} w HH:mm. */
create function private.is_week(v jsonb) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'object', false) and not exists (
    select 1 from generate_series(1, 7) d
     where jsonb_typeof(v -> d::text) is distinct from 'array'
        or jsonb_array_length(v -> d::text) > 3
        or exists (
          select 1 from jsonb_array_elements(v -> d::text) r
           where coalesce(r ->> 'open' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', true)
              or coalesce(r ->> 'close' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', true)));
$$;

/* ─────────────────────────────────────────────── ustawienia i przełączniki ── */

/** Lustro `APP_CONFIG` z src/view/config/business.ts. Wypełnia je migracja wygenerowana z tego pliku. */
create table public.app_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

/** To, co zmienia sam panel: cel przychodu (`goal`) i kilka znaczników zegara. */
create table public.app_state (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.feature_flags (
  key        text primary key check (key in
    ('bookings', 'planner', 'stories', 'friends', 'rooms', 'room_photos', 'reviews', 'menu_scan', 'vip', 'biz_signup')),
  is_on      boolean not null,
  updated_at timestamptz
);
-- Czytanie karty ze zdjęcia to osobna usługa. Dopóki nie działa, jest wyłączone.
insert into public.feature_flags (key, is_on) values
  ('bookings', true), ('planner', true), ('stories', true), ('friends', true), ('rooms', true),
  ('room_photos', true), ('reviews', true), ('menu_scan', false), ('vip', true), ('biz_signup', true);

/* ──────────────────────────────────────────────────────────────── osoby ── */

alter table public.profiles
  add column interests          text[] not null default '{}',
  add column terms_version      text,
  add column terms_at           timestamptz,
  add column biz_terms_version  text,
  add column biz_terms_at       timestamptz,
  add column offers_consent     boolean not null default false,
  add column friends_see_visits boolean not null default false,
  add column in_friends_ranking boolean not null default true,
  add column notify_bookings    boolean not null default true,
  add column notify_points      boolean not null default true,
  add column notify_social      boolean not null default true,
  add column blocked_at         timestamptz,
  add column blocked_reason     text,
  add column blocked_text       text,
  add column deletion_at        timestamptz,
  add column deletion_due_at    timestamptz,
  add column last_seen_at       timestamptz,
  add column legacy             jsonb;
alter table public.profiles rename column lang to locale;
alter table public.profiles alter column locale set default 'pl';
create index profiles_deletion on public.profiles (deletion_due_at) where deletion_due_at is not null;

/** Kto jest adminem. Nie ma funkcji, która dopisałaby tu samego siebie. */
create table public.app_admins (
  user_id    uuid primary key references public.profiles on delete cascade,
  granted_by uuid references public.profiles on delete set null,
  granted_at timestamptz not null default now()
);

/** Dowód zgód: kiedy, na co, na którą wersję. Tylko dopisywanie. */
create table public.consents (
  id      bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind    text not null check (kind in ('terms', 'biz_terms', 'age16', 'offers')),
  granted boolean not null,
  version text,
  at      timestamptz not null default now()
);
create index consents_user on public.consents (user_id, at);

/** Telefon należy do jednego konta, dlatego kluczem jest sam token. */
create table public.push_tokens (
  token      text primary key check (length(token) between 10 and 300),
  user_id    uuid not null references public.profiles on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user on public.push_tokens (user_id);

/* ─────────────────────────────────────────────────── ochrona i dziennik ── */

/** Liczniki prób: jeden wiersz na (co, kto). Okno liczy się od pierwszej próby. */
create table public.rate_counters (
  bucket  text not null,
  subject text not null,
  since   timestamptz not null default now(),
  n       integer not null default 1,
  primary key (bucket, subject)
);

/** Klucze powtórzeń: (osoba, metoda, klucz) → pierwszy wynik. Bez konta osobą jest zero. */
create table public.once_keys (
  person uuid not null,
  method text not null,
  key    uuid not null,
  result jsonb,
  at     timestamptz not null default now(),
  primary key (person, method, key)
);
create index once_keys_at on public.once_keys (at);

create table public.audit_log (
  id           uuid primary key default gen_random_uuid(),
  at           timestamptz not null default clock_timestamp(),
  -- bez klucza obcego: wpis zostaje, gdy konto znika
  actor        uuid,
  actor_name   text not null,
  action       text not null,
  target_type  text not null check (target_type in
    ('venue', 'person', 'report', 'stand_order', 'billing', 'broadcast', 'event', 'spot', 'flag', 'other')),
  target_id    text,
  target_label text not null default '',
  note         text
);
create index audit_log_at on public.audit_log (at desc, id);
create index audit_log_target on public.audit_log (target_id, at desc);

/* ──────────────────────────────────────────────────────────────── lokale ── */

alter table public.venues
  add column slug              text,
  add column kind              text check (kind in
    ('cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other')),
  add column tagline           jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(tagline)),
  add column about             jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(about)),
  add column website           text,
  add column instagram         text,
  add column facebook          text,
  add column google_review     text,
  add column price_level       smallint check (price_level between 1 and 3),
  add column moods             text[] not null default '{}'
    check (moods <@ array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']),
  add column timezone          text not null default 'Europe/Warsaw',
  add column week              jsonb not null default '{"1":[],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}' check (private.is_week(week)),
  -- dzień pracy zamknięty przełącznikiem „Zamknięte dziś”
  add column closed_on         date,
  add column status            text not null default 'draft' check (status in ('draft', 'pending', 'verified', 'rejected', 'suspended')),
  add column hidden            boolean not null default false,
  add column public_since      timestamptz,
  -- dlaczego odrzucony albo zawieszony
  add column statement_reason  text,
  add column statement_text    text,
  add column statement_at      timestamptz,
  -- nowa nazwa, adres albo pinezka czeka na admina, goście widzą stare
  add column pending_name      text,
  add column pending_address   text,
  add column pending_lat       double precision,
  add column pending_lng       double precision,
  add column trial_used_at     timestamptz,
  -- słowa do szukania: bez ogonków i wielkich liter, odświeżane wyzwalaczem
  add column search            text not null default '',
  add column removed_at        timestamptz,
  add column demo              boolean not null default false,
  add column legacy            jsonb;

create table public.venue_members (
  id               uuid primary key default gen_random_uuid(),
  venue_id         text not null references public.venues on delete cascade,
  user_id          uuid not null references public.profiles on delete cascade,
  role             text not null check (role in ('owner', 'staff')),
  since            timestamptz not null default now(),
  notify_bookings  boolean not null default true,
  notify_reviews   boolean not null default true,
  notify_weekly    boolean not null default true,
  unique (venue_id, user_id)
);
create index venue_members_user on public.venue_members (user_id);

create table public.team_invites (
  id           uuid primary key default gen_random_uuid(),
  venue_id     text not null references public.venues on delete cascade,
  role         text not null check (role in ('owner', 'staff')),
  code         text not null unique,
  created_by   uuid references public.profiles on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_by      uuid references public.profiles on delete set null,
  used_at      timestamptz,
  cancelled_at timestamptz
);
create index team_invites_venue on public.team_invites (venue_id);

/** Wnioski: sprawdzenie nowego lokalu, odwołanie od zawieszenia, „to mój lokal”. */
create table public.venue_applications (
  id            uuid primary key default gen_random_uuid(),
  venue_id      text not null references public.venues on delete cascade,
  user_id       uuid references public.profiles on delete cascade,
  kind          text not null check (kind in ('submit', 'appeal', 'claim')),
  phone         text not null,
  message       text not null default '',
  document      text,
  terms_version text not null,
  status        text not null default 'open' check (status in ('open', 'accepted', 'rejected', 'closed')),
  reason        text,
  text          text,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);
create unique index venue_applications_open on public.venue_applications (venue_id, user_id, kind) where status = 'open';
create index venue_applications_user on public.venue_applications (user_id);

create table public.venue_exceptions (
  venue_id text not null references public.venues on delete cascade,
  date     date not null,
  ranges   jsonb not null default '[]' check (jsonb_typeof(ranges) = 'array' and jsonb_array_length(ranges) <= 3),
  note     jsonb check (note is null or private.is_l10n(note)),
  primary key (venue_id, date)
);

create table public.venue_photos (
  id         uuid primary key default gen_random_uuid(),
  venue_id   text not null references public.venues on delete cascade,
  photo      jsonb not null check (private.is_photo(photo)),
  pos        integer not null,
  created_at timestamptz not null default now()
);
create index venue_photos_venue on public.venue_photos (venue_id, pos);

create table public.menu_sections (
  id       uuid primary key default gen_random_uuid(),
  venue_id text not null references public.venues on delete cascade,
  name     jsonb not null check (private.is_l10n(name)),
  pos      integer not null
);
create index menu_sections_venue on public.menu_sections (venue_id, pos);

create table public.menu_items (
  id              uuid primary key default gen_random_uuid(),
  venue_id        text not null references public.venues on delete cascade,
  section_id      uuid not null references public.menu_sections on delete cascade,
  name            jsonb not null check (private.is_l10n(name)),
  note            jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(note)),
  price_grosze    integer check (price_grosze >= 0),
  regular_grosze  integer check (regular_grosze >= 0),
  lowest30_grosze integer check (lowest30_grosze >= 0),
  -- null = właściciel nic nie powiedział, ekran mówi „zapytaj obsługę”
  allergens       text[] check (allergens <@ array['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk', 'nuts',
    'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs']),
  diet            text[] not null default '{}' check (diet <@ array['vegetarian', 'vegan', 'gluten_free', 'spicy']),
  photo           jsonb check (photo is null or private.is_photo(photo)),
  available       boolean not null default true,
  alcohol         boolean not null default false,
  pos             integer not null,
  -- przecena bez ceny zwykłej i najniższej z 30 dni jest niezgodna z prawem (Omnibus)
  constraint menu_discount check (num_nonnulls(regular_grosze, lowest30_grosze) in (0, 2)
    and (regular_grosze is null or (price_grosze is not null and price_grosze < regular_grosze and lowest30_grosze <= regular_grosze))),
  -- alkohol może stać w karcie, ale nigdy z przeceną
  constraint menu_alcohol check (not (alcohol and regular_grosze is not null))
);
create index menu_items_section on public.menu_items (section_id, pos);
create index menu_items_venue on public.menu_items (venue_id);

create table public.booking_settings (
  venue_id           text primary key references public.venues on delete cascade,
  enabled            boolean not null default false,
  slot_min           smallint not null default 30 check (slot_min in (15, 30, 60)),
  seats              smallint not null default 20 check (seats between 1 and 500),
  stay_min           smallint not null default 90 check (stay_min between 30 and 360),
  max_party          smallint not null default 8 check (max_party between 1 and 30),
  lead_min           smallint not null default 60 check (lead_min between 0 and 2880),
  auto_confirm_up_to smallint not null default 4 check (auto_confirm_up_to between 0 and 30),
  hours              jsonb check (hours is null or private.is_week(hours))
);

/* ─────────────────────────────────────────────────── plan i stojaki ── */

/** Okresy planu. Teraz działa ten, w którego środku jesteśmy; poza nimi lokal jest na BASE. */
create table public.plan_periods (
  id           uuid primary key default gen_random_uuid(),
  venue_id     text not null references public.venues on delete cascade,
  plan         text not null check (plan in ('pro', 'vip')),
  by           text not null check (by in ('trial', 'paid')),
  starts_at    timestamptz not null default now(),
  ends_at      timestamptz not null,
  -- ile płaci za miesiąc, 0 = prezent albo próba
  month_grosze integer not null default 0 check (month_grosze >= 0),
  -- jedno z 30 miejsc założycieli
  founder      boolean not null default false,
  note         text,
  reminded_at  timestamptz,
  closed_at    timestamptz,
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index plan_periods_venue on public.plan_periods (venue_id, ends_at desc);

create table public.billing_requests (
  id           uuid primary key default gen_random_uuid(),
  venue_id     text not null references public.venues on delete cascade,
  user_id      uuid references public.profiles on delete set null,
  plan         text not null check (plan in ('pro', 'vip')),
  period       text not null check (period in ('month', 'year')),
  price_grosze integer not null check (price_grosze >= 0),
  founder      boolean not null default false,
  invoice      jsonb not null,
  status       text not null default 'open' check (status in ('open', 'accepted', 'rejected', 'cancelled')),
  reason       text,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);
create unique index billing_requests_open on public.billing_requests (venue_id) where status = 'open';

create table public.stand_orders (
  id              uuid primary key default gen_random_uuid(),
  venue_id        text not null references public.venues on delete cascade,
  user_id         uuid references public.profiles on delete set null,
  status          text not null default 'requested' check (status in ('requested', 'accepted', 'shipped', 'delivered', 'cancelled')),
  quantity        smallint not null check (quantity in (1, 3)),
  color           text not null check (color in ('black', 'white')),
  caption         text not null default '' check (length(caption) <= 24),
  delivery        text not null check (delivery in ('courier', 'handover')),
  address         jsonb not null,
  items_grosze    integer not null check (items_grosze >= 0),
  shipping_grosze integer not null check (shipping_grosze >= 0),
  paid            boolean not null default false,
  tracking        text,
  reason          text,
  -- kto odwołał: o rezygnacji samego lokalu nie piszemy do niego
  cancelled_by    text check (cancelled_by in ('venue', 'admin')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index stand_orders_open on public.stand_orders (venue_id) where status in ('requested', 'accepted');
create index stand_orders_venue on public.stand_orders (venue_id, created_at desc);

create table public.stands (
  id          uuid primary key default gen_random_uuid(),
  venue_id    text not null references public.venues on delete cascade,
  type        text not null check (type in ('qr', 'stand')),
  code        text not null unique check (code ~ '^[2-9A-HJKMNP-Z]{8}$'),
  active      boolean not null default true,
  order_id    uuid references public.stand_orders on delete set null,
  last_tap_at timestamptz,
  created_at  timestamptz not null default now()
);
create index stands_venue on public.stands (venue_id);

/* ──────────────────────────────────────── stuknięcia, punkty, kupony ── */

create table public.taps (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid references public.profiles on delete set null,
  venue_id  text not null references public.venues on delete cascade,
  stand_id  uuid references public.stands on delete set null,
  at        timestamptz not null default now(),
  -- ktoś z zespołu próbował swojego stojaka: bez punktów i poza wynikami
  test      boolean not null default false,
  first     boolean not null default false,
  parts     jsonb not null default '[]',
  earned    integer not null default 0 check (earned >= 0),
  visit_no  integer not null,
  cell      text not null,
  cell_new  boolean not null default false,
  level_up  boolean not null default false
);
create index taps_user on public.taps (user_id, at desc);
create index taps_user_venue on public.taps (user_id, venue_id, at desc);
create index taps_venue on public.taps (venue_id, at desc);

create table public.offers (
  id           uuid primary key default gen_random_uuid(),
  venue_id     text not null references public.venues on delete cascade,
  title        jsonb not null check (private.is_l10n(title)),
  terms        jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(terms)),
  reward       jsonb not null check (reward ->> 'type' in ('gift', 'price', 'percent')),
  photo        jsonb check (photo is null or private.is_photo(photo)),
  cost         integer not null check (cost >= 0),
  stock        integer check (stock > 0),
  per_guest    integer check (per_guest > 0),
  valid_from   timestamptz,
  valid_to     timestamptz,
  time_window  jsonb,
  published_at timestamptz,
  paused_at    timestamptz,
  removed_at   timestamptz,
  created_at   timestamptz not null default now(),
  demo         boolean not null default false,
  check (valid_to is null or valid_from is null or valid_to > valid_from)
);
create index offers_venue on public.offers (venue_id, created_at desc);

/** Kupon trzyma to, co obiecano w chwili odebrania, nawet gdy oferta się zmieni. */
create table public.claims (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles on delete set null,
  offer_id   uuid not null references public.offers on delete cascade,
  venue_id   text not null references public.venues on delete cascade,
  title      jsonb not null,
  terms      jsonb not null,
  reward     jsonb not null,
  cost       integer not null check (cost >= 0),
  token      text not null unique check (length(token) >= 32),
  code       text not null check (code ~ '^[2-9A-HJKMNP-Z]{6}$'),
  status     text not null default 'active' check (status in ('active', 'used', 'expired', 'cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- dodatkowa minuta po TAK, raz na kupon
  extended   boolean not null default false,
  ended_at   timestamptz,
  used_at    timestamptz,
  used_by    uuid references public.profiles on delete set null,
  refunded   boolean not null default false
);
-- Jeden aktywny kupon na osobę pilnuje sama baza, nie tylko funkcja.
create unique index claims_one_active on public.claims (user_id) where status = 'active' and user_id is not null;
create unique index claims_active_code on public.claims (code) where status = 'active';
create index claims_user on public.claims (user_id, created_at desc);
create index claims_offer on public.claims (offer_id, status);
create index claims_venue on public.claims (venue_id, created_at desc);
create index claims_code on public.claims (code, created_at desc);
create index claims_due on public.claims (expires_at) where status = 'active';

/** Stan punktów to suma tej historii. Nie ma licznika, który mógłby się rozjechać. */
create table public.points_ledger (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references public.profiles on delete cascade,
  at       timestamptz not null default now(),
  points   integer not null check (points <> 0),
  reason   text not null check (reason in ('visit', 'first_visit', 'streak', 'claim', 'refund', 'adjust')),
  venue_id text references public.venues on delete set null,
  tap_id   uuid references public.taps on delete set null,
  claim_id uuid references public.claims on delete set null,
  note     text,
  seq      bigint generated always as identity
);
create index points_ledger_user on public.points_ledger (user_id, at desc, seq desc) include (points, reason);
-- Zwrot za kupon może być tylko jeden.
create unique index points_ledger_refund on public.points_ledger (claim_id) where reason = 'refund';

/* ──────────────────────────────────────────── wydarzenia, relacje, atrakcje ── */

alter table public.events
  add column title        jsonb check (title is null or private.is_l10n(title)),
  add column about        jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(about)),
  add column kind         text check (kind in ('music', 'party', 'food', 'art', 'market', 'film', 'workshop', 'other')),
  add column ends_at      timestamptz,
  add column price_grosze integer check (price_grosze >= 0),
  add column ticket_url   text,
  add column cover        jsonb check (cover is null or private.is_photo(cover)),
  -- tylko wydarzenia miejskie: {name, address, lat, lng}; wydarzenie lokalu jest tam, gdzie lokal
  add column spot         jsonb,
  add column cancelled_at timestamptz,
  add column removed_at   timestamptz,
  add column demo         boolean not null default false,
  add column legacy       jsonb;
create index events_venue on public.events (venue_id, starts_at);

alter table public.stories
  add column photo      jsonb check (photo is null or private.is_photo(photo)),
  add column text       jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(text)),
  add column action     jsonb,
  add column removed_at timestamptz,
  add column demo       boolean not null default false,
  add column legacy     jsonb;
create index story_views_user on public.story_views (user_id);

alter table public.spots
  add column name         jsonb check (name is null or private.is_l10n(name)),
  add column note         jsonb not null default '{"pl":"","en":"","it":""}' check (private.is_l10n(note)),
  add column lat          double precision,
  add column lng          double precision,
  add column address      text,
  add column price_grosze integer not null default 0 check (price_grosze >= 0),
  add column stay_min     integer check (stay_min between 10 and 600),
  add column moods        text[] not null default '{}'
    check (moods <@ array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']),
  add column interests    text[] not null default '{}',
  add column week         jsonb check (week is null or private.is_week(week)),
  add column cover        jsonb check (cover is null or private.is_photo(cover)),
  add column active       boolean not null default true,
  add column demo         boolean not null default false,
  add column legacy       jsonb;

/* ──────────────────────────────────────────────── rezerwacje i plan dnia ── */

create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  venue_id     text not null references public.venues on delete cascade,
  user_id      uuid references public.profiles on delete set null,
  source       text not null default 'app' check (source in ('app', 'manual')),
  status       text not null check (status in ('pending', 'confirmed', 'declined', 'cancelled', 'expired', 'arrived', 'no_show')),
  date         date not null,
  time         text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  party        smallint not null check (party between 1 and 500),
  name         text not null,
  phone        text,
  note         text,
  staff_note   text,
  reason       text,
  cancelled_by text check (cancelled_by in ('guest', 'venue')),
  -- do kiedy lokal może odpowiedzieć na prośbę
  answer_by    timestamptz,
  created_at   timestamptz not null default now(),
  changed_at   timestamptz not null default now(),
  reminded_at  timestamptz,
  check (ends_at > starts_at)
);
create index bookings_venue_time on public.bookings (venue_id, starts_at);
create index bookings_venue_date on public.bookings (venue_id, date);
create index bookings_user on public.bookings (user_id, starts_at);
create index bookings_pending on public.bookings (answer_by) where status = 'pending';
create index bookings_confirmed on public.bookings (starts_at) where status = 'confirmed' and reminded_at is null;

create table public.plans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  name       text not null,
  date       date not null,
  -- PlanRequest bez miejsca startu: link do planu nie zdradza, gdzie ktoś mieszka
  request    jsonb not null check (not (request ? 'start') or request -> 'start' = 'null'),
  stops      jsonb not null check (jsonb_typeof(stops) = 'array'),
  share_code text unique,
  created_at timestamptz not null default now()
);
create index plans_user on public.plans (user_id, created_at desc);

/* ──────────────────────────────────────────────────────────────── ekipa ── */

/** Znajomość to jeden wiersz na parę: mniejszy identyfikator w `a`. */
create table public.friends (
  a          uuid not null references public.profiles on delete cascade,
  b          uuid not null references public.profiles on delete cascade,
  since      timestamptz not null default now(),
  -- czyje zaproszenie: ta osoba dostaje wiadomość
  invited_by uuid references public.profiles on delete set null,
  primary key (a, b),
  check (a < b)
);
create index friends_b on public.friends (b);

create table public.friend_blocks (
  user_id    uuid not null references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade,
  at         timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index friend_blocks_blocked on public.friend_blocks (blocked_id);

create table public.friend_invites (
  code       text primary key,
  user_id    uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  uses       integer not null default 0,
  closed_at  timestamptz
);
create unique index friend_invites_current on public.friend_invites (user_id) where closed_at is null;

create table public.rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  starts_at   timestamptz not null,
  -- ustalone raz przy zakładaniu; żadna funkcja tego nie przesuwa
  reveal_at   timestamptz not null,
  revealed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index rooms_reveal on public.rooms (reveal_at);

create table public.room_messages (
  id         uuid primary key default gen_random_uuid(),
  no         bigint generated always as identity unique,
  room_id    uuid not null references public.rooms on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  at         timestamptz not null default now(),
  type       text not null check (type in ('text', 'venue', 'plan', 'info')),
  text       text,
  info       text check (info in ('created', 'joined', 'left', 'voted', 'photo')),
  venue_id   text references public.venues on delete set null,
  plan_id    uuid references public.plans on delete set null,
  key        uuid,
  removed_at timestamptz
);
create index room_messages_room on public.room_messages (room_id, no desc);
create index room_messages_user on public.room_messages (user_id, at desc);

create table public.room_members (
  room_id   uuid not null references public.rooms on delete cascade,
  user_id   uuid not null references public.profiles on delete cascade,
  owner     boolean not null default false,
  joined_at timestamptz not null default now(),
  read_no   bigint not null default 0,
  primary key (room_id, user_id)
);
create index room_members_user on public.room_members (user_id);

/** Miejsca zgłoszone do głosowania, w kolejności zgłoszeń. */
create table public.room_places (
  room_id  uuid not null references public.rooms on delete cascade,
  venue_id text not null references public.venues on delete cascade,
  at       timestamptz not null default now(),
  primary key (room_id, venue_id)
);
create table public.room_votes (
  room_id  uuid not null references public.rooms on delete cascade,
  user_id  uuid not null references public.profiles on delete cascade,
  venue_id text not null references public.venues on delete cascade,
  at       timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.room_photos (
  id      uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  at      timestamptz not null default now(),
  photo   jsonb not null check (private.is_photo(photo))
);
create index room_photos_room on public.room_photos (room_id, at);

/* ───────────────────────────────────────────── opinie, zgłoszenia, kolejka ── */

create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  venue_id       text not null references public.venues on delete cascade,
  user_id        uuid not null references public.profiles on delete cascade,
  stars          smallint not null check (stars between 1 and 5),
  text           text not null,
  visited_on     date not null,
  at             timestamptz not null default now(),
  reply_text     text,
  reply_at       timestamptz,
  removed_at     timestamptz,
  unique (venue_id, user_id)
);
create index reviews_venue on public.reviews (venue_id, at desc);

/** Jedna sprawa na jedną zgłoszoną rzecz, ile by osób jej nie zgłosiło. */
create table public.report_cases (
  id         uuid primary key default gen_random_uuid(),
  target     text not null check (target in ('venue', 'offer', 'event', 'story', 'review', 'room_message', 'room_photo', 'person')),
  target_id  text not null,
  status     text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);
create unique index report_cases_open on public.report_cases (target, target_id) where status = 'open';

create table public.reports (
  id      uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.report_cases on delete cascade,
  user_id uuid references public.profiles on delete set null,
  email   text,
  reason  text not null check (reason in
    ('wrong_info', 'closed_for_good', 'offensive', 'spam', 'fake', 'alcohol', 'privacy', 'illegal', 'other')),
  message text not null default '',
  at      timestamptz not null default now()
);
create index reports_case on public.reports (case_id, at);
create unique index reports_once on public.reports (case_id, user_id) where user_id is not null;

/**
 * Kolejka admina. `ref_id` wskazuje wiersz sprawy:
 *   venue, venue_claim → venue_applications · venue_change → venues · report → report_cases
 *   stand_order → stand_orders · billing → billing_requests · account_deletion → profiles
 */
create table public.queue_items (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('venue', 'venue_claim', 'venue_change', 'report', 'stand_order', 'billing', 'account_deletion')),
  ref_id     text not null,
  venue_id   text references public.venues on delete cascade,
  person_id  uuid references public.profiles on delete cascade,
  at         timestamptz not null default now(),
  due_at     timestamptz,
  -- closed = sprawa zniknęła sama (ktoś cofnął prośbę), bez decyzji
  status     text not null default 'open' check (status in ('open', 'approved', 'rejected', 'closed')),
  decided_at timestamptz,
  decided_by uuid references public.profiles on delete set null,
  reason     text,
  text       text,
  undo_until timestamptz,
  undone_at  timestamptz,
  -- to, co trzeba przywrócić przy „Cofnij”
  before     jsonb
);
create unique index queue_items_open on public.queue_items (kind, ref_id) where status = 'open';
create index queue_items_list on public.queue_items (due_at nulls last, at, id) where status = 'open';

/* ────────────────────────────────────────────────────────── powiadomienia ── */

create table public.broadcasts (
  id         uuid primary key default gen_random_uuid(),
  title      jsonb not null check (private.is_l10n(title)),
  body       jsonb not null check (private.is_l10n(body)),
  link       jsonb not null,
  audience   jsonb not null default '{}',
  status     text not null default 'scheduled' check (status in ('scheduled', 'sending', 'sent', 'cancelled')),
  send_at    timestamptz not null,
  people     integer not null default 0,
  pushes     integer not null default 0,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index broadcasts_due on public.broadcasts (send_at) where status = 'scheduled';

/** Skrzynka. Wiadomość o decyzji admina ma `visible_at` w przyszłości: czeka na „Cofnij”. */
create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles on delete cascade,
  kind         text not null,
  title        text not null,
  body         text not null,
  link         jsonb not null,
  at           timestamptz not null default now(),
  visible_at   timestamptz not null default now(),
  read_at      timestamptz,
  venue_id     text references public.venues on delete cascade,
  -- jeden wpis na pokój, przesuwany w górę
  room_id      uuid references public.rooms on delete cascade,
  broadcast_id uuid references public.broadcasts on delete cascade,
  decision_id  uuid references public.queue_items on delete cascade,
  -- po tej chwili dzwonienie nie ma sensu
  expires_at   timestamptz
);
create index notifications_user on public.notifications (user_id, visible_at desc, id);
create index notifications_unread on public.notifications (user_id, visible_at) where read_at is null;
create unique index notifications_room on public.notifications (user_id, room_id) where kind = 'room_message';
create index notifications_broadcast on public.notifications (broadcast_id) where broadcast_id is not null;
create index notifications_decision on public.notifications (decision_id) where decision_id is not null;

/** Skrzynka nadawcza: jeden wiersz = jedna wiadomość na jeden telefon. Zabiera je funkcja brzegowa `push`. */
create table public.push_outbox (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications on delete cascade,
  token           text not null references public.push_tokens on delete cascade,
  state           text not null default 'waiting' check (state in ('waiting', 'taken', 'sent', 'done', 'dead')),
  not_before      timestamptz not null default now(),
  taken_at        timestamptz,
  attempts        integer not null default 0,
  ticket          text,
  checked_at      timestamptz,
  error           text,
  created_at      timestamptz not null default now()
);
create index push_outbox_due on public.push_outbox (not_before) where state in ('waiting', 'taken');
create index push_outbox_sent on public.push_outbox (taken_at) where state = 'sent';
create index push_outbox_notification on public.push_outbox (notification_id);

/** Próby czytania karty ze zdjęcia. `refunded`: zdjęcie w ogóle nie poszło do odczytu. */
create table public.menu_scans (
  id        uuid primary key default gen_random_uuid(),
  venue_id  text not null references public.venues on delete cascade,
  user_id   uuid references public.profiles on delete set null,
  photo_ref text not null,
  at        timestamptz not null default now(),
  outcome   text check (outcome in ('ok', 'empty', 'failed', 'not_billed'))
);
create index menu_scans_venue on public.menu_scans (venue_id, at desc);

/* ───────────────────────────────────────────────────── zamek na nowym ── */

do $$
declare t record;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on table public.%I from public, anon, authenticated', t.tablename);
  end loop;
end $$;
