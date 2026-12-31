# Funkcje brzegowe

Dla osób piszących bazę i silnik. Właściciel aplikacji potrzebuje tylko `docs/PUSH.md`.

| Funkcja | Kto ją woła | Co robi |
|---|---|---|
| `push` | tylko zegar, ze wspólnym sekretem | wysyła powiadomienia na telefony i sprawdza pokwitowania |
| `clean-files` | tylko zegar, ze wspólnym sekretem | usuwa z magazynu pliki, których nikt nie używa |
| `biz-menu-scan` | właściciel lokalu (metoda `biz.menu.scan`) | czyta zdjęcie karty dań albo cały plik PDF, niczego nie zapisuje |
| `plan-day` | aplikacja, także bez konta | dopisuje ładniejsze zdania do gotowego planu |
| `venues-google` | aplikacja, także bez konta (metoda `venues.google`) | mówi, które to miejsce w Google, żeby Google narysował swoją kartę |
| `apple-revoke` | zalogowana osoba, gdy usuwa konto albo odłącza Apple | oddaje Apple zgodę na logowanie do TAPI |

Dawna funkcja `places` (Google) została usunięta: w Europejskim Obszarze Gospodarczym ocen i zdjęć z Places API nie wolno pokazywać w przewodniku po lokalach. Zamiast niej `venues-google` pozwala Google narysować własną kartę. Lokale są z naszej bazy. Po wdrożeniu usuń starą funkcję na serwerze: `supabase functions delete places` oraz stare `scan-menu`.

## Odpowiedzi

- Udało się: `200` i sam wynik, taki jak w `contract.ts`.
- Nie udało się: kod HTTP inny niż 2xx i `{"error":{"code":"…","details":{…}}}`, czyli `WireFailure` z `contract.ts`. Klient robi z tego `ApiError`.
- `server.ref` to numer, po którym znajdziesz wpis w dzienniku funkcji. Treści błędów dostawcy nie wychodzą na telefon.

`biz-menu-scan`: `POST {"venueId","photo"}` z tokenem osoby, wynik `MenuDraft`. Pełna karta potrafi zająć pół minuty: klient czeka do 70 sekund i sam nie powtarza, bo każda próba liczy się do limitu.

`plan-day`: `POST {"locale","request": PlanRequest,"stops": PlanPlaceRef[],"day"?: number}`, wynik `{"title","intro","notes":[jedno zdanie na przystanek],"ai":true|false}`. Funkcja sama pyta bazę (`plans.fit`), co to za miejsca i o której, więc telefon nie podrzuci własnych faktów. Bez konta, po limicie, bez klucza i przy każdej awarii AI wynik i tak przychodzi: zwykłe zdania złożone z danych planu, `ai: false`. Przy wyjeździe na kilka dni pyta się osobno o każdy dzień: `day` (0 = pierwszy) wybiera go z całej listy, a zdania są tylko o nim.

`apple-revoke`: `POST {"token"}` z tokenem osoby, wynik `{"ok": true}`. `token` to klucz, który telefon dostał przy logowaniu przez Apple i trzyma w pęku kluczy (`session.ts`). Bez kluczy właściciela odpowiada `not_allowed: off`, a telefon usuwa konto mimo to.

`venues-google`: `POST {"venueId"}`, wynik `{"placeId","key"}` albo `null`, gdy Google nie zna tego miejsca. Baza najpierw liczy otwarcie, dopiero potem ktokolwiek pyta Google, i tylko o numer miejsca (`X-Goog-FieldMask: places.id`) najwyżej 200 m od naszej pinezki. Klucza ani numeru z telefonu funkcja nawet nie czyta. Dlaczego tak: `docs/GOOGLE.md`.

## Czego funkcje potrzebują od bazy

Wszystkie w `public`, argument `p jsonb`, wynik `jsonb`, `security definer`, `set search_path = ''`. Prawo wywołania ma **tylko `service_role`**, z wyjątkiem opisanym przy skanie.

### `edge_push_take` — `{limit}` → `{messages: PushMessage[]}`

Bierze z kolejki najwyżej `limit` wiadomości (jeden telefon = jedna wiadomość), `for update skip locked`, i rezerwuje je na 5 minut. Wiadomość, której nikt w tym czasie nie rozliczył, wraca do kolejki. Baza pomija osoby zablokowane, wyłączone tematy i telefony bez adresu.

```ts
interface PushMessage {
  id: string;              // to rozliczenie: jedna wiadomość na jeden telefon
  notificationId: string;  // Notification.id, idzie w danych powiadomienia
  token: string;           // ExponentPushToken[…]
  topic: NotificationTopic; // z app_config.notifications
  title: string;           // już w języku osoby, tak samo jak w skrzynce
  body: string;
  link: AppLink;
  badge: number | null;    // liczba nieprzeczytanych, null = nie ruszaj
  consent: boolean;        // zgoda na oferty w tej chwili; ważna tylko dla tematu 'offers'
  quiet: { from: HHmm; to: HHmm }; // limits.quietFrom / quietTo
  expiresAt: Iso | null;   // po tej chwili nie ma sensu wysyłać (np. początek rezerwacji)
  attempt: number;         // która to próba, od 1
  silent: boolean;         // bez dźwięku: kolejna wiadomość z rozmowy, do której osoba nie zajrzała, albo jej godziny ciszy; brak pola = z dźwiękiem
}
```

### `edge_push_report` — `{results: PushResult[]}` → `{ok: true}`

Może przyjść dwa razy z tym samym wynikiem.

```ts
type PushResult = { id: string } & (
  | { outcome: 'sent'; ticket: string }        // przyjęte, czekamy na pokwitowanie
  | { outcome: 'delivered' }                   // pokwitowane, koniec
  | { outcome: 'retry'; afterS: number; error: string }
  | { outcome: 'hold'; until: Iso }            // cisza nocna: nie zużywa próby
  | { outcome: 'dead'; error: string }         // telefon odinstalował aplikację: usuń adres
  | { outcome: 'dropped'; error: 'consent' | 'expired' }
  | { outcome: 'failed'; error: string }       // nie próbuj więcej
);
```

Przy `dead` usuń adres tylko wtedy, gdy telefon nie zarejestrował go ponownie po wysłaniu.

### `edge_push_tickets` — `{limit}` → `{tickets: {id, ticket}[]}`

Wiadomości `sent` starsze niż 15 minut bez pokwitowania. Każdą podawaj najwyżej raz na 15 minut, a po 24 godzinach uznaj za zakończoną: Expo trzyma pokwitowania dobę.

### `edge_menu_scan_begin` — `{venueId, photo}` → `{scanId, bucket, path}`

Jedyna wołana **tokenem osoby** (`authenticated`). W jednej transakcji sprawdza to samo co każda metoda `biz` dla właściciela (konto, regulamin, blokada, rola), przełącznik `menu_scan`, że zdjęcie wysłała ta sama osoba w celu `menu_scan`, oraz limit `menuScansPerDay` dla lokalu. Zlicza próbę i mówi, gdzie leży plik. Błędy zwykłym `raise … 'P0001'`.

### `edge_menu_scan_end` — `{scanId, outcome: 'ok' | 'empty' | 'failed' | 'not_billed'}` → `{ok: true}`

`not_billed` oddaje próbę do limitu: zdjęcie w ogóle nie poszło do odczytu. Pozostałe zostają policzone, bo każde kosztowało.

### `edge_quota` — `{personId, what, max, hours}` → `{ok: boolean, retryAt: Iso | null}`

Zlicza użycie płatnej usługi przez osobę. Okno zaczyna się od pierwszego użycia i trwa `hours` (najwyżej 168). `ok: false` nic nie dopisuje. Osoba zablokowana albo usunięta dostaje `ok: false` bez godziny.

### `edge_google_begin` — `{venueId, personId?}` → `{placeId, ask}` · `edge_google_found` — `{venueId, placeId}` → `{ok: true}`

Pierwsza sprawdza przełącznik `google` i lokal, liczy otwarcie (`GOOGLE_CARD.perPerson` na osobę albo łącze, `perDay` na wszystkich) i oddaje zapisany numer albo `ask`: czego szukać. Druga zapisuje znaleziony numer, `null` = Google nie zna. Po zmianie nazwy, adresu albo pinezki numeru szukamy od nowa.

### `edge_files_take` — `{limit}` → `{files: {bucket, path}[]}` · `edge_files_done` — `{files}` → `{ok: true}`

Pliki do usunięcia: nigdy nie podpięte od doby albo takie, których treść usunięto. Wiersz znika dopiero po `edge_files_done`.

### `get_secret(secret_name text)` → `text`

Zostaje jak dotąd: odczyt z Vault, tylko dla `service_role`.

## Sekrety

Funkcja szuka najpierw w zmiennych środowiska (Edge Functions → Secrets), potem w Vault.

| Nazwa | Do czego | Konieczny |
|---|---|---|
| `CRON_SECRET` | wspólne hasło zegara i funkcji, najmniej 32 znaki. Musi być w **Vault**, bo zegar czyta go z bazy | tak |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | czytanie karty dań i zdania do planu. Dokładna nazwa modelu, bez „latest” | nie: bez nich skan mówi „wyłączone”, a plan ma zwykłe zdania |
| `GOOGLE_CARD_KEY`, `GOOGLE_PLACES_KEY` | karta Google: pierwszy do rysowania, zamknięty na adres naszej strony, drugi do szukania numeru miejsca (`docs/GOOGLE.md`) | nie: bez nich guzik otwiera Google Maps |
| `EXPO_ACCESS_TOKEN` | gdy w Expo włączysz „Enhanced Security for Push” | nie |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SERVICES_ID`, `APPLE_PRIVATE_KEY` | oddanie zgody Apple przy usuwaniu konta. Ostatni to cała treść pliku `.p8` | gdy działa logowanie Apple (`docs/LOGOWANIE.md`) |
| `ALLOWED_ORIGINS` | dodatkowe adresy stron, po przecinku, np. `http://localhost:4321` | nie |

## Sprawdzanie

`npm run test:db -- zegar` sprawdza, że każda funkcja bazy wołana stąd istnieje, ma te argumenty i te prawa, oraz że `cron.sql` działa.

```
npx deno@2 task check
npx deno@2 task test
```

w `supabase/functions`. Testy podstawiają własne serwery w miejsce Expo, Gemini i bazy, nic nie wychodzi do sieci.
