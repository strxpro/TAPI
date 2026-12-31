-- Relacje znajomych, kapsuła czasu, otwarte grupy: tabele. Funkcje są w 0035.
--
-- Prywatność: relację czyta tylko znajomy, którego autor nie ukrył, i tylko przez dobę. Tego, co leży w kapsule przed
-- otwarciem, nie oddaje żadna funkcja, także osobie, która to włożyła (w paczce z danymi stoi sam rodzaj i godzina).
-- Wszystko, co dotyczy osoby, znika z jej kontem i jest w `account.export`.

/* ──────────────────────────────────────────────────── relacje znajomych ── */

-- W kodzie „moment”, bo `stories` to relacje lokalu.
create table public.moments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles on delete cascade,
  photo       jsonb,
  theme       text check (theme = any (private.talk_keys('theme'))),
  text        text,
  venue_id    text references public.venues on delete set null,
  at          timestamptz not null default now(),
  until       timestamptz not null,
  -- ukryta tylko ta jedna; „nigdy nie widzi moich” to `moment_hidden`
  hidden_from uuid[] not null default '{}',
  -- Autor kasuje od razu cały wiersz. Data stoi tu tylko, gdy zdjął ją admin albo gdy czeka na niego zgłoszenie.
  removed_at  timestamptz,
  check ((photo is null) <> (theme is null)),
  check (photo is not null or text is not null)
);
create index moments_user on public.moments (user_id, at);
create index moments_venue on public.moments (venue_id) where venue_id is not null;
create index moments_until on public.moments (until);
create index moments_file on public.moments ((photo ->> 'ref')) where photo is not null;

create table public.moment_seen (
  moment_id  uuid not null references public.moments on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  at         timestamptz not null default now(),
  reaction   text check (reaction = any (private.talk_keys('reaction'))),
  -- reakcja jest wiadomością we dwoje: zmiana i cofnięcie dotyczą tej jednej
  message_id uuid references public.room_messages on delete set null,
  primary key (moment_id, user_id)
);
create index moment_seen_user on public.moment_seen (user_id);
create index moment_seen_message on public.moment_seen (message_id) where message_id is not null;

create table public.moment_hidden (
  user_id   uuid not null references public.profiles on delete cascade,
  hidden_id uuid not null references public.profiles on delete cascade,
  primary key (user_id, hidden_id),
  check (user_id <> hidden_id)
);
create index moment_hidden_id on public.moment_hidden (hidden_id);

/* ──────────────────────────────────────────────────────── kapsuła czasu ── */

create table public.capsules (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('solo', 'pair', 'crew')),
  name       text not null,
  theme      text not null check (theme = any (private.talk_keys('theme'))),
  venue_id   text references public.venues on delete set null,
  -- ekipa, z której powstała; kto z niej wychodzi, wychodzi też stąd
  room_id    uuid references public.rooms on delete cascade,
  on_return  boolean not null,
  opens_on   date not null,
  opens_at   timestamptz not null,
  -- wtedy zamyka się sama; pusta znika
  closes_at  timestamptz not null,
  created_at timestamptz not null default now(),
  sealed_at  timestamptz,
  opened_at  timestamptz,
  check (opened_at is null or sealed_at is not null),
  check ((kind = 'crew') = (room_id is not null))
);
create index capsules_room on public.capsules (room_id) where room_id is not null;
create index capsules_venue on public.capsules (venue_id) where venue_id is not null;
create index capsules_filling on public.capsules (closes_at) where sealed_at is null;
create index capsules_waiting on public.capsules (opens_at) where sealed_at is not null and opened_at is null;

create table public.capsule_people (
  capsule_id uuid not null references public.capsules on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  owner      boolean not null default false,
  joined_at  timestamptz not null default now(),
  -- „czeka na otwarcie” mówimy każdemu raz
  told_at    timestamptz,
  primary key (capsule_id, user_id)
);
create index capsule_people_user on public.capsule_people (user_id);

create table public.capsule_things (
  id         uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  at         timestamptz not null default now(),
  type       text not null check (type in ('photo', 'voice', 'text')),
  text       text,
  -- zdjęcie w całości albo długość i kształt głosówki
  data       jsonb,
  file       text,
  -- tylko decyzja admina, godzina na „Cofnij”; osoba kasuje swoje od razu
  removed_at timestamptz,
  check ((type = 'text') = (file is null))
);
create index capsule_things_capsule on public.capsule_things (capsule_id, at);
create index capsule_things_user on public.capsule_things (user_id);
create index capsule_things_file on public.capsule_things (file) where file is not null;

/* ─────────────────────────────────────────────────────── otwarte grupy ── */

/** Ekipa, którą widać w miejscowości. `id` to numer rozmowy; bez wiersza ekipa jest zamknięta. */
create table public.open_groups (
  id         uuid primary key references public.rooms on delete cascade,
  topic      text not null check (topic in ('food', 'coffee', 'music', 'culture', 'games', 'sport', 'walks', 'books', 'languages', 'parents', 'other')),
  about      text,
  town       text not null references public.towns,
  at         timestamptz not null default now(),
  -- zdjęta przez admina zostaje zdjęta, ekipa w środku pisze dalej
  removed_at timestamptz
);
create index open_groups_town on public.open_groups (town, topic) where removed_at is null;

/** Prośba o wejście. Odmowa jest cicha: proszący widzi, że czeka, a `refused_back` wygląda jak cofnięta przez niego. */
create table public.group_asks (
  id       uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.open_groups on delete cascade,
  user_id  uuid not null references public.profiles on delete cascade,
  text     text,
  at       timestamptz not null default now(),
  state    text not null default 'waiting' check (state in ('waiting', 'refused', 'taken_back', 'refused_back')),
  unique (group_id, user_id)
);
create index group_asks_user on public.group_asks (user_id);
create index group_asks_at on public.group_asks (at);

/* ──────────────────────────────────────────────── konto, skrzynka, czat ── */

-- Liczba różnych miejsc: w rankingu i na stronie znajomego. Nazw nie pokazujemy nigdy.
alter table public.profiles add column friends_see_places boolean not null default true;

alter table public.notifications
  -- O kim mówi wpis: blokada albo usunięcie tej osoby zabiera go razem z jej słowami.
  add column by_id      uuid references public.profiles on delete cascade,
  add column capsule_id uuid references public.capsules on delete cascade,
  add column group_id   uuid references public.open_groups on delete cascade;
create index notifications_by on public.notifications (by_id) where by_id is not null;
create index notifications_capsule on public.notifications (capsule_id) where capsule_id is not null;
create index notifications_group on public.notifications (group_id) where group_id is not null;

-- Odpowiedź na relację. W wiadomości stoi tylko jej numer, więc po dobie nic z niej tu nie zostaje.
alter table public.room_messages drop constraint room_messages_type_check;
alter table public.room_messages add constraint room_messages_type_check check (type in
  ('text', 'photo', 'voice', 'venue', 'plan', 'poll', 'eta', 'here', 'sticker', 'draw', 'event', 'offer', 'booking', 'moment', 'info'));
create index room_messages_moment on public.room_messages (at) where type = 'moment';

alter table public.report_cases drop constraint report_cases_target_check;
alter table public.report_cases add constraint report_cases_target_check check (target in
  ('venue', 'offer', 'event', 'story', 'review', 'room_message', 'room_photo', 'person', 'moment', 'capsule_thing', 'group'));

/* ──────────────────────────────────────────────────────── zamek na nowym ── */

do $$
declare t text;
begin
  foreach t in array array['moments', 'moment_seen', 'moment_hidden', 'capsules', 'capsule_people', 'capsule_things', 'open_groups', 'group_asks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end $$;
