-- Panel admina, zegar i to, o co baza jest pytana przez funkcje brzegowe push i clean-files.
--
-- Funkcje pomocnicze tylko dla tego pliku mają przedrostek `adm_`.
-- Wiadomości z decyzji czekają na „Cofnij”: pilnuje tego wyzwalacz, a nie każda funkcja z osobna.

/* ────────────────────────────────────────────────────────── czego brakowało ── */

-- Poniedziałek ostatniego raportu tygodniowego, żeby drugi zegar nie wysłał go drugi raz.
alter table public.venues add column reported_week date;
-- Kontrakt pozwala na atrakcję od 5 minut (ławka z widokiem).
alter table public.spots drop constraint spots_stay_min_check;
alter table public.spots add constraint spots_stay_min_check check (stay_min between 5 and 600);

create index bookings_contacts on public.bookings (ends_at)
  where phone is not null or note is not null or staff_note is not null;
create index room_photos_user on public.room_photos (user_id);
create index report_cases_target on public.report_cases (target, target_id);
create index queue_items_ref on public.queue_items (ref_id);

/* ─────────────────────────────────────────── kolejka: wspólne dla wszystkich ── */

/**
 * Nowa sprawa. Druga taka sama, póki pierwsza czeka, niczego nie dodaje.
 * `payload` i `summary` zostają bez zapisu: kolejka zawsze czyta żywy wiersz sprawy, a kopia danych osobowych by w niej została.
 */
create function private.queue_add(kind text, target_id text, v text default null, who uuid default null, payload jsonb default null, summary text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  hours integer := private.cfg_int('queue_due_hours', queue_add.kind);
  item uuid;
begin
  insert into public.queue_items (kind, ref_id, venue_id, person_id, due_at)
  values (queue_add.kind, target_id, v, who, now() + make_interval(hours => hours))
  on conflict (kind, ref_id) where status = 'open' do nothing
  returning id into item;
  if item is null then
    select q.id into item from public.queue_items q where q.kind = queue_add.kind and q.ref_id = target_id and q.status = 'open';
    return item;
  end if;
  perform private.notify_admins(queue_add.kind);
  return item;
end $$;

/** Sprawa załatwiła się bez decyzji. Wolno podać wiersz sprawy albo sam lokal. */
create function private.queue_close(kind text, target_id text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.queue_items q set status = 'closed', decided_at = now()
   where q.kind = queue_close.kind and q.status = 'open'
     and (q.ref_id = queue_close.target_id or (q.kind in ('venue', 'venue_change') and q.venue_id = queue_close.target_id));
$$;

/* ───────────────────────────────────── wiadomości, które czekają na „Cofnij” ── */

create function private.notification_context() returns trigger
language plpgsql set search_path = '' as $$
declare
  d text := nullif(current_setting('tapi.decision', true), '');
  b text := nullif(current_setting('tapi.broadcast', true), '');
begin
  if d is not null then
    new.decision_id := d::uuid;
    new.visible_at := greatest(new.visible_at, current_setting('tapi.decision_until')::timestamptz);
    new.at := new.visible_at;
  end if;
  if b is not null then
    new.broadcast_id := b::uuid;
  end if;
  return new;
end $$;
create trigger notifications_context before insert on public.notifications
  for each row execute function private.notification_context();

create function private.push_waits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select greatest(new.not_before, n.visible_at) into new.not_before from public.notifications n where n.id = new.notification_id;
  return new;
end $$;
create trigger push_outbox_waits before insert on public.push_outbox
  for each row execute function private.push_waits();

/* ──────────────────────────────────────────────────────── drobne klocki ── */

create function private.adm_booking_vars(b public.bookings, said text default '') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('venue', v.name, 'date', private.short_date(b.starts_at, v.timezone), 'time', private.hhmm(b.starts_at, v.timezone),
      'name', coalesce(split_part(btrim(b.name), ' ', 1), ''), 'party', b.party, 'text', said)
    from public.venues v where v.id = b.venue_id;
$$;

/** Lokale, które bez tej osoby nie miałyby nikogo odpowiedzialnego. */
create function private.adm_only_owner(who uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select v.id from public.venue_members m join public.venues v on v.id = m.venue_id
   where m.user_id = who and m.role = 'owner' and v.removed_at is null
     and not exists (select 1 from public.venue_members o where o.venue_id = v.id and o.role = 'owner' and o.user_id <> who);
$$;

/* ─────────────────────────────────────────────────────── usunięcie osoby ── */

/** Osoba znika na dobre. To, co liczy lokal, zostaje bez osoby (`set null` w tabelach). */
create function private.erase_person(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform private.lock_person(who);
  if not exists (select 1 from public.profiles p where p.id = who) then
    return;
  end if;
  for v in select x from private.adm_only_owner(who) x order by x loop
    perform private.lock_venue(v);
    -- Nikt już za niego nie odpowiada: szkic znika, publiczny chowa się, aż ktoś go przejmie.
    update public.venues x
       set removed_at = case when x.public_since is null then now() end, hidden = x.hidden or x.public_since is not null
     where x.id = v;
    update public.queue_items q set status = 'closed', decided_at = now()
     where q.venue_id = v and q.status = 'open' and exists (select 1 from public.venues x where x.id = v and x.removed_at is not null);
  end loop;
  perform private.cancel_future_bookings(who);
  update public.bookings b set name = '—', phone = null, note = null, user_id = null where b.user_id = who;
  delete from public.claims c where c.user_id = who and c.status <> 'used';
  perform private.leave_all_rooms(who);
  delete from public.once_keys o where o.person = who;
  delete from public.rate_counters r where r.subject = who::text;
  update public.queue_items q set status = 'closed', decided_at = now() where q.person_id = who and q.status = 'open';
  -- Reszta (punkty, opinie, plany, wiadomości, zdjęcia, znajomi, telefony) idzie kaskadą. Pliki sprząta clean-files.
  delete from auth.users u where u.id = who;
  delete from public.profiles p where p.id = who;
end $$;

/* ──────────────────────────────────────────────────────────────── zegar ── */

create function private.tick_coupons() returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  for c in select x.id, x.user_id from public.claims x where x.status = 'active' and x.expires_at <= now() order by x.expires_at limit 2000 loop
    if c.user_id is not null then
      perform private.lock_person(c.user_id);
    end if;
    perform 1 from public.claims x where x.id = c.id and x.status = 'active' and x.expires_at <= now() for update;
    continue when not found;
    perform private.give_back(x, 'expired') from public.claims x where x.id = c.id;
    perform private.notify(x.user_id, 'claim_refunded', jsonb_build_object('points', x.cost, 'offer', x.title), '{"to":"points"}')
       from public.claims x where x.id = c.id and x.user_id is not null and x.cost > 0;
  end loop;
end $$;

create function private.tick_bookings() returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  ahead constant interval := make_interval(hours => private.cfg_int('booking', 'remindHours'));
begin
  for b in
    update public.bookings x set status = 'expired', changed_at = now()
     where x.id in (select y.id from public.bookings y where y.status = 'pending'
         and least(y.starts_at, coalesce(y.answer_by, y.created_at + make_interval(hours => private.cfg_int('booking', 'answerHours')))) <= now()
       order by y.id for update skip locked)
    returning x.*
  loop
    perform private.notify(b.user_id, 'booking_expired', private.adm_booking_vars(b), jsonb_build_object('to', 'booking', 'bookingId', b.id));
  end loop;
  for b in
    update public.bookings x set reminded_at = now()
     where x.id in (select y.id from public.bookings y where y.status = 'confirmed' and y.reminded_at is null and y.user_id is not null
         and y.starts_at > now() and y.starts_at - ahead <= now() order by y.id for update skip locked)
    returning x.*
  loop
    -- Kto rezerwuje na za godzinę, ten pamięta.
    if b.created_at <= b.starts_at - ahead then
      perform private.notify(b.user_id, 'booking_reminder', private.adm_booking_vars(b), jsonb_build_object('to', 'booking', 'bookingId', b.id));
    end if;
  end loop;
end $$;

create function private.tick_rooms() returns void
language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  delete from public.rooms x where x.reveal_at + make_interval(days => private.cfg_int('room', 'keepDays')) <= now();
  for r in update public.rooms x set revealed_at = now() where x.revealed_at is null and x.reveal_at <= now() returning x.* loop
    perform private.notify(m.user_id, 'room_photos', jsonb_build_object('room', r.name), jsonb_build_object('to', 'room', 'roomId', r.id))
       from public.room_members m where m.room_id = r.id and exists (select 1 from public.room_photos f where f.room_id = r.id);
  end loop;
end $$;

/** Próba i opłacony okres: słowo pięć dni przed, a potem z powrotem na BASE. */
create function private.tick_plans() returns void
language plpgsql security definer set search_path = '' as $$
declare
  p record;
  is_over boolean;
begin
  for p in
    select x.*, v.name as venue_name, v.timezone, v.removed_at from public.plan_periods x join public.venues v on v.id = x.venue_id
     where x.closed_at is null and (x.ends_at <= now() or (x.reminded_at is null and x.starts_at <= now()
       and x.ends_at - make_interval(days => private.cfg_int(case x.by when 'trial' then 'trial' else 'renewal' end, 'remindDaysBefore')) <= now()))
     order by x.venue_id, x.ends_at
  loop
    perform private.lock_venue(p.venue_id);
    is_over := p.ends_at <= now();
    if is_over then
      update public.plan_periods x set closed_at = now() where x.id = p.id and x.closed_at is null;
    else
      update public.plan_periods x set reminded_at = now() where x.id = p.id and x.reminded_at is null and x.closed_at is null;
    end if;
    -- Następny okres już działa: nie ma końca, o którym warto pisać.
    continue when not found or p.removed_at is not null or exists (
      select 1 from public.plan_periods o where o.venue_id = p.venue_id and o.id <> p.id and o.closed_at is null and o.ends_at > p.ends_at);
    perform private.notify_team(p.venue_id, case p.by when 'trial' then 'biz_trial_' else 'biz_plan_' end || case when is_over then 'ended' else 'ending' end,
      jsonb_build_object('venue', p.venue_name, 'plan', upper(p.plan), 'date', private.short_date(p.ends_at, p.timezone)),
      jsonb_build_object('to', 'biz_plan', 'venueId', p.venue_id), true);
  end loop;
end $$;

create function private.tick_erase() returns void
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  for who in select p.id from public.profiles p where p.deletion_due_at <= now() order by p.deletion_due_at limit 50 loop
    perform private.erase_person(who);
  end loop;
end $$;

/** W poniedziałek o dziesiątej: siedem dni, które skończyły się w niedzielę. */
create function private.tick_reports() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
  a timestamptz;
  b timestamptz;
  n record;
  m record;
begin
  for v in
    select x.id, x.name, x.timezone, date_trunc('week', now() at time zone x.timezone)::date as monday from public.venues x
     where x.status = 'verified' and not x.hidden and x.removed_at is null
       and x.reported_week is distinct from date_trunc('week', now() at time zone x.timezone)::date
     order by x.id
  loop
    continue when now() < private.wall(v.monday, '10:00', v.timezone);
    update public.venues x set reported_week = v.monday where x.id = v.id;
    a := private.wall(v.monday - 7, private.cfg_text('day_starts'), v.timezone);
    b := private.wall(v.monday, private.cfg_text('day_starts'), v.timezone);
    select count(*) as taps, count(distinct t.user_id) filter (where t.visit_no = 1) + count(*) filter (where t.visit_no = 1 and t.user_id is null) as fresh
      into n from public.taps t where t.venue_id = v.id and not t.test and t.at >= a and t.at < b;
    for m in select x.user_id from public.venue_members x where x.venue_id = v.id and x.since < private.wall(v.monday, '10:00', v.timezone) order by x.user_id loop
      perform private.notify(m.user_id, 'biz_weekly_report', jsonb_build_object('venue', v.name, 'taps', n.taps, 'newGuests', n.fresh,
          'coupons', (select count(*) from public.claims c where c.venue_id = v.id and c.used_at >= a and c.used_at < b)),
        jsonb_build_object('to', 'biz_results', 'venueId', v.id), v.id);
    end loop;
  end loop;
end $$;

create function private.tick_broadcasts() returns void
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  for b in select x.id from public.broadcasts x where x.status = 'scheduled' and x.send_at <= now() order by x.send_at for update skip locked loop
    perform private.adm_deliver(b);
  end loop;
end $$;

create function private.tick_sweep() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings b set phone = null, note = null, staff_note = null
   where b.ends_at < now() - make_interval(days => private.cfg_int('booking', 'keepContactDays'))
     and (b.phone is not null or b.note is not null or b.staff_note is not null);
  delete from public.once_keys o where o.at < now() - make_interval(hours => private.cfg_int('limits', 'onceHours'));
  -- Najdłuższe okno licznika to tydzień (zdania do planu z funkcji brzegowej).
  delete from public.rate_counters r where r.since < now() - interval '8 days';
  delete from public.push_outbox o where o.state in ('done', 'dead') and o.created_at < now() - interval '7 days';
end $$;

/** Jeden obrót zegara, co minutę. Jedna zepsuta rzecz nie zatrzymuje pozostałych, a jej błąd zostaje w app_state. */
create function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  job text;
  broken jsonb := '{}';
begin
  if not pg_try_advisory_xact_lock(hashtextextended('tapi.tick', 0)) then
    return;
  end if;
  foreach job in array array['coupons', 'bookings', 'rooms', 'plans', 'erase', 'broadcasts', 'reports', 'sweep'] loop
    begin
      execute format('select private.%I()', 'tick_' || job);
    exception when others then
      raise warning 'zegar, %: % (%)', job, sqlerrm, sqlstate;
      broken := broken || jsonb_build_object(job, sqlerrm);
    end;
  end loop;
  insert into public.app_state as s (key, value) values ('clock', jsonb_build_object('at', private.iso(now()), 'errors', broken))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
