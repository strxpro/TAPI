# Logowanie przez Google i Apple

Kod z e-maila działa bez tego. Google i Apple to dwa dodatkowe guziki: jedno dotknięcie zamiast wpisywania adresu.

Dopóki nie zrobisz kroków niżej, w prawdziwej aplikacji tych guzików **nie ma**, żeby nikt nie trafił na coś, co nie działa. W pokazie są, wchodzą na przykładowe konta i mówią o tym wprost.

## Ile to kosztuje

| Co | Cena | Czy i tak jest potrzebne |
|---|---|---|
| Google: logowanie | 0 zł, bez limitu osób | |
| Apple: konto deweloperskie | 99 dolarów **co rok** | tak, bez niego nie ma aplikacji w App Store |
| Własny adres w oknie Google (patrz ramka w kroku 1) | 10 dolarów miesięcznie, tylko przy płatnym planie Supabase (25 dolarów miesięcznie) | nie |

Ceny sprawdzone 31 grudnia 2026. Supabase nie dolicza nic za samo logowanie: do 50 000 osób miesięcznie mieści się w planie darmowym.

**Na iPhonie nie da się dać samego Google.** App Store (zasada 4.8) wymaga wtedy drugiego sposobu, który chroni prywatność, i Apple go spełnia. Aplikacja pilnuje tego sama: gdy włączysz tylko Google, pokaże go na Androidzie, a na iPhonie poczeka na Apple.

## Zanim zaczniesz

Zrób kroki 1–3 z `docs/BAZA.md`. Polecenie `npx supabase config push` ustawia od razu adres powrotu do aplikacji i pozwala podłączać Google i Apple w ustawieniach konta.

Przyda się **adres zwrotny**. W Supabase: Authentication → Sign In / Providers → Google, pole „Callback URL”. Wygląda tak: `https://TWOJ_PROJEKT.supabase.co/auth/v1/callback`. Skopiuj go, ten sam wkleisz w Google i w Apple.

## 1. Google (ok. 15 minut)

1. Wejdź na console.cloud.google.com, zaloguj się i utwórz projekt „TAPI”.
2. Wyszukaj u góry **Google Auth Platform** i kliknij „Get started”. Nazwa: TAPI. Adres pomocy: Twój e-mail. Odbiorcy: **External**. Logo na razie zostaw puste.
3. **Clients → Create client → Web application.** Tak, „web”, także dla telefonu: okno logowania otwiera się w przeglądarce. W „Authorized redirect URIs” wklej adres zwrotny i kliknij „Create”.
4. Skopiuj **Client ID** i **Client secret**. Sekret zapisz od razu, później Google może go już nie pokazać.
5. **Audience → Publish app.** Bez tego zalogują się tylko osoby, które sam wpiszesz na listę testową.
6. W Supabase, na tej samej stronie co adres zwrotny: włącz Google, wklej Client ID i Client secret, zapisz.

Prosimy Google tylko o imię, adres i zdjęcie profilowe konta. Przy takiej prośbie nie ma limitu 100 osób ani sprawdzania aplikacji. Zdjęcia nie używamy.

> **Co zobaczy gość.** W oknie Google stoi „przejdź do TWOJ_PROJEKT.supabase.co”, a nie „TAPI”. Działa to tak samo, tylko wygląda mniej znajomo. Żeby stała tam Twoja nazwa i logo, trzeba własnego adresu w Supabase (np. `konto.tapi.app`) i potwierdzenia marki w Google. Da się to zrobić później. Pamiętaj wtedy zmienić adres zwrotny w Google i w Apple.

## 2. Apple (ok. 30 minut)

Potrzebne płatne konto na developer.apple.com. Wszystko jest w „Certificates, Identifiers & Profiles”.

1. **Identifiers → App IDs → `app.tapi.mobile`.** Zaznacz „Sign in with Apple” i zapisz. Jeśli go nie ma, zakłada go pierwsze `eas build` na iPhone.
2. **Identifiers → + → Services IDs.** Opis: TAPI. Identyfikator: `app.tapi.logowanie`. Zapisz, otwórz go z listy, zaznacz „Sign in with Apple” i kliknij „Configure”: główna aplikacja to `app.tapi.mobile`, domena to `TWOJ_PROJEKT.supabase.co`, a adres powrotu to skopiowany adres zwrotny.
3. **Keys → +.** Nazwa: TAPI logowanie. Zaznacz „Sign in with Apple”, wskaż `app.tapi.mobile` i pobierz plik `AuthKey_….p8`. **Da się go pobrać tylko raz.** Schowaj go w bezpiecznym miejscu, nigdy w tym folderze.
4. **Team ID** to dziesięć znaków w zakładce Membership.
5. Na komputerze, w folderze projektu, zrób z pliku hasło dla Supabase:

   ```
   node tools/apple-secret.mjs ŚCIEŻKA/AuthKey_ABC123DEFG.p8 TEAM_ID app.tapi.logowanie
   ```

6. W Supabase: Authentication → Sign In / Providers → Apple. Włącz, w „Client IDs” wpisz `app.tapi.logowanie`, w „Secret Key” wklej to, co pokazało polecenie, zapisz.

> **To hasło wygasa po pół roku, dłużej Apple nie pozwala.** Polecenie podaje datę. Ustaw przypomnienie w kalendarzu tydzień wcześniej i zrób nowe tym samym poleceniem. Gdy zapomnisz, przestanie działać tylko guzik Apple. Kod z e-maila i Google działają dalej, nikt nie traci konta.

**Listy na ukryty adres.** Apple pozwala ukryć e-mail i daje nam zastępczy. Żeby kody na niego dochodziły: Services → Sign in with Apple for Email Communication → Configure → + i wpisz adres, z którego TAPI wysyła pocztę.

**Oddanie zgody przy usuwaniu konta.** Apple tego wymaga. Wpisz raz te cztery wartości (ostatnia to cała treść pliku `.p8`) i wgraj funkcje poleceniem z `docs/BAZA.md`:

```
npx supabase secrets set APPLE_TEAM_ID=… APPLE_KEY_ID=… APPLE_SERVICES_ID=app.tapi.logowanie APPLE_PRIVATE_KEY="$(cat ŚCIEŻKA/AuthKey_ABC123DEFG.p8)"
```

Te cztery nie wygasają.

## 3. Włączenie w aplikacji

W pliku `src/view/config/login.ts` jest jedno miejsce z dwoma przełącznikami:

```ts
export const LOGIN = { google: true, apple: true };
```

Zmień `false` na `true` przy tym, co masz gotowe w Supabase, i zbuduj aplikację od nowa. To samo miejsce wyłącza guziki. Gdy coś pójdzie źle z dnia na dzień, szybciej wyłączyć dostawcę w Supabase: guzik wtedy powie, że to chwilowo nie działa, i zaprosi do kodu z e-maila.

## 4. Sprawdź na telefonie

W zbudowanej aplikacji, nie w Expo Go: Expo Go w domowej sieci nie ma adresu, pod który Google mogłoby odesłać, więc guzików tam nie zobaczysz.

1. Zaloguj się kodem na swój adres Gmail, wyloguj się i wejdź przez Google z tym samym adresem. Ma to być **to samo konto**.
2. Ustawienia → Konto: podłącz Apple, wyloguj się, wejdź przez Apple.
3. Zacznij logowanie i zamknij okno. Nic złego nie ma się stać.
4. Usuń konto próbne założone przez Apple. W iPhonie, w Ustawienia → Twoje imię → Logowanie się przez Apple, TAPI ma zniknąć z listy.

| Co widać | Dlaczego |
|---|---|
| `redirect_uri_mismatch` w oknie Google | adres zwrotny w Google nie jest dokładnie taki jak w Supabase |
| `invalid_client` w oknie Apple | zły Services ID albo hasło wygasło, zrób nowe |
| po zalogowaniu otwiera się strona tapi.app zamiast aplikacji | nie było `npx supabase config push`, brakuje `tapi://auth/*` w Authentication → URL Configuration |
| aplikacja mówi, że konto albo adres należy już do kogoś | adres ma w TAPI osobne konto: wejdź kodem z e-maila i podłącz Google albo Apple w ustawieniach |
| guzika w ogóle nie ma | przełącznik w `login.ts` stoi na `false` albo to iPhone i jest włączony tylko Google |

## Jak pilnujemy, żeby nikt nie wszedł na cudze konto

- **Jedno konto na adres, ale tylko potwierdzony.** Google albo Apple musi powiedzieć, że adres należy do tej osoby. Niepotwierdzony nie otwiera niczego. Dlatego w Supabase **nigdy nie wyłączaj „Confirm email”**: bez tego każdy adres uchodzi za potwierdzony.
- **Okno należy do telefonu, nie do nas.** Hasła do Google i Apple nie widzimy i nie możemy podejrzeć.
- **Powrót ma jednorazowe hasło.** Podrzucony link z cudzym logowaniem nie zaloguje nikogo, a przechwycony kod jest bezużyteczny, bo druga połowa nie opuszcza telefonu (PKCE).
- **Ostatniego sposobu nie da się odłączyć**, więc nikt nie zamknie się poza własnym kontem.
- **Cudzego Google ani Apple nie da się podłączyć** do swojego konta.

Dla programistów: `src/view/api/trip.ts` (zasady), `session.ts` (przebieg), `pkce.ts`, `src/native/login.ts` (okno), `supabase/functions/apple-revoke`. Testy: `npm test -- api/oauth demo/ways bridge/links apple-secret`.

## Co sprawdzone, a co nie

31 grudnia 2026 cały przebieg przeszedł na **prawdziwym serwerze logowania Supabase** (ten sam program, uruchomiony u nas, z prawdziwą bazą) i podstawionych stronach Google i Apple: nowe konto, drugie wejście, ten sam adres w Google i w Apple, ukryty adres, podłączenie, odłączenie, „Anuluj”, blokada, niepotwierdzony cudzy adres, przechwycony i drugi raz użyty kod, powrót pod obcy adres.

**Niesprawdzone, bo wymaga Twoich kont:** prawdziwe okna Google i Apple na telefonie, dostarczanie listów na ukryty adres i oddanie zgody Apple. Kroki i zasady Google opisałem według wyników wyszukiwania, bo stron pomocy Google nie dało się stąd otworzyć; Apple i Supabase według ich własnej dokumentacji. Nazwy guzików w panelach Google, Apple i Supabase zmieniają się co jakiś czas.
