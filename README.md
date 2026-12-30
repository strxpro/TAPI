# TAPI

Stukasz telefonem w stojak w lokalu i od razu masz jego kartę, ofertę i punkty, a mapa miasta odsłania się z każdą wizytą. Jedna aplikacja dla gości, lokali i właściciela TAPI.

## Otwórz na telefonie bez komputera

Zainstaluj **Expo Go**, wejdź na telefonie na https://tapi-expo.vercel.app i stuknij „Otwórz na iPhonie”. To wersja pokazowa: dane są przykładowe i zostają w telefonie.

Nową wersję pakuje `node tools/expo-go.mjs https://tapi-expo.vercel.app`. Folder `dist-expo-go` wgraj na ten adres (`npx vercel deploy dist-expo-go --prod`).

## Uruchom z komputera

Potrzebujesz komputera z [Node.js](https://nodejs.org) 22.13 lub nowszym i aplikacji **Expo Go** na telefonie (App Store albo Google Play).

```bash
npm ci
npm start
```

Telefon i komputer muszą być w tej samej sieci Wi-Fi. Zeskanuj kod QR z terminala: na iPhonie zwykłym aparatem, na Androidzie w Expo Go.

| Problem | Co zrobić |
|---|---|
| Telefon nie widzi komputera | Zezwól Node.js na sieć prywatną w zaporze albo uruchom `npm start -- --tunnel` |
| Expo Go pisze o niezgodnej wersji SDK | Zaktualizuj Expo Go. Projekt używa SDK 58 |
| Widać starą wersję | Zatrzymaj, uruchom `npm start -- --clear` i otwórz projekt w Expo Go od nowa |

Bez ustawionej bazy aplikacja działa w trybie pokazowym: dane są przykładowe i zapisują się w telefonie. Żeby podłączyć bazę, skopiuj `.env.example` do `.env.local`, wpisz adres i klucz publiczny Supabase i uruchom `npm start` ponownie.

W Expo Go na Androidzie nie działają powiadomienia wysyłane z serwera. Do nich potrzebna jest własna wersja aplikacji.

## Obejrzyj w przeglądarce

```bash
npm run demo
```

Otwórz http://localhost:4321. Widok składa się sam po każdej zmianie, wystarczy odświeżyć stronę.

Ta sama aplikacja jako strona do wgrania na dowolny serwer: `node tools/preview.mjs` (folder `dist-pokaz`).

## Zbuduj aplikację

```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview      # plik .apk do instalacji
npx eas-cli build --platform all --profile production       # do sklepów
```

iPhone wymaga płatnego konta Apple Developer. Adres i klucz Supabase dla wersji budowanych ustawia się w Expo: `npx eas-cli env:create`.

## Sprawdź, czy działa

| Polecenie | Co robi |
|---|---|
| `npm run view` | składa widok do `assets/app.html` i pokazuje, ile co waży |
| `npm run typecheck` | sprawdza typy |
| `npm test` | testy logiki (`*.test.ts`) |
| `npm run e2e` | klika po aplikacji jak palec (`tests/e2e/*.spec.mjs`); `npm run e2e -- mapa` tylko wybrane |
| `npm run export` | sprawdza, czy paczki na iPhone'a i Androida się składają |

Testy `e2e` potrzebują Playwrighta: `npm install --no-save playwright && npx playwright install chromium`.

## Gdzie co jest

`docs/PRODUKT.md` mówi, co budujemy. `docs/ARCHITEKTURA.md` opisuje foldery i dane. `docs/HISTORIA.md` pamięta, co było wcześniej. Zasady dla piszących kod są w `AGENTS.md`.
