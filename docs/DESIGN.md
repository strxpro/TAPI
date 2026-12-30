# Wygląd, ruch i czucie: Klocki

Wybrane z sześciu konkurujących projektów. Ten dokument obowiązuje wszystkie grupy. Zmienia go tylko lider.

**Ekran ma stałą objętość: leży na nim kilka wielkich klocków, a gdy jeden rośnie, reszta musi się ścisnąć.**

## Zasady
1. Od dwóch do czterech dużych klocków na ekranie. Reszta wystaje na dole jako cienkie paski: widać, że coś tam jest.
2. Nic nie wjeżdża znikąd. Nowy ekran to ten sam klocek, tylko większy. Powrót to ta sama droga pod palcem.
3. Litera przyjmuje kształt klocka. Słowo zawsze wypełnia szerokość, więc nazwa jest obrazem miejsca.
4. Jedno miejsce = jedna para kolorów: pole i litery. Bez trzeciego koloru, gradientu, cienia i szkła.
5. Cynober `#FF4A1F` należy tylko do środkowej akcji i jej śladów (stempel, kropka na mapie), w każdym świecie.
6. Zero ikon poza ×, zero podpisów nad tytułem. Jeśli klocek potrzebuje objaśnienia, ma złe słowo.
7. Sylwetka coś znaczy: koło, łuk, kubek i płyta odróżniają miejsca także bez koloru.
8. Każda decyzja ma dwie drogi: przesunięcie i przycisk. W adminie jest też „Cofnij”.
9. Pętla rysowania gaśnie, gdy nic się nie rusza.

## Kolory (pole / litery, kontrast)
W ciemnym motywie para się odwraca: polem jest zawsze ciemniejszy kolor, więc kontrast zostaje ten sam.

| Miejsce | Jasny | Kontrast | | Miejsce | Jasny | Kontrast |
|---|---|---|---|---|---|---|
| Młynek | `#FF9CCB` / `#4A0A22` | 8,0 | | Placek | `#1FCDB8` / `#002E2A` | 7,4 |
| Dymka | `#FFB21A` / `#3D1800` | 8,8 | | Rząd 7 | `#5E0B26` / `#FFB3C6` | 8,1 |
| Rowek | `#2C36F0` / `#FFD9EC` | 5,7 | | Gałka | `#7CC4FF` / `#0E1A86` | 7,4 |
| Podwórko | `#00573C` / `#B4F5A0` | 6,8 | | Regał | `#B7DC45` / `#1A3000` | 9,1 |
| Skórka | `#F7DF3E` / `#362B00` | 10,4 | | Akcja | `#FF4A1F` / `#2B0600` | 5,5 |

| Świat | Jasny | Ciemny |
|---|---|---|
| Gość | tło `#FFFFFF`; klocek `#E6E9ED` / `#111214` 15,4; aktywny `#111214` / `#FFFFFF` 18,7 | tło `#0C0D0F`; klocek `#24262B` / `#F4F5F7` 13,9 |
| Firma | tło `#4FE394`; liczba `#00382A` / `#6BF5A8` 9,5; karta `#FFFFFF` / `#00382A`; tak `#006B47` / `#C9FFDF` 5,9; klocek `#2BC277` / `#002A1E` 6,7; otwarte `#FFC21A` / `#2E1C00` 10,1 | tło `#00231A`; liczba `#00402D` / `#7DF5AE` 8,8; karta `#0B5C42` / `#EFFFF5` 7,7; tak `#7DF5AE` / `#00301F` 10,8 |
| Admin | tło `#B49BFF` / `#210C4F` 7,4; nie `#210C4F` / `#D8CBFF` 11,3; tak `#00B56C` / `#00251A` 6,1; klocek `#9C7EF7` / `#1C0B45` 5,7 | tło `#170A33`; karta `#C6B2FF` / `#1C0B45` 9,5; tak `#1ED88A` / `#00301F` 7,8; klocek `#2B1560` / `#D8CBFF` 10,1 |

Klocek w klocku: pole przesunięte o 15 % w stronę liter (kontrast 4,5–7,9). Stopień 27 % spada na Rowku do 3,6 i na Podwórku do 3,7, więc wolno na nim pisać tylko od 24 px grubym krojem.

## Pismo
Jedna rodzina: **Anybody** (licencja OFL, zmienna: szerokość 50–150, grubość 100–900), w pliku jako woff2 z polskimi znakami.
- Tytuł i liczba: grubość 850, szerokość liczona tak, by słowo wypełniło klocek. Wysokość od 60 do ok. 560 px.
- Wiersz listy 27 px, podpis 25 px, mały 18 px, nawigacja 16,5 px (14,5 px poniżej 380 px). Grubość 650–780.
- Cytat gościa: grubość 430, żeby cudzy głos różnił się od naszego.
- Najpierw zmienia się szerokość litery, dopiero potem jej wysokość. W trakcie ruchu litery skaluje się transformacją, a po nim dopasowuje na nowo.

## Kształt i odstępy
- Margines ekranu 6, odstęp między klockami 6. Tekst 20–24 od krawędzi klocka.
- Promień: duży klocek 44, średni 40, przycisk 28–36. Zdjęcie w środku: promień klocka minus odstęp.
- Kula akcji 96 px, nawigacja 58 px, cele dotyku co najmniej 44 × 44.
- Uderzony klocek wygina krawędzie: łuki z płaskimi końcami, nigdy załamanie w rogu.

## Ruch (sztywność / tłumienie, masa 1)
| Co | Wartość |
|---|---|
| Nacisk: klocek puchnie do 1,2, sąsiedzi ustępują | 620 / 30, puszczenie 620 / 17 |
| Układanie klocków | 420 / 24 |
| Wybór: wybrany rośnie, reszta się ściska | 320 / 22, bez falowania |
| Klocek rośnie w ekran, ponowne otwarcie | 235 / 26, 300 / 26 |
| Zamknięcie, zamknięcie z rzutu | 270 / 30, 270 / 25 |
| Zmiana świata (zalanie) | 185 / 23, nowy świat od 96,5 % |
| Stuknięcie, kod kuponu | 210 / 25, 240 / 24 |
| Kolejna garść miejsc, zmiana zakładki | 230 / 25 |
| Decyzja: zatwierdzenie, powrót | 250–260 / 25, 420 / 20 |
| Drganie krawędzi | 460 / 11 |

- Przytrzymanie: 1150 ms liniowo, bo pokazuje czas. Puszczone wcześniej cofa się sprężyną.
- Zamyka się, gdy przesunięcie + 0,16 × prędkość > 150 px. Decyzja od 42 % szerokości (z 0,18 × prędkość). Garść od 26 %.
- Prędkość palca przechodzi w sprężynę. Każdy ruch można złapać w locie i zawrócić.
- Stuknięcie: uderzenie 0, stop 70 ms, +50, stempel 560–760, mapa 1020, mgła 1180, oferta 1480, „Dalej” 1760 ms.
- Tylko `transform`, `opacity`, `clip-path`. Przy ograniczonym ruchu: przenikanie, bez lotu, drgań i liczenia; przeciąganie zostaje.

## Wibracje `__feel(nazwa)` (ms: drga, przerwa, drga…)
| Nazwa | Wzór | Kiedy |
|---|---|---|
| dotyk / ugiecie / przeskok | 6 / 10 / 4 | przycisk / nacisk klocka / przekroczony próg |
| klocek / zatrzask | 14 / 8,24,12 | klocek siada / ekran się domyka |
| opor / rozped | 4,30,4 / 12,18,6 | koniec listy / rzut palcem |
| narasta | 5, siła 0,6 → 3,2, odstęp 150 → 34 | przytrzymanie |
| pekniecie | 18,22,40 | kupon otwarty |
| bum / punkty / stempel | 45,20,25 / 22 / 30 | telefon dotknął stojaka / +50 / pieczątka |
| mgla / oferta | 5,30,7,26,9,22,12 / 16,40,10 | odsłonięta mapa / nowa oferta |
| zgoda / odmowa / cofnij | 14,30,26 / 30,40,12 / 10,18,6 | decyzje |
| swiat | 8,14,14,14,24,14,38 | wejście do Firmy lub Admina |

### Który moment, który wzór
Jeden moment = jeden wzór. Ten sam wzór w ciągu 60 ms gra tylko raz (poza `narasta` i `dotyk`). Naciśnięcie i to, co z niego wynika, to dwa momenty; szybkie stuknięcie na przewijanym ekranie gra tylko wynik.

| Moment | Wzór | Dźwięk |
|---|---|---|
| Palec na klocku, zakładce, kuli, początek przeciągania | ugiecie | – |
| Mały przycisk, pozycja na liście, litera kodu | dotyk | – |
| Krok, godzina, próg przeciągania w tył, liczba na miejscu | przeskok | – |
| Klocek usiadł, ekran wrócił na miejsce, nowa karta | klocek | – |
| Wybrane, włączone, ekran się domknął, próg decyzji | zatrzask | pop, cicho |
| Odznaczone, „Cofnij” | cofnij | – |
| Nie da się, koniec listy, puszczone za wcześnie | opor | – |
| Rzut palcem | rozped | – |
| Przytrzymanie: rośnie, od 150 ms do 1150 ms | narasta | – |
| Przytrzymane do końca | pekniecie | reveal |
| Zapisane, wysłane, tak | zgoda | success |
| Serwer odmówił, brakuje pola, nie | odmowa | error, cicho |
| Telefon dotknął stojaka, kupon wydany | bum | – |
| Zdobyte punkty (tylko prawdziwe) | punkty | coin |
| Pieczątka | stempel | stamp |
| Odsłonięta mapa / nowa oferta | mgla / oferta | – |
| Wejście do Firmy lub Admina | swiat | swoosh |

Na telefonie: do 6 ms = selection, do 10 ms = light, 11–32 = medium, dłuższe oraz pierwszy cios `bum` i `stempel` = heavy, `zgoda` = success, `odmowa` = warning. Wzór jest w `src/view/feel/patterns.ts`. iPhone nie gra dowolnych wzorów w Expo, więc `narasta` to seria ciosów: selection, light, medium, heavy. Siły na iPhonie i Androidzie nikt jeszcze nie sprawdził ręką: trzeba prawdziwego telefonu.

## Dziesięć kolejnych ekranów
1. **Szukaj.** Wpisane słowo jest nagłówkiem. Wyniki to klocki w kolorach miejsc; im mniej trafień, tym większe.
2. **Mapa.** Jeden klocek z wyciętą mgłą, odkryte koła łączą się w plamę. Dotknięta kropka rośnie w wizytówkę.
3. **Rezerwacja.** Klocek „Stolik” ściska zdjęcie i menu. Wybrana godzina wypycha resztę i zostaje jedyną liczbą.
4. **Plan dnia.** Pionowy stos, wysokość klocka = czas. Przeciągasz krawędź, następne się ściskają. Dzień ma stałą długość.
5. **Znajomi.** Jeden wspólny plan na górze, pod nim osoby jako koła. Kto idzie, ten jest większy.
6. **Profil.** Punkty jako największy klocek, stemple w kolorach miejsc. Wejścia do Firmy i Panelu mają kolor swojego świata.
7. **Ustawienia.** Przełącznik to dwa klocki, włączony zabiera miejsce wyłączonemu. Usunięcie konta tylko przez przytrzymanie.
8. **Edytor oferty.** Edytujesz sam kupon w pełnym rozmiarze: słowo, cena, termin. „Przytrzymaj” publikuje.
9. **Wykres wyników.** Siedem słupów-klocków na całą szerokość. Dotknięty dzień puchnie i pokazuje liczbę, reszta się zwęża.
10. **Wysyłka.** Podgląd powiadomienia jest ekranem, nad nim liczba osób ze zgodą. Wysyła dopiero przytrzymanie, bo nie da się tego cofnąć.

## Kropka
Jedyny ruchomy bohater. Spada na „i” w znaku TAPI, potem ląduje pod kciukiem jako środkowy przycisk („Stuknij”, „Odbierz”, „Wyślij”). Ta sama kropka zalewa ekran przy zmianie świata, liczy przytrzymanie i zostaje na mapie jako ślad wizyty. Kolor kropki jest ten sam w każdym świecie.

## Zestaw (`src/view/kit`) — z tego i tylko z tego buduje się ekrany
Kolory, rozmiary, czasy i wibracje są w `theme`, `motion`, `feel`. Ekran nie ma własnych.

| Element | Do czego |
|---|---|
| `Screen` | rama ekranu: tekst z lewej i prawej u góry, stała objętość albo przewijanie, bezpieczne marginesy, miejsce na nawigację |
| `Stack`, `Line` | układ klocków w pionie i w poziomie, odstęp 6, `grow` = ile miejsca zabiera |
| `Block` | klocek: `tone`, `shape` (`soft`, `round`, `arch`, `pill`), `grow`, `onPress`, `morph` (id wspólnego elementu) |
| `Word` | słowo lub liczba, która wypełnia klocek (szerokość litery, potem wysokość; ponad 12 znaków łamie się na dwie linie) |
| `Count` | liczba, która dobija do nowej wartości |
| `Text` | zdanie: `row` 27, `sub` 25, `small` 18, `quote`, najmniej 16,5 |
| `Button`, `CloseButton` | jedna czynność, jeden czasownik |
| `Hold` | przytrzymaj, żeby potwierdzić (kupon, wysyłka, usunięcie) |
| `Decide` | karta tak / nie: przesunięcie i dwa przyciski, „Cofnij” |
| `Choice`, `Toggle` | wybór jednego z kilku; wybrany klocek rośnie, reszta się ściska |
| `Field`, `Area`, `Digits`, `Stepper`, `Days`, `Times`, `Chips` | pola i wybór |
| `Photo` | zdjęcie z punktem ostrości i podkładem w kolorze |
| `Item`, `List` | gęste listy: wiersz 56–72 px, grupy w jednym klocku, przewijanie w środku |
| `Bars` | słupki-klocki |
| `Stamp`, `Qr`, `Person` | pieczątka, kod, osoba |
| `Wait`, `Empty`, `Problem`, `Offline` | ładowanie, pusto, błąd z wyjściem, brak sieci |
| `say(text, { undo })` | krótka wiadomość po fakcie, nigdy zamiast wyniku |

## Gęste ekrany
Prostota nie znaczy, że czegoś brakuje. Ekran otwiera jeden wielki klocek z odpowiedzią na pytanie „co tu jest najważniejsze”, a pod nim jest `List` z wierszami. Szczegół otwiera się z wiersza tak samo, jak ekran z klocka. Długi tekst (regulamin, czat, opinia) leży na spokojnym klocku tła, 18 px, wiersz 1,4.

## Słowa na klockach
Słownik jest w `src/view/i18n/glossary.ts`. Na klocku jedno lub dwa słowa. Nazwy lokali nigdy nie są ucinane wielokropkiem w wizytówce ani na „Mieście”.
