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
#variable_conflict use_column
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
  -- Złóż i cofnij w kółko nie może dzwonić bez końca: o tym samym lokalu albo osobie raz na godzinę. Sprawa i tak czeka w kolejce.
  if not exists (select 1 from public.queue_items q where q.kind = queue_add.kind and q.id <> item and q.at > now() - interval '1 hour'
       and q.kind <> 'report' and (q.venue_id = v or (v is null and q.person_id = who))) then
    perform private.notify_admins(queue_add.kind);
  end if;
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
begin
  if d is not null then
    new.decision_id := d::uuid;
    new.visible_at := greatest(new.visible_at, current_setting('tapi.decision_until')::timestamptz);
    new.at := new.visible_at;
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
  perform private.fd_close_invites(m.venue_id) from public.venue_members m where m.user_id = who and m.role = 'owner';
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
begin
  perform private.expire_claims();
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
    perform private.notify(b.user_id, 'booking_expired', private.booking_vars(b.id), jsonb_build_object('to', 'booking', 'bookingId', b.id));
  end loop;
  for b in
    update public.bookings x set reminded_at = now()
     where x.id in (select y.id from public.bookings y where y.status = 'confirmed' and y.reminded_at is null and y.user_id is not null
         and y.starts_at > now() and y.starts_at - ahead <= now() order by y.id for update skip locked)
    returning x.*
  loop
    -- Kto rezerwuje na za godzinę, ten pamięta.
    if b.created_at <= b.starts_at - ahead then
      perform private.notify(b.user_id, 'booking_reminder', private.booking_vars(b.id), jsonb_build_object('to', 'booking', 'bookingId', b.id));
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
    perform private.notify_team(p.venue_id, case p."by" when 'trial' then 'biz_trial_' else 'biz_plan_' end || case when is_over then 'ended' else 'ending' end,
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
  -- Po czasie na „Cofnij” kopia sprzed decyzji jest już tylko zbędnymi danymi osobowymi.
  update public.queue_items q set before = null where q.before is not null and q.undo_until <= now();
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

/* ════════════════════════════════════════════════════════════ klocki panelu ═══ */

-- Gdyby dwa lokale miały już ten sam adres w linku: zostaje przy tym, który był pierwszy, reszta dostaje numer.
do $$
declare
  v record;
  n integer;
begin
  for v in select d.id, d.slug from (select x.id, x.slug,
             row_number() over (partition by x.slug order by x.removed_at is not null, x.public_since nulls last, x.created_at, x.id) as nr
             from public.venues x where x.slug is not null) d where d.nr > 1 order by d.slug, d.nr loop
    n := 2;
    while exists (select 1 from public.venues x where x.slug = v.slug || '-' || n or x.id = v.slug || '-' || n) loop
      n := n + 1;
    end loop;
    update public.venues x set slug = v.slug || '-' || n where x.id = v.id;
  end loop;
end $$;
create unique index if not exists venues_slug_key on public.venues (slug) where slug is not null;

/** „Kasia Zając” → „K••••• Z.” */
create function private.adm_mask_name(t text) returns text
language sql immutable set search_path = '' as $$
  select case when w[1] is null or w[1] = '' then '' else left(w[1], 1) || '•••••'
      || case when cardinality(w) > 1 then ' ' || left(w[cardinality(w)], 1) || '.' else '' end end
    from (select regexp_split_to_array(btrim(coalesce(t, '')), '\s+') as w) x;
$$;
/** „kasia@gmail.com” → „k•••@g•••.com” */
create function private.adm_mask_email(t text) returns text
language sql immutable set search_path = '' as $$
  select left(split_part(e, '@', 1), 1) || '•••@' || left(split_part(e, '@', 2), 1) || '•••' || coalesce(substring(split_part(e, '@', 2) from '\.[^.]*$'), '')
    from (select coalesce(t, '') as e) x;
$$;
create function private.adm_mask_phone(t text) returns text
language sql immutable set search_path = '' as $$
  select case when coalesce(t, '') = '' then '' else '••• ••• ' || right(regexp_replace(t, '\D', '', 'g'), 3) end;
$$;
create function private.adm_masked(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', private.adm_mask_name(p.name), 'email', private.adm_mask_email(p.email)) from public.profiles p where p.id = who;
$$;

/** Osoba w dzienniku ma maskę: dziennik czyta się częściej, niż jest po temu powód. */
create function private.adm_log_person(me uuid, action text, who uuid, note text default null) returns void
language sql volatile security definer set search_path = '' as $$
  select private.audit(me, action, 'person', who::text,
      coalesce(nullif(private.adm_mask_name(p.name), ''), private.adm_mask_email(p.email)), nullif(note, '')) from public.profiles p where p.id = who;
$$;
create function private.adm_log_venue(me uuid, action text, v text, note text default null) returns void
language sql volatile security definer set search_path = '' as $$
  select private.audit(me, action, 'venue', v, x.name, nullif(note, '')) from public.venues x where x.id = v;
$$;
create function private.adm_audit_view(a public.audit_log) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'at', private.iso(a.at), 'actor', a.actor_name, 'action', a.action,
    'target', jsonb_build_object('type', a.target_type, 'id', a.target_id, 'label', a.target_label), 'note', a.note);
$$;
create function private.adm_history(target text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.adm_audit_view(x) order by x.at desc, x.id desc), '[]')
    from (select a.* from public.audit_log a where a.target_id = target order by a.at desc, a.id desc limit 20) x;
$$;

/** Kto coś traci, dowiaduje się dlaczego: powód z listy i słowa. */
create function private.adm_statement(p jsonb, out reason text, out said text)
language plpgsql security definer set search_path = '' as $$
begin
  reason := private.a_enum(p, 'reason', array(select jsonb_object_keys(private.cfg('decision_reasons'))));
  said := private.a_text(p, 'text', private.cfg_int('text', 'reason'), true);
  perform private.ok();
end $$;
create function private.adm_because(reason text, said text, v text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('venue', coalesce((select x.name from public.venues x where x.id = v), ''),
    'reason', private.cfg('decision_reasons', reason), 'text', coalesce(said, ''));
$$;

/** Żywy lokal albo `not_found`, od razu z blokadą. */
create function private.adm_venue(p jsonb, locked boolean default false) returns public.venues
language plpgsql security definer set search_path = '' as $$
declare x public.venues;
begin
  if locked then
    perform private.lock_venue(p ->> 'venueId');
  end if;
  select * into x from public.venues v where v.id = p ->> 'venueId' and v.removed_at is null;
  if x.id is null then
    perform private.not_found();
  end if;
  return x;
end $$;
create function private.adm_who(p jsonb, locked boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare who uuid := private.to_id(p ->> 'personId');
begin
  if locked then
    perform private.lock_person(who);
  end if;
  if who is null or not exists (select 1 from public.profiles x where x.id = who) then
    perform private.not_found();
  end if;
  return who;
end $$;

/** Pinezka w granicach miasta. */
create function private.adm_pin(p jsonb, out lat double precision, out lng double precision)
language plpgsql security definer set search_path = '' as $$
declare
  b jsonb := private.cfg('city', 'bounds');
  k text;
  n numeric;
begin
  foreach k in array array['lat', 'lng'] loop
    if p -> k is null then
      perform private.bad(k, 'required');
    elsif jsonb_typeof(p -> k) <> 'number' then
      perform private.bad(k, 'format');
    else
      n := (p ->> k)::numeric;
      if n < (b ->> (case k when 'lat' then 0 else 1 end))::numeric then
        perform private.bad(k, 'too_small');
      elsif n > (b ->> (case k when 'lat' then 2 else 3 end))::numeric then
        perform private.bad(k, 'too_big');
      elsif k = 'lat' then
        lat := n;
      else
        lng := n;
      end if;
    end if;
  end loop;
end $$;

/* ─────────────────────────────────── zmiana, którą da się cofnąć ── */

-- `d` = sprawa z kolejki, której decyzja jest w toku. Zapamiętuje tylko zmienione kolumny,
-- więc „Cofnij” nie kasuje tego, co ktoś inny zmienił obok w tych samych ośmiu sekundach. `d` null = zwykła zmiana.

create function private.adm_note(d uuid, entry jsonb) returns void
language sql volatile security definer set search_path = '' as $$
  update public.queue_items q set before = coalesce(q.before, '[]') || jsonb_build_array(entry) where q.id = d;
$$;

create function private.adm_set(d uuid, t text, i text, patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cols text;
  vals text;
  old jsonb;
  k jsonb := jsonb_build_object('id', i);
begin
  if d is not null then
    execute format('select to_jsonb(x) from public.%1$I x where x.id = (jsonb_populate_record(null::public.%1$I, $1)).id', t) into old using k;
    if old is null then
      return;
    end if;
    perform private.adm_note(d, jsonb_build_object('t', t, 'id', i, 'set', (select jsonb_object_agg(x, old -> x) from jsonb_object_keys(patch) x)));
  end if;
  select string_agg(format('%I', x), ', '), string_agg(format('r.%I', x), ', ') into cols, vals from jsonb_object_keys(patch) x;
  execute format('update public.%1$I x set (%2$s) = (select %3$s from jsonb_populate_record(null::public.%1$I, $1) r) where x.id = (jsonb_populate_record(null::public.%1$I, $2)).id', t, cols, vals)
    using patch, k;
end $$;

create function private.adm_drop(d uuid, t text, i text) returns void
language plpgsql security definer set search_path = '' as $$
declare old jsonb;
begin
  execute format('delete from public.%1$I x where x.id = (jsonb_populate_record(null::public.%1$I, $1)).id returning to_jsonb(x)', t) into old using jsonb_build_object('id', i);
  if d is not null and old is not null then
    perform private.adm_note(d, jsonb_build_object('t', t, 'id', i, 'row', old));
  end if;
end $$;

create function private.adm_made(d uuid, t text, i text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if d is not null then
    perform private.adm_note(d, jsonb_build_object('t', t, 'id', i, 'gone', true));
  end if;
end $$;

/* ─────────────────────────────────────────── lokale, ludzie, plan, stojaki ── */

create function private.adm_suspend(d uuid, v text, reason text, said text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.adm_set(d, 'venues', v, jsonb_build_object('status', 'suspended', 'statement_reason', reason, 'statement_text', said, 'statement_at', now()));
  perform private.notify_team(v, 'biz_venue_suspended', private.adm_because(reason, said, v), jsonb_build_object('to', 'biz_venue', 'venueId', v), true);
end $$;

create function private.adm_restore(d uuid, v text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.adm_set(d, 'venues', v, '{"status":"verified","statement_reason":null,"statement_text":null,"statement_at":null}');
  perform private.adm_set(d, 'venue_applications', a.id::text, jsonb_build_object('status', 'accepted', 'decided_at', now()))
     from public.venue_applications a where a.venue_id = v and a.status = 'open' and a.kind in ('submit', 'appeal');
  perform private.notify_team(v, 'biz_venue_restored', (select jsonb_build_object('venue', x.name) from public.venues x where x.id = v),
    jsonb_build_object('to', 'biz_today', 'venueId', v), true);
end $$;

/** Każde wywołanie to sprawdza, więc działa od tej chwili. */
create function private.adm_block(d uuid, who uuid, reason text, said text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin(who) then
    perform private.not_allowed('role');
  end if;
  perform private.adm_set(d, 'profiles', who::text, jsonb_build_object('blocked_at', now(), 'blocked_reason', reason, 'blocked_text', said));
  if d is not null then
    perform private.adm_note(d, jsonb_build_object('t', 'bookings', 'id', b.id, 'set', jsonb_build_object('status', b.status, 'cancelled_by', b.cancelled_by, 'changed_at', b.changed_at)))
       from public.bookings b where b.user_id = who and b.status in ('pending', 'confirmed') and b.starts_at > now();
  end if;
  perform private.cancel_future_bookings(who);
  -- zna kody zaproszeń do swoich lokali, a drugie konto zakłada się w minutę
  perform private.fd_close_invites(m.venue_id) from public.venue_members m where m.user_id = who and m.role = 'owner';
end $$;

/** Od teraz lokal ma ten plan. Dotychczasowy okres kończy się, historia zostaje. `plan` = base: tylko koniec. */
create function private.adm_plan(d uuid, v text, plan text, until timestamptz default null, month integer default 0, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  made uuid;
begin
  for o in select x.id, x.starts_at from public.plan_periods x where x.venue_id = v and x.closed_at is null and x.ends_at > now() order by x.starts_at loop
    if o.starts_at >= now() then
      perform private.adm_drop(d, 'plan_periods', o.id::text);
    else
      perform private.adm_set(d, 'plan_periods', o.id::text, jsonb_build_object('ends_at', now(), 'closed_at', now()));
    end if;
  end loop;
  if plan = 'base' then
    return;
  end if;
  insert into public.plan_periods (venue_id, plan, by, starts_at, ends_at, month_grosze, founder, note)
  values (v, adm_plan.plan, 'paid', now(), until, month,
    adm_plan.plan = 'pro' and month = private.cfg_int('prices', 'founder', 'month') and private.founder_places() > 0
      and not exists (select 1 from public.plan_periods x where x.venue_id = v and x.founder), adm_plan.note)
  returning id into made;
  perform private.adm_made(d, 'plan_periods', made::text);
  perform private.notify_team(v, 'biz_plan_active', (select jsonb_build_object('venue', x.name, 'plan', upper(adm_plan.plan), 'date', private.short_date(until, x.timezone))
    from public.venues x where x.id = v), jsonb_build_object('to', 'biz_plan', 'venueId', v), true);
end $$;

create function private.adm_order(o uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.stand_order_view(o) || (select jsonb_build_object('venue', private.venue_ref(x.venue_id),
      'codes', (select coalesce(jsonb_agg(s.code order by s.created_at, s.code), '[]') from public.stands s where s.order_id = o))
    from public.stand_orders x where x.id = o);
end $$;

/** Jeden krok zamówienia ze wszystkim, co się z nim wiąże: kody, włączenie, wiadomości, kolejka. */
create function private.adm_move_order(d uuid, o uuid, next text, said text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x public.stand_orders;
  s text;
  c text;
  link jsonb;
  n integer := 0;
begin
  select * into x from public.stand_orders y where y.id = o for update;
  if not coalesce(next = any (case x.status when 'requested' then array['accepted', 'cancelled'] when 'accepted' then array['shipped', 'cancelled'] when 'shipped' then array['delivered'] end), false) then
    perform private.not_allowed('state');
  end if;
  link := jsonb_build_object('to', 'biz_stands', 'venueId', x.venue_id);
  perform private.adm_set(d, 'stand_orders', o::text, jsonb_build_object('status', next, 'updated_at', now(),
    'reason', case when next = 'cancelled' then said else x.reason end, 'cancelled_by', case when next = 'cancelled' then 'admin' else x.cancelled_by end));
  if next = 'accepted' then
    while n < x.quantity loop
      c := private.code(8);
      insert into public.stands (venue_id, type, code, active, order_id) values (x.venue_id, 'stand', c, false, o) on conflict (code) do nothing returning id::text into s;
      if found then
        n := n + 1;
        perform private.adm_made(d, 'stands', s);
      end if;
    end loop;
    perform private.notify_team(x.venue_id, 'biz_stand_accepted', '{}', link, true);
  elsif next = 'shipped' then
    perform private.adm_set(d, 'stands', y.id::text, '{"active":true}') from public.stands y where y.order_id = o;
    perform private.notify_team(x.venue_id, 'biz_stand_shipped', (select jsonb_build_object('venue', v.name, 'text', coalesce(x.tracking, '')) from public.venues v where v.id = x.venue_id), link, true);
  elsif next = 'cancelled' then
    perform private.adm_drop(d, 'stands', y.id::text) from public.stands y where y.order_id = o;
    perform private.notify_team(x.venue_id, 'biz_stand_cancelled', (select jsonb_build_object('venue', v.name, 'text', coalesce(said, '')) from public.venues v where v.id = x.venue_id), link, true);
  end if;
  perform private.queue_close('stand_order', o::text);
  -- Wpłata przyszła przed przyjęciem: zamówienie od razu wraca do kolejki, gotowe do wysłania.
  if next = 'accepted' and x.paid then
    s := private.queue_add('stand_order', o::text, x.venue_id, null)::text;
    perform private.adm_made(d, 'queue_items', s);
  end if;
end $$;

/* ════════════════════════════════════════════════════════════════ kolejka ═══ */

/** Wniosek, o którym mówi sprawa. */
create function private.adm_application(q public.queue_items) returns public.venue_applications
language sql stable security definer set search_path = '' as $$
  select a.* from public.venue_applications a
   where a.id::text = q.ref_id or (a.venue_id = q.venue_id and a.status = 'open'
     and (a.kind = 'claim') = (q.kind = 'venue_claim') and (q.kind = 'venue' or a.user_id = q.person_id))
   order by a.id::text = q.ref_id desc, a.created_at desc limit 1;
$$;

/** Treść zgłoszenia taka, jaka jest teraz. Nic = nikt jej już nie znajdzie. */
create function private.adm_reported(target text, i text, out said text, out photo jsonb, out venue text, out person uuid, out is_there boolean)
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.to_id(i);
begin
  case target
    when 'venue' then
      select concat_ws(E'\n', x.name, nullif(x.about ->> 'pl', '')), (select f.photo from public.venue_photos f where f.venue_id = x.id order by f.pos, f.created_at limit 1), x.id
        into said, photo, venue from public.venues x where x.id = i;
    when 'offer' then
      select concat_ws(E'\n', nullif(x.title ->> 'pl', ''), nullif(x.terms ->> 'pl', '')), x.photo, x.venue_id into said, photo, venue from public.offers x where x.id = u;
    when 'event' then
      select concat_ws(E'\n', nullif(coalesce(x.title ->> 'pl', x.title_pl), ''), nullif(x.about ->> 'pl', '')), x.cover, x.venue_id into said, photo, venue from public.events x where x.id = u;
    when 'story' then
      select nullif(x.text ->> 'pl', ''), x.photo, x.venue_id into said, photo, venue from public.stories x where x.id = u;
    when 'review' then
      select x.text, x.venue_id, x.user_id into said, venue, person from public.reviews x where x.id = u and x.removed_at is null;
    when 'room_message' then
      select case when x.type = 'text' and x.removed_at is null then x.text end, x.user_id into said, person from public.room_messages x where x.id = u;
    when 'room_photo' then
      select x.photo, x.user_id into photo, person from public.room_photos x where x.id = u;
    when 'person' then
      select private.adm_mask_name(x.name), x.id into said, person from public.profiles x where x.id = u;
  end case;
  is_there := found;
end $$;

create function private.adm_queue_view(q public.queue_items) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  head jsonb := jsonb_build_object('id', q.id, 'at', private.iso(q.at), 'dueAt', private.iso(q.due_at), 'kind', q.kind);
  a public.venue_applications;
  c public.report_cases;
  r public.reports;
  w record;
  o jsonb;
begin
  case q.kind
    when 'venue', 'venue_claim' then
      a := private.adm_application(q);
      return head || jsonb_build_object('venue', private.biz_venue(q.venue_id, 'owner'),
        'contact', jsonb_build_object('phone', private.adm_mask_phone(a.phone), 'message', coalesce(a.message, ''), 'document', a.document));
    when 'venue_change' then
      return head || jsonb_build_object('venue', private.biz_venue(q.venue_id, 'owner'));
    when 'report' then
      select * into c from public.report_cases x where x.id::text = q.ref_id;
      select * into r from public.reports x where x.case_id = c.id order by x.at, x.id limit 1;
      select * into w from private.adm_reported(c.target, c.target_id);
      return head || jsonb_build_object('report', jsonb_build_object('target', c.target, 'targetId', c.target_id, 'reason', r.reason, 'message', r.message,
        'text', w.said, 'photo', w.photo, 'venue', private.venue_ref(w.venue),
        'count', greatest(1, (select count(*) from public.reports x where x.case_id = c.id)),
        'contacts', (select coalesce(jsonb_agg(private.adm_mask_email(e) order by e), '[]') from (select distinct x.email as e from public.reports x where x.case_id = c.id and x.email is not null) s)));
    when 'stand_order' then
      o := private.adm_order(q.ref_id::uuid);
      return head || jsonb_build_object('order', o || jsonb_build_object('address', (o -> 'address') || jsonb_build_object(
        'name', private.adm_mask_name(o #>> '{address,name}'), 'phone', private.adm_mask_phone(o #>> '{address,phone}'))));
    when 'billing' then
      return head || (select jsonb_build_object('venue', private.venue_ref(x.venue_id), 'request', jsonb_build_object('id', x.id, 'plan', x.plan, 'period', x.period,
          'priceGrosze', x.price_grosze, 'invoice', x.invoice || jsonb_build_object('email', private.adm_mask_email(x.invoice ->> 'email')), 'status', x.status,
          'createdAt', private.iso(x.created_at), 'reason', x.reason))
        from public.billing_requests x where x.id::text = q.ref_id);
    when 'account_deletion' then
      return head || jsonb_build_object('person', private.adm_masked(private.to_id(q.ref_id)),
        'venues', (select coalesce(jsonb_agg(private.venue_ref(x) order by x), '[]') from private.adm_only_owner(private.to_id(q.ref_id)) x));
  end case;
end $$;

/** Otwarte sprawy, których wiersz jeszcze istnieje. */
create function private.adm_open_queue() returns setof public.queue_items
language sql stable security definer set search_path = '' as $$
  select q.* from public.queue_items q
   where q.status = 'open' and case q.kind
     when 'report' then exists (select 1 from public.report_cases c join public.reports r on r.case_id = c.id where c.id = private.to_id(q.ref_id))
     when 'stand_order' then exists (select 1 from public.stand_orders o where o.id = private.to_id(q.ref_id))
     when 'billing' then exists (select 1 from public.billing_requests b where b.id = private.to_id(q.ref_id))
     when 'account_deletion' then exists (select 1 from public.profiles p where p.id = private.to_id(q.ref_id))
     else exists (select 1 from public.venues v where v.id = q.venue_id) end;
$$;

create function public.api_admin_queue_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  all_kinds constant text[] := array['venue', 'venue_claim', 'venue_change', 'report', 'stand_order', 'billing', 'account_deletion'];
  kinds text[] := private.a_enums(p, 'kinds', all_kinds);
  g record;
begin
  perform private.ok();
  select * into g from private.page(array(
    select q.id::text from private.adm_open_queue() q where coalesce(cardinality(kinds), 0) = 0 or q.kind = any (kinds)
     order by q.due_at nulls last, q.at, q.id), p);
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(private.adm_queue_view(q) order by o), '[]') from unnest(g.page) with ordinality u(i, o) join public.queue_items q on q.id = u.i::uuid),
    'cursor', g.cursor,
    'counts', (select jsonb_object_agg(k, (select count(*) from private.adm_open_queue() q where q.kind = k)) from unnest(all_kinds) k));
end $$;
select private.expose('admin.queue.list', 'user');

create function private.adm_log_matter(me uuid, q public.queue_items, action text, note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  case q.kind
    when 'account_deletion' then
      perform private.adm_log_person(me, action, private.to_id(q.ref_id), note);
    when 'stand_order', 'billing' then
      perform private.audit(me, action, q.kind, q.ref_id, coalesce((select v.name from public.venues v where v.id = q.venue_id), ''), nullif(note, ''));
    when 'report' then
      perform private.audit(me, action, 'report', q.ref_id, coalesce((select c.target from public.report_cases c where c.id::text = q.ref_id), ''), nullif(note, ''));
    else
      perform private.adm_log_venue(me, action, q.venue_id, note);
  end case;
end $$;

/** Zmiany jednej decyzji. Blokady ma już ten, kto woła. */
create function private.adm_decide(q public.queue_items, approve boolean, reason text, said text, undo_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d constant uuid := q.id;
  verdict constant text := case when approve then 'accepted' else 'rejected' end;
  v public.venues;
  a public.venue_applications;
  other public.venue_applications;
  c public.report_cases;
  b public.billing_requests;
  o public.stand_orders;
  w record;
  since timestamptz;
  until timestamptz;
  made text;
  who uuid;
begin
  select * into v from public.venues x where x.id = q.venue_id;
  case q.kind
    when 'venue' then
      a := private.adm_application(q);
      if v.status = 'suspended' and approve then
        perform private.adm_restore(d, v.id);
        return;
      end if;
      if a.id is not null then
        perform private.adm_set(d, 'venue_applications', a.id::text, jsonb_build_object('status', verdict, 'decided_at', now(), 'reason', reason, 'text', said));
      end if;
      if approve then
        perform private.adm_set(d, 'venues', v.id, jsonb_build_object('status', 'verified', 'statement_reason', null, 'statement_text', null, 'statement_at', null,
          'public_since', coalesce(v.public_since, now())));
        perform private.notify_team(v.id, 'biz_venue_verified', jsonb_build_object('venue', v.name), jsonb_build_object('to', 'biz_today', 'venueId', v.id), true);
      elsif v.status = 'suspended' then
        perform private.adm_suspend(d, v.id, reason, said);
      else
        perform private.adm_set(d, 'venues', v.id, jsonb_build_object('status', 'rejected', 'statement_reason', reason, 'statement_text', said, 'statement_at', now()));
        perform private.notify_team(v.id, 'biz_venue_rejected', private.adm_because(reason, said, v.id), jsonb_build_object('to', 'biz_venue', 'venueId', v.id), true);
      end if;

    when 'venue_claim' then
      a := private.adm_application(q);
      if a.id is null then
        perform private.not_found();
      end if;
      perform private.adm_set(d, 'venue_applications', a.id::text, jsonb_build_object('status', verdict, 'decided_at', now(), 'reason', reason, 'text', said));
      if not approve then
        perform private.notify(a.user_id, 'biz_venue_rejected', private.adm_because(reason, said, v.id), jsonb_build_object('to', 'biz_venue', 'venueId', v.id), v.id);
        return;
      end if;
      select m.id::text into made from public.venue_members m where m.venue_id = v.id and m.user_id = a.user_id;
      if made is not null then
        perform private.adm_set(d, 'venue_members', made, '{"role":"owner"}');
      else
        insert into public.venue_members (venue_id, user_id, role) values (v.id, a.user_id, 'owner') returning id::text into made;
        perform private.adm_made(d, 'venue_members', made);
      end if;
      perform private.notify(a.user_id, 'biz_venue_verified', jsonb_build_object('venue', v.name), jsonb_build_object('to', 'biz_today', 'venueId', v.id), v.id);
      -- Właściciel się znalazł, więc pozostałe prośby o ten lokal też dostają odpowiedź.
      for other in select x.* from public.venue_applications x where x.venue_id = v.id and x.kind = 'claim' and x.status = 'open' order by x.created_at loop
        perform private.adm_set(d, 'venue_applications', other.id::text, jsonb_build_object('status', 'rejected', 'decided_at', now(), 'reason', 'no_proof'));
        perform private.notify(other.user_id, 'biz_venue_rejected', private.adm_because('no_proof', '', v.id), jsonb_build_object('to', 'biz_venue', 'venueId', v.id), v.id);
        perform private.adm_set(d, 'queue_items', x.id::text, jsonb_build_object('status', 'closed', 'decided_at', now()))
           from public.queue_items x where x.kind = 'venue_claim' and x.status = 'open' and (x.ref_id = other.id::text or (x.venue_id = v.id and x.person_id = other.user_id));
      end loop;

    when 'venue_change' then
      perform private.adm_set(d, 'venues', v.id, '{"pending_name":null,"pending_address":null,"pending_lat":null,"pending_lng":null}'::jsonb || case when approve
        then jsonb_build_object('name', coalesce(v.pending_name, v.name), 'address', coalesce(v.pending_address, v.address), 'lat', coalesce(v.pending_lat, v.lat), 'lng', coalesce(v.pending_lng, v.lng))
        else '{}' end);
      perform private.notify_team(v.id, case when approve then 'biz_change_accepted' else 'biz_change_rejected' end,
        case when approve then jsonb_build_object('venue', coalesce(v.pending_name, v.name)) else private.adm_because(reason, said, v.id) end,
        jsonb_build_object('to', 'biz_venue', 'venueId', v.id), true);

    when 'report' then
      select * into c from public.report_cases x where x.id::text = q.ref_id;
      perform private.adm_set(d, 'report_cases', c.id::text, jsonb_build_object('status', verdict));
      -- „Błędne dane” poprawia się ręcznie, nic nie znika.
      if approve and (select x.reason from public.reports x where x.case_id = c.id order by x.at, x.id limit 1) is distinct from 'wrong_info' then
        select * into w from private.adm_reported(c.target, c.target_id);
        if w.is_there and c.target = 'venue' then
          if (select x.status <> 'suspended' and x.removed_at is null from public.venues x where x.id = c.target_id) then
            perform private.adm_suspend(d, c.target_id, reason, said);
          end if;
        elsif w.is_there and c.target = 'person' then
          perform private.adm_block(d, w.person, reason, said);
        elsif w.is_there then
          if c.target = 'room_photo' then
            perform private.adm_drop(d, 'room_photos', c.target_id);
          else
            perform private.adm_set(d, case c.target when 'offer' then 'offers' when 'event' then 'events' when 'story' then 'stories' when 'review' then 'reviews' else 'room_messages' end,
              c.target_id, jsonb_build_object('removed_at', now()));
          end if;
          for who in select w.person where w.person is not null union
              select m.user_id from public.venue_members m where w.person is null and m.venue_id = w.venue and m.role = 'owner' loop
            perform private.notify(who, 'content_removed', private.adm_because(reason, said), '{"to":"inbox"}');
          end loop;
        end if;
      end if;
      for who in select distinct x.user_id from public.reports x where x.case_id = c.id and x.user_id is not null loop
        perform private.notify(who, case when approve then 'report_accepted' else 'report_rejected' end, jsonb_build_object('text', coalesce(said, '')), '{"to":"inbox"}');
      end loop;

    when 'stand_order' then
      select * into o from public.stand_orders x where x.id::text = q.ref_id;
      perform private.adm_move_order(d, o.id, case when not approve then 'cancelled' when o.status = 'requested' then 'accepted' else 'shipped' end, said);

    when 'billing' then
      select * into b from public.billing_requests x where x.id::text = q.ref_id for update;
      perform private.adm_set(d, 'billing_requests', b.id::text, jsonb_build_object('status', verdict, 'decided_at', now(), 'reason', said));
      if approve then
        -- Opłacony czas rusza teraz albo po tym, który już jest opłacony.
        select max(x.ends_at) into since from public.plan_periods x
         where x.venue_id = v.id and x.closed_at is null and x.ends_at > now() and x.plan = b.plan and x.by = 'paid';
        until := ((coalesce(since, now()) at time zone v.timezone) + make_interval(months => case b.period when 'year' then 12 else 1 end)) at time zone v.timezone;
        perform private.adm_plan(d, v.id, b.plan, until, case b.period when 'year' then round(b.price_grosze / 12.0)::integer else b.price_grosze end);
      else
        perform private.notify_team(v.id, 'biz_plan_rejected', jsonb_build_object('venue', v.name, 'plan', upper(b.plan), 'text', said),
          jsonb_build_object('to', 'biz_plan', 'venueId', v.id), true);
      end if;

    when 'account_deletion' then
      -- Zegar usuwa konto, gdy miną sekundy na „Cofnij”.
      perform private.adm_set(d, 'profiles', q.ref_id, jsonb_build_object('deletion_at', coalesce((select x.deletion_at from public.profiles x where x.id = private.to_id(q.ref_id)), q.at),
        'deletion_due_at', undo_until));
  end case;
end $$;

create function private.adm_lock_matter(i uuid) returns public.queue_items
language plpgsql security definer set search_path = '' as $$
declare
  q public.queue_items;
  c public.report_cases;
  w record;
  who uuid;
  v text;
begin
  select * into q from public.queue_items x where x.id = i;
  if q.id is null then
    perform private.not_found();
  end if;
  who := case when q.kind = 'account_deletion' then private.to_id(q.ref_id) end;
  v := q.venue_id;
  if q.kind = 'report' then
    select * into c from public.report_cases x where x.id::text = q.ref_id;
    select * into w from private.adm_reported(c.target, c.target_id);
    who := w.person;
    v := coalesce(v, w.venue);
  end if;
  perform private.lock_person(who);
  perform private.lock_venue(v);
  select * into q from public.queue_items x where x.id = i for update;
  if q.id is null then
    perform private.not_found();
  end if;
  return q;
end $$;

create function public.api_admin_queue_decide(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.queue.decide', p);
  approve boolean := private.a_bool(p, 'approve', true);
  q public.queue_items;
  s record;
  undo timestamptz := now() + make_interval(secs => private.cfg_int('limits', 'undoSeconds'));
begin
  if done is not null then
    return done;
  end if;
  perform private.ok();
  q := private.adm_lock_matter(private.to_id(p ->> 'itemId'));
  if q.status <> 'open' or not exists (select 1 from private.adm_open_queue() x where x.id = q.id) then
    perform private.conflict('changed', q.id::text);
  end if;
  if q.kind = 'account_deletion' and not approve then
    perform private.not_allowed('state');
  end if;
  select null::text as reason, null::text as said into s;
  if not approve or q.kind = 'report' then
    select * into s from private.adm_statement(p);
  end if;
  -- Najpierw dziennik: cofnięta decyzja też zapadła.
  perform private.adm_log_matter(me, q, 'admin.queue.decide', s.said);
  update public.queue_items x set status = case when approve then 'approved' else 'rejected' end, decided_at = now(), decided_by = me,
      reason = s.reason, text = s.said, undo_until = undo, undone_at = null, before = '[]' where x.id = q.id;
  perform set_config('tapi.decision', q.id::text, true), set_config('tapi.decision_until', undo::text, true);
  perform private.adm_decide(q, approve, s.reason, s.said, undo);
  perform set_config('tapi.decision', '', true);
  return private.once_done(me, 'admin.queue.decide', p, jsonb_build_object('decisionId', q.id, 'undoUntil', private.iso(undo)));
end $$;
select private.expose('admin.queue.decide', 'user');

create function public.api_admin_queue_undo(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.queue.undo', p);
  q public.queue_items;
  e jsonb;
begin
  if done is not null then
    return done;
  end if;
  q := private.adm_lock_matter(private.to_id(p ->> 'decisionId'));
  if q.status not in ('approved', 'rejected') then
    perform private.not_found();
  elsif q.undo_until is null or q.undo_until <= now() then
    perform private.conflict('too_late');
  end if;
  begin
    for e in select x from jsonb_array_elements(coalesce(q.before, '[]')) with ordinality u(x, i) order by i desc loop
      if e ? 'set' then
        perform private.adm_set(null, e ->> 't', e ->> 'id', e -> 'set');
      elsif e ? 'row' then
        execute format('insert into public.%1$I select r.* from jsonb_populate_record(null::public.%1$I, $1) r', e ->> 't') using e -> 'row';
      else
        perform private.adm_drop(null, e ->> 't', e ->> 'id');
      end if;
    end loop;
    update public.queue_items x set status = 'open', decided_at = null, decided_by = null, reason = null, text = null, undo_until = null, undone_at = now(), before = null where x.id = q.id;
  exception when unique_violation or foreign_key_violation then
    -- W tych sekundach ktoś już zbudował na tej decyzji coś nowego.
    perform private.conflict('changed', q.id::text);
  end;
  delete from public.notifications n where n.decision_id = q.id and n.visible_at > now();
  perform private.adm_log_matter(me, q, 'admin.queue.undo', null);
  return private.once_done(me, 'admin.queue.undo', p, '{"ok":true}');
end $$;
select private.expose('admin.queue.undo', 'user');

/** Dane do zadzwonienia albo napisania w jednej sprawie, bez maski. Liczy się i zostaje w dzienniku jak odsłonięcie osoby. */
create function public.api_admin_queue_reveal(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  q public.queue_items;
  name text;
  phone text;
  emails text[] := '{}';
begin
  select * into q from private.adm_open_queue() x where x.id::text = p ->> 'itemId';
  if q.id is null then
    perform private.not_found();
  end if;
  perform private.lock_person(me);
  perform private.rate_take('reveal', me::text, private.cfg_int('limits', 'revealsPerDay'), interval '1 day', 'requests');
  perform private.adm_log_matter(me, q, 'admin.queue.reveal', null);
  case q.kind
    when 'venue', 'venue_claim' then
      phone := nullif((private.adm_application(q)).phone, '');
    when 'report' then
      emails := array(select distinct x.email from public.reports x where x.case_id::text = q.ref_id and x.email is not null order by 1);
    when 'stand_order' then
      select o.address ->> 'name', o.address ->> 'phone' into name, phone from public.stand_orders o where o.id::text = q.ref_id;
    when 'billing' then
      emails := array(select b.invoice ->> 'email' from public.billing_requests b where b.id::text = q.ref_id and b.invoice ->> 'email' is not null);
    else null;
  end case;
  return jsonb_build_object('name', name, 'phone', phone, 'emails', emails);
end $$;
select private.expose('admin.queue.reveal', 'user');

/* ═════════════════════════════════════════════════════════════════ lokale ═══ */

create function private.adm_last_tap(v text) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(t.at) from public.taps t where t.venue_id = v and not t.test;
$$;

/** Płaci albo próbuje, a od dawna nikt nie stuknął: trzeba zadzwonić. */
create function private.adm_quiet(v text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venues x where x.id = v and x.status = 'verified' and x.removed_at is null and private.plan_of(x.id) <> 'base'
    and coalesce(private.adm_last_tap(x.id), x.public_since, x.created_at) < now() - make_interval(days => private.cfg_int('limits', 'quietVenueDays')));
$$;

/** Okres, który działa teraz. */
create function private.adm_period(v text) returns public.plan_periods
language sql stable security definer set search_path = '' as $$
  select x.* from public.plan_periods x where x.venue_id = v and x.closed_at is null and x.starts_at <= now() and x.ends_at > now()
   order by x.plan = 'vip' desc, x.starts_at desc limit 1;
$$;

create function private.adm_venue_row(v text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.venue_ref(v) || jsonb_build_object('status', x.status, 'hidden', x.hidden, 'plan', n.plan,
      'planBy', case when n.plan = 'base' then 'free' else coalesce((private.adm_period(v)).by, 'paid') end,
      'hasOwner', exists (select 1 from public.venue_members m where m.venue_id = v and m.role = 'owner'),
      'taps30', (select count(*) from public.taps t where t.venue_id = v and not t.test and t.at > now() - interval '30 days'),
      'lastTapAt', private.iso(private.adm_last_tap(v)))
    from public.venues x, lateral (select private.plan_of(v) as plan) n where x.id = v;
$$;

create function private.adm_venue_view(v text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object('venue', private.biz_venue(v, 'owner'), 'plan', private.plan_state(v),
    'owners', (select coalesce(jsonb_agg(private.adm_masked(m.user_id) order by m.since, m.id), '[]') from public.venue_members m where m.venue_id = v and m.role = 'owner'),
    'stands', (select coalesce(jsonb_agg(private.stand_view(s.id) order by s.created_at, s.id), '[]') from public.stands s where s.venue_id = v),
    'history', private.adm_history(v));
end $$;

create function public.api_admin_venues_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  q text := left(coalesce(p ->> 'q', ''), 200);
  words text[] := array(select w from regexp_split_to_table(private.bare(q), '\s+') w where w <> '');
  wanted text := private.a_enum(p, 'status', array['draft', 'pending', 'verified', 'rejected', 'suspended'], false);
  plan text := private.a_enum(p, 'plan', array['base', 'pro', 'vip'], false);
  quiet boolean := coalesce(private.a_bool(p, 'quiet'), false);
  g record;
begin
  perform private.ok();
  select * into g from private.page(array(
    select v.id from public.venues v
     where v.removed_at is null
       and (wanted is null or v.status = wanted)
       and (v.id = q or not exists (select 1 from unnest(words) w where strpos(private.bare(v.name || ' ' || coalesce(v.address, '')), w) = 0))
       and (plan is null or private.plan_of(v.id) = plan)
       and (not quiet or private.adm_quiet(v.id))
     order by private.bare(v.name), v.id), p);
  return jsonb_build_object('cursor', g.cursor,
    'items', (select coalesce(jsonb_agg(private.adm_venue_row(i) order by o), '[]') from unnest(g.page) with ordinality u(i, o)));
end $$;
select private.expose('admin.venues.list', 'user');

create function public.api_admin_venues_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin();
begin
  return private.adm_venue_view((private.adm_venue(p)).id);
end $$;
select private.expose('admin.venues.get', 'user');

create function public.api_admin_venues_create(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.venues.create', p);
  name text := private.a_line(p, 'name', private.cfg_int('text', 'venueName'), true);
  address text := private.a_line(p, 'address', private.cfg_int('text', 'address'), true);
  kind text := private.a_enum(p, 'kind', array['cafe', 'sweets', 'restaurant', 'bar', 'club', 'culture', 'shop', 'beauty', 'stay', 'other']);
  sure boolean := coalesce(private.a_bool(p, 'notDuplicate'), false);
  pin record;
  squeezed text;
  same text;
  v text := gen_random_uuid()::text;
  base text;
  made_slug text;
  n integer := 1;
begin
  if done is not null then
    return done;
  end if;
  select * into pin from private.adm_pin(p);
  perform private.ok();
  -- Dwa takie same lokale naraz: drugi czeka i dostaje „już jest”.
  perform pg_advisory_xact_lock(hashtextextended('tapi.venue_names', 0));
  squeezed := regexp_replace(private.bare(name), '[^a-z0-9]+', '', 'g');
  if not sure then
    select x.id into same from public.venues x
     where x.status = 'verified' and not x.hidden and x.removed_at is null and regexp_replace(private.bare(x.name), '[^a-z0-9]+', '', 'g') = squeezed
       and private.dist(x.lat, x.lng, pin.lat, pin.lng) <= 300 limit 1;
    if same is not null then
      perform private.conflict('duplicate_venue', same);
    end if;
  end if;
  base := coalesce(nullif(left(btrim(regexp_replace(private.bare(name), '[^a-z0-9]+', '-', 'g'), '-'), 50), ''), 'lokal');
  made_slug := base;
  while exists (select 1 from public.venues x where x.slug = made_slug or x.id = made_slug) loop
    n := n + 1;
    made_slug := base || '-' || n;
  end loop;
  insert into public.venues (id, slug, name, kind, cat, cat_label, address, lat, lng, timezone, status, public_since, verification_status)
  values (v, made_slug, name, kind, (case when kind in ('cafe', 'sweets') then 'kawa' when kind in ('bar', 'club') then 'noc' when kind = 'restaurant' then 'gastro' else 'event' end)::public.venue_cat,
    kind, address, pin.lat, pin.lng, private.cfg_text('city', 'timezone'), 'verified', now(), 'VERIFIED');
  insert into public.booking_settings (venue_id) values (v) on conflict do nothing;
  loop
    insert into public.stands (venue_id, type, code) values (v, 'qr', private.code(8)) on conflict (code) do nothing;
    exit when found;
  end loop;
  perform private.adm_log_venue(me, 'admin.venues.create', v);
  return private.once_done(me, 'admin.venues.create', p, private.biz_venue(v, 'owner'));
end $$;
select private.expose('admin.venues.create', 'user');

create function public.api_admin_venues_suspend(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  v public.venues;
  s record;
begin
  perform private.throttle(me);
  v := private.adm_venue(p, true);
  select * into s from private.adm_statement(p);
  if v.status <> 'suspended' then
    if v.status <> 'verified' then
      perform private.not_allowed('state');
    end if;
    perform private.adm_suspend(null, v.id, s.reason, s.said);
    perform private.adm_log_venue(me, 'admin.venues.suspend', v.id, s.said);
  end if;
  return private.adm_venue_view(v.id);
end $$;
select private.expose('admin.venues.suspend', 'user');

create function public.api_admin_venues_restore(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  v public.venues;
begin
  perform private.throttle(me);
  v := private.adm_venue(p, true);
  if v.status <> 'verified' then
    if v.status <> 'suspended' then
      perform private.not_allowed('state');
    end if;
    perform private.adm_restore(null, v.id);
    -- Odwołanie właśnie dostało odpowiedź.
    perform private.queue_close('venue', v.id);
    perform private.adm_log_venue(me, 'admin.venues.restore', v.id);
  end if;
  return private.adm_venue_view(v.id);
end $$;
select private.expose('admin.venues.restore', 'user');

create function public.api_admin_venues_set_plan(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  v public.venues;
  now_on public.plan_periods;
  next text;
  month integer;
  words text;
  until timestamptz;
  r text;
begin
  perform private.throttle(me);
  v := private.adm_venue(p, true);
  next := private.a_enum(p, 'plan', array['base', 'pro', 'vip']);
  month := private.a_int(p, 'monthGrosze', 0, 10000000);
  words := private.a_text(p, 'note', private.cfg_int('text', 'reason'));
  until := private.a_at(p, 'until', coalesce(next, 'base') <> 'base');
  if next = 'base' then
    if p ->> 'until' is not null then perform private.bad('until', 'format'); end if;
    if month > 0 then perform private.bad('monthGrosze', 'too_big'); end if;
  elsif until <= now() then
    perform private.bad('until', 'in_past');
  end if;
  perform private.ok();
  now_on := private.adm_period(v.id);
  if coalesce(now_on.plan, 'base') = next and (next = 'base' or (now_on."by" = 'paid' and now_on.month_grosze = month
      and date_trunc('milliseconds', now_on.ends_at) = date_trunc('milliseconds', until))) then
    return private.adm_venue_view(v.id);
  end if;
  perform private.adm_plan(null, v.id, next, until, month, words);
  if next <> 'base' then
    -- Prośba o ten plan jest już załatwiona.
    for r in update public.billing_requests x set status = 'accepted', decided_at = now()
        where x.venue_id = v.id and x.status = 'open' and x.plan = next returning x.id::text loop
      perform private.queue_close('billing', r);
    end loop;
  end if;
  perform private.adm_log_venue(me, 'admin.venues.setPlan', v.id, concat_ws('. ', upper(next), words));
  return private.adm_venue_view(v.id);
end $$;
select private.expose('admin.venues.setPlan', 'user');

/* ══════════════════════════════════════════════════════════════════ ludzie ═══ */

create function private.adm_person_row(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.adm_masked(who) || jsonb_build_object('createdAt', private.iso(p.created_at), 'lastSeenAt', private.iso(p.last_seen_at),
      'isAdmin', private.is_admin(who), 'blocked', p.blocked_at is not null, 'balance', private.balance(who),
      'visits', (select count(*) from public.taps t where t.user_id = who and not t.test),
      'venues', (select count(*) from public.venue_members m join public.venues v on v.id = m.venue_id where m.user_id = who and v.removed_at is null))
    from public.profiles p where p.id = who;
$$;

create function private.adm_person_view(who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.adm_person_row(who) || jsonb_build_object(
    'statement', (select case when x.blocked_at is null then null else jsonb_build_object('reason', coalesce(x.blocked_reason, 'other'), 'text', coalesce(x.blocked_text, ''),
      'at', private.iso(x.blocked_at)) end from public.profiles x where x.id = who),
    'level', private.level_for((select coalesce(sum(l.points), 0)::integer from public.points_ledger l where l.user_id = who and l.reason in ('visit', 'first_visit', 'streak'))) -> 'level',
    -- W których lokalach ktoś był, to nie sprawa admina.
    'ledger', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', private.iso(l.at), 'points', l.points, 'reason', l.reason, 'note', l.note, 'venue', null) order by l.at desc, l.seq desc), '[]')
      from (select y.* from public.points_ledger y where y.user_id = who order by y.at desc, y.seq desc limit 20) l),
    'venueList', (select coalesce(jsonb_agg(private.biz_venue_ref(s.v, s.role, s.access) order by s.since), '[]') from (
      select m.venue_id as v, m.role, 'active' as access, m.since from public.venue_members m where m.user_id = who
      union all
      select a.venue_id, 'owner', case a.status when 'open' then 'waiting' else 'refused' end, a.created_at
        from (select distinct on (x.venue_id) x.* from public.venue_applications x where x.user_id = who and x.kind = 'claim' order by x.venue_id, x.created_at desc) a
       where a.status in ('open', 'rejected') and not exists (select 1 from public.venue_members m where m.venue_id = a.venue_id and m.user_id = who)
      ) s join public.venues v on v.id = s.v and v.removed_at is null),
    'reportsMade', (select count(*) from public.reports r where r.user_id = who),
    'reportsAgainst', (select count(*) from public.reports r join public.report_cases c on c.id = r.case_id where case c.target
      when 'person' then c.target_id = who::text
      when 'review' then exists (select 1 from public.reviews x where x.id = private.to_id(c.target_id) and x.user_id = who)
      when 'room_message' then exists (select 1 from public.room_messages x where x.id = private.to_id(c.target_id) and x.user_id = who)
      when 'room_photo' then exists (select 1 from public.room_photos x where x.id = private.to_id(c.target_id) and x.user_id = who)
      else false end),
    'history', private.adm_history(who::text));
end $$;

create function public.api_admin_people_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  q text := btrim(left(coalesce(p ->> 'q', ''), 254));
  only_these text := private.a_enum(p, 'only', array['admins', 'blocked', 'owners'], false);
  g record;
begin
  perform private.ok();
  -- Osobę znajduje tylko to, co ktoś już wie: cały adres, numer albo początek imienia. Nigdy kawałek adresu.
  select * into g from private.page(array(
    select x.id::text from public.profiles x
     where (q = '' or x.id::text = lower(q) or lower(x.email) = lower(q) or (strpos(q, '@') = 0 and starts_with(private.bare(x.name), private.bare(q))))
       and case only_these when 'admins' then private.is_admin(x.id) when 'blocked' then x.blocked_at is not null
         when 'owners' then exists (select 1 from public.venue_members m join public.venues v on v.id = m.venue_id where m.user_id = x.id and m.role = 'owner' and v.removed_at is null)
         else true end
     order by x.created_at desc, x.id desc), p);
  return jsonb_build_object('cursor', g.cursor,
    'items', (select coalesce(jsonb_agg(private.adm_person_row(i::uuid) order by o), '[]') from unnest(g.page) with ordinality u(i, o)));
end $$;
select private.expose('admin.people.list', 'user');

create function public.api_admin_people_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin();
begin
  return private.adm_person_view(private.adm_who(p));
end $$;
select private.expose('admin.people.get', 'user');

create function public.api_admin_people_reveal(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  who uuid := private.adm_who(p);
  words text := private.a_text(p, 'reason', private.cfg_int('text', 'reason'), true);
begin
  perform private.ok();
  perform private.lock_person(me);
  perform private.rate_take('reveal', me::text, private.cfg_int('limits', 'revealsPerDay'), interval '1 day', 'requests');
  perform private.adm_log_person(me, 'admin.people.reveal', who, words);
  return (select jsonb_build_object('name', coalesce(x.name, ''), 'email', coalesce(x.email, '')) from public.profiles x where x.id = who);
end $$;
select private.expose('admin.people.reveal', 'user');

create function public.api_admin_people_adjust_points(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.people.adjustPoints', p);
  who uuid;
  n integer;
  words text;
  have integer;
  shown text;
begin
  if done is not null then
    return done;
  end if;
  who := private.adm_who(p, true);
  n := private.a_int(p, 'points', -10000, 10000);
  if n = 0 then
    perform private.bad('points', 'required');
  end if;
  words := private.a_text(p, 'reason', private.cfg_int('text', 'reason'), true);
  perform private.ok();
  have := private.balance(who);
  if have + n < 0 then
    perform private.fail('no_points', jsonb_build_object('need', -n, 'have', have));
  end if;
  shown := to_char(n, 'FMSG999999');
  insert into public.points_ledger (user_id, points, reason, note) values (who, n, 'adjust', words);
  perform private.notify(who, 'points_adjusted', jsonb_build_object('points', shown, 'text', words), '{"to":"points"}');
  perform private.adm_log_person(me, 'admin.people.adjustPoints', who, shown || '. ' || words);
  return private.once_done(me, 'admin.people.adjustPoints', p, private.adm_person_view(who));
end $$;
select private.expose('admin.people.adjustPoints', 'user');

create function public.api_admin_people_block(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  who uuid;
  s record;
begin
  perform private.throttle(me);
  who := private.adm_who(p, true);
  select * into s from private.adm_statement(p);
  if exists (select 1 from public.profiles x where x.id = who and x.blocked_at is null) then
    perform private.adm_block(null, who, s.reason, s.said);
    perform private.adm_log_person(me, 'admin.people.block', who, s.said);
  end if;
  return private.adm_person_view(who);
end $$;
select private.expose('admin.people.block', 'user');

create function public.api_admin_people_unblock(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  who uuid;
begin
  perform private.throttle(me);
  who := private.adm_who(p, true);
  update public.profiles x set blocked_at = null, blocked_reason = null, blocked_text = null where x.id = who and x.blocked_at is not null;
  if found then
    perform private.adm_log_person(me, 'admin.people.unblock', who);
  end if;
  return private.adm_person_view(who);
end $$;
select private.expose('admin.people.unblock', 'user');

create function public.api_admin_people_set_admin(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  who uuid;
  wanted boolean;
begin
  perform private.throttle(me);
  who := private.adm_who(p, true);
  wanted := private.a_bool(p, 'isAdmin', true);
  perform private.ok();
  -- Dwóch adminów odbierających sobie rolę naraz nie może zostawić panelu bez nikogo.
  perform pg_advisory_xact_lock(hashtextextended('tapi.admins', 0));
  if private.is_admin(who) = wanted then
    return private.adm_person_view(who);
  end if;
  if wanted and exists (select 1 from public.profiles x where x.id = who and x.blocked_at is not null) then
    perform private.not_allowed('state');
  end if;
  if wanted then
    insert into public.app_admins (user_id, granted_by) values (who, me);
  else
    if not exists (select 1 from public.app_admins a join public.profiles x on x.id = a.user_id where a.user_id <> who and x.blocked_at is null) then
      perform private.conflict('last_one', who::text);
    end if;
    delete from public.app_admins a where a.user_id = who;
  end if;
  perform private.adm_log_person(me, 'admin.people.setAdmin', who, case when wanted then '+' else '−' end);
  return private.adm_person_view(who);
end $$;
select private.expose('admin.people.setAdmin', 'user');

/* ═════════════════════════════════════════════════════ wiadomości do gości ═══ */

create function private.adm_audience(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := case when jsonb_typeof(p -> 'audience') = 'object' then p -> 'audience' else '{}' end;
  locales text[] := private.a_enums(a, 'locales', array['pl', 'en', 'it'], 'audience.locales');
  interests text[] := private.a_enums(a, 'interests', array(select jsonb_object_keys(private.cfg('interests'))), 'audience.interests');
  days integer := private.a_int(a, 'quietDays', 1, 365, false, 'audience.quietDays');
  v text := nullif(a ->> 'visitedVenueId', '');
begin
  if p ? 'audience' and jsonb_typeof(p -> 'audience') not in ('object', 'null') then
    perform private.bad('audience', 'format');
  end if;
  if v is not null and not exists (select 1 from public.venues x where x.id = v) then
    perform private.bad('audience.visitedVenueId', 'unknown');
  end if;
  return jsonb_strip_nulls(jsonb_build_object('locales', case when cardinality(locales) > 0 then to_jsonb(locales) end,
    'interests', case when cardinality(interests) > 0 then to_jsonb(interests) end, 'visitedVenueId', v, 'quietDays', days));
end $$;

/** Kto by to dostał. Kto nie zgodził się na oferty, nie istnieje tu nawet jako liczba. */
create function private.adm_reached(a jsonb) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
   where p.offers_consent and p.blocked_at is null and p.terms_version is not null
     and (a -> 'locales' is null or a -> 'locales' ? p.locale)
     and (a -> 'interests' is null or p.interests && array(select jsonb_array_elements_text(a -> 'interests')))
     and (a ->> 'visitedVenueId' is null or exists (select 1 from public.taps t where t.user_id = p.id and not t.test and t.venue_id = a ->> 'visitedVenueId'))
     and (a -> 'quietDays' is null or not exists (select 1 from public.taps t where t.user_id = p.id and not t.test and t.at > now() - make_interval(days => (a ->> 'quietDays')::integer)));
$$;
create function private.adm_counts(a jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('people', count(*), 'pushes', count(*) filter (where exists (select 1 from public.push_tokens k where k.user_id = r)))
    from private.adm_reached(a) r;
$$;

/** Nigdy między 21:00 a 9:00: czeka do rana. */
create function private.adm_out_of_quiet(at timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := private.cfg_text('city', 'timezone');
  clock text := private.hhmm(at, tz);
  day date := (at at time zone tz)::date;
begin
  if clock >= private.cfg_text('limits', 'quietFrom') then
    return private.wall(day + 1, private.cfg_text('limits', 'quietTo'), tz);
  elsif clock < private.cfg_text('limits', 'quietTo') then
    return private.wall(day, private.cfg_text('limits', 'quietTo'), tz);
  end if;
  return at;
end $$;

create function private.adm_deliver(b uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x public.broadcasts;
  sums jsonb;
begin
  select * into x from public.broadcasts y where y.id = b and y.status = 'scheduled' for update;
  if x.id is null then
    return;
  end if;
  sums := private.adm_counts(x.audience);
  -- Jednym poleceniem, nie osoba po osobie: przy 20 tysiącach gości to 3 sekundy zamiast 34, a Supabase przerywa wywołanie po 8.
  insert into public.notifications (user_id, kind, title, body, link, broadcast_id)
  select p.id, 'broadcast', w.title, w.body, x.link, b
    from private.adm_reached(x.audience) r join public.profiles p on p.id = r
    join (select l as locale, private.fill(t.about -> 'title' ->> l, v.vars, l) as title, private.fill(t.about -> 'body' ->> l, v.vars, l) as body
            from (select private.cfg('notifications', 'broadcast') as about) t, (select jsonb_build_object('title', x.title, 'body', x.body) as vars) v, unnest(array['pl', 'en', 'it']) l) w on w.locale = p.locale;
  insert into public.push_outbox (notification_id, token)
  select n.id, k.token from public.notifications n join public.push_tokens k on k.user_id = n.user_id where n.broadcast_id = b;
  update public.broadcasts y set status = 'sent', people = (sums ->> 'people')::integer, pushes = (sums ->> 'pushes')::integer where y.id = b;
end $$;

create function private.adm_broadcast_view(b uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'title', x.title, 'body', x.body, 'link', x.link, 'audience', x.audience, 'status', x.status, 'sendAt', private.iso(x.send_at),
      'people', x.people, 'pushes', x.pushes, 'opened', (select count(*) from public.notifications n where n.broadcast_id = b and n.read_at is not null))
    from public.broadcasts x where x.id = b;
$$;

create function public.api_admin_broadcast_estimate(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  a jsonb := private.adm_audience(p);
begin
  perform private.ok();
  return private.adm_counts(a);
end $$;
select private.expose('admin.broadcast.estimate', 'user');

create function public.api_admin_broadcast_send(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.broadcast.send', p);
  title jsonb := private.a_l10n(p, 'title', private.cfg_int('text', 'broadcastTitle'), true);
  body jsonb := private.a_l10n(p, 'body', private.cfg_int('text', 'broadcastBody'), true);
  audience jsonb := private.adm_audience(p);
  link jsonb := p -> 'link';
  goes text := link ->> 'to';
  goes_at timestamptz := private.a_at(p, 'sendAt', false);
  most integer := private.cfg_int('limits', 'broadcastsPerWeek');
  near timestamptz[];
  b uuid;
begin
  if done is not null then
    return done;
  end if;
  if goes = 'venue' then
    link := jsonb_build_object('to', 'venue', 'venueId', link ->> 'venueId');
    if not coalesce(private.is_public(link ->> 'venueId'), false) then perform private.bad('link', 'unknown'); end if;
  elsif goes = 'event' then
    link := jsonb_build_object('to', 'event', 'eventId', private.to_id(link ->> 'eventId'));
    if not coalesce(private.event_visible((link ->> 'eventId')::uuid, null), false)
       or exists (select 1 from public.events e where e.id = (link ->> 'eventId')::uuid and e.cancelled_at is not null) then
      perform private.bad('link', 'unknown');
    end if;
  elsif goes in ('points', 'coupons', 'city') then
    link := jsonb_build_object('to', goes);
  else
    perform private.bad('link', case when goes is null then 'required' else 'unknown' end);
  end if;
  if goes_at < now() - interval '1 hour' then
    perform private.bad('sendAt', 'in_past');
  elsif goes_at > now() + interval '60 days' then
    perform private.bad('sendAt', 'too_far_ahead');
  end if;
  perform private.ok();
  perform private.no_alcohol(title, 'title');
  perform private.no_alcohol(body, 'body');
  goes_at := private.adm_out_of_quiet(greatest(now(), goes_at));
  -- W żadnych siedmiu dniach nie może być więcej, z której strony by liczyć. Jedna wysyłka naraz.
  perform pg_advisory_xact_lock(hashtextextended('tapi.broadcasts', 0));
  near := array(select x.send_at from public.broadcasts x where x.status <> 'cancelled'
    and x.send_at > goes_at - interval '7 days' and x.send_at < goes_at + interval '7 days' order by x.send_at);
  if cardinality(near) >= most then
    perform private.over_limit('broadcasts', most, near[cardinality(near) - most + 1] + interval '7 days');
  end if;
  insert into public.broadcasts (title, body, link, audience, send_at, created_by) values (title, body, link, audience, goes_at, me) returning id into b;
  perform private.audit(me, 'admin.broadcast.send', 'broadcast', b::text, title ->> 'pl');
  if goes_at <= now() then
    perform private.adm_deliver(b);
  end if;
  return private.once_done(me, 'admin.broadcast.send', p, private.adm_broadcast_view(b));
end $$;
select private.expose('admin.broadcast.send', 'user');

create function public.api_admin_broadcast_cancel(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  x public.broadcasts;
begin
  perform private.throttle(me);
  select * into x from public.broadcasts y where y.id = private.to_id(p ->> 'broadcastId') for update;
  if x.id is null then
    perform private.not_found();
  elsif x.status = 'scheduled' then
    update public.broadcasts y set status = 'cancelled' where y.id = x.id;
    perform private.audit(me, 'admin.broadcast.cancel', 'broadcast', x.id::text, x.title ->> 'pl');
  elsif x.status <> 'cancelled' then
    perform private.conflict('too_late', x.id::text);
  end if;
  return private.adm_broadcast_view(x.id);
end $$;
select private.expose('admin.broadcast.cancel', 'user');

create function public.api_admin_broadcast_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  g record;
begin
  select * into g from private.page(array(select x.id::text from public.broadcasts x order by x.send_at desc, x.id desc), p);
  return jsonb_build_object('cursor', g.cursor,
    'items', (select coalesce(jsonb_agg(private.adm_broadcast_view(i::uuid) order by o), '[]') from unnest(g.page) with ordinality u(i, o)));
end $$;
select private.expose('admin.broadcast.list', 'user');

/* ═════════════════════════════════════════════════════════ firma w liczbach ═══ */

/** Liczone z historii okresów, nie z tego, co ktoś kiedyś zapisał. */
create function private.adm_months() returns jsonb
language sql stable security definer set search_path = '' as $$
  with zone as (select private.cfg_text('city', 'timezone') as tz),
  ends as (
    -- ostatnia chwila miesiąca, a w tym miesiącu: teraz
    select b, (date_trunc('month', now() at time zone tz) - make_interval(months => b))::date as first,
        case b when 0 then now() else ((date_trunc('month', now() at time zone tz) - make_interval(months => b - 1)) at time zone tz) - interval '1 millisecond' end as at
      from zone, generate_series(0, 12) b),
  paid as (
    select e.b, e.first, x.venue_id, sum(x.month_grosze) as month from ends e join public.plan_periods x on x.by = 'paid' and x.starts_at <= e.at and x.ends_at > e.at
     group by e.b, e.first, x.venue_id)
  select jsonb_agg(jsonb_build_object('month', to_char(e.first, 'YYYY-MM'),
      'mrrGrosze', (select coalesce(sum(p.month), 0) from paid p where p.b = e.b), 'paying', (select count(*) from paid p where p.b = e.b),
      'joined', (select count(*) from paid p where p.b = e.b and not exists (select 1 from paid o where o.b = e.b + 1 and o.venue_id = p.venue_id)),
      'left', (select count(*) from paid p where p.b = e.b + 1 and not exists (select 1 from paid o where o.b = e.b and o.venue_id = p.venue_id))) order by e.b desc)
    from ends e where e.b < 12;
$$;

create function private.adm_business() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := private.cfg_text('city', 'timezone');
  today date := private.work_day(now(), tz);
  s record;
begin
  select count(*) filter (where z.pub) as pub, count(*) filter (where z.pub and z.plan = 'base') as free, count(*) filter (where z.plan <> 'base' and z.by = 'paid') as paying,
      count(*) filter (where z.plan <> 'base' and z.by = 'trial') as trial, count(*) filter (where z.plan = 'pro') as pro, count(*) filter (where z.plan = 'vip') as vip,
      coalesce(sum(z.month) filter (where z.plan <> 'base' and z.by = 'paid'), 0) as mrr,
      coalesce(jsonb_agg(jsonb_build_object('venue', private.venue_ref(z.id), 'plan', z.plan, 'until', private.iso(z.ends)) order by z.ends)
        filter (where z.plan <> 'base' and z.by = 'paid' and z.ends <= now() + make_interval(days => private.cfg_int('renewal', 'adminDaysBefore'))), '[]') as renewals,
      coalesce(jsonb_agg(private.venue_ref(z.id) || jsonb_build_object('until', private.iso(z.ends), 'phone', z.phone,
        'taps30', (select count(*) from public.taps t where t.venue_id = z.id and not t.test and t.at > now() - interval '30 days')) order by z.ends, z.id)
        filter (where z.plan <> 'base' and z.by = 'trial'), '[]') as trials
    into s from (
      select v.id, v.phone, private.is_public(v.id) as pub, private.plan_of(v.id) as plan, (n.x).by, (n.x).month_grosze as month, (n.x).ends_at as ends
        -- `offset 0`: okres i plan liczone raz na lokal, a nie w każdej sumie z osobna
        from public.venues v, lateral (select private.adm_period(v.id) as x offset 0) n where v.removed_at is null offset 0) z;
  return jsonb_build_object(
    'mrrGrosze', s.mrr,
    'goal', coalesce((select a.value from public.app_state a where a.key = 'goal'), private.cfg('goal')),
    'venues', jsonb_build_object('public', s.pub, 'paying', s.paying, 'trial', s.trial, 'free', s.free, 'pro', s.pro, 'vip', s.vip, 'founderPlaces', private.founder_places()),
    'trials', s.trials,
    'quietVenues', (select coalesce(jsonb_agg(private.venue_ref(v.id) || jsonb_build_object('lastTapAt', private.iso(l.at), 'phone', v.phone) order by l.at nulls first, v.id), '[]')
      from public.venues v cross join lateral (select private.adm_last_tap(v.id) as at) l where private.adm_quiet(v.id)),
    'renewals', s.renewals,
    'months', private.adm_months(),
    'guests', (select jsonb_build_object('total', (select count(*) from public.profiles), 'active30', count(*), 'twoPlaces30', count(*) filter (where t.places > 1),
        'offersConsent', (select count(*) from public.profiles p where p.offers_consent))
      from (select x.user_id, count(distinct x.venue_id) as places from public.taps x where not x.test and x.user_id is not null and x.at > now() - interval '30 days' group by x.user_id) t),
    'taps', (select jsonb_build_object('today', count(*) filter (where t.at >= private.wall(today, private.cfg_text('day_starts'), tz)), 'week', count(*))
      from public.taps t where not t.test and t.at >= private.wall(today - 6, private.cfg_text('day_starts'), tz)),
    'coupons30', jsonb_build_object('claimed', (select count(*) from public.claims c where c.created_at > now() - interval '30 days'),
      'used', (select count(*) from public.claims c where c.used_at > now() - interval '30 days')),
    'stands', (select jsonb_build_object('requested', count(*) filter (where o.status = 'requested'), 'accepted', count(*) filter (where o.status = 'accepted'),
      'shipped', count(*) filter (where o.status = 'shipped'), 'delivered', count(*) filter (where o.status = 'delivered')) from public.stand_orders o));
end $$;

create function public.api_admin_business_get(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin();
begin
  return private.adm_business();
end $$;
select private.expose('admin.business.get', 'user');

create function public.api_admin_business_set_goal(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  mrr integer := private.a_int(p, 'mrrGrosze', 0, 1000000000);
  venues integer := private.a_int(p, 'payingVenues', 0, 100000);
  goal jsonb := jsonb_build_object('mrrGrosze', mrr, 'payingVenues', venues);
begin
  perform private.throttle(me);
  perform private.ok();
  if goal is distinct from coalesce((select a.value from public.app_state a where a.key = 'goal'), private.cfg('goal')) then
    insert into public.app_state as s (key, value) values ('goal', goal) on conflict (key) do update set value = excluded.value, updated_at = now();
    perform private.audit(me, 'admin.business.setGoal', 'other', null, trim_scale(mrr / 100.0) || ' zł, ' || venues);
  end if;
  return private.adm_business();
end $$;
select private.expose('admin.business.setGoal', 'user');

/* ════════════════════════════════════════════════════════════════ stojaki ═══ */

create function public.api_admin_stands_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  wanted text := private.a_enum(p, 'status', array['requested', 'accepted', 'shipped', 'delivered', 'cancelled'], false);
  g record;
begin
  perform private.ok();
  select * into g from private.page(array(select x.id::text from public.stand_orders x where wanted is null or x.status = wanted order by x.created_at desc, x.id desc), p);
  return jsonb_build_object('cursor', g.cursor,
    'items', (select coalesce(jsonb_agg(private.adm_order(i::uuid) order by o), '[]') from unnest(g.page) with ordinality u(i, o)));
end $$;
select private.expose('admin.stands.list', 'user');

create function public.api_admin_stands_update(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  i uuid := private.to_id(p ->> 'orderId');
  x public.stand_orders;
  next text;
  got_paid boolean;
  number text;
  words text;
  changed boolean := false;
begin
  perform private.throttle(me);
  perform private.lock_venue(o.venue_id) from public.stand_orders o where o.id = i;
  select * into x from public.stand_orders o where o.id = i for update;
  if x.id is null then
    perform private.not_found();
  end if;
  next := private.a_enum(p, 'status', array['requested', 'accepted', 'shipped', 'delivered', 'cancelled'], false);
  got_paid := private.a_bool(p, 'paid');
  number := private.a_line(p, 'tracking', 80);
  words := private.a_text(p, 'reason', private.cfg_int('text', 'reason'), coalesce(next = 'cancelled' and x.status <> 'cancelled', false));
  perform private.ok();
  if got_paid <> x.paid then
    if x.status = 'cancelled' then
      perform private.not_allowed('state');
    end if;
    update public.stand_orders o set paid = got_paid, updated_at = now() where o.id = i;
    changed := true;
    -- Pieniądze przyszły: zamówienie wraca do kolejki, gotowe do wysłania.
    if got_paid and x.status = 'accepted' and next is null then
      perform private.queue_add('stand_order', i::text, x.venue_id, null);
    end if;
  end if;
  if p ? 'tracking' and number is distinct from x.tracking then
    update public.stand_orders o set tracking = number, updated_at = now() where o.id = i;
    changed := true;
  end if;
  if next <> x.status then
    perform private.adm_move_order(null, i, next, words);
    changed := true;
  end if;
  if changed then
    perform private.audit(me, 'admin.stands.update', 'stand_order', i::text, (select v.name from public.venues v where v.id = x.venue_id), nullif(concat_ws('. ', next, words), ''));
  end if;
  return private.adm_order(i);
end $$;
select private.expose('admin.stands.update', 'user');

/* ═════════════════════════════════════════════════════ wydarzenia, atrakcje ═══ */

create function private.adm_event(e uuid, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.event_card(e, me) || (select jsonb_build_object('about', x.about, 'ticketUrl', x.ticket_url) from public.events x where x.id = e);
end $$;

/** Zdjęcie: pola nie ma = zostaje, null = znika, to samo = zostaje, nowe = musi być wysłane przez tę osobę. */
create function private.adm_cover(p jsonb, purpose text, who uuid, old jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not p ? 'cover' or (old is not null and p #>> '{cover,ref}' = old ->> 'ref') then
    return old;
  end if;
  return private.a_photo(p, 'cover', purpose, who);
end $$;

create function public.api_admin_events_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  ahead boolean := private.a_enum(p, 'when', array['upcoming', 'past']) = 'upcoming';
  g record;
begin
  perform private.ok();
  select * into g from private.page(array(
    select e.id::text from public.events e
     where e.removed_at is null and (private.event_end(e.starts_at, e.ends_at) > now()) = ahead
     order by case when ahead then e.starts_at end, e.starts_at desc, e.id), p);
  return jsonb_build_object('cursor', g.cursor,
    'items', (select coalesce(jsonb_agg(private.adm_event(i::uuid, me) order by o), '[]') from unnest(g.page) with ordinality u(i, o)));
end $$;
select private.expose('admin.events.list', 'user');

create function public.api_admin_events_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.events.save', p);
  e jsonb := case when jsonb_typeof(p -> 'event') = 'object' then p -> 'event' else '{}' end;
  spot jsonb := case when jsonb_typeof(e -> 'place') = 'object' then e -> 'place' else '{}' end;
  old public.events;
  title jsonb;
  about jsonb;
  kind text;
  starts timestamptz;
  ends timestamptz;
  price integer;
  ticket text;
  place text;
  address text;
  pin record;
  cover jsonb;
  i uuid;
begin
  if done is not null then
    return done;
  end if;
  if p ->> 'eventId' is not null then
    select * into old from public.events x where x.id = private.to_id(p ->> 'eventId') and x.removed_at is null and x.venue_id is null for update;
    if old.id is null then
      perform private.not_found();
    end if;
  end if;
  title := private.a_l10n(e, 'title', private.cfg_int('text', 'eventTitle'), true);
  about := private.a_l10n(e, 'about', private.cfg_int('text', 'eventAbout'));
  kind := private.a_enum(e, 'kind', array['music', 'party', 'food', 'art', 'market', 'film', 'workshop', 'other']);
  starts := private.a_at(e, 'startsAt');
  ends := private.a_at(e, 'endsAt', false);
  if starts <= now() and (old.id is null or date_trunc('milliseconds', old.starts_at) <> date_trunc('milliseconds', starts)) then
    perform private.bad('startsAt', 'in_past');
  elsif starts > now() + make_interval(days => private.cfg_int('limits', 'eventDaysAhead')) then
    perform private.bad('startsAt', 'too_far_ahead');
  end if;
  if ends <= starts then
    perform private.bad('endsAt', 'too_small');
  end if;
  price := private.a_int(e, 'priceGrosze', 0, 10000000, false);
  ticket := private.a_link(e, 'ticketUrl');
  place := private.a_line(spot, 'name', private.cfg_int('text', 'venueName'), true, 0, 'place.name');
  address := private.a_line(spot, 'address', private.cfg_int('text', 'address'), true, 0, 'place.address');
  select * into pin from private.adm_pin(spot);
  cover := private.adm_cover(e, 'event', me, old.cover);
  perform private.ok();
  perform private.no_alcohol(title, 'title');
  perform private.no_alcohol(about, 'about');
  if old.cancelled_at is not null then
    perform private.not_allowed('state');
  end if;
  i := coalesce(old.id, gen_random_uuid());
  spot := jsonb_build_object('name', place, 'address', address, 'lat', pin.lat, 'lng', pin.lng);
  insert into public.events as x (id, venue_id, title, about, kind, starts_at, ends_at, price_grosze, ticket_url, cover, spot, title_pl, title_en, title_it)
  values (i, null, title, about, kind, starts, ends, price, ticket, cover, spot, title ->> 'pl', title ->> 'en', title ->> 'it')
  on conflict (id) do update set title = excluded.title, about = excluded.about, kind = excluded.kind, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    price_grosze = excluded.price_grosze, ticket_url = excluded.ticket_url, cover = excluded.cover, spot = excluded.spot,
    title_pl = excluded.title_pl, title_en = excluded.title_en, title_it = excluded.title_it;
  perform private.audit(me, 'admin.events.save', 'event', i::text, title ->> 'pl');
  return private.once_done(me, 'admin.events.save', p, private.adm_event(i, me));
end $$;
select private.expose('admin.events.save', 'user');

create function public.api_admin_events_cancel(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  x public.events;
  tz text;
  vars jsonb;
begin
  perform private.throttle(me);
  select * into x from public.events e where e.id = private.to_id(p ->> 'eventId') and e.removed_at is null for update;
  if x.id is null then
    perform private.not_found();
  end if;
  if x.cancelled_at is null then
    if private.event_end(x.starts_at, x.ends_at) <= now() then
      perform private.not_allowed('state');
    end if;
    update public.events e set cancelled_at = now() where e.id = x.id;
    -- Kto zapisał sobie wydarzenie, dowiaduje się, że go nie będzie.
    select coalesce((select v.timezone from public.venues v where v.id = x.venue_id), private.cfg_text('city', 'timezone')) into tz;
    vars := jsonb_build_object('event', coalesce(x.title, jsonb_build_object('pl', x.title_pl, 'en', x.title_en, 'it', x.title_it)), 'date', private.short_date(x.starts_at, tz),
      'place', coalesce(x.spot ->> 'name', (select v.name from public.venues v where v.id = x.venue_id), x.place, ''));
    perform private.notify(s.user_id, 'event_cancelled', vars, jsonb_build_object('to', 'event', 'eventId', x.id)) from public.saved_events s where s.event_id = x.id;
    perform private.audit(me, 'admin.events.cancel', 'event', x.id::text, coalesce(x.title ->> 'pl', x.title_pl));
  end if;
  return private.adm_event(x.id, me);
end $$;
select private.expose('admin.events.cancel', 'user');

create function private.adm_spot(x public.spots) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'name', coalesce(x.name, jsonb_build_object('pl', x.pl, 'en', coalesce(x.en, ''), 'it', coalesce(x.it, ''))), 'note', x.note,
    'lat', coalesce(x.lat, (private.cfg('city', 'center', 'lat') #>> '{}')::double precision), 'lng', coalesce(x.lng, (private.cfg('city', 'center', 'lng') #>> '{}')::double precision),
    'address', x.address, 'priceGrosze', x.price_grosze, 'stayMin', coalesce(x.stay_min, x.dur), 'moods', to_jsonb(x.moods), 'interests', to_jsonb(x.interests),
    'week', x.week, 'cover', x.cover, 'active', x.active);
$$;

create function public.api_admin_spots_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin();
begin
  return (select coalesce(jsonb_agg(private.adm_spot(x) order by private.bare(coalesce(x.name ->> 'pl', x.pl)), x.id), '[]') from public.spots x);
end $$;
select private.expose('admin.spots.list', 'user');

create function public.api_admin_spots_save(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  done jsonb := private.once(me, 'admin.spots.save', p);
  s jsonb := case when jsonb_typeof(p -> 'spot') = 'object' then p -> 'spot' else '{}' end;
  old public.spots;
  x public.spots;
  pin record;
begin
  if done is not null then
    return done;
  end if;
  if p ->> 'spotId' is not null then
    select * into old from public.spots y where y.id = p ->> 'spotId' for update;
    if old.id is null then
      perform private.not_found();
    end if;
  end if;
  x.name := private.a_l10n(s, 'name', private.cfg_int('text', 'venueName'), true);
  x.note := private.a_l10n(s, 'note', private.cfg_int('text', 'menuNote'));
  select * into pin from private.adm_pin(s);
  x.address := private.a_line(s, 'address', private.cfg_int('text', 'address'));
  x.price_grosze := private.a_int(s, 'priceGrosze', 0, 1000000);
  x.stay_min := private.a_int(s, 'stayMin', 5, 480);
  x.moods := private.a_enums(s, 'moods', array['calm', 'foodie', 'culture', 'party', 'romantic', 'outdoors']);
  x.interests := private.a_enums(s, 'interests', array(select jsonb_object_keys(private.cfg('interests'))));
  if x.moods is null then perform private.bad('moods', 'required'); end if;
  if x.interests is null then perform private.bad('interests', 'required'); end if;
  x.active := private.a_bool(s, 'active', true);
  x.week := private.a_week(s, 'week', false);
  x.cover := private.adm_cover(s, 'spot', me, old.cover);
  perform private.ok();
  x.id := coalesce(old.id, gen_random_uuid()::text);
  insert into public.spots as y (id, name, note, lat, lng, address, price_grosze, stay_min, moods, interests, week, cover, active, pl, en, it, slot, dur)
  values (x.id, x.name, x.note, pin.lat, pin.lng, x.address, x.price_grosze, x.stay_min, x.moods, x.interests, x.week, x.cover, x.active,
    x.name ->> 'pl', x.name ->> 'en', x.name ->> 'it', 'am', x.stay_min)
  on conflict (id) do update set name = excluded.name, note = excluded.note, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
    price_grosze = excluded.price_grosze, stay_min = excluded.stay_min, moods = excluded.moods, interests = excluded.interests, week = excluded.week,
    cover = excluded.cover, active = excluded.active, pl = excluded.pl, en = excluded.en, it = excluded.it, dur = excluded.dur
  returning y.* into x;
  perform private.audit(me, 'admin.spots.save', 'spot', x.id, x.name ->> 'pl');
  return private.once_done(me, 'admin.spots.save', p, private.adm_spot(x));
end $$;
select private.expose('admin.spots.save', 'user');

create function public.api_admin_spots_remove(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  label text;
begin
  perform private.throttle(me);
  delete from public.spots x where x.id = p ->> 'spotId' returning coalesce(x.name ->> 'pl', x.pl) into label;
  if found then
    perform private.audit(me, 'admin.spots.remove', 'spot', p ->> 'spotId', label);
  end if;
  return '{"ok":true}';
end $$;
select private.expose('admin.spots.remove', 'user');

/* ══════════════════════════════════════════════════ przełączniki i dziennik ═══ */

create function private.adm_flags() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('key', k, 'on', private.flag(k), 'updatedAt', (select private.iso(f.updated_at) from public.feature_flags f where f.key = k)) order by o)
    from unnest(array['bookings', 'planner', 'stories', 'friends', 'rooms', 'room_photos', 'reviews', 'menu_scan', 'vip', 'biz_signup']) with ordinality u(k, o);
$$;

create function public.api_admin_flags_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin();
begin
  return private.adm_flags();
end $$;
select private.expose('admin.flags.list', 'user');

create function public.api_admin_flags_set(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  k text := private.a_enum(p, 'key', array['bookings', 'planner', 'stories', 'friends', 'rooms', 'room_photos', 'reviews', 'menu_scan', 'vip', 'biz_signup']);
  wanted boolean := private.a_bool(p, 'on', true);
begin
  perform private.throttle(me);
  perform private.ok();
  if private.flag(k) <> wanted then
    insert into public.feature_flags as f (key, is_on, updated_at) values (k, wanted, now())
    on conflict (key) do update set is_on = excluded.is_on, updated_at = excluded.updated_at;
    perform private.audit(me, 'admin.flags.set', 'flag', k, k, case when wanted then 'on' else 'off' end);
  end if;
  return private.adm_flags();
end $$;
select private.expose('admin.flags.set', 'user');

create function public.api_admin_audit_list(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.admin();
  words text[] := array(select w from regexp_split_to_table(private.bare(left(coalesce(p ->> 'q', ''), 200)), '\s+') w where w <> '');
  n integer := private.a_limit(p);
  c record;
  rows public.audit_log[];
begin
  select * into c from private.a_cur(p);
  perform private.ok();
  rows := array(select a from public.audit_log a
    where (p ->> 'targetId' is null or a.target_id = p ->> 'targetId')
      and (c.at is null or (a.at, a.id) < (c.at, private.to_id(c.id)))
      and not exists (select 1 from unnest(words) w where strpos(private.bare(a.actor_name || ' ' || a.action || ' ' || a.target_label || ' ' || coalesce(a.note, '')), w) = 0)
    order by a.at desc, a.id desc limit n + 1);
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(private.adm_audit_view(a) order by a.at desc, a.id desc), '[]') from unnest(rows[1:n]) a),
    'cursor', case when cardinality(rows) > n then private.cur((rows[n]).at, (rows[n]).id::text) end);
end $$;
select private.expose('admin.audit.list', 'user');

/* ═══════════════════════════════════════ dla funkcji brzegowych (service_role) ═══ */

/** Zabiera z kolejki paczkę dzwonków i rezerwuje ją na 5 minut. Opis kształtu: supabase/functions/README.md. */
create or replace function public.edge_push_take(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  most integer := least(1000, greatest(1, coalesce((p ->> 'limit')::integer, 500)));
  ids uuid[];
  quiet jsonb := jsonb_build_object('from', private.cfg_text('limits', 'quietFrom'), 'to', private.cfg_text('limits', 'quietTo'));
begin
  ids := array(select o.id from public.push_outbox o
    where o.not_before <= now() and (o.state = 'waiting' or (o.state = 'taken' and o.taken_at < now() - interval '5 minutes'))
    order by o.not_before, o.id limit most for update skip locked);
  update public.push_outbox o set state = 'taken', taken_at = now(), attempts = o.attempts + 1 where o.id = any (ids);
  -- Między zapisem a wysyłką ktoś mógł zostać zablokowany albo wyłączyć ten temat.
  update public.push_outbox o set state = 'done', error = 'off'
    from public.notifications n join public.profiles u on u.id = n.user_id
   where o.id = any (ids) and n.id = o.notification_id and (u.blocked_at is not null
      or not case private.cfg_text('notifications', n.kind, 'topic') when 'bookings' then u.notify_bookings when 'points' then u.notify_points when 'social' then u.notify_social
        when 'biz.bookings' then coalesce((select m.notify_bookings from public.venue_members m where m.venue_id = n.venue_id and m.user_id = u.id), false)
        when 'biz.reviews' then coalesce((select m.notify_reviews from public.venue_members m where m.venue_id = n.venue_id and m.user_id = u.id), false)
        when 'biz.weeklyReport' then coalesce((select m.notify_weekly from public.venue_members m where m.venue_id = n.venue_id and m.user_id = u.id), false)
        else true end);
  return jsonb_build_object('messages', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'notificationId', n.id, 'token', o.token,
      'topic', private.cfg_text('notifications', n.kind, 'topic'), 'title', n.title, 'body', n.body, 'link', n.link,
      'badge', (select count(*) from public.notifications x where x.user_id = n.user_id and x.read_at is null and x.visible_at <= now()),
      'consent', u.offers_consent, 'quiet', quiet, 'expiresAt', private.iso(n.expires_at), 'attempt', o.attempts) order by o.not_before, o.id), '[]')
    from public.push_outbox o join public.notifications n on n.id = o.notification_id join public.profiles u on u.id = n.user_id
   where o.id = any (ids) and o.state = 'taken'));
end $$;

/** Rozliczenie paczki. Drugi raz ten sam wynik niczego nie zmienia. */
create or replace function public.edge_push_report(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  o public.push_outbox;
begin
  for r in select x from jsonb_array_elements(case when jsonb_typeof(p -> 'results') = 'array' then p -> 'results' else '[]' end) x order by x ->> 'id' loop
    select * into o from public.push_outbox x where x.id = private.to_id(r ->> 'id') for update;
    continue when not found or o.state not in ('taken', 'sent');
    if r ->> 'outcome' in ('delivered', 'dropped') then
      update public.push_outbox x set state = 'done', error = r ->> 'error' where x.id = o.id;
    elsif r ->> 'outcome' = 'dead' then
      update public.push_outbox x set state = 'dead', error = left(r ->> 'error', 200) where x.id = o.id;
      -- Telefon, który zapisał się ponownie już po wysłaniu, zostaje.
      delete from public.push_tokens k where k.token = o.token and k.updated_at <= o.taken_at;
    elsif r ->> 'outcome' = 'failed' then
      update public.push_outbox x set state = 'dead', error = left(r ->> 'error', 200) where x.id = o.id;
    elsif o.state = 'taken' and r ->> 'outcome' = 'sent' then
      update public.push_outbox x set state = 'sent', ticket = r ->> 'ticket', taken_at = now(), checked_at = null, error = null where x.id = o.id;
    elsif o.state = 'taken' and r ->> 'outcome' = 'retry' then
      update public.push_outbox x set state = 'waiting', not_before = now() + make_interval(secs => least(86400, greatest(1, (r ->> 'afterS')::numeric))), error = left(r ->> 'error', 200) where x.id = o.id;
    elsif o.state = 'taken' and r ->> 'outcome' = 'hold' then
      -- Cisza nocna nie zużywa próby.
      update public.push_outbox x set state = 'waiting', not_before = (r ->> 'until')::timestamptz, attempts = greatest(0, x.attempts - 1) where x.id = o.id;
    end if;
  end loop;
  return '{"ok":true}';
end $$;

/** Wysłane ponad kwadrans temu, bez pokwitowania. Expo trzyma pokwitowania dobę, potem nie ma o co pytać. */
create or replace function public.edge_push_tickets(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  most integer := least(1000, greatest(1, coalesce((p ->> 'limit')::integer, 1000)));
  found_rows jsonb;
begin
  update public.push_outbox o set state = 'done', error = 'no_receipt' where o.state = 'sent' and (o.ticket is null or o.taken_at < now() - interval '24 hours');
  with due as (
    select o.id from public.push_outbox o where o.state = 'sent' and o.taken_at < now() - interval '15 minutes'
       and (o.checked_at is null or o.checked_at < now() - interval '15 minutes') order by o.taken_at, o.id limit most for update skip locked),
  marked as (update public.push_outbox o set checked_at = now() from due where o.id = due.id returning o.id, o.ticket)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'ticket', m.ticket)), '[]') into found_rows from marked m;
  return jsonb_build_object('tickets', found_rows);
end $$;

/** Pliki starsze niż doba, których nie używa żadna żywa treść. */
create or replace function public.edge_files_take(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return jsonb_build_object('files', (select coalesce(jsonb_agg(jsonb_build_object('bucket', f.bucket_id, 'path', f.name)), '[]') from (
    select o.bucket_id, o.name from storage.objects o
     where o.bucket_id in ('public', 'private') and o.created_at < now() - interval '1 day'
       and not exists (select 1 from private.media_refs r where r.ref = o.bucket_id || '/' || o.name)
     order by o.created_at limit least(1000, greatest(1, coalesce((p ->> 'limit')::integer, 500)))) f));
end $$;

/** Wiersz w magazynie usuwa sam magazyn razem z plikiem, więc nie ma tu czego dopisywać. */
create or replace function public.edge_files_done(p jsonb default '{}') returns jsonb
language sql security definer set search_path = '' as $$ select '{"ok":true}'::jsonb $$;

do $$
declare f text;
begin
  foreach f in array array['edge_push_take', 'edge_push_report', 'edge_push_tickets', 'edge_files_take', 'edge_files_done'] loop
    execute format('revoke all on function public.%I(jsonb) from public, anon, authenticated', f);
    execute format('grant execute on function public.%I(jsonb) to service_role', f);
  end loop;
end $$;

/* ══════════════════════════════════════════════════════════════ zamek ═══ */

-- Pomocnicze funkcje są tylko dla bazy. Postgres domyślnie daje prawo wywołania każdemu.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and (p.proname like 'adm\_%' or p.proname like 'tick%'
              or p.proname in ('queue_add', 'queue_close', 'erase_person', 'notification_context', 'push_waits')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- Zegar bazy. Gdy pg_cron włączysz dopiero później, to samo polecenie trzeba uruchomić ręcznie.
do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('tapi-tick', '* * * * *', 'select private.tick()')$q$;
  end if;
end $$;
