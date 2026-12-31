-- Miasto, część druga, tabele: obserwowane lokale, polecanie sąsiadów, z czego lokal słynie, przypomnienie o wydarzeniu,
-- pamięć o tym, co już komu powiedzieliśmy. Funkcje są w 0025.
--
-- Prywatność: kto obserwuje, wie tylko ta osoba. Lokal widzi samą liczbę. Wszystko, co dotyczy osoby, znika z jej kontem
-- (kaskada) i jest w jej paczce z danymi (`account.export`).

/* ─────────────────────────────────────────────────────────────── lokal ── */

alter table public.venues
  -- „Kawa speciality”, „winyle”: tylko z zamkniętej listy `traits`
  add column traits text[] not null default '{}',
  -- Kiedy lokal ostatnio zajrzał do swojej wizytówki. `updated_at` rusza się też od planu i od decyzji admina.
  add column edited_at timestamptz;

/* ───────────────────────────────────────────────────────── obserwowane ── */

create table public.follows (
  user_id   uuid not null references public.profiles on delete cascade,
  venue_id  text not null references public.venues on delete cascade,
  at        timestamptz not null default now(),
  -- Dzwonek przy tym lokalu to osobna zgoda. null = obserwuje po cichu. Wcześniejsze rzeczy nie są już nowiną.
  notify_at timestamptz,
  primary key (user_id, venue_id)
);
create index follows_venue on public.follows (venue_id, at);
create index follows_bell on public.follows (venue_id) where notify_at is not null;

/** Co już komu powiedzieliśmy z własnej woli: żeby nie mówić dwa razy i nie za często. Po ośmiu dniach znika. */
create table public.news_sent (
  user_id  uuid not null references public.profiles on delete cascade,
  thing_id text not null,
  topic    text not null check (topic in ('follows', 'discover')),
  venue_id text references public.venues on delete cascade,
  at       timestamptz not null default now(),
  primary key (user_id, thing_id)
);
create index news_sent_when on public.news_sent (user_id, topic, at);
create index news_sent_old on public.news_sent (at);

alter table public.profiles
  add column notify_follows boolean not null default true,
  -- Nowe miejsca i wydarzenia z moich zainteresowań: nikt nie dostaje ich, dopóki sam nie poprosi.
  add column notify_discover boolean not null default false,
  add column follows_seen_at timestamptz;
create index profiles_discover on public.profiles (id) where notify_discover;

alter table public.consents drop constraint consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in ('terms', 'biz_terms', 'age16', 'offers', 'discover'));

/* ────────────────────────────────────────────── zapisane wydarzenia ── */

alter table public.saved_events
  add column remind boolean not null default true,
  -- godzina, o której przypomnieliśmy: przesunięte wydarzenie przypomina się jeszcze raz
  add column reminded_for timestamptz;
create index saved_events_event on public.saved_events (event_id);

/* ─────────────────────────────────────────── lokale polecają się nawzajem ── */

create table public.venue_recommendations (
  venue_id text not null references public.venues on delete cascade,
  other_id text not null references public.venues on delete cascade,
  -- Wiersz zostaje po wycofaniu: „nie pokazuj mnie tam” ma działać też przy następnej próbie.
  is_on    boolean not null default true,
  place    integer not null default 1,
  at       timestamptz not null default now(),
  refused  boolean not null default false,
  -- polecany lokal słyszy o tym raz
  told_at  timestamptz,
  primary key (venue_id, other_id),
  check (venue_id <> other_id)
);
create index venue_recommendations_other on public.venue_recommendations (other_id);

/* ────────────────────────────────────────────────────────── zgłoszenia ── */

-- Kupon, którego nie uznano. Admin widzi nazwę i stan, nigdy kod.
alter table public.reports add column claim_id uuid references public.claims on delete set null;
create index reports_claim on public.reports (claim_id) where claim_id is not null;
alter table public.reports drop constraint reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in
  ('wrong_info', 'closed_for_good', 'coupon_refused', 'wrong_photos', 'offensive', 'spam', 'fake', 'alcohol', 'privacy', 'illegal', 'other'));

/* ──────────────────────────────────────────────────────── zamek na nowym ── */

do $$
declare t text;
begin
  foreach t in array array['follows', 'news_sent', 'venue_recommendations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end $$;
