-- Zegar. To nie jest migracja: uruchom raz, ręcznie, na działającym projekcie (Supabase → SQL Editor),
-- po migracjach i po wgraniu funkcji. Można uruchomić drugi raz, niczego nie zdubluje.
--
-- Najpierw jedna linia w SQL Editor, z adresem Twojego projektu (Project Settings → Data API), bez ukośnika na końcu:
--
--   select vault.create_secret('https://abcdefgh.supabase.co', 'PROJECT_URL');
--
-- Potem całość tego pliku. Hasło CRON_SECRET, którym zegar przedstawia się funkcjom, powstaje tu samo i zostaje
-- w Vault: funkcje czytają je z tego samego miejsca. Nie wpisuj go nigdzie indziej.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets s where s.name = 'PROJECT_URL' and length(btrim(s.decrypted_secret)) > 0) then
    raise exception 'Brakuje w Vault: PROJECT_URL. Pierwsze linie tego pliku mówią, jak go dodać.';
  end if;
  if not exists (select 1 from vault.decrypted_secrets s where s.name = 'CRON_SECRET') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'CRON_SECRET', 'Hasło zegara do funkcji brzegowych');
  elsif exists (select 1 from vault.decrypted_secrets s where s.name = 'CRON_SECRET' and length(btrim(s.decrypted_secret)) < 32) then
    raise exception 'CRON_SECRET jest za krótki. Usuń go w Integrations → Vault i uruchom ten plik jeszcze raz.';
  end if;
end $$;

create schema if not exists private;

-- Budzi jedną funkcję. Nie czeka na odpowiedź: pg_net wysyła w tle, a wynik widać przez kilka godzin
-- w net._http_response i w dzienniku funkcji. Hasło czyta z Vault przy każdym wywołaniu, więc nie ma go
-- w cron.job, gdzie widziałby je każdy, kto widzi listę zadań.
create or replace function private.wake_edge(function_name text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := rtrim(btrim((select decrypted_secret from vault.decrypted_secrets where name = 'PROJECT_URL')), '/')
           || '/functions/v1/' || function_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', btrim((select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET'))
    ),
    body := '{}'::jsonb,
    -- Wysyłka pracuje najwyżej ok. minuty.
    timeout_milliseconds := 90000
  );
$$;
revoke all on function private.wake_edge(text) from public, anon, authenticated;

-- cron.schedule z tą samą nazwą podmienia zadanie. Godziny pg_cron są w UTC.

-- Zegar samej bazy: wygasłe kupony i rezerwacje, przypomnienia, koniec próby, usunięte konta. Migracja 0017
-- włącza go sama, tu jest na wypadek, gdyby się jej nie udało.
select cron.schedule('tapi-tick', '* * * * *', 'select private.tick()');

-- Powiadomienia na telefon i pokwitowania: co minutę.
select cron.schedule('tapi-push', '* * * * *', $$select private.wake_edge('push')$$);

-- Pliki, których nikt nie używa: raz w nocy, 4:20 zimą i 5:20 latem.
select cron.schedule('tapi-clean-files', '20 3 * * *', $$select private.wake_edge('clean-files')$$);

-- Dziennik samego zegara rośnie o ponad tysiąc wierszy dziennie. Zostaje tydzień.
select cron.schedule('tapi-cron-log', '40 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

-- Czy działa? Po dwóch minutach:
--   select jobname, schedule, active from cron.job where jobname like 'tapi-%';
--   select status_code, content, created from net._http_response order by created desc limit 5;
--     200 i {"messages":…}  jest dobrze
--     401                   CRON_SECRET w Vault jest inny niż w Edge Functions → Secrets
--     404                   funkcja nie jest wgrana albo zły PROJECT_URL
--   select value from public.app_state where key = 'clock';
--     "errors": {}          zegar bazy działa; inaczej jest tu nazwa zepsutej rzeczy i powód
--
-- Wyłączenie wysyłki od razu:   select cron.unschedule('tapi-push');
