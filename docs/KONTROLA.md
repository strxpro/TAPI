# Kontrola: kiedy ekran jest gotowy

Audyt starej aplikacji znalazł 150 usterek i sprawdził 152 funkcje. Ta lista zamienia je w punkty do sprawdzenia w **nowej** aplikacji i dokłada to, o czym audyt nie pomyślał. Mówi, jak ma być. Nie mówi, co już działa.

Lista leży w `tests/checklist.json`. Tabele niżej są z niej wygenerowane.

## Jak z niej korzystać

```bash
node tools/checklist.mjs                 # foldery i liczba punktów
node tools/checklist.mjs guest/mapa      # punkty jednego folderu, potem tytuły wspólnych
node tools/checklist.mjs guest/mapa --wszystko   # wspólne też w całości
node tools/checklist.mjs biz db P0       # tylko najważniejsze testy bazy dla świata firmy
node tools/checklist.mjs G-MAPA-02       # jeden punkt
```

1. Zanim zaczniesz folder, przeczytaj jego punkty.
2. Testy pisz w `tests/e2e/<funkcja>.spec.mjs`, a numer punktu wstaw do nazwy: `test('G-MAPA-02 mgła znika po stuknięciu', …)`. Wtedy widać, co jest sprawdzone.
3. W raporcie wypisz numery, które przeszły, które nie i których nie dało się sprawdzić. „Nie sprawdzone” to dobra odpowiedź, „działa” bez testu nie.

**Folder jest gotowy**, gdy przechodzą wszystkie jego P0 i P1 oraz wspólne punkty z grupy `*` i jego świata. P2 może poczekać, jeśli jest zapisane w raporcie.

| Waga | Znaczy |
|---|---|
| P0 | Bez tego nie wydajemy: kłamie, gubi dane lub punkty, wpuszcza obcych, blokuje sklep albo główną drogę. |
| P1 | Przed pierwszym prawdziwym lokalem i gościem. |
| P2 | Zauważalne, do poprawy zaraz potem. |

| Rodzaj | Gdzie |
|---|---|
| `e2e` | Playwright i `tests/e2e/harness.mjs` (`h.tap`, `h.drag`, `h.emit`, `h.restart`, opcje `now`, `width`, `offline`…) |
| `małpa` | `node tests/e2e/malpa/malpa.mjs --world=biz --lang=it --seed=7`: palec, który stuka, ciągnie i cofa gdzie popadnie, zawsze tak samo dla tego samego ziarna. Z `--places --all` otwiera po kolei każdy ekran i okno i zostawia zrzuty do obejrzenia. |
| `unit` | `*.test.ts`, także scenariusze na `api/demo` |
| `db` | Prawdziwy Postgres z migracjami. „Równolegle” znaczy dwa osobne połączenia. |
| `telefon` | Tylko na prawdziwym telefonie. W kontenerze się tego nie sprawdzi, więc w raporcie zostaje otwarte. |

- Numer: litera świata, folder, kolejność (`G-MAPA-02`, `B-DZIS-01`, `A-KOLEJKA-01`). `W`, `G`, `B`, `A` bez folderu to punkty wspólne. Numerów nie zmieniamy, nowe dopisujemy na końcu folderu.
- Teksty w cudzysłowach pokazują sens. Dokładne słowa bierz z `src/view/i18n/glossary.ts`.
- Liczby są przepisane z `src/view/config/business.ts`. Gdy się różnią, rację ma plik. Tak samo z nazwami metod i `contract.ts`.
- Po zmianie listy: `node tools/checklist.mjs --sprawdz` (numery, foldery, nazwy metod) i `node tools/checklist.mjs --dok` (te tabele).

## Od czego zacząć

Siedem dróg, na których stoi cały produkt. Jeśli któraś nie działa, reszta nie ma znaczenia.

1. Stuknięcie daje punkty i widać je u firmy: G-STUKNIJ-01, G-STUKNIJ-02.
2. Kupon: wziąć, pokazać, potwierdzić, raz: G-NAGRODY-03, G-NAGRODY-06, B-ODBIERZ-01, B-ODBIERZ-02.
3. Oferta z panelu to oferta u gościa, bez alkoholu: G-LOKAL-05, B-OFERTY-01, B-OFERTY-02.
4. Rezerwacja od gościa do lokalu i z powrotem: G-REZERWACJA-01, G-REZERWACJA-02, B-REZERWACJE-01.
5. Lokal powstaje, admin go sprawdza, pojawia się na mapie: B-START-01, A-KOLEJKA-01.
6. Konto powstaje naprawdę i naprawdę znika: G-WEJSCIE-03, G-USTAWIENIA-01.
7. Obcy nie zrobi nic cudzego: SUPABASE-02, SUPABASE-03, B-01, B-02, A-01.

## Lista

Pełne kroki i sposób sprawdzenia pokazuje skrypt.

<!-- lista:start -->

### `*`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| W-01 | P0 | Żaden ekran nie jest pusty i każdy ma drogę powrotu | e2e |
| W-02 | P0 | Komunikat o sukcesie pojawia się dopiero po odpowiedzi danych | e2e, unit |
| W-03 | P0 | To, co zrobione, przeżywa zamknięcie aplikacji | e2e |
| W-04 | P0 | Zero zmyślonych danych | e2e, unit |
| W-05 | P1 | Ładowanie, pustka, błąd i brak sieci mają osobny wygląd | e2e |
| W-06 | P1 | Bez sieci w trakcie: ekran zostaje, akcja nie ginie | e2e |
| W-07 | P1 | Wolna sieć: 3 s na odpowiedź nie psuje ekranu | e2e |
| W-08 | P1 | Podwójne stuknięcie robi rzecz raz | e2e, db |
| W-09 | P1 | Szybkie stukanie nie gubi dotknięć | e2e |
| W-10 | P1 | Jedną ręką: najważniejsze jest w zasięgu kciuka | e2e |
| W-11 | P1 | 360 px szerokości: nic nie wystaje i nic się nie nakłada | e2e |
| W-12 | P1 | 320 px i tekst powiększony do 130% | e2e |
| W-13 | P1 | Długie i dziwne nazwy | e2e |
| W-15 | P1 | Przycisk Wstecz w Androidzie cofa o jeden krok | e2e |
| W-17 | P1 | Klawiatura nie zasłania pola ani głównego przycisku | e2e |
| W-18 | P1 | Ciemny wygląd jest czytelny wszędzie | e2e |
| W-19 | P1 | Ograniczony ruch: wszystko działa bez animacji | e2e |
| W-20 | P1 | Czytnik ekranu zna nazwę i stan każdej rzeczy | e2e, telefon |
| W-21 | P1 | Trzy języki, bez polskich resztek | unit, e2e |
| W-24 | P1 | Północ: „dziś” zmienia się przy otwartym ekranie | e2e, unit |
| W-25 | P1 | Telefon w innej strefie i ze złą godziną | unit, e2e |
| W-26 | P1 | Wygasła sesja: logowanie i powrót w to samo miejsce | e2e |
| W-27 | P1 | Zablokowane konto i nieprzyjęty nowy regulamin | e2e, db |
| W-28 | P1 | Wyłączona funkcja znika czysto | e2e, db |
| W-29 | P1 | Powrót z tła | e2e, telefon |
| W-32 | P1 | Każda zgoda systemowa ma powód na ekranie i życie po odmowie | e2e |
| W-33 | P1 | Teksty nie obiecują pieniędzy, rabatów ani terminów bez pokrycia | unit |
| W-14 | P2 | Dużo danych: setki pozycji i wielkie liczby | e2e |
| W-16 | P2 | Obrót ekranu niczego nie gubi | e2e, telefon |
| W-22 | P2 | Polska odmiana liczb i proste zdania | unit |
| W-23 | P2 | Głos zgodny z GLOS.md, bez zgadywania płci | unit |
| W-30 | P2 | Słoneczny dzień i tłuste palce: wynik widać bez koloru | e2e |
| W-31 | P2 | Ruch trzyma 60 klatek na słabym telefonie | e2e, telefon |
| W-34 | P2 | Wibracja i dźwięk: raz, we właściwej chwili, do wyłączenia | e2e |

### `guest/*`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-01 | P0 | Bez konta można oglądać wszystko | e2e |
| G-02 | P1 | Dolny pasek: pięć miejsc, zawsze ta sama kolejność | e2e |

### `biz/*`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-01 | P0 | Obsługa nie widzi i nie może więcej, niż jej wolno | e2e, unit, db |
| B-02 | P0 | Firma A nie zobaczy ani nie zmieni niczego firmy B | unit, db |
| B-03 | P1 | Konto bez lokalu dostaje drogę, a nie zera | e2e |
| B-04 | P1 | Kilka lokali na jednym koncie | e2e |

### `admin/*`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-01 | P0 | Panel TAPI widzi tylko admin | unit, db |
| A-02 | P1 | Dane osobowe zamaskowane, także w kodzie strony | unit, e2e |

### `guest/wejscie`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-WEJSCIE-01 | P0 | Start: od pierwszej klatki do Miasta bez ślepego zaułka | e2e, telefon |
| G-WEJSCIE-02 | P0 | Zalogowany przy wolnej sieci i bez sieci zostaje zalogowany | e2e, unit |
| G-WEJSCIE-03 | P0 | Logowanie e-mailem i 6 cyframi zakłada prawdziwe konto | e2e, db |
| G-WEJSCIE-04 | P0 | Nie ma przycisku logowania, który nie działa | e2e, unit |
| G-WEJSCIE-06 | P0 | Zwykły gość nigdy nie staje się firmą przez logowanie | unit, db |
| G-WEJSCIE-07 | P0 | Zgody: regulamin osobno, oferty osobno, wiek 16+ | e2e, db |
| G-WEJSCIE-08 | P0 | Regulamin i polityka prywatności otwierają się naprawdę | e2e |
| G-WEJSCIE-11 | P0 | Google i Apple wpuszczają na własne konto i nigdy na cudze | unit, telefon |
| G-WEJSCIE-05 | P1 | Zły adres i zły kod po ludzku | e2e, unit |
| G-WEJSCIE-09 | P1 | Po zalogowaniu wraca się dokładnie tam, gdzie się było | e2e |
| G-WEJSCIE-10 | P2 | Język telefonu jest językiem aplikacji od pierwszego ekranu | e2e, unit |

### `guest/miasto`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-MIASTO-01 | P1 | Data, godzina i „otwarte teraz” są prawdziwe | e2e, unit |
| G-MIASTO-02 | P1 | Wydarzenia: dziś to dziś, weekend to piątek–niedziela | unit, e2e |
| G-MIASTO-03 | P1 | Odległość tylko prawdziwa | e2e |
| G-MIASTO-04 | P1 | Lokalizacja: pytanie po stuknięciu „Blisko mnie”, odmowa nic nie psuje | e2e |
| G-MIASTO-05 | P1 | „Nie wiem” losuje otwarte miejsce i nie powtarza się | unit, e2e |
| G-MIASTO-06 | P1 | Relacje: obejrzane, wygasłe i bez zdjęcia | e2e, db |
| G-MIASTO-07 | P1 | Reklama jest nazwana, kolejność wyjaśniona | e2e, unit |
| G-MIASTO-08 | P2 | Puste miasto i brak sieci na pierwszym ekranie | e2e |
| G-MIASTO-09 | P2 | Wydarzenie: karta, bilet, zapis, odwołanie | e2e, db |

### `guest/szukaj`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-SZUKAJ-01 | P1 | Każdy filtr coś znaczy | unit, e2e |
| G-SZUKAJ-02 | P1 | Szukanie wybacza: ogonki, wielkość liter, literówka w daniu | unit, e2e |
| G-SZUKAJ-03 | P1 | „Wyczyść” naprawdę czyści wszystko | e2e |
| G-SZUKAJ-04 | P2 | Arkusz filtrów pokazuje liczbę wyników przed zamknięciem | e2e |

### `guest/mapa`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-MAPA-01 | P0 | Mapa działa z paczki, bez obcych serwerów, z podpisem źródła | e2e |
| G-MAPA-02 | P0 | Mgła znika tylko tam, gdzie naprawdę było stuknięcie | unit, e2e, db |
| G-MAPA-03 | P1 | Pinezki zgadzają się z filtrem, godziną i relacją | e2e |
| G-MAPA-04 | P1 | Jeden zły lokal nie wyłącza mapy | unit, db |
| G-MAPA-05 | P1 | Karta lokalu wysuwana palcem | e2e |
| G-MAPA-06 | P1 | „Prowadź” otwiera prawdziwą trasę pieszo | e2e, unit |
| G-MAPA-07 | P2 | „Jestem tu” i gesty mapy | e2e |
| G-MAPA-08 | P2 | Mapa bez gestów i bez wzroku | e2e |

### `guest/lokal`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-LOKAL-02 | P0 | Godziny: otwarte, zamknięte, nocne, wyjątkowe, nieznane | unit, db, e2e |
| G-LOKAL-05 | P0 | Oferta na wizytówce to dokładnie oferta z panelu firmy | e2e, db |
| G-LOKAL-08 | P0 | Zgłoś: trafia do admina, działa bez konta | e2e, db |
| G-LOKAL-01 | P1 | Pierwszy ekran wizytówki: nazwa, zdjęcie, do której otwarte, powrót | e2e |
| G-LOKAL-03 | P1 | Zadzwoń, strona, udostępnij, trasa robią to, co mówią | e2e, unit |
| G-LOKAL-04 | P1 | Zapisz: stan widać od razu i zostaje | e2e, db |
| G-LOKAL-06 | P1 | Przycisk oferty mówi, czego brakuje | e2e, unit |
| G-LOKAL-07 | P1 | Opinia: tylko po stuknięciu tutaj, jedna na osobę | e2e, db |
| G-LOKAL-09 | P1 | Przejście do innego lokalu zaczyna od góry | e2e |
| G-LOKAL-10 | P1 | Menu: długie, bez cen, z alergenami, tylko w jednym języku | e2e |
| G-LOKAL-11 | P1 | Link do lokalu, którego nie ma, i lokal w sprawdzaniu | e2e, db |

### `guest/rezerwacja`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-REZERWACJA-01 | P0 | Trzy dotknięcia: osoby, godzina, gotowe, i lokal to widzi | e2e, db |
| G-REZERWACJA-02 | P0 | Dwie osoby biorą ostatni stolik: dostaje go jedna | db, e2e |
| G-REZERWACJA-03 | P1 | Godziny do wyboru są prawdziwe | unit, db |
| G-REZERWACJA-04 | P1 | Północ w trakcie rezerwowania | e2e |
| G-REZERWACJA-05 | P1 | Status na żywo i odwołanie | e2e, db |
| G-REZERWACJA-06 | P1 | Limity i pomyłki | e2e, db |
| G-REZERWACJA-08 | P1 | Lokal bez rezerwacji nie udaje, że je ma | e2e, db |
| G-REZERWACJA-07 | P2 | Przypomnienie i kalendarz | e2e, db |

### `guest/stuknij`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-STUKNIJ-01 | P0 | Stuknięcie zapisuje się i widać je po obu stronach | e2e, db |
| G-STUKNIJ-02 | P0 | Punktów nie da się naciągnąć | db, unit |
| G-STUKNIJ-03 | P0 | Kod z klawiatury działa dla każdego prawdziwego kodu | e2e, unit, db |
| G-STUKNIJ-06 | P0 | Naklejka zeskanowana zwykłym aparatem prowadzi do lokalu | e2e, telefon |
| G-STUKNIJ-04 | P1 | Aparat: odmowa, ciemno, obcy kod, rezygnacja | e2e, unit, telefon |
| G-STUKNIJ-05 | P1 | Jeden aparat naraz | e2e |
| G-STUKNIJ-08 | P1 | Zamknięte, wyłączony stojak, własny lokal | e2e, db |
| G-STUKNIJ-09 | P1 | Zgubiona odpowiedź w piwnicy | e2e, db |
| G-STUKNIJ-10 | P1 | Seria tygodni, poziom i północ w niedzielę | unit, db |
| G-STUKNIJ-07 | P2 | NFC: jest tam, gdzie telefon umie, i nie jest obiecywane gdzie indziej | e2e, telefon |

### `guest/nagrody`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-NAGRODY-01 | P0 | Punkty na ekranie to suma prawdziwych wpisów | unit, db |
| G-NAGRODY-02 | P0 | Nagrody to tylko aktywne oferty lokali, bez alkoholu | unit, db |
| G-NAGRODY-03 | P0 | Kupon: przytrzymaj, dostań jednorazowy kod na 10 minut | e2e, db |
| G-NAGRODY-04 | P0 | „Pokaż w lokalu” pokazuje kupon gościa | e2e |
| G-NAGRODY-05 | P0 | Kupon kończy się, gdy na niego patrzysz | e2e, db |
| G-NAGRODY-06 | P0 | Potwierdzenie przy barze świętuje na telefonie gościa | e2e, db |
| G-NAGRODY-07 | P1 | Gest nie kasuje kuponu | e2e |
| G-NAGRODY-08 | P1 | Limity przy braniu kuponu | db, e2e |
| G-NAGRODY-09 | P2 | Historia kuponów i punktów | e2e, db |

### `guest/plan`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-PLAN-03 | P0 | Zapisany plan jest zapisany | e2e, db |
| G-PLAN-01 | P1 | Plan mieści się w budżecie i mówi prawdę o koszcie | unit, db |
| G-PLAN-02 | P1 | Plan nie nazywa się AI i nie wysyła gościa do zamkniętych miejsc | unit |
| G-PLAN-04 | P1 | Przeciąganie i wymiana przystanków | e2e |
| G-PLAN-05 | P1 | Wysłanie planu ekipie i link | e2e, db |
| G-PLAN-06 | P2 | Pusty plan i jedno miejsce | e2e |

### `guest/ekipa`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-EKIPA-01 | P0 | W Ekipie są tylko prawdziwi ludzie | e2e, unit |
| G-EKIPA-03 | P0 | Znajomość i blokada: decyduje osoba, której dotyczą | db |
| G-EKIPA-06 | P0 | Kapsuła przed otwarciem: treści nie dostaje nikt, także autor i admin | db, e2e |
| G-EKIPA-07 | P0 | Relację znajomego widzą tylko znajomi, nieukryci, przez dobę; plik też | db, e2e |
| G-EKIPA-08 | P0 | Znajomy na mapie tylko przy lokalu i tylko po własnym „Jestem tu” | db, e2e |
| G-EKIPA-02 | P1 | Zaproszenie: własny kod, na 7 dni, na 20 osób | e2e, db |
| G-EKIPA-04 | P1 | Ranking tylko z punktów za stuknięcia i tylko za zgodą | db, e2e |
| G-EKIPA-05 | P1 | Gdzie byli znajomi: tylko za zgodą, sam dzień | db |
| G-EKIPA-09 | P1 | Grupa: prośba, zgoda, cicha odmowa; ludzi i rozmowy z zewnątrz nie widać | db, e2e |
| G-EKIPA-10 | P1 | Relacje, kapsuły i grupy po usunięciu konta: ani śladu | db |

### `guest/pokoj`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-POKOJ-01 | P0 | Do pokoju wchodzi tylko ktoś z kodem | db |
| G-POKOJ-02 | P0 | Zdjęcia są zakryte do 10:00 następnego dnia, dla wszystkich | db, e2e |
| G-POKOJ-03 | P1 | Czat: kolejność, brak sieci, usunięta wiadomość | e2e, db |
| G-POKOJ-04 | P1 | Dwa telefony w jednym pokoju | db, e2e |
| G-POKOJ-05 | P1 | Zgłoś, usuń, zablokuj w pokoju | e2e, db |
| G-POKOJ-06 | P2 | Pokój po czasie | db |

### `guest/ja`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-JA-01 | P0 | Profil pokazuje tylko moje dane, a nowe konto jest puste | e2e, db |
| G-JA-04 | P0 | Wylogowanie zostawia czysty telefon, także bez sieci | e2e, unit |
| G-JA-02 | P1 | Edycja imienia, zdjęcia i zainteresowań | e2e, db |
| G-JA-03 | P1 | Zapisane: lokale i wydarzenia w jednym miejscu | e2e |
| G-JA-05 | P1 | Zmiana świata: gość, firma, admin | e2e |

### `guest/ustawienia`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-USTAWIENIA-01 | P0 | Usunięcie konta naprawdę usuwa konto | e2e, db |
| G-USTAWIENIA-03 | P0 | Zgoda na oferty: osobna, do cofnięcia jednym ruchem | db, e2e |
| G-USTAWIENIA-02 | P1 | Język, wygląd, wibracje i dźwięk zostają po zamknięciu | e2e |
| G-USTAWIENIA-04 | P1 | Moje dane w jednym pliku | db, e2e |
| G-USTAWIENIA-05 | P1 | Prywatność ma bezpieczne wartości na start | unit, db |
| G-USTAWIENIA-06 | P1 | Regulamin, polityka, pomoc i kontakt | e2e |

### `guest/powiadomienia`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| G-POWIADOMIENIA-02 | P0 | Przełączniki powiadomień naprawdę coś przełączają | db, e2e |
| G-POWIADOMIENIA-01 | P1 | Skrzynka pokazuje prawdziwe powiadomienia | e2e, unit |
| G-POWIADOMIENIA-03 | P1 | Pytanie o powiadomienia ma powód | e2e |
| G-POWIADOMIENIA-04 | P1 | Stuknięcie w powiadomienie otwiera właściwe miejsce | e2e, telefon |
| G-POWIADOMIENIA-05 | P1 | Powiadomienie przychodzi raz, w języku osoby, nie w nocy | db, unit |

### `biz/start`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-START-01 | P0 | Lokal dodany w aplikacji naprawdę powstaje i ma właściciela | e2e, db |
| B-START-02 | P0 | Najpierw konto, potem lokal | e2e |
| B-START-03 | P0 | Lokal nie może sam się sprawdzić ani dać sobie oceny | db |
| B-START-04 | P0 | Regulamin firmy: bez zgody nie ma wysłania | e2e, db |
| B-START-05 | P0 | „To mój lokal” nie daje żadnych praw przed zgodą admina | e2e, db |
| B-START-06 | P1 | Lista TAPI zamiast Google | e2e, unit |
| B-START-07 | P1 | Zatrzymany w połowie szkic czeka | e2e |
| B-START-08 | P1 | Adres i pinezka | e2e, db |
| B-START-09 | P1 | Każdy rodzaj lokalu da się wybrać | unit, db |
| B-START-10 | P1 | Odrzucony lokal wraca do poprawy | e2e, db |

### `biz/dzis`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-DZIS-01 | P0 | Liczby na „Dziś” są prawdziwe od pierwszego wejścia | e2e, db |
| B-DZIS-04 | P0 | „Zamknięte dziś” działa u gości od razu i samo się cofa | e2e, db |
| B-DZIS-02 | P1 | Kupony na „Dziś” to wykorzystane, nie wydane | unit, db |
| B-DZIS-03 | P1 | Dzień klubu kończy się o 5:00 | unit, db |
| B-DZIS-06 | P1 | Lista na żywo nie zdradza ludzi | unit, e2e |
| B-DZIS-05 | P2 | Jedna podpowiedź, zawsze prawdziwa i do zrobienia | e2e |
| B-DZIS-07 | P2 | Pięć sekund za barem | e2e |

### `biz/rezerwacje`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-REZERWACJE-01 | P0 | Przyjmij i odmów przesunięciem, gość dowiaduje się od razu | e2e, db |
| B-REZERWACJE-02 | P0 | Dwie osoby z obsługi decydują naraz | db, e2e |
| B-REZERWACJE-03 | P1 | Dzień po dniu, noc należy do właściwej daty | e2e, unit |
| B-REZERWACJE-04 | P1 | Przyszli i nie przyszli | unit, db |
| B-REZERWACJE-05 | P1 | Rezerwacja z telefonu i brak miejsc | e2e, db |
| B-REZERWACJE-06 | P1 | Zmiana zasad nie psuje przyjętych rezerwacji | e2e, db |
| B-REZERWACJE-07 | P1 | Numer gościa i notatki znikają po 30 dniach | db, e2e |
| B-REZERWACJE-08 | P1 | Koniec planu PRO przy pełnej księdze | db, e2e |

### `biz/odbierz`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-ODBIERZ-01 | P0 | TAK tylko dla prawdziwego, ważnego kuponu tego lokalu | e2e, db |
| B-ODBIERZ-02 | P0 | Kupon schodzi dokładnie raz | db, e2e |
| B-ODBIERZ-04 | P0 | Czas mija między TAK a potwierdzeniem | e2e, db |
| B-ODBIERZ-03 | P1 | Kod szybko, brudnymi rękami | e2e, unit |
| B-ODBIERZ-05 | P1 | Przytrzymanie daje się przerwać | e2e |
| B-ODBIERZ-06 | P1 | Bez sieci za barem i za dużo pomyłek | e2e, db |

### `biz/oferty`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-OFERTY-01 | P0 | Nowa oferta trafia do gości | e2e, db |
| B-OFERTY-02 | P0 | Alkohol blokuje publikację, w widoku i w bazie | unit, db, e2e |
| B-OFERTY-03 | P1 | Wstrzymaj, wznów, usuń: u gości od razu | e2e |
| B-OFERTY-04 | P1 | Licznik sztuk mówi prawdę | db, unit |
| B-OFERTY-05 | P1 | Limit planu przy ofertach | e2e, db |
| B-OFERTY-06 | P1 | Obniżka ceny wymaga trzech kwot | unit, db |
| B-OFERTY-07 | P2 | Terminy i godziny oferty | unit, e2e |

### `biz/relacje`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-RELACJE-01 | P1 | Relacja: opublikuj, zobacz, popraw błąd przez usunięcie | e2e, db |
| B-RELACJE-02 | P1 | Zdjęcie do relacji i oferty | e2e, db |
| B-RELACJE-03 | P1 | Licznik odsłon: ludzie, nie otwarcia, nigdy kto | db |
| B-RELACJE-04 | P1 | Wydarzenie lokalu: utwórz, zmień, odwołaj | e2e, db |
| B-RELACJE-05 | P2 | Relacja na BASE i przycisk „Udostępnij dalej” | e2e |

### `biz/lokal`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-LOKAL-01 | P0 | Zmiana w panelu to zmiana u gości | e2e, db |
| B-LOKAL-02 | P0 | Nowa nazwa, adres lub pinezka czeka na admina | e2e, db |
| B-LOKAL-03 | P1 | Edytor godzin wytrzymuje prawdziwe życie | unit, db, e2e |
| B-LOKAL-04 | P1 | Zdjęcia: dodaj, ułóż, wybierz okładkę | e2e, db |
| B-LOKAL-05 | P1 | Podgląd oczami gościa | e2e |
| B-LOKAL-06 | P1 | Porzucenie niezapisanych zmian pyta raz | e2e |
| B-LOKAL-07 | P1 | Dwie osoby edytują tę samą wizytówkę | db |
| B-LOKAL-08 | P1 | Lista kategorii i linki przyjmują tylko sensowne dane | unit, db |

### `biz/menu`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-MENU-01 | P0 | Odczyt karty ze zdjęcia: prawdziwy albo jawnie wyłączony | e2e, unit |
| B-MENU-02 | P1 | Długi odczyt nie ginie | e2e |
| B-MENU-03 | P1 | Ręczna edycja menu zostaje | e2e, db |
| B-MENU-04 | P1 | Ceny i alergeny | unit, db |
| B-MENU-05 | P2 | Menu w trzech językach | e2e |

### `biz/opinie`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-OPINIE-02 | P0 | Lokal nie może ukryć ani zmienić opinii | db, e2e |
| B-OPINIE-01 | P1 | Odpowiedź na opinię dociera do gościa | e2e, db |
| B-OPINIE-03 | P2 | Pusta lista i długie opinie | e2e |

### `biz/zespol`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-ZESPOL-02 | P0 | Usunięta osoba traci dostęp w tej samej chwili | e2e, db |
| B-ZESPOL-01 | P1 | Zaproszenie do zespołu działa od linku do pierwszego dnia pracy | e2e, db |
| B-ZESPOL-03 | P1 | Ostatni właściciel nie może odejść | db, e2e |

### `biz/stojak`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-STOJAK-01 | P0 | Zamówienie stojaka dociera do TAPI i nie udaje płatności | e2e, db |
| B-STOJAK-02 | P0 | Cenę i status ustala serwer | db, unit |
| B-STOJAK-04 | P0 | Kod QR do wydruku naprawdę działa | unit, e2e, telefon |
| B-STOJAK-03 | P1 | Podgląd stojaka 3D pokazuje to, co zamawiasz | e2e, unit |
| B-STOJAK-05 | P1 | Wymiana kodu | db, e2e |
| B-STOJAK-06 | P1 | Status zamówienia od prośby do dostawy | db, e2e |
| B-STOJAK-07 | P2 | Ostatnie stuknięcia przy kodzie | e2e |

### `biz/wyniki`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-WYNIKI-01 | P0 | Wyniki zgadzają się z „Dziś” i z życiem | unit, db |
| B-WYNIKI-02 | P1 | Godziny szczytu w czasie lokalu | db, unit |
| B-WYNIKI-03 | P1 | Zakres dni i plan | e2e, db |
| B-WYNIKI-04 | P2 | Wykres czytelny bez koloru i bez wzroku | e2e |

### `biz/plan`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-PLAN-01 | P0 | Jeden cennik, wszędzie ten sam | unit, db |
| B-PLAN-02 | P0 | Ekran planu nie udaje płatności | e2e, unit, db |
| B-PLAN-03 | P1 | Próba 30 dni bez karty, raz | db, e2e |
| B-PLAN-04 | P1 | Obietnice planu to rzeczy, które działają | unit, e2e |
| B-PLAN-05 | P1 | Na iPhonie nie ma sprzedaży planu w sposób, za który Apple odrzuca | e2e, telefon |

### `biz/ustawienia`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| B-USTAWIENIA-01 | P1 | Powiadomienia zespołu: każdy ustawia swoje | db, e2e |
| B-USTAWIENIA-02 | P1 | Ukryj i usuń lokal | e2e, db |
| B-USTAWIENIA-04 | P1 | Pomoc dla lokalu i regulamin | e2e, db |
| B-USTAWIENIA-03 | P2 | Nie ma przełączników, za którymi nic nie stoi | e2e |

### `admin/kolejka`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-KOLEJKA-01 | P0 | Przesuń w prawo, w lewo, cofnij: każda z 7 spraw | e2e, db |
| A-KOLEJKA-02 | P0 | Zgłoszenie treści kończy się decyzją dla obu stron | db, e2e |
| A-KOLEJKA-05 | P0 | Sprawdzenie lokalu: wszystko na jednej karcie | e2e, db |
| A-KOLEJKA-03 | P1 | Termin i kolejność spraw | unit, e2e |
| A-KOLEJKA-04 | P1 | Sprawa rozstrzygnięta na drugim telefonie | db, e2e |

### `admin/lokale`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-LOKALE-01 | P0 | Zawieszenie: z uzasadnieniem, od razu, odwracalne | e2e, db |
| A-LOKALE-02 | P1 | Szukanie i dodanie lokalu z ulicy | e2e, unit |
| A-LOKALE-03 | P1 | Plan po opłaconej fakturze | db |

### `admin/wyslij`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-WYSLIJ-01 | P0 | Oferty tylko do osób ze zgodą, nigdy w nocy, najwyżej dwa razy w tygodniu | db, e2e |
| A-WYSLIJ-02 | P0 | Przytrzymaj, żeby wysłać: raz i świadomie | e2e, db |
| A-WYSLIJ-03 | P1 | Podgląd pokazuje prawdę w trzech językach | e2e, db |
| A-WYSLIJ-04 | P1 | Zaplanowana wysyłka i odwołanie | db |

### `admin/ludzie`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-LUDZIE-01 | P0 | Odsłonięcie danych: powód i ślad | e2e, db |
| A-LUDZIE-02 | P1 | Blokada, punkty i rola | db, e2e |
| A-LUDZIE-03 | P1 | Admin nie widzi, gdzie ktoś był | unit, db |

### `admin/biznes`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-BIZNES-01 | P0 | Przychód, cel i lokale liczone z prawdziwych danych | unit, db |
| A-BIZNES-02 | P1 | Cel i przełączniki funkcji | e2e, db |
| A-BIZNES-03 | P1 | Stojaki: od prośby do wysyłki | e2e, db |
| A-BIZNES-04 | P1 | Kto się wycisza i komu kończy się plan | unit |

### `admin/tresci`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-TRESCI-01 | P1 | Wydarzenia miejskie i atrakcje trafiają do gości i planera | e2e, db |
| A-TRESCI-02 | P2 | Formularz treści wybacza | e2e |

### `admin/dziennik`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| A-DZIENNIK-01 | P0 | Każda decyzja jest w dzienniku i nikt jej stamtąd nie usunie | unit, db |
| A-DZIENNIK-02 | P2 | Szukanie w dzienniku | e2e |

### `shell`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| SHELL-01 | P0 | Błąd jednego ekranu nie zabiera całej aplikacji | e2e, telefon |
| SHELL-02 | P0 | Start nie czeka na nic z sieci | e2e |
| SHELL-03 | P1 | Każdy link otwiera to, co obiecuje | e2e, unit |
| SHELL-04 | P1 | Komunikaty i arkusze: jeden naraz, nad paskiem | e2e |
| SHELL-05 | P1 | Wcięcia telefonu | e2e |

### `api`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| API-01 | P0 | Ten sam scenariusz przechodzi na demo i na bazie | unit, db |
| API-02 | P0 | Aplikacja z bazą nigdy po cichu nie pokazuje danych przykładowych | e2e, unit |
| API-03 | P1 | Powtórzone żądanie i zgubiona odpowiedź | unit, db |
| API-04 | P1 | Ostatnia odpowiedź wygrywa, a stan po zapisie odświeża się wszędzie | unit |
| API-05 | P1 | Każdy kod błędu ma ludzkie zdanie w trzech językach | unit |
| API-06 | P1 | Testy mogą popsuć sieć na życzenie | unit |
| API-07 | P1 | Demo wytrzymuje pełną i popsutą pamięć | unit, e2e |
| API-08 | P1 | Tryb „Pokaz” mówi prawdę o sobie | e2e, unit |

### `supabase`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| SUPABASE-01 | P0 | Czysta baza powstaje z repozytorium jednym poleceniem | db |
| SUPABASE-02 | P0 | Tabele są zamknięte, wchodzi się tylko metodami | db |
| SUPABASE-03 | P0 | Funkcje z uprawnieniami właściciela są bezpieczne | db |
| SUPABASE-04 | P0 | Płatne usługi: konto, limit, sufit kosztu | unit |
| SUPABASE-10 | P0 | Dwie osoby naraz: żadnej podwójnej wypłaty, żadnego zakleszczenia | db |
| SUPABASE-05 | P1 | Kod wszystkich funkcji serwera jest w repozytorium | unit |
| SUPABASE-06 | P1 | Liczby z business.ts i z bazy są te same | db, unit |
| SUPABASE-07 | P1 | Zegar może ruszyć dwa razy i może spóźnić się godzinę | db |
| SUPABASE-08 | P1 | Pliki: rozmiar, typ, właściciel | db |
| SUPABASE-09 | P2 | Szybkość na dużych danych | db |

### `native`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| NATIVE-01 | P0 | Aplikacja uruchamia się na telefonie według README | unit, telefon |
| NATIVE-02 | P0 | Wersja do sklepu bez adresu bazy się nie złoży | unit |
| NATIVE-04 | P0 | Widok nie wczyta niczego obcego | unit, e2e |
| NATIVE-08 | P0 | Zdjęcie nie zdradza miejsca ani czasu | unit, telefon |
| NATIVE-03 | P1 | Zgody w sklepach: tylko używane, z powodem po ludzku | unit |
| NATIVE-05 | P1 | System ubija widok w tle | e2e, telefon |
| NATIVE-07 | P1 | Sklep: konto testowe, opis natywnych funkcji, usuwanie konta | telefon |
| NATIVE-06 | P2 | Pasek stanu i wygaszacz | e2e, telefon |

### `web`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| WEB-01 | P0 | Strona ma regulamin, politykę i usuwanie konta | e2e |
| WEB-02 | P1 | Strona lokalu dla kogoś bez aplikacji | e2e, telefon |

### `tools`

| Numer | Waga | Co ma być prawdą | Sprawdza |
|---|---|---|---|
| TOOLS-01 | P0 | Zepsuty widok nie daje się złożyć | unit |
| TOOLS-02 | P1 | Testy chodzą same i naprawdę coś sprawdzają | e2e, unit |
| TOOLS-03 | P2 | Paczka bez balastu | unit |
| TOOLS-04 | P2 | Dokumenty mówią to samo co kod | unit, telefon |

<!-- lista:koniec -->

## Czego świadomie nie ma

Te rzeczy były w audycie, ale nowa aplikacja ich nie zawiera, więc nie mają własnego punktu.

| Z audytu | Dlaczego |
|---|---|
| V-REL-05, REL-32 | Stary szablon i jego klasa logiki są usunięte. Powtórzone nazwy łapie TypeScript, a ramki iPhone’a nie ma. |
| release#8 (Natywny konfigurator stojaka (React Native + three)) | Drugiego, natywnego konfiguratora stojaka nie ma. Jest jeden podgląd 3D w widoku (B-STOJAK-03). |
| guest#53 (Samouczek) | Samouczka nie ma: PRODUKT.md mówi „jedno zdanie, od razu do środka”. Podpowiedzi są w pustych stanach. |
| business#32 (Ranga lokalu (BRONZO, ARGENTO, ORO, PLATINO)) | Rang lokalu (BRONZO–PLATINO) nie ma. Odznaki i poziomy dotyczą tylko gości. |
| business#49 (Prowizja TAPI od rezerwacji: 10%) | Prowizji nie ma: rezerwacje mają 0%. Tekst regulaminu sprawdza B-START-04. |
| business#57 (Obietnice z opisu projektu) | Opis projektu napisano od nowa w PRODUKT.md. Zgodność dokumentów z kodem sprawdza TOOLS-04. |

Poniższe funkcje też wypadły, ale punkt został: pilnuje, żeby nie wróciły jako obietnica albo martwy przycisk.

| Nie budujemy | Dlaczego | Pilnuje |
|---|---|---|
| Dane i wyszukiwarka Google | Własna baza lokali (PRODUKT.md). Zasady Google ograniczają pokazywanie ich danych na innej mapie. | B-START-06 |
| Obserwowanie lokalu i kolekcje | Jedno „Zapisz” wystarcza. | G-LOKAL-04, G-JA-03 |
| Polecenia za 10 € i miesiąc gratis, zniżka −15% dla ekipy, obietnice obrotu | Nikt za to nie płaci i nikt tego nie ustalał z lokalami. | W-33 |
| Planer „AI” | Plan układa baza według jawnych zasad, z otwartych miejsc. | G-PLAN-02 |
| Karta, faktury i wypłaty w aplikacji | Płatności nie są podłączone. Zostaje prośba i faktura od TAPI. | B-PLAN-02, B-USTAWIENIA-03 |
| Relacja na Instagram jednym stuknięciem | Zostaje zwykłe udostępnianie z telefonu. | B-RELACJE-05 |
| Kalendarze iCal i Booking, odpowiedzi AI, logowanie dwuetapowe | Poza pierwszą wersją. | B-USTAWIENIA-03 |
| Pośrednictwo w noclegach | Osobne przepisy. Nocleg jest rodzajem lokalu, bez rezerwacji pokoi. | B-START-09 |

## Skąd to wiemy

Każda usterka i funkcja z audytu ma tu swój ślad. `guest#30` to trzydziesta funkcja na liście „gość” (dalej `business` firma, `backend` baza, `release` wydanie). Punkt sprawdza nowe zachowanie, a nie starą usterkę słowo w słowo.

<details>
<summary>Usterki z audytu (150)</summary>

| Audyt | Usterka | Punkty |
|---|---|---|
| GUEST-01 | Prawie cała aplikacja to biały ekran: niezamknięty znacznik w szablonie | W-01, SHELL-01, SHELL-04, TOOLS-01 |
| GUEST-02 | Logowanie Google jest udawane: każdy staje się „Klarą Ziarno” | G-WEJSCIE-03 |
| GUEST-03 | Każdy gość logujący się mailem dostaje konto firmowe | G-WEJSCIE-06 |
| GUEST-04 | „Konto usunięte” - a konto zostaje w bazie | G-USTAWIENIA-01 |
| GUEST-05 | Nic, co zrobi gość, nie jest zapisywane - restart kasuje wszystko | W-02, W-03 |
| GUEST-06 | Skan nie daje punktów ani kuponu, a kupon można wziąć bez skanu | G-STUKNIJ-01, G-NAGRODY-03 |
| GUEST-07 | Rejestracja nie zakłada konta i gubi wpisane imię | G-WEJSCIE-03 |
| GUEST-08 | Wizytówka: karta zasłania zdjęcie i przycisk wstecz | G-LOKAL-01 |
| GUEST-09 | Przyciski wizytówki tylko udają: telefon, strona, udostępnianie, zgłoszenie, regulamin | G-LOKAL-03, B-USTAWIENIA-04 |
| GUEST-10 | „Pokaż w lokalu” otwiera gościowi firmowy formularz nowego kuponu | G-NAGRODY-04 |
| GUEST-11 | Ręczny kod z naklejki jest ignorowany | G-STUKNIJ-03 |
| GUEST-12 | Punkty, poziomy i nagrody są zmyślone | W-04, G-NAGRODY-01 |
| GUEST-13 | Zakładka Znajomi to makieta z wymyślonymi osobami | G-EKIPA-01 |
| GUEST-14 | „Zaproś znajomego”: ten sam kod dla wszystkich i obietnica 10 € | W-33 |
| GUEST-15 | Data, godzina, miejsce i „Dziś w mieście” wpisane na sztywno | W-04, G-MIASTO-01 |
| GUEST-16 | Bez bazy aplikacja po cichu pokazuje sierpniowe dane próbne jako prawdziwe | W-05, W-06, G-MIASTO-08, API-02 |
| GUEST-17 | Kategorie i „Rezerwuj online” zawsze dają pustą listę | G-SZUKAJ-01 |
| GUEST-18 | Nawigacja nie działa: „Nawiguj” otwiera wizytówkę, okna transportu nigdy się nie pokazują | G-MAPA-06, G-EKIPA-01 |
| GUEST-19 | Mapa udaje, że korzysta z GPS | G-MAPA-02 |
| GUEST-20 | Lokalizacja nieprzygotowana na prawdziwy telefon | W-32, G-MIASTO-03, G-MAPA-07, NATIVE-03 |
| GUEST-21 | „AI Planner” nie używa AI, a „Zapisz plan” nic nie zapisuje | G-PLAN-02, G-PLAN-03 |
| GUEST-22 | Zakładka danych konta pokazuje cudzy telefon i rok urodzenia, a zapis jest pozorny | G-JA-01, G-JA-02 |
| GUEST-23 | Opinie żyją tylko w telefonie autora | G-LOKAL-07 |
| GUEST-24 | Każdy zalogowany widzi „Ostra Kuchnia” jako „Twoja firma” | B-02, G-MIASTO-07, G-JA-05 |
| GUEST-25 | Wersja angielska i włoska są w dużej części po polsku | W-21 |
| GUEST-26 | Zalogowana osoba przy wolnej sieci ląduje na ekranie logowania | W-07, G-WEJSCIE-02 |
| GUEST-27 | Obietnice powiadomień, których nie ma | G-REZERWACJA-07, G-USTAWIENIA-03, G-POWIADOMIENIA-02, A-WYSLIJ-01 |
| GUEST-28 | W aplikacji nie ma polityki prywatności ani regulaminu | G-WEJSCIE-08, G-USTAWIENIA-06 |
| GUEST-29 | Przyciski Zapisz i Obserwuj nigdy nie pokazują stanu | G-LOKAL-04 |
| GUEST-30 | „Zaproś ekipę do lokalu (Zniżka -15%)” nic nie robi | W-33 |
| GUEST-31 | Zsunięcie dowolnego arkusza kasuje aktywny kupon, a po czasie zostaje 00:00 | G-NAGRODY-05, G-NAGRODY-07 |
| GUEST-32 | „Weekend” zawiera poniedziałek | G-MIASTO-02 |
| GUEST-33 | „Wyczyść wszystko” zostawia pustą listę | G-SZUKAJ-03 |
| GUEST-34 | Awatar i strzałka zasłaniają treść na każdym ekranie, a strzałka jest martwa poza mapą | W-10, G-02 |
| GUEST-35 | Mapa zależy od obcych serwerów i nie podaje źródła danych | G-MAPA-01 |
| GUEST-36 | Fałszywe dane w wizytówce: „Dane z profilu Google · odświeżone 12 min temu” | G-LOKAL-02 |
| GUEST-37 | Po wylogowaniu zostają dane poprzedniej osoby | G-JA-04 |
| GUEST-38 | Logowanie: pusty mail przechodzi dalej, a ekran prosi o 4 cyfry zamiast 6 | G-WEJSCIE-05, API-05 |
| GUEST-39 | Pierścień relacji i filtry mapy nie zgadzają się z danymi | G-MAPA-03, API-04 |
| GUEST-40 | Każdy zaczyna z gotowymi zapisami i kolekcjami | W-04, G-JA-01 |
| GUEST-41 | Drobne błędy tekstów | W-13, W-22, W-23 |
| GUEST-V1 | Kupon, który widzi gość, nie ma związku z ofertami ustawianymi w panelu firmy | G-LOKAL-05 |
| GUEST-V2 | Bez sieci zalogowana osoba za każdym razem widzi ekran logowania | G-WEJSCIE-02 |
| GUEST-V3 | Po logowaniu mailem gość nazywa się swoim adresem e-mail i nie może tego zmienić | G-LOKAL-07, G-JA-01 |
| GUEST-V4 | Planer przekracza podany budżet i nic o tym nie mówi | G-PLAN-01 |
| GUEST-V5 | Systemowy przycisk wstecz na Androidzie zamyka aplikację | W-15 |
| GUEST-V6 | Lokal z „Polecane obok” otwiera się przewinięty na dół | G-LOKAL-09 |
| GUEST/BIZ-TEMPLATE | Cała część firmowa jest pustym ekranem | W-01, TOOLS-01 |
| BIZ-REG-NO-SAVE | Rejestracji firmy nie da się dokończyć i nic nie zapisuje się w bazie | B-START-01 |
| BIZ-VENUE-SELF-VERIFY | Każdy zalogowany może założyć fałszywy, „zweryfikowany” lokal z oceną 5,0 | G-LOKAL-11, B-START-03, B-OPINIE-02, A-KOLEJKA-01, A-LOKALE-01 |
| BIZ-ALL-LOGINS-BUSINESS | Każdy gość po zalogowaniu staje się firmą | G-WEJSCIE-06 |
| BIZ-TOS | Regulamin nie jest ani akceptowany, ani zapisywany | B-START-04 |
| BIZ-FAKE-VERIFY | Weryfikacja firmy jest udawana | B-START-05, A-KOLEJKA-01 |
| BIZ-FAKE-ORDERS | Zamówienia stojaka i naklejek donikąd nie trafiają | B-STOJAK-01, A-BIZNES-03 |
| BIZ-COUPON-LOCAL | Nowy kupon nie trafia do gości | B-OFERTY-01 |
| BIZ-REDEEM-FAKE | Odbiór nagrody przyjmuje dowolny kod | G-NAGRODY-06, B-ODBIERZ-01 |
| BIZ-MENU-SCAN | Skaner menu wyrzuca odczytane dania i wstawia zmyślone | B-MENU-01 |
| BIZ-NOKTURN-DATA | Każda firma widzi dane Nokturnu, a zapis zmian jest fikcją | W-02, B-LOKAL-01 |
| BIZ-FAKE-NUMBERS | Zmyślone wyniki pokazywane firmie jako jej własne | W-04, B-DZIS-01, B-WYNIKI-01, B-WYNIKI-03, A-BIZNES-01 |
| BIZ-PLANS-FAKE | Pakiety, karta i faktury są makietą, a cennik się nie zgadza | B-PLAN-01, B-PLAN-02 |
| BIZ-HOME-ZERO | Pulpit i Oferty otwierają się bez wczytania danych | B-DZIS-01, B-OFERTY-03 |
| BIZ-OFFER-COUNT-ZERO | Licznik odebranych ofert zawsze pokaże właścicielowi 0 | G-NAGRODY-08, B-OFERTY-04 |
| BIZ-COUPONS-ISSUED | „Kupony odebrane” liczą kupony wydane, a nie wykorzystane | B-DZIS-02 |
| BIZ-OPENCOUPON-CLASH | Ta sama nazwa funkcji dla gościa i firmy: kupon gościa może otworzyć formularz firmy | G-NAGRODY-04 |
| BIZ-NO-VENUE-SILENT | Konto bez lokalu nie dostaje żadnego wyjaśnienia | B-03 |
| BIZ-MINE-OSTRA | Każdy zalogowany widzi Ostrą Kuchnię jako swoją firmę | B-02, G-JA-05 |
| BIZ-STAND-VIP-PRICE | Stojak dla VIP kosztuje jednocześnie 0 zł i 7,50 € | W-33, B-STOJAK-02 |
| BIZ-REFERRAL-TEXT | Firma nie widzi swojego programu poleceń | W-33 |
| BIZ-STAND-ORDER-RLS | Każdy może w bazie dopisać zamówienie stojaka do cudzego lokalu, i to jako „dostarczone” | B-02, B-STOJAK-02 |
| BIZ-RANK-VS-PLAN | Darmowe rangi dają to samo, co płatne pakiety | W-33, B-PLAN-03, B-PLAN-04 |
| BIZ-CHECK-TOOL | Narzędzie sprawdzające przyciski nie uruchamia się | TOOLS-02 |
| BIZ-V-SCAN-NOT-SAVED | Skan naklejki i odebrany kupon nigdy nie trafiają do bazy, więc statystyki firmy zawsze będą zerowe | G-STUKNIJ-01 |
| BIZ-V-LOGIN-ENTRY | „Zaloguj jako firma” nie loguje, a rejestracja firmy nie zakłada konta | B-START-02 |
| BIZ-V-OFFERS-UNSEEN | Oferty włączane w panelu nie są pokazywane gościom w żadnym miejscu | G-LOKAL-05, B-OFERTY-03 |
| BIZ-V-GROUP-DISCOUNT | Karta lokalu obiecuje „Zniżka −15%” dla ekipy bez wiedzy właściciela, a przycisk jest martwy | W-33 |
| BIZ-V-STATS-FRAUD | Każdy zalogowany może dopisać lokalowi setki skanów i brać kupony ponad limit | G-STUKNIJ-02, SUPABASE-02 |
| BIZ-V-PRIVATE-FIELDS | Link do kalendarza rezerwacji i ścieżka dokumentu firmy są publicznie czytelne | A-KOLEJKA-05, SUPABASE-02 |
| BACK-01 | Każdy zalogowany może wstawić fałszywy lokal na szczyt aplikacji | B-START-03, B-OPINIE-02, SUPABASE-03 |
| BACK-02 | Logowanie e-mailem robi z każdego gościa konto firmowe | G-WEJSCIE-06 |
| BACK-03 | Skan, kupon i punkty nie zapisują się nigdzie | G-STUKNIJ-01 |
| BACK-04 | Rejestracja firmy niczego nie zapisuje, a regulamin jest pomijany | B-START-01 |
| BACK-05 | „Konto usunięte” to nieprawda: konto i dane zostają | G-USTAWIENIA-01 |
| BACK-06 | Płatne funkcje Google i modelu AI bez logowania i bez limitu | SUPABASE-04 |
| BACK-07 | Jeden zły wpis lokalu wyłącza katalog albo mapę u wszystkich | G-MAPA-04 |
| BACK-08 | Baza przyjmuje dowolne skany, punkty i kupony | G-STUKNIJ-02, SUPABASE-02 |
| BACK-09 | Licznik wykorzystań ofert zawsze pokaże 0 | B-DZIS-02, B-OFERTY-04 |
| BACK-10 | Kategorie Restauracje, Apartamenty i Beauty nie istnieją w bazie | G-SZUKAJ-01, B-START-09 |
| BACK-11 | Z repozytorium nie da się odtworzyć bazy | SUPABASE-01 |
| BACK-12 | Stare pliki migracji tworzą niechronione tabele i psują zakładanie bazy | SUPABASE-01 |
| BACK-13 | Brak polityki prywatności, zgód i działającego regulaminu | G-WEJSCIE-07, WEB-01 |
| BACK-14 | W repo nie ma adresu bazy dla wydawanej aplikacji | API-02, API-08, NATIVE-02 |
| BACK-15 | Pusty e-mail wysyła kod na obcy adres ty@tapi.app | G-WEJSCIE-05 |
| BACK-16 | Bez sieci aplikacja udaje, że gość jest wylogowany | G-WEJSCIE-02 |
| BACK-17 | Statystyki firmy liczą dzień i godziny w UTC | W-24, B-DZIS-03, B-WYNIKI-02 |
| BACK-18 | Wyszukiwarka Google zależy od ustawienia, którego nie ma w repo | W-05, B-START-06 |
| BACK-19 | Poufne pola firmy leżą w tabelach czytanych przez każdego | A-02, G-NAGRODY-03, A-LUDZIE-01, SUPABASE-02 |
| BACK-20 | Pokoje: wejście bez kodu, zgadywalne kody, wcześniejsze odsłonięcie zdjęć | G-POKOJ-01, G-POKOJ-02 |
| BACK-21 | Znajomość może „przyjąć” sam zapraszający, a zablokowany się odblokuje | G-EKIPA-03 |
| BACK-22 | Po weryfikacji można podmienić numer konta do wypłat | SUPABASE-02 |
| BACK-23 | Rezerwacje przyjmują bzdury, a lokal może je przepisać na kogoś innego | G-REZERWACJA-02, B-REZERWACJE-05, B-REZERWACJE-07 |
| BACK-24 | Źródła funkcji scan-menu nie ma w repo, a wynik skanu nigdzie nie trafia | SUPABASE-05 |
| BACK-25 | Relacje: licznik da się ustawić ręcznie, a właściciel widzi wygasłe jako aktualne | G-MIASTO-06, B-DZIS-06, B-RELACJE-01, B-RELACJE-03 |
| BACK-26 | Zamówienie stojaka: klient sam ustawia status i wskazuje cudzy lokal | B-STOJAK-02 |
| BACK-27 | Planer AI: zmienna nazwa modelu, brak limitów czasu i sprawdzania danych | G-PLAN-02, SUPABASE-04 |
| BACK-28 | Dużo tabel i funkcji mostu bez użycia | W-28, B-04, A-BIZNES-02, API-01 |
| BACK-V01 | „Zaloguj przez Google” to atrapa: każdy zostaje „Klarą Ziarno” | G-WEJSCIE-03 |
| BACK-V02 | Skan menu wyrzuca odczytane dania i wstawia sześć zmyślonych | B-MENU-01 |
| BACK-V03 | Weryfikacja właściciela firmy jest udawana, tak samo „opinie z Google” | B-START-05 |
| BACK-V04 | Mapa ogłasza „Odkryto teren z GPS” bez GPS, a zgody na lokalizację nie da się dać | G-MAPA-02 |
| BACK-V05 | Wylogowanie bez sieci nie wylogowuje, choć ekran mówi „Wylogowano” | G-JA-04 |
| BACK-V06 | Migracje nie nadają praw do tabel, więc odtworzona baza może być zamknięta dla aplikacji | SUPABASE-01 |
| BIZ-TEMPLATE | Szablon ma rozjechane znaczniki, a narzędzie budujące tego nie zauważa | W-01, TOOLS-01 |
| REL-01 | Świeży klon i budowanie w chmurze nie mają pliku z całą aplikacją | NATIVE-01, TOOLS-01 |
| REL-02 | Zwykła instalacja paczek (npm ci) kończy się błędem | NATIVE-01 |
| REL-03 | „Usuń konto” tylko wylogowuje, a pisze, że konto usunięto | G-USTAWIENIA-01, WEB-01 |
| REL-04 | Nie ma polityki prywatności, a „Regulamin” niczego nie otwiera | G-WEJSCIE-08, G-USTAWIENIA-06, WEB-01 |
| REL-05 | Lokalizacja nie ma prawa działać na telefonie, a aplikacja mówi „Odkryto teren z GPS” | G-MIASTO-04, NATIVE-03 |
| REL-06 | Mapa używa kafelków CARTO bez klucza i bez wymaganego podpisu | G-MAPA-01 |
| REL-07 | Szybkie stukanie gubi dotknięcia w całej aplikacji | W-09, B-ODBIERZ-03 |
| REL-08 | Start aplikacji czeka na serwer Google | SHELL-02 |
| REL-09 | Model 3D stojaka nigdy się nie pokazuje, na ekranie zamówienia jest puste miejsce | B-STOJAK-03 |
| REL-10 | Na Androidzie nic nie obsługuje przycisku Wstecz | W-15 |
| REL-11 | Repozytorium jest publiczne, a licencja MIT (na nazwisko Expo) pozwala każdemu kopiować TAPI | TOOLS-04 |
| REL-12 | Paczka bez adresu bazy buduje się bez ostrzeżenia i działa na danych przykładowych | API-02, NATIVE-02 |
| REL-13 | Zgłoszenia lokali i opinii nigdzie nie trafiają | G-LOKAL-08, G-POKOJ-05, A-KOLEJKA-02 |
| REL-14 | Logowanie Google jest udawane, a prawdziwe pociągnie wymóg z zasady 4.8 Apple | G-WEJSCIE-04 |
| REL-15 | Ryzyko odrzucenia w App Store jako strona w ramce (zasada 4.2) | B-PLAN-05, NATIVE-07 |
| REL-16 | Część przycisków otwiera okna, które nigdy się nie pojawią | W-01, G-02, TOOLS-02 |
| REL-17 | Instrukcja uruchomienia na iPhonie już nie działa | NATIVE-01 |
| REL-18 | Naklejka zeskanowana zwykłym aparatem nie otworzy aplikacji | G-STUKNIJ-06, SHELL-03, WEB-02 |
| REL-19 | Skanowanie dłuższe niż 30 sekund przepada | G-STUKNIJ-04, B-MENU-02 |
| REL-20 | Aplikacja prosi o mikrofon i pliki, których nie używa | NATIVE-03 |
| REL-21 | Brak obsługi sytuacji, gdy system ubije stronę w tle | W-29, NATIVE-05 |
| REL-22 | Kod z obcych serwerów działa z dostępem do konta użytkownika | NATIVE-04 |
| REL-23 | Połowa paczki to nieużywane ekrany i biblioteki | TOOLS-03 |
| REL-24 | W aplikacji jedzie 3,1 MB kompilatora Babel, którego nic nie używa | SHELL-02, TOOLS-03 |
| REL-25 | Godzina i bateria mogą zniknąć przy ciemnym motywie telefonu | W-18, NATIVE-06 |
| REL-26 | Przy awarii użytkownik zobaczy techniczny ślad błędu i złą radę | SHELL-01, API-05 |
| REL-27 | Jedyny test sprawdza klawiaturę, której nie ma na ekranie, a narzędzia kontrolne nie działają | B-ODBIERZ-03, API-06, TOOLS-02 |
| REL-28 | Zakładka Skanuj uruchamia drugi podgląd kamery, który niczego nie odczytuje | G-STUKNIJ-05 |
| REL-29 | Kodu funkcji czytającej menu nie ma w repozytorium | SUPABASE-05 |
| REL-30 | Dokumenty przeczą sobie i kodowi | TOOLS-04 |
| REL-31 | Śmieci i zbędne zależności w projekcie | TOOLS-03 |
| REL-32 | Kod zdejmujący ramkę iPhone'a szuka elementu, którego już nie ma | nie dotyczy, patrz niżej |
| V-REL-01 | Rejestracja firmy spoza Google kończy się pustym ekranem zaraz po regulaminie | B-START-01 |
| V-REL-02 | Przycisk Wstecz w „TAPI dla Firm” nie działa, z rejestracji nie da się wyjść | B-START-07 |
| V-REL-03 | Bazy nie da się postawić od nowa z plików w repozytorium, a jeden z nich tworzy tabele otwarte dla każdego | SUPABASE-01 |
| V-REL-04 | Motyw, język i inne ustawienia znikają po każdym zamknięciu aplikacji | G-USTAWIENIA-02 |
| V-REL-05 | W logice widoku 63 nazwy są zapisane podwójnie i po cichu wygrywa druga wersja | nie dotyczy, patrz niżej |
| V-REL-06 | Ekran aparatu i jego błędy są tylko po polsku, także w wersji angielskiej i włoskiej | W-21, W-32, G-STUKNIJ-04, NATIVE-03 |

</details>

<details>
<summary>Funkcje z audytu (152)</summary>

| Audyt | Funkcja | Punkty |
|---|---|---|
| guest#1 | Ekran startowy | G-WEJSCIE-01 |
| guest#2 | Wykrywanie języka | G-WEJSCIE-10, G-USTAWIENIA-02 |
| guest#3 | Logowanie kodem z maila | G-WEJSCIE-03 |
| guest#4 | Logowanie przez Google | G-WEJSCIE-04, G-WEJSCIE-11 |
| guest#5 | Rejestracja (imię, zdjęcie) | G-WEJSCIE-03 |
| guest#6 | Pomiń i przeglądaj | W-01, G-01, G-WEJSCIE-01 |
| guest#7 | Sesja po restarcie | W-03 |
| guest#8 | Wylogowanie | G-JA-04 |
| guest#9 | Usunięcie konta | G-USTAWIENIA-01 |
| guest#10 | Powitanie, data i miejsce | W-04, G-MIASTO-01 |
| guest#11 | Dziś w mieście | G-MIASTO-01 |
| guest#12 | Lista lokali „Blisko ciebie” | G-MIASTO-03 |
| guest#13 | Wyszukiwarka | G-SZUKAJ-02 |
| guest#14 | Kategorie: Restauracje, Apartamenty, Beauty | G-SZUKAJ-01 |
| guest#15 | Rezerwuj online | G-SZUKAJ-01, G-REZERWACJA-01, G-REZERWACJA-08 |
| guest#16 | Sortowanie i filtry (arkusz) | G-MIASTO-07, G-SZUKAJ-03 |
| guest#17 | Wydarzenia i filtry dat | G-MIASTO-02 |
| guest#18 | Zapisanie wydarzenia i przypomnienie | G-MIASTO-09, G-JA-03 |
| guest#19 | Zainteresowania | G-JA-02 |
| guest#20 | Wizytówka: dane, godziny, menu | G-LOKAL-01, B-LOKAL-04 |
| guest#21 | Zapisz lokal | G-LOKAL-04 |
| guest#22 | Obserwuj lokal | G-LOKAL-04 |
| guest#23 | Zadzwoń, strona WWW, udostępnij, regulamin | G-LOKAL-03, G-USTAWIENIA-06 |
| guest#24 | Trasa z wizytówki | G-MAPA-06 |
| guest#25 | Zgłoś lokal lub opinię | G-LOKAL-08 |
| guest#26 | Opinie | G-LOKAL-07, B-OPINIE-02 |
| guest#27 | Zaproś ekipę do lokalu (-15%) | W-33 |
| guest#28 | Kupon: odbiór i kod | G-NAGRODY-03 |
| guest#29 | „Pokaż w lokalu” w kuponach | G-NAGRODY-04 |
| guest#30 | Skaner QR | G-STUKNIJ-01 |
| guest#31 | Kod wpisany ręcznie | G-STUKNIJ-03 |
| guest#32 | Punkty i poziomy | G-NAGRODY-01 |
| guest#33 | Nagrody | G-NAGRODY-02 |
| guest#34 | Zaproś znajomego (10 € i 300 pkt) | W-33 |
| guest#35 | Ranking znajomych | G-EKIPA-02, G-EKIPA-04 |
| guest#36 | Na żywo i czat | G-EKIPA-01, G-POKOJ-03 |
| guest#37 | Grupy, pokoje i wspólne zdjęcia | G-POKOJ-02 |
| guest#38 | Mapa i pinezki | G-MAPA-01 |
| guest#39 | Mgła i odkrywanie | G-MAPA-02 |
| guest#40 | Lokalizacja gościa | G-MIASTO-04, G-MAPA-07 |
| guest#41 | Nawigacja i środki transportu | G-MAPA-06 |
| guest#42 | Pierścień relacji na pinezce | G-MIASTO-06, G-MAPA-03 |
| guest#43 | Powiadomienia o bliskości i nowościach | G-POWIADOMIENIA-02, G-POWIADOMIENIA-03 |
| guest#44 | Panel powiadomień | G-POWIADOMIENIA-01 |
| guest#45 | Planer wyjazdu „AI” | G-PLAN-01, G-PLAN-02, A-TRESCI-01 |
| guest#46 | Zapis planu | G-PLAN-03 |
| guest#47 | Zapisane i kolekcje | G-JA-03 |
| guest#48 | Odtwarzacz relacji | G-MIASTO-06 |
| guest#49 | Dane konta | G-JA-02 |
| guest#50 | Zdjęcie profilowe | G-JA-02 |
| guest#51 | Język, motyw i kolor akcentu | G-USTAWIENIA-02 |
| guest#52 | Przełączniki powiadomień | G-POWIADOMIENIA-02 |
| guest#53 | Samouczek | nie dotyczy, patrz niżej |
| guest#54 | Tłumaczenia en/it | W-21 |
| business#1 | Wejście do części firmowej („Zaloguj jako firma”) | B-START-02 |
| business#2 | Logowanie istniejącej firmy | B-START-02 |
| business#3 | Rejestracja: wyszukanie lokalu w Google | B-START-06 |
| business#4 | Rejestracja ręczna (nazwa, adres, kategoria, NIP) | B-START-01 |
| business#5 | Akceptacja regulaminu z przewinięciem do końca | B-START-04 |
| business#6 | Weryfikacja właściciela (e-mail, telefon, SMS, Google, dokument, pocztówka) | B-START-05 |
| business#7 | Podgląd na żywo i publikacja wizytówki | G-LOKAL-11, B-START-01, B-LOKAL-05 |
| business#8 | Własność lokalu (owner_id) dla nowej firmy | B-START-01 |
| business#9 | Lokal w zakładce Odkrywaj oznaczony „TWOJA FIRMA” | G-JA-05 |
| business#10 | Pulpit: skany dziś, kupony, nowi goście, punkty, wykres, lista na żywo | B-DZIS-01, B-DZIS-06 |
| business#11 | Licznik „kupony odebrane” | B-DZIS-02 |
| business#12 | Odbiór nagrody gościa (skan kuponu albo kod 4 cyfry) | B-ODBIERZ-01 |
| business#13 | Publikowanie relacji lokalu | B-RELACJE-01 |
| business#14 | Relacja na Instagram jednym kliknięciem | B-RELACJE-05 |
| business#15 | Włączanie i wyłączanie ofert | B-OFERTY-03 |
| business#16 | Licznik odebranych sztuk przy ofercie | B-OFERTY-04 |
| business#17 | Tworzenie nowego kuponu | B-OFERTY-01 |
| business#18 | Naklejka QR w PDF | B-STOJAK-04 |
| business#19 | Zamówienie naklejek | B-STOJAK-01 |
| business#20 | Lista ostatnich skanów w zakładce Kod QR | B-STOJAK-07 |
| business#21 | Konfigurator TAPI Smart Stand (QR i NFC) | B-STOJAK-03 |
| business#22 | Zamówienie Smart Standu | B-STOJAK-01, B-STOJAK-06, A-BIZNES-03 |
| business#23 | NFC i strona lokalu bez aplikacji | G-STUKNIJ-06, G-STUKNIJ-07, WEB-02 |
| business#24 | Skaner menu aparatem | B-MENU-01 |
| business#25 | Menu: wgranie pliku i ręczne dodawanie | B-MENU-03 |
| business#26 | Wizytówka: zdjęcie, opis, odpowiedzi na opinie, relacje | B-RELACJE-02, B-LOKAL-01, B-OPINIE-01 |
| business#27 | Dane lokalu i godziny otwarcia | B-LOKAL-01, B-LOKAL-03 |
| business#28 | Zespół | B-01, B-ZESPOL-01 |
| business#29 | Powiadomienia i bezpieczeństwo konta firmy | B-USTAWIENIA-01, B-USTAWIENIA-03 |
| business#30 | Statystyki szczegółowe (godziny szczytu, lejek) | B-WYNIKI-01, B-WYNIKI-03 |
| business#31 | Nagrody i podsumowanie kuponów (14/9/5) | B-OFERTY-04 |
| business#32 | Ranga lokalu (BRONZO, ARGENTO, ORO, PLATINO) | nie dotyczy, patrz niżej |
| business#33 | Pakiety i okres próbny | B-PLAN-02, B-PLAN-03 |
| business#34 | Metody płatności i faktury | B-PLAN-02 |
| business#35 | Wypłaty, Stripe, IBAN | B-USTAWIENIA-03 |
| business#36 | Rezerwacje i stoliki | G-REZERWACJA-01, B-REZERWACJE-01 |
| business#37 | Kalendarze iCal, Booking, Google | B-USTAWIENIA-03 |
| business#38 | Automatyczne odpowiedzi AI na czacie | B-USTAWIENIA-03 |
| business#39 | Polecanie partnerów i lokali | W-33 |
| business#40 | Pakiet BASE: 0 zł na zawsze | B-OFERTY-05, B-PLAN-04 |
| business#41 | Pakiet PRO: 79 zł miesięcznie albo 63 zł/mies. płatne rocznie | B-PLAN-01, B-PLAN-04 |
| business#42 | Pakiet PRO: 99 zł w profilu (sprzeczność) | W-33, B-PLAN-01 |
| business#43 | Pakiet VIP: 249 zł miesięcznie albo 199 zł/mies. płatne rocznie | B-PLAN-01, B-PLAN-04 |
| business#44 | Rabat roczny −20% | B-PLAN-01 |
| business#45 | Okres próbny: 2 tygodnie za 0 zł | B-PLAN-01, B-PLAN-03 |
| business#46 | Smart Stand: 25 €, PRO 12,50 € (−50%), VIP 7,50 € (−70%) | B-STOJAK-02 |
| business#47 | Smart Stand „gratis w VIP” (sprzeczność) | W-33 |
| business#48 | Naklejki QR: ceny | B-STOJAK-02 |
| business#49 | Prowizja TAPI od rezerwacji: 10% | nie dotyczy, patrz niżej |
| business#50 | Regulamin B2B: opłaty, Stripe, wypłaty | B-START-04, B-USTAWIENIA-04 |
| business#51 | Program poleceń dla lokali: miesiąc pakietu gratis | W-33 |
| business#52 | Program poleceń dla gości: 10 € i 300 punktów | W-33 |
| business#53 | Nagrody za punkty i ich wartość | G-NAGRODY-02 |
| business#54 | Aplikacja darmowa dla gości | G-01 |
| business#55 | Korzyści za rangę lokalu | W-33 |
| business#56 | Obietnica obrotu dla lokalu | W-33 |
| business#57 | Obietnice z opisu projektu | nie dotyczy, patrz niżej |
| business#58 | Terminy obiecane klientom | W-33 |
| backend#1 | Mapa relacji | API-01 |
| backend#2 | Katalog: venues, events, spots, stories | B-START-01, B-RELACJE-04, A-TRESCI-01 |
| backend#3 | Konto gościa: profiles | G-JA-02 |
| backend#4 | Zapisane i obserwowane: saved_venues, saved_events, follows, user_interests | G-LOKAL-04, G-JA-03 |
| backend#5 | Skany, kupony, punkty: scans, coupons, coupon_redemptions, points_ledger | G-STUKNIJ-01, B-ODBIERZ-01 |
| backend#6 | Plany wyjazdu: trip_plans | G-PLAN-03 |
| backend#7 | Zamówienia stojaka: stand_orders | B-STOJAK-01, A-BIZNES-03 |
| backend#8 | Znajomi: friendships | G-EKIPA-02 |
| backend#9 | Pokoje wieczoru: rooms, room_members, room_messages, room_photos | G-POKOJ-02 |
| backend#10 | Rezerwacje i wypłaty: bookings, venue_settings, venue_payout_profiles | G-REZERWACJA-01, SUPABASE-02 |
| backend#11 | Odsłony relacji: story_views | G-MIASTO-06, B-RELACJE-03 |
| backend#12 | Tabele-pozostałości: user_nfts, discounts_log, b2b_partnerships, user_plans, push_subscriptions | SUPABASE-01 |
| backend#13 | Izolacja danych osobowych między użytkownikami | B-02, G-POKOJ-01, G-JA-01, A-LUDZIE-03, SUPABASE-02 |
| backend#14 | Ochrona kluczy Google i modelu AI (get_secret) | SUPABASE-02, SUPABASE-04 |
| backend#15 | Pulpit firmy: venue_stats | B-DZIS-01, B-WYNIKI-01 |
| backend#16 | Wyszukiwarka Google przy rejestracji firmy: funkcja places | B-START-06 |
| backend#17 | Planer AI: funkcja plan-day | G-PLAN-02, SUPABASE-04 |
| backend#18 | Odczyt karty menu: funkcja scan-menu | B-MENU-01 |
| backend#19 | Magazyn plików (zdjęcia, wideo, dokumenty) | G-JA-02, B-RELACJE-02, A-KOLEJKA-05, SUPABASE-08 |
| backend#20 | Odtworzenie bazy z repozytorium | SUPABASE-01 |
| backend#21 | Usuwanie konta i danych (RODO) | G-USTAWIENIA-01 |
| backend#22 | Polityka prywatności, zgody, regulamin | G-WEJSCIE-08, WEB-01 |
| backend#23 | Położenie gościa | G-MIASTO-04 |
| release#1 | Złożenie paczki produkcyjnej (iOS i Android) | NATIVE-01 |
| release#2 | Budowanie w chmurze EAS | NATIVE-01 |
| release#3 | Projekt natywny (prebuild) | NATIVE-01 |
| release#4 | Skaner w natywnej nakładce aparatu | G-STUKNIJ-04 |
| release#5 | Lokalizacja gościa (odkrywanie mapy, odległości) | G-MIASTO-04 |
| release#6 | Mapa miasta | G-MAPA-01 |
| release#7 | Model 3D Smart Standu | B-STOJAK-03 |
| release#8 | Natywny konfigurator stojaka (React Native + three) | nie dotyczy, patrz niżej |
| release#9 | NFC | G-STUKNIJ-07 |
| release#10 | Powiadomienia push | G-POWIADOMIENIA-02, G-POWIADOMIENIA-04 |
| release#11 | Otwieranie aplikacji z naklejki (link https) | G-STUKNIJ-06, WEB-02 |
| release#12 | Wibracje i dźwięki | W-34, G-USTAWIENIA-02 |
| release#13 | Usuwanie konta | G-USTAWIENIA-01, NATIVE-07 |
| release#14 | Polityka prywatności i regulamin | G-WEJSCIE-08, G-USTAWIENIA-06, WEB-01 |
| release#15 | Zgłaszanie lokali i opinii | G-LOKAL-08 |
| release#16 | Praca bez internetu | W-06, G-MIASTO-08 |
| release#17 | Testy automatyczne | TOOLS-02 |

</details>
