# TAPI — zasady dla każdego, kto tu pisze kod

Najpierw przeczytaj: `docs/PRODUKT.md` (co budujemy i czego nie wolno), `docs/ARCHITEKTURA.md` (foldery, właściciele, kontrakt), `docs/DESIGN.md` (wygląd, ruch, czucie).

- Expo SDK 58. To jedyna wersja, którą otwiera Expo Go z App Store. API Expo zmienia się między wersjami: sprawdzaj typy w `node_modules/expo-*/build`, nie pamięć.
- Widok jest w `src/view` (React 19 + TypeScript, bez `any`). Jeden plik wynikowy, żadnych skryptów, czcionek ani stylów z sieci.
- Pisz tylko w swoich folderach (tabela w ARCHITEKTURA). Cudzy folder = prośba w raporcie.
- Teksty: zawsze `copy.ts` w `pl`, `en`, `it`. Polski naturalny, krótki, na „ty”, jak do znajomego. Bez korporacyjnego tonu, bez wykrzykników w każdym zdaniu, bez emoji w interfejsie.
- Żadnych kolorów, czasów animacji ani wibracji wpisanych na sztywno: tylko z `theme`, `motion`, `feel`.
- Nic nie udajemy: żadnych zmyślonych danych i fałszywych potwierdzeń.
- Telefon najpierw: 360–430 px, jedna ręka, cele dotyku ≥ 44 px, działa przy `prefers-reduced-motion`, w ciemnym i jasnym trybie, przy długich nazwach i przy pustych danych.
- Zanim powiesz „gotowe”: uruchom, przeklikaj, obejrzyj zrzut własnymi oczami.
- Kod i komentarze po angielsku, dokumenty i interfejs po polsku. Komentarz tylko tam, gdzie kod nie tłumaczy dlaczego.
- Nie wpisuj do kodu ani dokumentów nazwy modelu AI. Podpis commita według instrukcji sesji.
