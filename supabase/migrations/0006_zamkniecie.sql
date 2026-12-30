-- Zamknięcie bazy: od tej migracji telefon nie dotyka żadnej tabeli.
--
-- Wszystko idzie przez funkcje `public.api_<obszar>_<nazwa>(p jsonb)` z kontraktu
-- (src/view/api/contract.ts). Tabele nie mają uprawnień dla `anon` ani `authenticated`,
-- a RLS bez żadnej polityki jest drugim zamkiem na wypadek, gdyby ktoś kiedyś dał grant.
--
-- Tabele starej wersji, których nowa nie używa, idą do schematu `legacy`, jeśli mają wiersze.
-- Puste znikają. Żaden wiersz nie jest kasowany.

create schema if not exists private;
create schema if not exists legacy;
revoke all on schema private from public, anon, authenticated;
revoke all on schema legacy from public, anon, authenticated;

/* ───────────────────────────────── stare reguły i funkcje, które wpuszczały ── */

drop view if exists public.points_balance;

do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_catalog.pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
  for r in
    select c.relname, t.tgname
      from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid = t.tgrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and not t.tgisinternal
  loop
    execute format('drop trigger %I on public.%I', r.tgname, r.relname);
  end loop;
end $$;

drop function if exists public.join_room(text);
drop function if exists public.venue_stats(text);
drop function if exists public.mark_story_seen(uuid);
drop function if exists public.owns_venue(text);
drop function if exists public.guard_payout_money();
drop function if exists public.guard_booking_gating();
drop function if exists public.disable_bookings_without_payout();
drop function if exists public.guard_booking_amounts();
drop function if exists public.touch_updated_at();
drop function if exists private.is_room_member(uuid);

/* ───────────────────────────────────── tabele starej wersji do archiwum ── */

do $$
declare
  t text;
  filled boolean;
begin
  foreach t in array array[
    'coupon_redemptions', 'coupons', 'scans', 'points_ledger', 'trip_plans', 'follows', 'user_interests', 'friendships',
    'room_photos', 'room_messages', 'room_members', 'rooms', 'stand_orders', 'bookings', 'venue_settings', 'venue_payout_profiles'
  ] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('select exists (select 1 from public.%I)', t) into filled;
    if filled then
      execute format('alter table public.%I set schema legacy', t);
    else
      execute format('drop table public.%I cascade', t);
    end if;
  end loop;
end $$;

/* ──────────────────────────────────────────────────── zamek na wszystkim ── */

-- Pętla po katalogu, nie po liście nazw: na serwerze mogły zostać tabele, których nie ma w repo.
do $$
declare r record;
begin
  for r in
    select n.nspname, c.relname, c.relkind
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'legacy') and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
       and not exists (select 1 from pg_catalog.pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    if r.relkind = 'S' then
      execute format('revoke all on sequence %I.%I from public, anon, authenticated', r.nspname, r.relname);
    else
      execute format('revoke all on table %I.%I from public, anon, authenticated', r.nspname, r.relname);
    end if;
    if r.relkind in ('r', 'p') then
      execute format('alter table %I.%I enable row level security', r.nspname, r.relname);
    end if;
  end loop;
  for r in
    select p.oid::regprocedure as sig
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prokind = 'f'
       and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- To samo dla wszystkiego, co powstanie później: nowa tabela i nowa funkcja rodzą się zamknięte.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
