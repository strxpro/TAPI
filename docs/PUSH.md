# Powiadomienia na telefon

## Jaką drogę pokonuje jedno powiadomienie

1. **Coś się dzieje**: lokal przyjmuje rezerwację. Baza zapisuje wiadomość w skrzynce w języku tej osoby i odkłada ją do wysłania na każdy jej telefon.
2. **Co minutę budzi się zegar** i woła funkcję `push`. Zna ona hasło, którego nie ma w aplikacji, więc nikt inny jej nie uruchomi.
3. **Funkcja zabiera paczkę z kolejki** i oddaje ją usłudze Expo, a ta przekazuje Apple albo Google. Dwa uruchomienia naraz nie wyślą tego samego.
4. **Telefon dzwoni.** Dotknięcie otwiera od razu to miejsce, o którym mowa.
5. **Po kwadransie funkcja pyta o pokwitowania.** Telefon, z którego usunięto aplikację, znika z listy.

Gdy Expo nie odpowiada, próbujemy jeszcze cztery razy, coraz rzadziej: po 30 sekundach, 2, 8 i 32 minutach. Potem odpuszczamy. Wiadomość i tak czeka w skrzynce w aplikacji. Przypomnienie, na które jest już za późno, nie wychodzi wcale.

## Oferty mają ostrzejsze zasady

- Tylko do osób, które włączyły zgodę na oferty. Cofnięta zgoda działa od razu, także na to, co już czeka w kolejce.
- Nigdy między **21:00 a 9:00** czasu krakowskiego. Co trafi na tę porę, czeka do rana.
- Najwyżej dwie wysyłki w tygodniu, nigdy o alkoholu, bez dźwięku.

Zgodę i ciszę sprawdza baza, a potem jeszcze raz funkcja. Godziny są w `src/view/config/business.ts` (`LIMITS`).

## Co musisz kliknąć, żeby zadziałało

Potrzebne raz. Bez tego aplikacja działa, tylko telefon milczy, a wiadomości są w skrzynce.

**1. Supabase**

1. Wznów projekt i wgraj migracje.
2. Edge Functions: w folderze projektu uruchom `npx supabase login`, `npx supabase link`, `npx supabase functions deploy`.
3. Usuń stare funkcje: `npx supabase functions delete places` i `npx supabase functions delete scan-menu`.
4. Integrations → Vault: dodaj `PROJECT_URL` (adres projektu) i `CRON_SECRET` (długie losowe hasło).
5. SQL Editor: wklej `supabase/cron.sql` i uruchom. Plik sam powie, czego brakuje, a na końcu ma dwa zapytania sprawdzające, czy działa.

**2. iPhone** (potrzebne płatne konto Apple Developer)

1. `npx eas-cli@latest build -p ios --profile preview`
2. Na pytanie o klucz powiadomień odpowiedz „yes”. EAS sam go utworzy i zapisze.

**3. Android** (bezpłatne konto Firebase)

1. console.firebase.google.com → nowy projekt → dodaj aplikację Android o nazwie `app.tapi.mobile` → pobierz `google-services.json`.
2. Połóż plik w folderze projektu i wpisz w `app.json`, w części `android`: `"googleServicesFile": "./google-services.json"`.
3. Firebase → Ustawienia projektu → Konta usługi → „Wygeneruj nowy klucz prywatny”. Tego pliku **nie dodawaj do repozytorium**.
4. `npx eas-cli@latest credentials` → Android → Google Service Account → klucz do powiadomień (FCM V1) → wskaż pobrany plik.
5. `npx eas-cli@latest build -p android --profile preview`

**4. Sprawdź:** zainstaluj zbudowaną aplikację, zaloguj się, włącz powiadomienia i zrób rezerwację z drugiego konta. Najpóźniej po dwóch minutach telefon zadzwoni.

## Expo Go czy własna wersja

| | Expo Go, iPhone | Expo Go, Android | Zbudowana aplikacja |
|---|---|---|---|
| Skrzynka w aplikacji | tak | tak | tak |
| Przypomnienie ustawione w telefonie | tak | tak | tak |
| Powiadomienie z serwera | powinno, bez gwarancji | **nie** | tak, po krokach wyżej |
| To samo na emulatorze zamiast telefonu | nie | nie | nie |

Android w Expo Go nie odbiera ich od wersji SDK 53, to decyzja Expo. Na iPhonie w Expo Go powiadomienie przychodzi pod nazwą i ikoną Expo Go. W trybie „Pokaz” nic nie wychodzi z telefonu.

## Gdy telefon milczy

| Objaw | Przyczyna |
|---|---|
| `net._http_response` pokazuje 401 | hasło w Vault i w Edge Functions → Secrets jest różne |
| 404 | funkcja nie jest wgrana albo zły `PROJECT_URL` |
| 200, a w dzienniku `InvalidCredentials` | brak klucza Apple albo Google w EAS |
| 200 i `stopped: "http 401"` | w Expo włączono „Enhanced Security for Push”: dodaj sekret `EXPO_ACCESS_TOKEN` |
| 200 i `messages: {}` | nic nie czekało: telefon nie jest zarejestrowany albo osoba wyłączyła ten temat |

Nie sprawdzone na prawdziwym telefonie ani na działającym projekcie Supabase: wysyłkę i jej błędy sprawdzają testy z podstawionym Expo. Szczegóły dla programisty: `supabase/functions/README.md`.
