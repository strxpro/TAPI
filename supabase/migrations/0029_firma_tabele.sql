-- Firma, część druga, tabele: dla kogo kupon i jak długo ważny, naklejki, wyświetlenia wizytówki, dane do faktury,
-- własny rachunek, „nie przedłużaj”, zbiorcze powiadomienie o stuknięciach i raport miesiąca. Funkcje są w 0030.
--
-- Prywatność: `venue_views` nie wie, kto oglądał (sam licznik na dzień). E-mail, NIP, dane do faktury i średni rachunek
-- należą do właściciela: znikają z ostatnim właścicielem i z lokalem, a są w jego paczce z danymi (`account.export`).

/* ─────────────────────────────────────────────────────────────── lokal ── */

alter table public.venues
  add column email text check (length(email) <= 254),
  add column email_public boolean not null default false,
  add column nip text check (nip ~ '^\d{10}$'),
  add column invoice jsonb check (jsonb_typeof(invoice) = 'object'),
  add column average_bill_grosze integer check (average_bill_grosze > 0),
  -- pierwszy dzień miesiąca, w którym wysłaliśmy raport o poprzednim
  add column reported_month date;

alter table public.venue_members
  add column notify_taps boolean not null default false,
  add column notify_hints boolean not null default true,
  add column notify_orders boolean not null default true,
  add column told_taps_at timestamptz;
create index venue_members_taps on public.venue_members (venue_id) where notify_taps;

alter table public.venue_applications
  add column nip text check (nip ~ '^\d{10}$'),
  add column proof_by text check (proof_by in ('document', 'phone', 'visit'));

/** Ile razy ktoś otworzył wizytówkę. Kto to był, nie jest zapisane nigdzie. */
create table public.venue_views (
  venue_id text not null references public.venues on delete cascade,
  date     date not null,
  count    integer not null default 0 check (count >= 0),
  primary key (venue_id, date)
);
alter table public.venue_views enable row level security;
revoke all on table public.venue_views from public, anon, authenticated;

/* ─────────────────────────────────────────────────────── oferty i kupony ── */

alter table public.offers
  -- brak = tak jak dotąd: za punkty, a oferta za zero po stuknięciu
  add column audience jsonb check (audience is null or audience ->> 'type' in ('points', 'every_tap', 'first_tap', 'visits', 'crew')),
  add column keep text not null default 'short' check (keep in ('short', 'today', 'week'));

alter table public.claims
  add column keep text not null default 'short' check (keep in ('short', 'today', 'week')),
  add column time_window jsonb,
  add column crew smallint check (crew > 1);
-- Jeden KRÓTKI kupon naraz. Dłuższe czekają obok niego, po jednym z oferty.
drop index public.claims_one_active;
create unique index claims_one_active on public.claims (user_id) where status = 'active' and keep = 'short' and user_id is not null;
create unique index claims_one_per_offer on public.claims (user_id, offer_id) where status = 'active' and user_id is not null;

/* ───────────────────────────────────────────────────── stojaki i naklejki ── */

alter table public.stand_orders
  add column kind text not null default 'stand' check (kind in ('stand', 'stickers')),
  -- ile naklejek jedzie w paczce
  add column stickers smallint not null default 0 check (stickers >= 0),
  add column discount_grosze integer not null default 0 check (discount_grosze >= 0),
  add column plan text not null default 'base' check (plan in ('base', 'pro', 'vip'));
alter table public.stand_orders drop constraint stand_orders_quantity_check;
alter table public.stand_orders add constraint stand_orders_quantity_check
  check (case kind when 'stand' then quantity in (1, 3) else quantity between 1 and 1000 end);
drop index public.stand_orders_open;
create unique index stand_orders_open on public.stand_orders (venue_id, kind) where status in ('requested', 'accepted');

alter table public.stands drop constraint stands_type_check;
alter table public.stands add constraint stands_type_check check (type in ('qr', 'stand', 'sticker'));

/* ──────────────────────────────────────────────────────────────── plan ── */

alter table public.plan_periods
  -- właściciel powiedział „nie przedłużaj”: plan dobiega końca, a my nie przypominamy
  add column renew boolean not null default true;

/* ────────────────────────────────────────────────── liczby z business.ts ── */

insert into public.app_config (key, value) values
  ('order_names', $cfg${"stand":{"pl":"Stojak","en":"Stand","it":"Espositore"},"stickers":{"pl":"Naklejki","en":"Stickers","it":"Adesivi"}}$cfg$),
  ('sticker_order', $cfg${"min":10,"max":100,"step":10,"withStand":10}$cfg$),
  ('venue_ranks', $cfg$[{"key":"bronze","from":1},{"key":"silver","from":300},{"key":"gold","from":900},{"key":"platinum","from":1800}]$cfg$),
  ('menu_scan', $cfg${"pages":10,"pdfBytes":10000000,"pdfPages":10}$cfg$)
on conflict (key) do update set value = excluded.value, updated_at = now();
-- Reszta tych kluczy należy też do innych migracji, więc dopisujemy tylko swoje pola.
update public.app_config c set value = c.value || n.value::jsonb, updated_at = now()
  from (values
  ('prices', $cfg${"standOffPercent":{"base":0,"pro":50,"vip":70},"stickers":{"ten":{"base":2500,"pro":1500,"vip":800},"firstTenFree":{"base":true,"pro":false,"vip":true},"courier":{"base":3000,"pro":0,"vip":0},"handover":0}}$cfg$),
  ('coupon', $cfg${"minutes":15,"weekDays":7}$cfg$),
  ('offer', $cfg${"minCost":0,"visitsFrom":[2,20],"suggestedVisits":3,"crew":[2,20],"suggestedCrew":4}$cfg$),
  ('limits', $cfg${"menuScansPerDay":20,"tapsDigestMin":15,"averageBillGrosze":[100,1000000]}$cfg$),
  ('queue_kinds', $cfg${"stand_order":{"pl":"Zamówienie stojaka albo naklejek","en":"Order of a stand or stickers","it":"Ordine di espositore o adesivi"}}$cfg$),
  ('notifications', $cfg${"biz_trial_ending":{"topic":"biz.orders","push":true,"to":"biz_plan","title":{"pl":"Próba PRO trwa do {date}","en":"Your PRO trial ends on {date}","it":"La prova PRO finisce il {date}"},"body":{"pl":"{venue} przejdzie potem na BASE za 0 zł. Niczego nie pobierzemy.","en":"{venue} then moves to BASE for 0 zł. We will not charge anything.","it":"{venue} passerà poi a BASE, 0 zł. Non addebiteremo nulla."}},"biz_trial_ended":{"topic":"biz.orders","push":true,"to":"biz_plan","title":{"pl":"Koniec próby PRO","en":"Your PRO trial is over","it":"La prova PRO è finita"},"body":{"pl":"{venue} działa dalej na BASE. Nadmiarowe oferty czekają wstrzymane.","en":"{venue} keeps running on BASE. Extra offers are paused.","it":"{venue} continua con BASE. Le offerte in più sono in pausa."}},"biz_plan_ending":{"topic":"biz.orders","push":true,"to":"biz_plan","title":{"pl":"{plan} działa jeszcze do {date}","en":"{plan} runs until {date}","it":"{plan} attivo ancora fino al {date}"},"body":{"pl":"{venue}. Chcesz dalej? Poproś o fakturę.","en":"{venue}. Want to keep it? Ask for an invoice.","it":"{venue}. Vuoi continuare? Chiedi la fattura."}},"biz_plan_ended":{"topic":"biz.orders","push":true,"to":"biz_plan","title":{"pl":"Koniec planu {plan}","en":"Your {plan} plan is over","it":"Il piano {plan} è finito"},"body":{"pl":"{venue} działa dalej na BASE. Nadmiarowe oferty czekają wstrzymane.","en":"{venue} keeps running on BASE. Extra offers are paused.","it":"{venue} continua con BASE. Le offerte in più sono in pausa."}},"biz_plan_active":{"topic":"biz.orders","push":true,"to":"biz_plan","title":{"pl":"{plan} działa do {date}","en":"{plan} is active until {date}","it":"{plan} attivo fino al {date}"},"body":{"pl":"{venue}","en":"{venue}","it":"{venue}"}},"biz_plan_rejected":{"topic":"biz.orders","push":true,"to":"biz_plan","title":{"pl":"Nie włączyliśmy planu {plan}","en":"We did not activate {plan}","it":"Non abbiamo attivato {plan}"},"body":{"pl":"{venue}. {text}","en":"{venue}. {text}","it":"{venue}. {text}"}},"biz_stand_accepted":{"topic":"biz.orders","push":true,"to":"biz_stands","title":{"pl":"{what}: mamy zamówienie","en":"{what}: we have your order","it":"{what}: ordine ricevuto"},"body":{"pl":"Odezwiemy się z fakturą.","en":"We will send you the invoice.","it":"Ti invieremo la fattura."}},"biz_stand_shipped":{"topic":"biz.orders","push":true,"to":"biz_stands","title":{"pl":"{what} w drodze","en":"{what} on the way","it":"{what} in viaggio"},"body":{"pl":"{venue}. {text}","en":"{venue}. {text}","it":"{venue}. {text}"}},"biz_stand_cancelled":{"topic":"biz.orders","push":true,"to":"biz_stands","title":{"pl":"{what}: zamówienie odwołane","en":"{what}: order cancelled","it":"{what}: ordine annullato"},"body":{"pl":"{venue}. {text}","en":"{venue}. {text}","it":"{venue}. {text}"}},"biz_month_report":{"topic":"biz.weeklyReport","push":true,"to":"biz_results","title":{"pl":"Raport miesiąca jest gotowy","en":"Your monthly report is ready","it":"Il report del mese è pronto"},"body":{"pl":"{venue}. Stuknięcia: {taps}, kupony: {coupons}, nowi goście: {newGuests}","en":"{venue}. Taps: {taps}, coupons: {coupons}, new guests: {newGuests}","it":"{venue}. Tocchi: {taps}, coupon: {coupons}, nuovi ospiti: {newGuests}"}},"biz_taps":{"topic":"biz.taps","push":true,"to":"biz_today","title":{"pl":"Nowe stuknięcia: {taps}","en":"New taps: {taps}","it":"Nuovi tocchi: {taps}"},"body":{"pl":"{venue}. Pierwszy raz: {newGuests}. Wzięte kupony: {coupons}.","en":"{venue}. First time here: {newGuests}. Coupons taken: {coupons}.","it":"{venue}. Prima volta: {newGuests}. Coupon presi: {coupons}."}}}$cfg$)
  ) n (key, value) where n.key = c.key;
