# TAPI — co budujemy

**Jedno zdanie:** stukasz telefonem w stojak w lokalu i od razu masz jego kartę, ofertę i punkty, a mapa miasta odsłania się z każdą wizytą.

Trzy światy w jednej aplikacji. Ten sam zestaw klocków, inne kolory i inny temperament:

| Świat | Dla kogo | Ma czuć się jak |
|---|---|---|
| **Gość** | człowiek na mieście, jedna ręka, słońce w ekran | gra miejska: ciekawość, odsłanianie, nagroda |
| **Firma** | właściciel za barem, 5 sekund uwagi | pilot: wielkie liczby, jeden ruch, spokój |
| **Admin** | właściciel TAPI | stos decyzji: jedna sprawa naraz, przesuń i gotowe |

## Układ aplikacji (nic ponad to nie trafia do dolnego paska)

**Gość:** `Odkrywaj` · `W pobliżu` · **`Skanuj`** (środek) · `Znajomi` · `Profil`
**Firma:** `Dziś` · `Rezerwacje` · **`Odbierz`** (środek) · `Oferty` · `Lokal`
**Admin:** `Kolejka` · `Lokale` · **`Wyślij`** (środek) · `Ludzie` · `Biznes`

Świat zmienia się w `Ja` → „Mój lokal” / „Panel TAPI”. Zmiana świata to jeden duży, zapamiętywalny ruch (kolor zalewa ekran).

## Gość

1. **Wejście** — znak TAPI, jedno zdanie, od razu do środka. Bez konta można oglądać wszystko. Konto dopiero gdy jest potrzebne (punkty, kupon, rezerwacja), w arkuszu: e-mail → 6 cyfr → wraca dokładnie tam, gdzie był. Zgody osobno: regulamin (wymagany), oferty na telefon (dobrowolne). Wiek 16+.
2. **Miasto** — co robić teraz: otwarte teraz, blisko, wydarzenia dziś, relacje lokali. Szukanie i filtry w jednym arkuszu. „Nie wiem” losuje jedno miejsce. „Zaplanuj dzień” układa trasę.
3. **Mapa** — miasto za mgłą, która znika wokół odwiedzonych miejsc. Pinezki, karta lokalu wysuwana palcem, trasa pieszo (prawdziwa odległość albo żadna).
4. **Wizytówka lokalu** — wielka nazwa, otwarte/zamknięte do której, zdjęcia, menu, oferta, wydarzenia, opinie, rezerwacja, zapisz, trasa, telefon, zgłoś.
5. **Stuknij** — aparat (QR) i NFC, plus kod z klawiatury. Udane stuknięcie to najlepszy moment aplikacji: stempel, punkty, mgła znika, oferta dnia. Raz na lokal na dobę.
6. **Punkty i nagrody** — stan, poziom, seria tygodni, historia. Nagrody to sklep: wszystkie kupony w mieście, lupa, rodzaje, „Stać Cię”. Raz dziennie niespodzianka do zdrapania albo wytrząśnięcia: coś dostaje każdy, za darmo, a serwer ustala co, zanim palec dotknie farby. Lokal sam decyduje, czy dorzuca do niej swój kupon i ile dziennie. Kupon odbierasz przytrzymaniem; pokazuje kod QR + 6 znaków, ważny 10 minut; obsługa go potwierdza i telefon gościa od razu świętuje.
7. **Rezerwacja** — ile osób, kiedy, imię. Trzy dotknięcia. Status na żywo, odwołanie, przypomnienie.
8. **Plan dnia** — klimat, pora, tempo → trasa 3–5 miejsc na osi czasu, które można przeciągać i wymieniać. Zapis, wysłanie znajomym.
9. **Znajomi** — dodawani linkiem, kodem albo po nicku, grupy, rozmowy, relacje i kapsuły czasu, wspólny wieczór (pokój): czat, głosowanie dokąd idziemy, wspólne zdjęcia odsłaniane następnego dnia. Ranking tylko z prawdziwych punktów i tylko między znajomymi.
10. **Ja** — punkty, zapisane, rezerwacje, kupony, zainteresowania, język (pl / en / it), powiadomienia, wibracje i dźwięk, wygląd (jasny / ciemny / systemowy), prywatność, pomoc, wylogowanie, **prawdziwe** usunięcie konta.
11. **Powiadomienia** — skrzynka w aplikacji + push.

## Firma

1. **Start** — znajdź lokal na liście TAPI albo dodaj (nazwa, adres, pinezka, rodzaj, godziny) → regulamin → czeka na sprawdzenie. Do czasu sprawdzenia lokal jest widoczny tylko dla właściciela. Status zawsze jasny.
2. **Dziś** — wielka liczba stuknięć dziś, rezerwacje na dziś, kupony, przełącznik „Otwarte / Zamknięte dziś”, jedna podpowiedź co zrobić.
3. **Rezerwacje** — dzień po dniu, przyjmij / odmów przesunięciem, przyszli / nie przyszli, dodanie ręczne, godziny i liczba miejsc.
4. **Odbierz** — skan kuponu gościa albo 6 znaków → wielkie TAK / NIE z powodem → przytrzymaj, żeby potwierdzić.
5. **Oferty** — kupon (co, od ilu punktów, ile sztuk, do kiedy), wydarzenie, relacja. Podgląd oczami gościa. Alkohol blokuje publikację.
6. **Lokal** — wizytówka, zdjęcia, menu (też ze zdjęcia karty), godziny, opinie i odpowiedzi, zespół, stojak (zamówienie, kod, podgląd 3D), wyniki, plan i płatności, ustawienia.

## Admin

1. **Kolejka** — lokale do sprawdzenia, zgłoszenia treści, stojaki do wysłania, usunięcia kont. Jedna karta naraz: w prawo zgoda, w lewo odmowa z powodem, cofnij.
2. **Lokale** — szukaj, podgląd, edycja, zawieszenie z uzasadnieniem, wydarzenia i atrakcje.
3. **Wyślij** — powiadomienie: do kogo, treść, podgląd na zablokowanym ekranie, ile osób, przytrzymaj żeby wysłać. Tylko do osób ze zgodą.
4. **Ludzie** — szukaj, punkty, blokada, rola, historia. Dane osobowe domyślnie zamaskowane.
5. **Biznes** — płacące lokale, próby, przychód miesięczny, cel, stojaki, dziennik działań, przełączniki funkcji.

## Zasady biznesowe (jedno źródło: `src/view/config/business.ts`)

- **BASE 0 zł** (wizytówka, 1 aktywna oferta, kod QR) · **PRO 99 zł/mies. albo 990 zł/rok** (pierwsze 30 lokali: 79 zł przez 12 miesięcy) · **VIP 199 zł** (wyróżnienie, zawsze z napisem „Reklama”). Próba PRO: **30 dni, bez karty**.
- Rezerwacje: **0% prowizji**. Stojak: 99 zł, 3 szt. 249 zł.
- Płatności kartą nie są podłączone. Ekran planu mówi to wprost i zapisuje prośbę („Odezwiemy się z fakturą”), nigdy nie udaje obciążenia karty.
- **Alkohol nie może być nagrodą, kuponem, relacją promocyjną ani powiadomieniem.** Blokada w widoku i w bazie. Dane przykładowe: kawa, deser, przystawka, lemoniada.
- Punkty za wizytę, nigdy za opinię w Google.
- Opinia tylko od kogoś, kto stuknął w tym lokalu („był tu 12 grudnia”).
- Danych z Google nie pokazujemy na mapie ani w wizytówce. Własna baza lokali.
- Obniżka ceny konkretnego produktu wymaga pola „najniższa cena z 30 dni”.

## Czego nie wolno

- **Udawać.** Żadnych zmyślonych liczb, ludzi, odległości, statusów ani komunikatów „zapisano”, jeśli nic się nie zapisało. Gdy czegoś nie ma, jest pusty stan z jednym następnym krokiem.
- W trybie pokazowym (bez bazy) dane są przykładowe i aplikacja mówi o tym jednym dyskretnym znacznikiem „Pokaz”. Wszystko w nim naprawdę działa i zapisuje się w telefonie: gość rezerwuje → firma widzi → admin widzi.
- Pytać o zgodę systemową (aparat, lokalizacja, powiadomienia) bez powodu widocznego na ekranie w tej samej chwili.
