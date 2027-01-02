# Jak to jest zbudowane

```
telefon ── Expo (React Native, SDK 58) ── WebView ── widok (React + TypeScript, jeden plik HTML)
                    │  most: haptyka, dźwięk, aparat,           │
                    │  NFC, push, lokalizacja, sejf na sesję    │  api.call('…') 
                    ▼                                            ▼
              src/native, src/bridge                    demo (w telefonie)  albo  Supabase (RPC)
```

Ten sam widok działa w aplikacji, w przeglądarce i w testach. Dzięki temu to, co sprawdzone w testach, jest tym, co zobaczy użytkownik.

## Foldery i właściciele

Każda grupa pisze **tylko w swoich folderach**. Zmiana w cudzym folderze = prośba w raporcie (`requests`), nie edycja.

| Folder | Właściciel |
|---|---|
| `src/view/kit`, `motion`, `feel`, `theme` | Design |
| `src/view/shell`, `main.tsx`, `i18n/core.ts` | Fundament |
| `src/view/api` (`contract.ts` zmienia tylko lider) | Silnik |
| `src/view/config` | lider |
| `src/view/guest/<funkcja>` | grupy gościa |
| `src/view/biz/<funkcja>` | grupy firmy |
| `src/view/admin/<funkcja>` | grupa admina |
| `App.tsx`, `src/native`, `src/bridge` | Expo |
| `supabase/` | Silnik |
| `web/` | Strona |
| `tests/` | QA (grupa dopisuje własny plik `tests/e2e/<funkcja>.spec.mjs`) |

Folder funkcji: `index.tsx` (eksportuje ekrany), `*.tsx`, `*.css`, `copy.ts` (`{ pl, en, it }`, te same klucze).

## Kontrakt danych

- `src/view/api/contract.ts` to jedyna prawda o danych: typy i lista metod. Pieniądze w groszach (liczby całkowite). Chwile w ISO UTC, daty `YYYY-MM-DD`, godziny `HH:mm` w strefie lokalu.
- Każda metoda = jedna funkcja w bazie `public.api_<obszar>_<nazwa>(p jsonb) returns jsonb` i jedna w `api/demo`. Ten sam scenariusz testowy przechodzi na obu.
- Widok nigdy nie pyta tabel bezpośrednio. Tabele są zamknięte (RLS bez dostępu do zapisu), funkcje sprawdzają kto pyta i co mu wolno.
- Ceny, punkty, limity, ważność kodów liczy baza. Telefonowi nie wierzymy.
- Ekrany używają haków `useQuery('venues.list', args)` i `useMutation('bookings.create')`; stany ładowania, pusty, błąd i brak sieci są obowiązkowe.

## Budowanie i sprawdzanie

- `npm run view` składa `src/view` w `assets/app.html` (jeden plik, bez żadnego skryptu z sieci; build odmawia złożenia zepsutego kodu).
- `npm run typecheck`, `npm test`, `npm run e2e`.
- `npm run demo` podaje widok pod adresem lokalnym, żeby obejrzeć go w przeglądarce.
- `node tools/waga.mjs` pokazuje, ile waży każdy folder i każda paczka, i wymienia najcięższe pliki do pierwszego ekranu. Liczy z map gotowego kodu, więc to waga prawdziwa, nie szacunek. Limity są w tym pliku (cały widok 6,5 MB, start 1,4 MB, z pokazem 1,6 MB, pierwszy skrypt 800 kB). `npm run view` tylko ostrzega, wydanie (`--check`) się zatrzymuje.
- `node tools/start.mjs stary.html nowy.html` mierzy start na 4× wolniejszym procesorze. Po pierwszym skrypcie żadne zadanie nie powinno trwać dłużej niż 100 ms.

**Paczki.** Build sam dzieli kod: każdy `import('./Ekran')` to osobna paczka, spakowany tekst w tym samym pliku, otwierany dopiero przy wejściu na ekran (`tools/packs.mjs`, `tools/packs-loader.js`). Twoja grupa nic nie ustawia, ale pilnuje trzech rzeczy:

- W `index.tsx` funkcji są tylko `import()`, bez zwykłych importów ekranów, danych i obrazków. Ten plik jest czytany przy starcie.
- Ciężka biblioteka wchodzi przez `import()` w miejscu, w którym jest potrzebna, nigdy w `kit`, `shell` ani `theme`.
- Długie liczenie dziel na kawałki z przerwą, żeby palec nie czekał.

Słownik (`src/view/i18n/words/`) leży w dokumencie po jednym niespakowanym kawałku na język. Pierwsze pytanie o słowo otwiera go od ręki, bez czekania, więc zmiana języka nie mignie i nie potrzebuje sieci. Pokaz czyta metody firmy i panelu TAPI dopiero, gdy ktoś tam wejdzie (`api/demo/methods/panel.ts`).

Paczkę otwiera `DecompressionStream`, a gdzie go nie ma, zwykły kod w `packs-loader.js`. Nowy ekran i nowy arkusz sprawdza sam test `tests/e2e/paczki.spec.mjs`: jeśli potrzebuje parametrów, dopisz je w `paramsOf()`.

## Aparat i most

- **Skaner** (`src/native/Scanner.tsx`) to trzy rzeczy osobno: lekki ekran z kolorem, okienkiem i guzikami, który stoi w klatce dotknięcia; sam aparat (`Lens.tsx`), budowany dopiero po tej klatce; ruch wokół okienka (`Frame.tsx`). Aparat zamontowany po zamknięciu śpi 75 s i wtedy nie pracuje, w tle znika. Na Androidzie zamyka się od razu, bo tam nie umie spać.
- **Obwódka w natywnym widoku ma zawsze `overflow: 'hidden'`.** Bez tego React Native maluje ją procesorem do obrazka tak dużego jak cały widok.
- Zakładka „Skanuj” prosi o aparat już w dotknięciu (`guest/stuknij/early.ts`), zanim React narysuje ekran pod spodem.
- `on('covered', …)`, `covered()` i `<html data-covered>`: aparat leży na całym widoku. Kto rysuje, ten staje i oddaje ciężkie płótna.
- `motion.watch({ on })` i `on('shake', ({ force }) => …)`: potrząśnięcie telefonem. Czujnik działa tylko, gdy ktoś czeka i aplikacja jest na ekranie. W `app.json` wtyczka `expo-sensors` stoi przed `expo-location`, bo ta druga kasuje opis zgody na ruch wszystkiemu, co stoi za nią. W Expo Go potrząśnięcie otwiera też menu Expo (Settings → Tool Menu Gestures → Shake device), więc palec zawsze musi wystarczyć.
- `feel` puszcza przez most najwyżej jeden wzór na 60 ms; z kilku naraz zostaje ten, który mówi więcej.
- `app.probe()` mówi, ile trwał start i otwarcie aparatu na tym telefonie. `null` znaczy, że telefon tego nie podaje.
