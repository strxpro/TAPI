-- Zegar funkcji brzegowych. To nie jest migracja: uruchom raz, ręcznie, na działającym projekcie
-- (Supabase → SQL Editor), gdy funkcje są już wgrane. Można uruchomić drugi raz, niczego nie zdubluje.
--
-- Zanim uruchomisz:
--   1. Database → Extensions: włącz pg_cron i pg_net (poniżej robi to też sam plik).
--   2. Integrations → Vault: dodaj dwa sekrety, dokładnie o tych nazwach
--        PROJECT_URL   adres projektu, np. https://abcdefgh.supabase.co (bez ukośnika na końcu)
--        CRON_SECRET   długie losowe hasło, najmniej 32 znaki; zrobisz je poleceniem
--                      select encode(extensions.gen_random_bytes(32), 'hex');
--      Funkcje przeczytają CRON_SECRET z tego samego Vault. Nie wpisuj go w tym pliku.
--   3. Uruchom całość. Gdy brakuje sekretu, plik zatrzyma się i powie którego.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  missing text;
begin
  select string_agg(n.name, ', ') into missing
    from (values ('PROJECT_URL'), ('CRON_SECRET')) as n(name)
   where not exists (
     select 1 from vault.decrypted_secrets s where s.name = n.name and length(btrim(s.decrypted_secret)) > 0
   );
  if missing is not null then
    raise exception 'Brakuje w Vault: %', missing;
  end if;
  if exists (select 1 from vault.decrypted_secrets where name = 'CRON_SECRET' and length(btrim(decrypted_secret)) < 32) then
    raise exception 'CRON_SECRET jest za krótki. Potrzeba najmniej 32 znaków.';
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
--
-- Wyłączenie wysyłki od razu:   select cron.unschedule('tapi-push');
