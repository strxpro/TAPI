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
  -- 300 pozycji menu to najwięcej, ile lokal może mieć, i jeszcze zapas na galerię. Gość dodaje awatar i zdjęcia w pokojach.
  per_day integer := 60;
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
  if purpose not in ('avatar', 'document', 'room') then
    per_day := 400;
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

create index menu_scans_person on public.menu_scans (user_id, at desc);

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
  -- osoba przed lokalem, jak wszędzie
  perform private.lock_person(c.me);
  perform private.lock_venue(c.venue_id);
  select count(*), min(s.at) into used, first_at from public.menu_scans s
   where s.venue_id = c.venue_id and s.at > now() - interval '1 day' and s.outcome is distinct from 'not_billed';
  if used >= most then
    perform private.over_limit('menu_scans', most, first_at + interval '1 day');
  end if;
  -- Lokal zakłada się w minutę, więc limit lokalu niczego sam nie zamyka: załóż, czytaj, usuń i od nowa.
  if not private.is_admin(c.me) then
    select count(*), min(s.at) into used, first_at from public.menu_scans s
     where s.user_id = c.me and s.at > now() - interval '1 day' and s.outcome is distinct from 'not_billed';
    if used >= 2 * most then
      perform private.over_limit('menu_scans', 2 * most, first_at + interval '1 day');
    end if;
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
-- plan-day pyta za gościa bez konta i podaje jego adres, żeby wszyscy goście nie dzielili jednego limitu (caller()).
grant execute on function public.api_plans_fit(jsonb) to service_role;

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

/* ═══════════════════════════════════════════════════════════ czy wszystko działa ═══ */

/** Wynik `select count(*)` albo null, gdy nie ma takiej tabeli lub prawa do niej. */
create function private.count_of(q text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  execute q into n;
  return n;
exception when others then
  return null;
end $$;

create function private.health_rows() returns table (co text, ok boolean, "co zrobić" text)
language plpgsql security definer set search_path = '' as $$
declare
  clock public.app_state;
  names text;
  code integer;
begin
  return query select 'Kubły na zdjęcia', private.count_of('select count(*) from storage.buckets where (id = ''public'' and public) or (id = ''private'' and not public)') is not distinct from 2, 'Uruchom jeszcze raz część o storage z 0017_magazyn.sql.';

  select string_agg(p.policyname, ', ') into names from pg_catalog.pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname not like 'tapi: %';
  return query select 'Reguły magazynu', names is null and private.count_of('select count(*) from pg_catalog.pg_policies where schemaname = ''storage'' and tablename = ''objects'' and policyname like ''tapi: %''') is not distinct from 2,
    case when names is null then 'Uruchom jeszcze raz część o storage z 0017_magazyn.sql.' else 'Obce reguły mogą otwierać zdjęcia. Usuń w Storage → Policies: ' || names end;

  select string_agg(c.relname, ', ') into names from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
     and (has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'));
  return query select 'Tabele zamknięte dla telefonów', names is null, 'Otwarte: ' || names || '. Odbierz prawa: revoke all on table … from anon, authenticated;';

  select * into clock from public.app_state s where s.key = 'clock';
  return query select 'Zegar bazy', coalesce(clock.updated_at > now() - interval '3 minutes', false), 'Uruchom supabase/cron.sql i odczekaj dwie minuty.';
  return query select 'Zegar bez błędów', coalesce(clock.value -> 'errors' = '{}', false), clock.value ->> 'errors';

  return query select 'Adres i hasło w Vault', private.count_of('select count(*) from vault.decrypted_secrets where (name = ''PROJECT_URL'' and decrypted_secret like ''https://%'') or (name = ''CRON_SECRET'' and length(decrypted_secret) >= 32)') is not distinct from 2,
    'Pierwsze linie supabase/cron.sql.';
  return query select 'Zadania zegara', private.count_of('select count(*) from cron.job where active and jobname in (''tapi-tick'', ''tapi-push'', ''tapi-clean-files'', ''tapi-cron-log'')') is not distinct from 4, 'Uruchom supabase/cron.sql.';

  begin
    execute 'select r.status_code from net._http_response r where r.created > now() - interval ''5 minutes'' order by r.created desc limit 1' into code;
  exception when others then code := null;
  end;
  return query select 'Funkcja push odpowiada', coalesce(code = 200, false), case code
    when 401 then 'W Edge Functions → Secrets jest inny CRON_SECRET niż w Vault. Usuń tamten.'
    when 404 then 'Wgraj funkcje albo popraw PROJECT_URL.'
    else 'Kod odpowiedzi: ' || coalesce(code::text, 'brak') || '. Zajrzyj do Edge Functions → push → Logs.' end;

  return query select 'Administrator', exists (select 1 from public.app_admins), 'Zaloguj się w aplikacji i dopisz swój adres (docs/BAZA.md, krok 5).';
end $$;
/** Dla właściciela, w SQL Editor: `select * from private.health();`. Każdy wiersz ma mieć `ok` = true. */
create function private.health() returns table (co text, ok boolean, "co zrobić" text)
language sql security definer set search_path = '' as $$
  select r.co, r.ok, case when not r.ok then r."co zrobić" end from private.health_rows() r;
$$;
revoke all on function private.health(), private.health_rows(), private.count_of(text) from public, anon, authenticated;
