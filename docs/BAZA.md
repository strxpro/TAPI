# Baza na żywo

Bez tego aplikacja działa jako „Pokaz”. Po tych krokach działa naprawdę: konta, lokale, rezerwacje, zdjęcia, powiadomienia. Około pół godziny, raz.

Wszystkie polecenia uruchamiasz w folderze projektu, na komputerze z Node.js.

## 1. Projekt

**Nowy (zalecane, gdy w starym nie ma prawdziwych danych).** supabase.com → New project → region Frankfurt. Zapisz hasło bazy.

**Albo stary, uśpiony.** Wejdź w niego i kliknij „Restore project”. Zanim pójdziesz dalej, zrób kopię: Database → Backups. Potem w kroku 2 przeczytaj ramkę.

## 2. Tabele i zasady

```
npx supabase login
npx supabase link
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

`link` pyta, który to projekt. `--dry-run` tylko pokazuje listę: w nowym projekcie mają tam być wszystkie pliki od `0001` do ostatniego. Ostatnie polecenie je wgrywa. Tworzy też kubły na zdjęcia i zegar bazy.

> **Tylko stary projekt.** `npx supabase migration list --remote` pokaże, co już w nim jest. Jeśli tabele z plików 0001–0005 istnieją, a lista ich nie zna, powiedz to bazie: `npx supabase migration repair --remote --status applied 0001 0002 0003 0004 0005`. Dopiero potem `db push`. Wiersze starych tabel zostają w schemacie `legacy`.

## 3. Logowanie kodem

```
npx supabase config push
```

Ustawia sześciocyfrowy kod i mail po polsku, angielsku i włosku (`supabase/templates/kod.html`). Bez tego Supabase wysyła link i nikt się nie zaloguje.

**Własna poczta jest konieczna.** Wbudowana poczta Supabase pisze tylko do osób z Twojego zespołu, kilka razy na godzinę. Authentication → Emails → SMTP Settings: wpisz dane od dostawcy poczty. Potem Authentication → Rate Limits: podnieś liczbę maili na godzinę.

## 4. Funkcje i zegar

```
npx supabase functions deploy --use-api --prune
```

`--prune` usuwa z serwera stare funkcje, których nie ma już w projekcie.

Potem w przeglądarce SQL Editor:

1. `select vault.create_secret('https://TWOJ_PROJEKT.supabase.co', 'PROJECT_URL');`
2. Wklej cały plik `supabase/cron.sql` i uruchom. Hasło między zegarem a funkcjami powstaje samo.

Czytanie karty dań ze zdjęcia i ładniejsze opisy planu są dodatkiem. Chcesz je mieć: `npx supabase secrets set GEMINI_API_KEY=… GEMINI_MODEL=…`, a potem włącz „Menu ze zdjęcia” w panelu admina (`Biznes`).

## 5. Aplikacja i Ty jako admin

1. Skopiuj `.env.example` do `.env.local`. Wpisz adres projektu i klucz `sb_publishable_…` (Project Settings → API Keys). Klucza `sb_secret_…` nigdy tu nie wpisuj.
2. `npm start`, zaloguj się swoim mailem. Na serwer budujący EAS plik `.env.local` nie trafia, więc przed pierwszym `eas build` wyślij go osobno: `npx eas-cli@latest env:push preview` i to samo z `production`.
3. SQL Editor, z Twoim adresem:

```sql
insert into public.app_admins (user_id) select id from auth.users where email = 'twoj@adres.pl';
```

## 6. Pięć minut sprawdzania

W SQL Editor:

```sql
select * from private.health();
```

Każdy wiersz ma mieć `ok` = true. Gdy nie ma, obok stoi, co zrobić. Wiersze „Zegar bazy” i „Funkcja push odpowiada” potrzebują dwóch minut od kroku 4.

Potem dwa telefony i dwa różne maile:

1. Pierwszy: „Mój lokal” → dodaj lokal ze zdjęciem → w panelu admina przyjmij go.
2. Drugi: znajdź ten lokal i zarezerwuj stolik.
3. Pierwszy: przyjmij rezerwację. Na drugim zmieni się sama po chwili.
4. Drugi: `Ja` → ustaw zdjęcie. Zdjęcie widać też po zamknięciu i otwarciu aplikacji.

Powiadomienia na zablokowany ekran wymagają jeszcze zbudowanej aplikacji: `docs/PUSH.md`.

## Warto wiedzieć

- Darmowy projekt Supabase zasypia po tygodniu bez ruchu. Przed otwarciem dla gości przejdź na płatny: ma też codzienne kopie.
- Zmieniasz cenę albo limit w `src/view/config/business.ts`? `node supabase/tests/app-config.mjs > supabase/migrations/0018_liczby.sql` (kolejny wolny numer), potem `npx supabase db push --remote`.
- Wgranych migracji nie zmieniaj. Każda poprawka to nowy plik z następnym numerem.
- `npm run test:db` sprawdza całą bazę na komputerze programisty, na pustym PostgreSQL, nigdy na prawdziwym projekcie.

Sprawdzone na zwykłym PostgreSQL 16 z atrapą Supabase: wgranie wszystkich migracji poleceniem `db push` (Supabase CLI 3.8), także na bazę ze starymi plikami 0001–0005, reguły zdjęć, zegar i funkcje. Nie sprawdzone na działającym projekcie Supabase: `config push`, wgranie funkcji, prawdziwa poczta.
