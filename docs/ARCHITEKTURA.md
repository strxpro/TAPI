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
