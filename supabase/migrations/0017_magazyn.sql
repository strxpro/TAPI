-- Magazyn plików, skan karty i limit płatnych usług, zegar bazy.
--
-- Ścieżka pliku to `<cel>/<losowe id>.jpg` w kuble `public` albo `private` (createMedia() w src/view/api/live.ts).
-- W ścieżce nie ma osoby ani lokalu: kto wysłał, mówi `owner_id`, które magazyn wpisuje z tokenu.
--
--   dodać       tylko nowy plik, tylko w celu, do którego osoba ma prawo
--   zobaczyć    `public` przez adres kubła, bez żadnej reguły, więc nikt go nie wylistuje; `private` przez may_open_file()
--   podmienić   nikt: brak reguły dla `update`, więc `upsert` też odpada
--   skasować    nikt: robi to funkcja `clean-files` kluczem serwera, gdy pliku nie używa żadna treść

/** Do którego kubła trafia cel. Ta sama lista co PRIVATE w live.ts. */
create function private.bucket_of(purpose text) returns text
language sql immutable set search_path = '' as $$
  select case when purpose in ('room', 'document', 'menu_scan') then 'private'
              when purpose in ('avatar', 'venue', 'menu', 'offer', 'story', 'event', 'spot') then 'public' end;
$$;

/**
 * Czy osoba z tokenu może dodać taki plik. `storage.objects` ma prawo czytać tylko ta funkcja, nie telefon.
 * To pierwsze sito: czy plik wolno podpiąć pod ten lokal albo pokój, sprawdza potem owns_file() i sama metoda.
 */
create function private.may_upload(bucket text, name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  -- 300 pozycji menu to najwięcej, ile lokal może mieć, i jeszcze zapas na galerię.
  per_day constant integer := 400;
  purpose text := (regexp_match(name, '^([a-z_]+)/[0-9a-zA-Z_-]{16,64}\.(?:jpg|jpeg|png|webp)$'))[1];
  me uuid;
begin
  if purpose is null or bucket is distinct from private.bucket_of(purpose) then
    return false;
  end if;
  select p.id into me from public.profiles p
   where p.id = auth.uid() and p.blocked_at is null and p.terms_version = private.cfg_text('terms', 'guest');
  if me is null then
    return false;
  end if;
  if not (case
    when purpose in ('avatar', 'document') then true
    when purpose = 'room' then private.flag('room_photos') and exists (
      select 1 from public.room_members m join public.rooms r on r.id = m.room_id where m.user_id = me and r.reveal_at > now())
    when purpose = 'spot' then private.is_admin(me)
    when purpose = 'menu_scan' then private.flag('menu_scan') and (private.is_admin(me)
      or exists (select 1 from public.venue_members m where m.user_id = me and m.role = 'owner'))
    else private.is_admin(me) or exists (select 1 from public.venue_members m where m.user_id = me)
  end) then
    return false;
  end if;
  return (select count(*) from (select 1 from storage.objects o
    where o.owner_id = me::text and o.created_at > now() - interval '1 day' limit per_day) x) < per_day;
end $$;

/** Czy osoba z tokenu może otworzyć plik z `private`. Zdjęcia z pokoju przed odsłonięciem nie zobaczy nikt, także autor. */
create function private.may_open_file(name text, owner text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid;
begin
  select p.id into me from public.profiles p where p.id = auth.uid() and p.blocked_at is null;
  return me is not null and case split_part(name, '/', 1)
    when 'room' then private.can_open_room_file(name, me)
    when 'document' then coalesce(owner = me::text, false) or private.is_admin(me)
    when 'menu_scan' then coalesce(owner = me::text, false)
    else false end;
end $$;

-- Reguły magazynu działają z prawami osoby, więc potrzebuje ona `execute` na tych dwóch. Schemat `private` zostaje
-- dla niej zamknięty: sama ich nie zawoła, a obie i tak pytają tylko o osobę z tokenu.
revoke all on function private.bucket_of(text), private.may_upload(text, text), private.may_open_file(text, text) from public, anon, authenticated;
grant execute on function private.may_upload(text, text), private.may_open_file(text, text) to authenticated;

-- `storage` należy do Supabase. RLS jest tam już włączone i nie wolno nam tej tabeli zmieniać, tylko dodawać reguły.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Nie ma magazynu plików: kubły i reguły pominięte.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  select b.id, b.id, b.id = 'public', private.cfg_int('limits', 'photoBytes'), array['image/jpeg', 'image/png', 'image/webp']
    from unnest(array['public', 'private']) b(id)
  on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "tapi: nowy plik" on storage.objects;
  create policy "tapi: nowy plik" on storage.objects for insert to authenticated
    with check (bucket_id in ('public', 'private') and private.may_upload(bucket_id, name));

  drop policy if exists "tapi: plik prywatny" on storage.objects;
  create policy "tapi: plik prywatny" on storage.objects for select to authenticated
    using (bucket_id = 'private' and private.may_open_file(name, owner_id));
end $$;

/* ═══════════════════════════════════════════════════ dla funkcji brzegowych ═══ */

/**
 * Jedyna funkcja brzegowa wołana tokenem osoby: to ona ma prawo do lokalu, nie serwer.
 * Próba liczy się, zanim cokolwiek kosztuje. Wynik: gdzie leży zdjęcie.
 */
create function public.edge_menu_scan_begin(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' set jit = off as $$
declare
  c record;
  photo text := p ->> 'photo';
  most integer := private.cfg_int('limits', 'menuScansPerDay');
  used integer;
  first_at timestamptz;
  scan uuid;
begin
  select * into c from private.biz(p, true);
  perform private.need_flag('menu_scan');
  perform private.throttle(c.me);
  if not coalesce(private.owns_file(photo, 'menu_scan', c.me), false) then
    perform private.invalid('photo', 'unknown');
  end if;
  perform private.lock_venue(c.venue_id);
  select count(*), min(s.at) into used, first_at from public.menu_scans s
   where s.venue_id = c.venue_id and s.at > now() - interval '1 day' and s.outcome is distinct from 'not_billed';
  if used >= most then
    perform private.over_limit('menu_scans', most, first_at + interval '1 day');
  end if;
  insert into public.menu_scans (venue_id, user_id, photo_ref) values (c.venue_id, c.me, photo) returning id into scan;
  return jsonb_build_object('scanId', scan, 'bucket', split_part(photo, '/', 1), 'path', substr(photo, strpos(photo, '/') + 1));
end $$;

/** Jak się skończyło. `not_billed` oddaje próbę. Drugi raz niczego nie zmienia. */
create function public.edge_menu_scan_end(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  scan uuid := private.a_id(p, 'scanId');
  result text := private.a_enum(p, 'outcome', array['ok', 'empty', 'failed', 'not_billed']);
begin
  perform private.ok();
  update public.menu_scans s set outcome = result where s.id = scan and s.outcome is null;
  return '{"ok":true}';
end $$;

/** Zlicza użycie płatnej usługi przez osobę. Okno zaczyna się od pierwszego użycia. Odmowa niczego nie dopisuje. */
create function public.edge_quota(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := private.a_id(p, 'personId');
  what text := private.a_text(p, 'what', 40, true);
  most integer := private.a_int(p, 'max', 1, 1000);
  -- Dłuższego okna nie ma: tick_sweep() kasuje liczniki po 8 dniach.
  hours integer := private.a_int(p, 'hours', 1, 168);
  r record;
begin
  perform private.ok();
  perform private.lock_person(who);
  if not exists (select 1 from public.profiles x where x.id = who and x.blocked_at is null) then
    return '{"ok":false,"retryAt":null}';
  end if;
  select * into r from private.rate('edge:' || what, who::text, most, make_interval(hours => hours));
  if r.is_full then
    return jsonb_build_object('ok', false, 'retryAt', private.iso(r.retry_at));
  end if;
  perform private.rate_hit('edge:' || what, who::text, make_interval(hours => hours));
  return '{"ok":true,"retryAt":null}';
end $$;

revoke all on function public.edge_menu_scan_begin(jsonb), public.edge_menu_scan_end(jsonb), public.edge_quota(jsonb) from public, anon, authenticated;
grant execute on function public.edge_menu_scan_begin(jsonb) to authenticated;
grant execute on function public.edge_menu_scan_end(jsonb), public.edge_quota(jsonb) to service_role;

/* ═════════════════════════════════════════════════════════════════ zegar ═══ */

-- Bez zegara nie wygasa kupon, nie przychodzi przypomnienie i nie znika usunięte konto. Dlatego włącza go migracja,
-- a nie człowiek. Gdy się nie uda, reszta działa dalej, a supabase/cron.sql robi to samo drugi raz.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tapi-tick', '* * * * *', 'select private.tick()');
  end if;
exception when others then
  raise warning 'Zegar nie ruszył (%). Uruchom supabase/cron.sql.', sqlerrm;
end $$;
