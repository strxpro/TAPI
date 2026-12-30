# Skąd się to wzięło

Krótka pamięć projektu: co było przed obecną wersją, co z tego wynika i czego nie powtarzać. Aktualny opis aplikacji jest w `PRODUKT.md` i `ARCHITEKTURA.md`.

## Co było (sierpień 2026)

1. **Ekrany w React Native.** Przepisane ręcznie z projektu graficznego. Wychodziło „prawie to samo”, więc wróciliśmy do projektu wyświetlanego w WebView.
2. **Projekt jako strona w WebView.** Jeden szablon HTML (ok. 480 kB), jedna klasa logiki (ok. 340 kB) i własny silnik szablonów. Aparat, konta i bazę obsługiwała część natywna przez most.
3. **Obecna wersja (grudzień 2026).** Dalej widok w WebView i most, ale widok to zwykły React z TypeScriptem, podzielony na funkcje. Stare ekrany, szablon i narzędzia do niego są usunięte.

Stary kod można obejrzeć w historii, ostatni raz w całości w commicie `ee19ea8`: `git show ee19ea8:src/app/logic.js`. Pierwotny opis techniczny: `git show aed7039^:PROJEKT.md`.

## Decyzje, które zostają

- **Widok w WebView, natywne tylko to, czego strona nie potrafi.** Ten sam kod działa w telefonie, w przeglądarce i w testach. Apple odrzuca aplikacje, które są samą stroną w opakowaniu (zasada 4.2), dlatego aparat, powiadomienia, wibracje i lokalizacja są naprawdę natywne.
- **Klucze płatnych usług nigdy w aplikacji.** Z paczki mobilnej da się je wyjąć. Siedzą w sekretach funkcji Supabase. W aplikacji jest tylko adres projektu i klucz publiczny.
- **Baza pilnuje zasad, nie ekran.** RLS na każdej tabeli. Kwoty, punkty i statusy ustala serwer.
- **Dźwięki zrobione u nas** (`assets/sounds`), więc nie ma pytania o licencję.
- **Kod z e-maila ma 6 cyfr**, bo tyle wysyła Supabase.

## Błędy, których nie powtarzamy

- **Biały ekran po niezamkniętym znaczniku.** Stary silnik przyjmował zepsuty szablon bez słowa. Teraz zepsuty kod nie daje się złożyć, a poprzedni plik zostaje.
- **Arkusz stylów po cichu wypadł z dokumentu** i przez jakiś czas nie działała żadna animacja. Budowanie nie ma już cichych ścieżek zapasowych, a każdy test kończy się błędem, gdy strona zgłosi błąd w konsoli.
- **Udawane rzeczy.** Skan bez aparatu, odległość „320 m” wpisana na sztywno, „konto usunięte” przy zwykłym wylogowaniu. Zasada „nic nie udajemy” z `PRODUKT.md` wzięła się stąd.
- **`npm ci` nie działało.** Do projektu dopisano `@babel/plugin-transform-class-static-block` w wersji 8, bo Metro nie rozumiało składni biblioteki `three`. Ta wersja wymaga Babel 8, a Expo używa Babel 7. Dziś `three` jest częścią widoku i nie przechodzi przez Metro, a preset Expo 58 i tak obsługuje tę składnię, więc wtyczka i `babel.config.js` są niepotrzebne.
- **Osiem dokumentów, każdy mówił co innego.** Teraz każda rzecz jest opisana w jednym miejscu.

## Baza przed przebudową

- Projekt Supabase `TAPI`. Migracje od `0001` do `0005` opisują to, co było na żywej bazie w sierpniu.
- `create_tapi_merchants_schema.sql` nigdy nie został uruchomiony i nie wolno go uruchamiać: zakłada inny typ identyfikatora lokalu i nie ma RLS.
- Funkcja `scan-menu` (odczyt karty ze zdjęcia) była wgrana na serwer, ale jej kodu nie ma w repozytorium.
- W panelu Supabase zostało do włączenia: Authentication → Password → ochrona przed wyciekłymi hasłami.
