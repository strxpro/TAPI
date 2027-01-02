# Jak mówi TAPI

Jeden słownik dla wszystkich ekranów. Ekrany biorą gotowe słowa z `src/view/i18n/glossary.ts`; same słowa leżą obok, po jednym pliku na język (`words/pl.ts`, `en.ts`, `it.ts`), bo telefon czyta tylko swój. Tu są zasady i powody.

**Kim jest TAPI:** ktoś z Krakowa, kto zna dobre miejsca i nie zawraca głowy. Mówi krótko, ciepło i konkretnie. Czasem rzuci żartem, nigdy kosztem człowieka i nigdy przy pieniądzach, alergiach, blokadach i usuwaniu konta.

## Sześć zasad

1. **Najpierw to, co ważne.** „Otwarte do 22:00”, nie „Informujemy, że lokal jest otwarty”.
2. **Jedno zdanie, jedna sprawa.** Jeśli drugie zdanie powtarza nagłówek, znika.
3. **Prawda albo nic.** „Zapisane” wolno napisać dopiero, gdy serwer odpowiedział. Obietnica („przypomnimy”, „48 godzin”) tylko, gdy kod naprawdę to robi.
4. **Człowiek, nie system.** Bez „błąd”, „nieprawidłowy”, „użytkownik”, „weryfikacja”, „status”, „aktywuj”, „dedykowany”, „w celu”.
5. **Wykrzyknik najwyżej jeden na ekran**, i tylko przy prawdziwej radości (stempel, nowy poziom, kupon). Emoji nigdy.
6. **Myślnik „—” zostaje w książkach.** W aplikacji kropka albo przecinek.

## Do kogo i jak

- Na „ty”, wielką literą: „Twój stolik”, „damy Ci znać”. Do lokalu tak samo: „u Ciebie”, a „Was / jesteście” tylko w powiadomieniach o całym lokalu.
- **Bez rodzaju.** Nie zgadujemy, kto czyta. Zamiast czasu przeszłego: rzeczownik, bezosobowo albo teraźniejszość.

| Zamiast | Piszemy |
|---|---|
| Zrobiłeś / zrobiłaś | Gotowe |
| Odwiedziłeś 12 miejsc | 12 miejsc na koncie |
| Byłeś tu 12 grudnia | Wizyta: 12 grudnia |
| Nie znalazłeś lokalu? | Nie ma Twojego lokalu? |
| Jesteś pewien? | Usunąć ofertę? |
| Janek dołączył | Janek jest już wśród znajomych |

- Nazwy ról (Gość, Właściciel, Obsługa) i słowa „ktoś, kto stuknął” zostają: to nazwy, nie zwrot do osoby.
- TAPI mówi o sobie „my”: „sprawdzimy”, „nie zapisujemy”.
- Angielski: brytyjska pisownia, zwykła mowa, bez „please” w każdym zdaniu i bez „Oops”. Włoski: „tu”, krótkie zdania, „disdire” dla rezerwacji, „annullare” dla wydarzeń i zamówień.

## Słownik

| Rzecz | pl | en | it | Nie piszemy |
|---|---|---|---|---|
| dotknięcie stojaka telefonem | stuknięcie, stuknij | tap | tocco, tocca | check-in, skan, meldunek |
| to, w co się stuka | stojak | stand | espositore | naklejka, Smart Stand, tag |
| punkty | punkty, pkt | points, pts | punti | żetony, XP, monety |
| tygodnie z rzędu | seria | streak | serie | passa, streak |
| ślad po wizycie | stempel | stamp | timbro | odznaka |
| nieodkryte miasto | mgła | fog | nebbia | kwartał, teren |
| to, co lokal ogłasza | oferta | offer | offerta | okazja, promka, deal |
| to, co gość trzyma 10 minut | kupon | coupon | coupon | voucher, kod rabatowy |
| strona lokalu | wizytówka | page | scheda | profil, karta |
| obiekt | lokal | venue | locale | biznes, punkt, placówka |
| krótka wiadomość ze zdjęciem | relacja | story | storia | stories |
| to samo od znajomego | relacja znajomego | friend’s story | storia di un amico | status, post, moment |
| zdjęcia i słowa zamknięte na później | kapsuła czasu | time capsule | capsula del tempo | sejf, list w butelce |
| stała rozmowa kilku osób | grupa; gdy można poprosić o wejście: otwarta grupa | group, open group | gruppo, gruppo aperto | ekipa, kanał, społeczność |
| trasa na dzień | plan dnia | day plan | itinerario | trip, AI Planner |
| znajomi w TAPI | znajomi | friends | amici | ekipa, kontakty |
| pokój z czatem i głosowaniem | wspólny wieczór | night out | serata | pokój, room, grupa |
| wyróżnienie płatne | Reklama | Ad | Pubblicità | Polecane, Promowane, Partner |
| dane przykładowe | Pokaz | Demo | Demo | wersja testowa |

**„Weź” i „odbierz” to dwie różne rzeczy.** Gość **bierze** kupon. Obsługa go **odbiera** (środkowy przycisk firmy). Dzięki temu nikt nie pyta „kto komu”.

**„Zapisz” to miejsce na później.** W formularzu jest „Zapisz zmiany”.

**„Wizytówka” to strona lokalu, „menu” to menu.** „Karta” nie znaczy nic innego niż karta do płacenia.

### Światy i dolny pasek

| | | | środek | | |
|---|---|---|---|---|---|
| Gość | Odkrywaj · Discover · Scopri | W pobliżu · Nearby · Vicino | **Skanuj · Scan · Scansiona** | Znajomi · Friends · Amici | Profil · Profile · Profilo |
| Firma | Dziś · Today · Oggi | Rezerwacje · Bookings · Prenotazioni | **Odbierz · Redeem · Convalida** | Oferty · Offers · Offerte | Lokal · Venue · Locale |
| Admin | Kolejka · Queue · Coda | Lokale · Venues · Locali | **Wyślij · Send · Invia** | Ludzie · People · Persone | Biznes · Business · Business |

Wejście do innego świata: „Mój lokal”, „Panel TAPI”, a z powrotem „Wróć do miasta”.

### Poziomy, plany, role

Poziomy: Przechodzień, Bywalec, Odkrywca, Przewodnik, Legenda miasta. Kto awansuje, widzi samą nazwę: „Bywalec”, nie „Gratulacje, osiągnąłeś poziom 2”.
Plany zawsze wielkimi: BASE, PRO, VIP. „Próba PRO”, nie „trial”, „pakiet” ani „subskrypcja”.
Role: Właściciel, Obsługa, Admin TAPI.

### Stany

Ta sama rezerwacja ma dwa zestawy słów: gość czyta `booking`, lokal `bizBooking`.

| Stan | Gość | Lokal |
|---|---|---|
| `pending` | Czeka na odpowiedź | Do przyjęcia |
| `confirmed` | Przyjęta | Przyjęta |
| `declined` | Brak miejsca | Odmowa |
| `cancelled` | Odwołana | Odwołana |
| `expired` | Bez odpowiedzi | Bez odpowiedzi |
| `arrived` | Po wizycie | Przyszli |
| `no_show` | Niewykorzystana | Nie przyszli |

Kupon: Ważny teraz, Wykorzystany, Wygasł, Oddany. Wizytówka: Szkic, Sprawdzamy, Na mapie, Do poprawy, Zawieszona, Ukryta. Oferta: Szkic, Zaplanowana, Działa, Wstrzymana, Rozeszła się, Zakończona. Reszta w `glossary.ts`: jeśli kontrakt dostanie nowy stan, TypeScript nie przepuści pliku bez słowa w trzech językach.

Brak godzin to „Godziny nieznane”, nigdy „Zamknięte”. Brak alergenów to „Zapytaj obsługę”, nigdy „Bez alergenów”.

## Wzory

**Przycisk:** jeden czasownik, który mówi, co się stanie. Bez „OK”, „Tak”, „Potwierdź”, „Anuluj”. W pytaniu przyciski powtarzają czyn: „Odwołaj” i „Zostaw”.

**Przytrzymanie:** „Przytrzymaj, żeby …”. Tylko tam, gdzie ruszają punkty, ludzie albo nie ma powrotu.

**Pusty ekran:** co tu będzie + jeden krok. „Brakuje tu ludzi. Wyślij link, znajomi dołączą jednym ruchem.” [Zaproś]. Gdy nie ma co zrobić, nie ma przycisku.

**Błąd:** co się stało + co zrobić. Nigdy sam kod, nigdy „Wystąpił błąd”, nigdy wina człowieka. Gotowe zdanie daje `errorWords(error, locale, when)`. Błąd pola stoi pod polem (`fields`).

**Potwierdzenie:** po fakcie, bez osoby: „Zapisane”, „Rezerwacja odwołana”. Prośba nie jest skutkiem: dopóki lokal nie odpowie, jest „Prośba wysłana”, a nie „Zarezerwowane”. Gdy widać zmianę na ekranie, dymek jest zbędny.

**Pytanie przed:** tylko gdy nie ma „Cofnij”. Tytuł pyta o czyn, treść mówi, co zniknie.

**Zgoda systemowa:** powód jednym zdaniem na ekranie, dopiero potem okno systemu. Na naszym ekranie jeden przycisk „Dalej”, nie „Zezwól” ani „Nie teraz” (tak chce Apple, bo wybór należy do okna systemu). Gdy telefon już nie zapyta, pokazujemy `off` i „Otwórz ustawienia”. Zawsze mówimy, co działa bez zgody.

**Powiadomienie:** tytuł do 40 znaków, treść do 110. Najpierw co się stało, potem gdzie. Nazwa lokalu może mieć 60 znaków, więc stoi w treści, nie w tytule. Bez zachęty „Sprawdź!”. Treści są w `NOTIFICATIONS` (`config/business.ts`), bo wysyła je baza; `glossary.notifications` tylko je czyta.

**Czekanie:** szkielet ekranu bez słów. „Jeszcze chwila, sieć ledwo dyszy” dopiero po 4 sekundach.

## Liczby, daty, pieniądze

Formatuje je `useFormat()` z `src/view/i18n/core.ts`, także „Otwarte do 22:00” i „Zamknięte do jutra, 08:00”. Nie składaj ich ręcznie.

| Co | pl | en | it |
|---|---|---|---|
| cena | 12,50 zł · 99 zł | 12.50 zł · 99 zł | 12,50 zł · 99 zł |
| zero | Za darmo · Wejście wolne · plan: 0 zł | Free · Free entry · 0 zł | Gratis · Ingresso libero · 0 zł |
| tysiące | 1200 · 12 000 | 1,200 · 12,000 | 1200 · 12.000 |
| godzina | 09:00 · 18:30 | 09:00 · 18:30 (telefon na 12 h: 6:30 pm) | 09:00 · 18:30 |
| dzień blisko | dziś · jutro · wczoraj | today · tomorrow · yesterday | oggi · domani · ieri |
| dzień dalej | 5 sty | 5 Jan | 5 gen |
| odległość | 350 m · 1,2 km w linii prostej | 350 m · 1.2 km in a straight line | 350 m · 1,2 km in linea d’aria |
| szacunek | ok. 60 zł | approx. 60 zł | circa 60 zł |

- Grosze tylko, gdy są. Między liczbą a słowem spacja nierozdzielająca. Waluta zawsze „zł”, nie „PLN”.
- Liczba z rzeczownikiem zawsze przez `counted(locale, n, 'point')`: 1 punkt, 2 punkty, 5 punktów, 12 punktów, 22 punkty.
- Chwila w zdaniu stoi po dwukropku („Następne punkty: jutro, 09:00”). Wtedy pasuje każda forma i nie trzeba „o”, „od”, „we”.
- Odległości nie znamy? Nie ma jej wcale. Czas pieszo tylko z „ok.”.
- Cudzysłów: „pl”, “en”, «it».

## Ile się zmieści

Telefon 360 px. Zmierzone w Chromium krojem Inter 600: przycisk 17 px, pasek 11 px. Po wyborze kroju trzeba zmierzyć jeszcze raz.

| Miejsce | Najwięcej znaków | Uwaga |
|---|---|---|
| dolny pasek | 12 | najdłuższe „Prenotazioni”: 67 z 68 px |
| dwa przyciski obok siebie | 14 | dłuższy? Jeden pod drugim |
| przycisk na całą szerokość | 28 | najdłuższy „Tieni premuto per prenderlo”: 227 z 288 px |
| stan na karcie | 24 | |
| tytuł, dymek, tytuł powiadomienia | 40 | |
| treść błędu, pustego ekranu, powiadomienia | 110 | |

Włoski bywa o jedną trzecią dłuższy niż angielski. Układ sprawdzaj po włosku i z nazwą lokalu na 60 znaków.

## Czego pilnuje prawo

Zdania są w `glossary[locale].legal`. To rozsądne minimum z analizy rynku, nie porada prawna: przed startem ma je przeczytać prawnik.

| Temat | Co piszemy | Czego nie wolno |
|---|---|---|
| Alkohol | „Alkohol nie może być nagrodą, kuponem ani treścią promocji.” Rabat od rachunku: zawsze z „Rabat nie obejmuje alkoholu.” | Kieliszek gratis, happy hour, „na wino”, piwo 0%. Dotyczy też relacji, wydarzeń i powiadomień. Własne przykłady: kawa, deser, przystawka, lemoniada. |
| Zgoda na oferty | Osobne pole, puste na starcie: „Chcę dostawać od TAPI oferty i wydarzenia lokali: w aplikacji i jako powiadomienia na telefon.” Pod nim: że dobrowolnie, jak często, na jakiej podstawie dobieramy i gdzie wyłączyć. | Łączyć z regulaminem, zaznaczać z góry, nagradzać punktami, pytać drugi raz po odmowie. |
| Opinie | `reviewCheck` nad listą opinii: kto może pisać, że sprawdzamy to stuknięciem, że pokazujemy wszystkie. Przy opinii „Wizyta: 12 gru”. | Słowo „zweryfikowana”. Punkty, kupon albo prośba „daj 5 gwiazdek”. |
| Opinie w Google | Link „Oceń w Google” osobno, bez punktów i nie na ekranie nagrody. | „Oceń i odbierz”. |
| Płatne wyróżnienie | „Reklama” na karcie, na pinezce i w wynikach, czytelnie, nie szarym drukiem. `order` tłumaczy kolejność. | „Polecane”, „Partner”, sama gwiazdka. |
| Obniżka ceny produktu | Cena teraz, cena zwykła i „Najniższa cena z 30 dni przed obniżką: …”. | Samo „−20%”. |
| Decyzje o treści | Powód z listy, jedno zdanie od nas i „Nie zgadzasz się z decyzją? Napisz do nas, sprawdzimy jeszcze raz.” | „Naruszono regulamin” bez powodu. |
| Położenie | „Nie zapisujemy, którędy chodzisz.” | „Śledzimy”, „zawsze wiemy, co obok”. |
| Płatności | „Płatności kartą jeszcze nie ma. Wyślij prośbę, odezwiemy się z fakturą.” | „Kup”, „Zapłać”, ikona karty. |

## Dwadzieścia zmian na przykładach

Teksty ze starej aplikacji (`logic.js`, `template.html`, `discover/copy.ts`) i te, które je zastępują.

| | Było | Jest | Dlaczego |
|---|---|---|---|
| 1 | Zapisane. Przypomnimy dzień wcześniej. | Zapisane | nikt nie przypominał |
| 2 | Błąd GPS: *(tekst z systemu)* | Lokalizacja jest wyłączona. Pokazujemy całe miasto, bez odległości. | co się stało i co działa dalej |
| 3 | Odkryłeś nowy kwartał | Mgła zeszła: Zabłocie | bez rodzaju, z nazwą |
| 4 | Odwiedzaj lokale, rób check-in QR i zdobywaj darmowe drinki. | Stuknij w lokalu, zbieraj punkty, weź za nie kawę albo deser. | alkohol, żargon |
| 5 | Kupon aktywny. Pokaż kod przy barze. | Pokaż to obsłudze | widać, że jest ważny; nie każdy lokal ma bar |
| 6 | Zamówiliśmy stojak. Wysyłka w 48 h. | Zamówienie wysłane do TAPI | nic nie było zamówione, terminu nie znamy |
| 7 | Opinia dodana — dzięki! | Opinia już widoczna | skutek zamiast grzeczności |
| 8 | Konto usunięte. Przykro nam, że odchodzisz. | Konto usunięte | bez wzbudzania winy; i dopiero, gdy naprawdę usunięte |
| 9 | Zgłoszenie wysłane. Odezwiemy się mailem. | Mamy zgłoszenie. Sprawdzimy | odpowiedź przychodzi do skrzynki, nie mailem |
| 10 | Link gotowy do wysłania. | *(otwiera się okno wysyłania)* | dymek mówił o czymś, co się nie stało |
| 11 | Dzwonię: *(numer)* | *(otwiera się telefon)* | jak wyżej |
| 12 | Przeglądasz jako gość. Zaloguj się, gdy zechcesz zbierać kupony. | *(nic; o konto pytamy przy pierwszym stuknięciu)* | nie przerywamy oglądania |
| 13 | Odpowiedz na 3 pytania, a AI ułoży dla Ciebie idealną trasę po mieście. | Wybierz klimat i porę, trasę ułożymy z otwartych miejsc. | bez „AI” i „idealnie”; konkret |
| 14 | Twój profil otrzyma status PENDING do czasu weryfikacji NIP. | Sprawdzamy. Odpowiemy do 2 dni. | słowa z bazy danych |
| 15 | Wizytówka gotowa. Pakiet PRO — tydzień próbny aktywny. | PRO działa do 29 sty | próba trwa 30 dni; data jest pewniejsza niż przymiotnik |
| 16 | Zbyt ciasne filtry albo literówka w wyszukiwaniu. Zacznij od czystej listy — miasto ma więcej do pokazania. | Sprawdź literówkę albo zdejmij któryś filtr. | jedno zdanie, jeden krok |
| 17 | Twój kupon wygasa za 5 minut · Nokturn · NKT·4192 | *(zegar na kuponie)* | kupon żyje 10 minut, powiadomienie nie zdąży pomóc |
| 18 | Zapisz pojawia się tylko wtedy, gdy naprawdę coś zmieniłeś. | *(przycisk „Zapisz zmiany” po prostu się pojawia)* | interfejs, który trzeba tłumaczyć, trzeba poprawić |
| 19 | Zaproś ekipę do lokalu (Zniżka -15%) | Zaproś znajomych | zniżki nikt lokalowi nie obiecał |
| 20 | Kod działa 24/7 — także gdy lokal jest zamknięty. | Stukaj, gdy lokal jest otwarty. | punkty są za wizytę; poza godzinami stuknięcie nie działa |

## Zanim oddasz ekran

- Przeczytaj teksty na głos. Zgrzyta? Skróć.
- Czy to samo słowo stoi w `glossary.ts`? Weź je stamtąd.
- Czy każde „gotowe” czeka na odpowiedź serwera?
- Czy ekran działa po włosku, z najdłuższą nazwą i z zerem?
- Czy Janek i Ola przeczytają to tak samo?
