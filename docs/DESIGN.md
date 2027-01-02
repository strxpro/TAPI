# Wygląd TAPI: Okno

**Pinezka z logo to okno na miasto.** Jeden kształt w każdej wielkości: kropka nad „i”, znak na mapie, awatar, pole w siatce, zdjęcie na cały ekran. W oknie jest zdjęcie, a rzecz z tego zdjęcia (burger, tort, płyta) lekko wychodzi przed ramę. Obok zawsze stoją nazwa i logo lokalu. Dotknięte okno rośnie w cały ekran i wraca tą samą drogą; palec może je złapać w połowie.

Po drugie: **wycinanka**. Każdy rodzaj miejsca ma swój mocny kolor i swoją rzecz wyciętą ze zdjęcia. Biała krawędź naklejki znaczy „to twoje”.

Części zestawu i przykłady kodu: `docs/ZESTAW.md`. Podgląd: `node tools/build-view.mjs --entry=src/view/kit/showcase.tsx --out=/tmp/kit.html`, potem `kit.html#s=okno`, `#s=kafle`, `#s=siatka`, `#s=znak` (dalej `&theme=dark&zoom=130`).

## Siedem zasad

1. **Jedna główna rzecz na ekranie.** W trzy sekundy wiadomo, co nacisnąć. Puste pole jest częścią kompozycji.
2. **Litery zawsze na czystym tle.** Nigdy na zdjęciu bez tabliczki albo zasłony, nigdy w połowie pod rzeczą. Nazwa stoi cała nad oknem albo cała przed nim.
3. **Jeden mocny kolor naraz.** Listy, formularze i ustawienia leżą na jasnym tonie (`--mist`) i białych kartach (`--surf`). Wyjątkiem jest siatka miejsc: tam kolory są treścią.
4. **Wszystko jest elastyczne.** Rzecz ugina się, rozciąga za palcem i wraca. Ruch zawsze da się przerwać i zawrócić.
5. **Nic nie udajemy.** Żadnych zmyślonych liczb ani „wysłane”, gdy nic nie poszło. Brak zdjęcia to rysunek rodzaju miejsca, nigdy szary prostokąt.
6. **Nic nie pulsuje bez powodu.** Nie ma mrugających zielonych kropek. „Otwarte teraz” mówi światło w oknie, słowo i godzina.
7. **Lekko.** Zanim dodasz obraz, cień albo pętlę, sprawdź, czy ekran jest gorszy bez nich.

Nie wracają: beż i „papier”, płaskie prostokąty zlepione bez zdjęć, krzywo ścięte rogi, emoji, nadpis nad każdym tytułem, trzy paski jeden na drugim.

## Kolor

Z **jednego odcienia** (0–360) wychodzi cały zestaw, osobno na dzień i na noc. Liczy go `theme/colour.ts`, a test sprawdza czytelność każdej litery na każdym polu. W komponentach nie ma kolorów wpisanych ręcznie.

| Zmienna | Do czego |
|---|---|
| `--mist` | tło ekranu (też jako `--ground`) |
| `--pale` | ciche pole: dymek, drugi przycisk, miejsce na dane |
| `--glow` | światło wokół okna, spokojny kafel |
| `--full` + `--onfull` | mocna farba i litery na niej |
| `--deep` | litery i kreski w kolorze |
| `--surf`, `--ink`, `--sub`, `--hair` | karta, tekst, tekst cichszy, cienka linia |
| `--night`, `--shade`, `--sheen` | takie same w dzień i w nocy: zasłona na ciemnym zdjęciu, ciemna i jasna strona rysunku |

- `{...barwa(lokal)}` na dowolnym elemencie ubiera wszystko w środku w kolor lokalu: odcień z jego zdjęcia, a gdy go nie ma, z rodzaju. `barwa('cafe')`, `barwa('biz')`, `barwa(210)` działają tak samo.
- **Barwy są jasne i wesołe, nigdy ciemnozielone ani miętowe.** Czego nie ma: pól między limonką (125) a laguną (203). `hueFor` sam odsyła taki odcień do bliższego z nich, także gdy przyszedł ze zdjęcia lokalu. Osoby, rozmowy i otoczki relacji nie dostają nawet limonki.
- **Tusz to śliwka tak głęboka, że czyta się jak czerń** (`#1C1626`): litery i główny guzik. Ten sam odcień mają cienie, linie i cichsze litery.
- Rodzaje: jedzenie 37, kawa 91, słodkie 355, sklepy 232, bar 293, klub 303, kultura 125, uroda 325, nocleg 262, inne 203.
- Światy: gość to malina (5), firma słońce (92), panel TAPI kobalt (266, jedyne pole z białymi literami). Kolor zmienia się tylko razem z miejscem.
- Zakładki gościa: W pobliżu niebo (232), Skanuj słońce (90), Znajomi fiolet (293), Profil malina (5). Odkrywaj ma barwę lokalu, który jest w oknie.
- Tekst co najmniej 4,5 : 1, duże napisy 3 : 1. **Ciemny wygląd to śliwka, w którą świeci barwa ekranu**, nie czerń, brąz ani oliwka. Pilnuje tego test.
- Cały ekran w pełnej barwie (`Screen ground="full"`) bywa tylko w dzień albo na chwilę. Ekran, na którym się siedzi, dostaje `ground="dusk"`: w dzień pełna barwa, nocą jej ciemna odmiana (`--glow`). Jaskrawy kolor zostaje nocą na guzikach, kartach i zdjęciach.

## Pismo

Jeden krój, **TAPI Sans** (Mona Sans, OFL), cztery stałe pliki: 560, 700, 800, 900. **Wszystkie litery mają jedną szerokość**; `font-stretch` nie istnieje w kodzie. Długa nazwa jest mniejsza albo bierze drugi wiersz, a wiersze jednej nazwy mają zawsze tę samą wielkość. Robi to `<Nazwa>`.

- Osiem wielkości w `rem`, od `--t-hero` (44 px) do `--t-note` (12,5 px). Mniejszych nie ma. Tekst 15–17 px.
- Tytuł w kaflu 20–30 px, zależnie od pola; liczba, która jest treścią kafla, 42–100 px.
- Cyfry obok siebie nie mogą się sklejać: `.t-num`.
- „w”, „u”, „do” nie zostają na końcu wiersza, a jednostka trzyma się liczby: „0 zł”, „6 min” (`tie()`).
- Słowo dłuższe niż jego miejsce łamie się (`overflow-wrap`), nigdy nie jest ucięte ani ściśnięte.

## Miary

| Rzecz | Miara |
|---|---|
| margines ekranu | 20 px (16 px poniżej 360 px szerokości) |
| odstęp kart / pól w siatce | 10 / 8 px |
| róg: arkusz, karta i kafel, przycisk, małe | 32, 26, 20, 14 px |
| róg w środku | róg zewnętrzny minus odstęp |
| cel dotyku | co najmniej 44 px |
| miejsce pod treścią na pasek | `--nav-room` |

**Prawy górny róg ma dwa stałe miejsca** (`shell/Corner.tsx`): twarz przy krawędzi, lupa obok niej. Od lewej jest więc miejscowość, lupa, awatar, tak samo na każdej zakładce. Tam, gdzie twarzy nie ma (ekran otwarty z boku, otwarty Profil), lupa zjeżdża do krawędzi. Nad arkuszem zostaje, przy przewijaniu się nie rusza, a szukanie wyrasta z niej i do niej wraca. Dotknięty awatar od razu rozwija cały Profil.

- Nagłówek ekranu zostawia jej miejsce: `padding-right: var(--avatar-room, 0px)`. Rama sama liczy, ile to jest. Guziki ekranu stoją przed lupą.
- Arkusz kończy się pod jej linią. U dołu wchodzi dolnymi rogami pod menu, więc między nimi nie widać paska strony.
- Ustępuje tylko wtedy, gdy zasłaniałaby coś ważniejszego: aparat (`useFullScreen`), relację na cały ekran (`useNoAvatar`), powitanie i logowanie, własne szukanie, arkusz z klawiaturą.
- W Firmie i w Panelu obok „Na miasto” stoi ta sama lupa, ale szuka rzeczy tamtego świata (`guest/szukaj/Here.tsx`): działów, rezerwacji, dań, ofert, wydarzeń i zespołu, a w Panelu lokali i osób. Pusta pokazuje spis wszystkich działów.
- Nowy dział aplikacji dopisuje się do lupy: wiersz w `DOORS` i słowa `door_…`, `say_…` w trzech językach. Pilnuje tego `szukaj/doors.test.ts`.

## Menu

Jasna półka od brzegu do brzegu ekranu (w dzień biała, w nocy śliwka w barwie ekranu), a treść przewija się nad nią (`shell/Nav.tsx`, ruch w `shell/menu.ts`, krawędź w `shell/gumEdge.ts`). To samo menu ma miasto, Firma i Panel. **Nigdy nie znika**, ustępuje tylko klawiaturze i skanerowi.

- Wysokość `--nav` (58 px) i `--nav-low` na pasek telefonu. Pięć zakładek, każda z ikoną i podpisem. Podpisy maleją razem, najmniej do 11 px, i nigdy nie dotykają sąsiada.
- Wybrana zakładka to **drzwi**: łuk w pełnej barwie ekranu (`Light`), wychodzi 12 px nad krawędź, a ta podnosi się pod nim jak guma.
- Między zakładkami toczy się **kulka z logo**, ta sama co w powitaniu: ugina krawędź i zapada się tam, gdzie wyrastają drzwi. Palec może ją wziąć i prowadzić; pod palcem jest pinezką, a zakładka otwiera się tam, gdzie ją puści.
- Licznik (pomarańczowy, na drzwiach w kolorze liter) mówi, ile spraw czeka: Znajomi, Profil, Rezerwacje w Firmie, Kolejka w Panelu. Zero nie rysuje nic.
- Przy ograniczonym ruchu drzwi po prostu zmieniają miejsce.

## Powitanie

Najpierw stoi samo „t” i podskakuje w miejscu, gdy aplikacja się wczytuje. Potem kulka spada, zjeżdża po „t”, w locie staje się pinezką nad „i”, zbiera litery i otwiera falami prawdziwy pierwszy ekran (`shell/Intro.tsx`, `shell/intro/`). Gra zawsze od początku: za pierwszym razem na telefonie całe (ok. 3 s), potem to samo półtora raza szybciej. Dotknięcie je pogania. Nie czeka na sieć, a przy ograniczonym ruchu znak tylko stoi i ustępuje ekranowi.

Żeby nie zacinało się na telefonie:

- Wszystko jest malowane na jednym płótnie (`canvas`). Warstwy SVG rozciągane skryptem silnik iPhone'a maluje od nowa w każdej klatce.
- Najpierw wczytanie, potem animacja. „t” podskakuje samym CSS-em, więc zajęty skrypt go nie zatrzyma.
- Wolny telefon pomija klatki, nie zwalnia. Zegar kończy powitanie nawet wtedy, gdy klatek nie ma wcale.
- Co nie jest potrzebne na pierwszym ekranie (silnik mapy, kod następnych ekranów, dalsze piętra), czeka na `whenCalm()` albo `afterCalm()` z `shell/calm.ts`.
- iPhone zacina się od pamięci i od rysowania, nie od skryptu. Budżet pilnuje `tests/e2e/plynnosc.spec.mjs` (każda zakładka, wizytówka, rozmowa): w bezruchu zero klatek i najwyżej jedna mała animacja bez końca, zero płócien poza mapą, gęstość najwyżej 2, zdjęcia ekranu razem do 8 Mpx, schowana zakładka nic nie trzyma.
- Miejsce w ruchu pisze `move(el, 'translate(…)')` z `motion`: własna warstwa (`will-change`) istnieje tylko w czasie ruchu. W CSS nie ma stałego `will-change`.
- Bez `filter`, `backdrop-filter`, `mix-blend-mode`, `mask` i rozmytego cienia na tym, co się rusza albo przewija. Zamiast `drop-shadow`: ten sam kształt pod spodem (`PinShape rim`), cień wpieczony w obrazek (`Wycinek edge`), płaska szyba z kolorem i przezroczystością.
- Zdjęcie bierze tyle punktów, ile widać: `Photo`, `Okno` i `Wycinek` robią to same (`kit/kopia.ts`). Zwykłe `<img>` z dużym plikiem w małym polu to błąd; własny obrazek bierze adres z `useCopy(url, { w, h })`.
- `lighter()` / `[data-lzej]`: telefon nie nadąża przy pierwszym przewijaniu albo ktoś włączył „Mniej ruchu”. Wtedy ozdoby w ruchu stoją; kolory, zdjęcia, arkusze i przejścia zostają.
- Gdy aplikacja nie wczyta się w 12 s, zamiast powitania stoi „Spróbuj ponownie”; gdy nie ruszy sam widok, otwiera się raz od nowa (`native/Shell.tsx`).

## Konto

- Z powitania konto powstaje krok po kroku, jedna rzecz na ekranie (`guest/wejscie/start/Account.tsx`): e-mail i kod albo Google, imię (nazwisko obok, można pominąć), rok urodzenia na kole pod palcem (`guest/rejestracja/Kolo.tsx`), zgody. Google podaje imię, więc o nie już nie pytamy. Rok mówi sam, czy ktoś ma 16 lat; haczyk jest tylko wtedy, gdy rok tego nie rozstrzyga. Pasek u góry pokazuje, ile zostało, palec w prawo cofa i oddaje to, co było wpisane.
- W arkuszu, w środku czegoś innego, to samo jest jedną stroną (`guest/wejscie/Consents.tsx`): imię, wiek, regulamin, przełącznik ofert, „Wchodzę”. Guzik nigdy nie jest szary: naciśnięty za wcześnie mówi, czego brakuje, i potrząsa tym miejscem.
- Zaraz po założeniu konta są pytania i „Siemka, Claudio! Miło, że jesteś” (`guest/rejestracja/Poznaj.tsx`): „Co lubisz?” z kulą, „Skąd o nas wiesz?”, „Z kim najczęściej wychodzisz?”, „Gdzie mieszkasz?”, a po koncie z arkusza jeszcze rok urodzenia. Jedno dotknięcie odpowiada i idzie dalej, pod pytaniem stoi jednym zdaniem, po co pytamy, każde da się pominąć i pytamy tylko o to, czego nie wiemy. To zdanie musi być prawdą: „z kim wychodzisz” ustawia liczbę osób w planie dnia (`guest/plan/money.ts`), „co lubisz” kolejność miejsc.
- Kto zakłada konto w środku czegoś („Zapisz”, „Weź kupon”, „Dodaj lokal”), wraca prosto do tego i nie dostaje żadnych pytań.
- Pominięte pytania i awatar czekają w Profilu na karcie „O Tobie” (`ja/Teraz.tsx`). Arkusz `heard` pyta po kolei o wszystko, na co wystarcza jedno dotknięcie.
- Kula zainteresowań (`guest/rejestracja/Kule.tsx`) nie ma końca: dziewiętnaście kulek w plastrze miodu wypełnia płaszczyznę bez dziur, więc ta, która schowa się za krawędzią, wychodzi po drugiej stronie, a każda jest dokładnie raz. Stuknięcie wybiera i niczego nie przesuwa. Przy ograniczonym ruchu jest zwykłą siatką.

## Przewodnik

- Cztery kroki, każdy to jedno zwykłe zdanie i kawałek prawdziwej aplikacji, którego się dotyka (`guest/wejscie/start/Fragments.tsx`): przesuń to, co dziś w mieście (prawdziwe wydarzenia i lokale tej miejscowości), dotknij stojaka i zobacz +100, zdrap nagrodę, stuknij „Idę tam”. Dłoń pokazuje ruch i znika, gdy ktoś go zrobi; dopiero wtedy „Dalej” robi się ciemne, ale przejść można zawsze. Żadnych przenośni i abstrakcyjnych scen.
- Ekrany jadą z prawej na lewą, palec w prawo cofa o jeden aż do „Siemka!” (`start/Pages.tsx`). Rusza się tylko `transform`, a w bezruchu tylko dłoń.
- Resztę (mapa, kapsuła, plan, nagrody, grupy, kartka, relacja) każdy ekran mówi sam, jednym zdaniem, gdy nowa osoba wejdzie tam pierwszy raz (`guest/wejscie/first.ts`).
- Przykłady są podpisane „przykład”, a liczby pochodzą z `config/business.ts`.
- Ostatni krok daje „Załóż konto” i „Do miasta”. Po wejściu do miasta dolne menu przez pół sekundy nie słucha: palec, który stukał „Dalej”, nie otwiera aparatu.

## Liczniki użycia

- „Pomagaj ulepszać TAPI”: dzień, miejscowość, ekran, czynność, ile razy, bez osoby i bez telefonu (`api/usage.ts`, tabela w 0080). Liczby zbierają się w telefonie i idą paczką, gdy aplikacja schodzi w tło albo stoi bez ruchu, najwyżej co pięć minut. Wyłącznik (`guest/rejestracja/Pomagaj.tsx`) stoi w Ustawieniach → „Kto Cię widzi”. Nowy ekran dopisuje się do `SCREENS` w `api/usage.ts` i do `USAGE.screens` w `config/business.ts`.
- Panel „Kto i co” (`admin/ludzie/Crowd.tsx`) pokazuje je obok odpowiedzi gości. Grupa mniejsza niż 5 osób ma zamiast liczby „za mało osób”, a każde zdanie wniosku jest liczone z danych (`admin/ludzie/says.ts`).

## Profil

- U góry, obok lupy i zawsze na miejscu: twarz z ołówkiem i imię, razem jeden guzik do „Twój profil”. Pod nimi duża liczba do wydania, pasek i „Poziom Bywalec. Zebrane razem 990 z 1000”; dotknięcie otwiera pokój „Punkty”: poziom i po co on jest, sposoby, cała historia (jedna wizyta = jeden wiersz, `ja/ledger.ts`). Nagrody to osobny pokój. Pod nimi jedna karta „teraz” (`ja/Teraz.tsx`): najbliższa rzecz pierwsza, do następnej prowadzi palec albo kropki. Nie ma o czym mówić, nie ma karty. Miejscowość bez lokali w TAPI nie obiecuje punktów: karta prowadzi do listy, na którą się czeka.
- „Twój profil” (`guest/awatar/Profil.tsx`) to jedyne miejsce, gdzie zmienia się to, co mówisz o sobie. U góry na Twoim kolorze twarz i trzy równe drogi: „Zrób zdjęcie”, „Wybierz zdjęcie”, „Stwórz awatar”. Niżej na papierze „Widzą inni” (imię, nick, o mnie i podgląd z tej samej odpowiedzi serwera, którą dostają znajomi), „Widzisz tylko Ty” i reszta. Pole zapisuje się samo, gdy palce staną, a „Zapisane” staje przy nim dopiero po odpowiedzi serwera (`awatar/kept.ts`). Własny guzik ma tylko nick, bo zmienia się go rzadko.
- Awatar to krótki przepis (`config/face.ts`, `awatar/recipe.ts`), a nie obrazek z sieci. Mały jest jednym obrazem i rysuje go `useMedia`, więc `Person` pokazuje go wszędzie tam, gdzie zdjęcie. Duży (`awatar/Postac.tsx`) składa się z warstw: zmieniona część kładzie się sprężyną, oczy mrugają co kilka sekund. Nowy wariant części dochodzi zawsze na końcu listy, bo przepis zapamiętuje jego numer. W kreatorze nie pytamy o płeć i niczego nie dzielimy na damskie i męskie.
- Miejsce pokazujemy jego zdjęciem w pinezce z jego znakiem (`Miejsce` w `ja/parts.tsx`), rzeczy i ręce stoją tylko przy nagrodach.
- Na jasnej kartce cztery równe pola (`Tile` w `ja/Plansza.tsx`): nazwa, liczba ze słowem i jedna prawdziwa rzecz ze środka, inna niż na karcie wyżej. Pod nimi spokojne wiersze. Nowa rzecz dostaje wiersz albo miejsce w pokoju, nigdy nowy kształt.
- Pole, wiersz i pasek rosną w pokój w swoim kolorze (`ja/Pokoj.tsx`) i wracają na swoje miejsce: guzikiem, gestem w dół albo „wstecz” telefonu. Nocą górny pas pokoju jest przygaszony, tak jak w Znajomych.
- Droga wstecz to strzałka po lewej; × mają tylko arkusze. Na ekranach otwartych z Profilu dolne menu stoi na „Profil”.
- Pusta rzecz nie dostaje zakładki ani wiersza. To, czego używa się rzadko (kolekcje, obserwowane, sprawy firmy w Nowościach), rozkłada się w miejscu (`Fold`).

## Karta lokalu

- Nad dolnym menu, od pierwszej chwili do końca strony, stoi jeden szeroki guzik (`lokal/Cta.tsx`). Lokal przyjmuje rezerwacje: bilet w jego kolorze z najbliższą wolną godziną na odcinku („dziś 19:00”). Mam tu stolik: ta sama rzecz mówi, kiedy. Nie przyjmuje: „Pokaż na mapie”, a pod tym adres albo, gdy zamknięte, kiedy otwierają. Strona zostawia mu miejsce (`--cta`), więc niczego nie zasłania.
- Dotknięty bilet rośnie w arkusz i jest już wypełniony: dwie osoby, najbliższa godzina. Wystarczy jeden guzik; osoby, dzień i godzina to po jednym dotknięciu, a bilet (`rezerwacja/Bilet.tsx`) pokazuje każdą zmianę od razu. Po innym dniu zostaje ta sama godzina albo najbliższa jej wolna. Gdy lokal przyjmie prośbę, odcinek się odrywa, a bilet mówi prawdę: „Czeka na lokal” albo „Stolik jest Twój”.
- Pod nazwą i zdjęciem jeden rząd pięciu pinezek: Trasa, Menu (w muzeum „Bilety”, w sklepie „W sklepie”), Zadzwoń, Zapisz, Więcej. Nowa rzecz idzie do „Więcej” albo do swojej sekcji, nigdy do rzędu.
- Galeria to ramki różnej wielkości na ścianie (`lokal/Frames.tsx`): jadą za palcem, zdjęcie w środku zostaje odrobinę w tyle, cały rząd kołysze się po szybkim ruchu. Zdekodowane są najwyżej cztery zdjęcia, reszta ramek trzyma kolor swojego zdjęcia. Na całym ekranie w pamięci jest jedno zdjęcie i jego sąsiedzi.

## Okno

- **Rzecz siedzi w oknie.** Wystaje najwyżej 6 % szerokości okna (`OUT` w `okno/place.ts`), po bokach i u góry; dołem wchodzi za ramę. Nie dotyka krawędzi ekranu, nazwy ani guzika. Pilnuje tego test na zrzucie (`tests/e2e/siatka.spec.mjs`).
- Rzecz wycięta z innego zdjęcia (`Cut.pose`) sama zmniejsza się i przesuwa, aż zmieści się w ramie. Rysunek stoi cały w środku.
- Okno lokalu na ekranie głównym zajmuje najwyżej 45 % wysokości ekranu, a przy nim stoją logo i nazwa.
- Najniższa pinezka ma proporcje logo (`PIN`, 23 : 22), wyższa do 1,9 szerokości. Szpic zawsze taki sam.
- Okno zatrzymane w połowie (`open={0.93}`, stała liczba) to **ramka na stronie**: rzecz z innego zdjęcia maleje i przesuwa się, aż w niej stanie, a za wysoka rzecz z własnego zdjęcia zostaje w zdjęciu. Nic nie wchodzi na nazwę ani na krawędź ekranu. Tak stoi zdjęcie na karcie lokalu.
- `open` 0 to pinezka, 1 cały element. Rzecz jedzie razem ze zdjęciem, dokładnie na swoim miejscu.
- Rzecz ucięta przez krawędź zdjęcia (rękaw, stół) kończy się na ramie, więc nigdzie nie widać prostego cięcia w powietrzu.
- Zdjęcie bez wycinka oddycha powoli w ramie (`alive`, tylko na widoku). Ciemne zdjęcie dostaje nocną zasłonę i białe litery, jasne jasną i atrament.
- `Photo.zoom` i `Photo.focal` (wybór właściciela) działają w małym oknie i w polu ze zdjęciem; otwarte okno pokazuje całe zdjęcie.
- Element, na który okno się otwiera, ma `overflow: hidden`, a zasłona leży pod literami także na wyciętej rzeczy.
- Światło (`glow`) wychodzi poza pole okna i pada na sąsiadów. Co ma zostać czyste, dostaje `position: relative` i stoi wyżej.
- Sprawdzaj zawsze trzy lokale: z wycinkiem, z samym zdjęciem, bez niczego.

## Odkrywaj
Kolejność od góry: karuzela, relacje, „Odbierz swoje nagrody”, „Mam ochotę na…”, „Dziś dla Ciebie”, „Plan na dziś”, „Co jest otwarte o…”. Jedno piętro to jedna rzecz i jeden główny guzik. Całość mieści się w mniej niż czterech ekranach telefonu i nie ma na niej żadnego płótna mapy.

- **Karuzela** (`Top.tsx`, kolejność w `slides.ts`): najpierw najwyżej pięć dzisiejszych wydarzeń (gdy dziś nic nie ma, najbliższe), potem lokale, otwarte i z własnym zdjęciem przed innymi. Wydarzenie ma „Idę”, „Zapisz” i „Kalendarz”, lokal ma „Mapa”. Lokal żyjący z alkoholu nie jest zachętą, więc go tu nie ma.
- **„Idę”** (`going.tsx`): zapisuje wydarzenie i pokazuje znajomym, że idziesz. Twarze i liczby są tylko prawdziwe; gdy nikt nie idzie, nie ma o tym ani słowa.
- **Bęben** („Mam ochotę na…”, `Drum.tsx`): środkowe słowo jest wielkie, sąsiednie blade. Obraca go palec postawiony na środkowym słowie, wszędzie obok strona przewija się zwyczajnie. „Wylosuj” zatrzymuje się na otwartym lokalu. Słowo stoi na bębnie tylko wtedy, gdy w tej miejscowości jest dla niego lokal.
- **„Dziś dla Ciebie”** (`Today.tsx`): najwyżej pięć kart, każda z jednym powodem i jednym guzikiem, potem „To wszystko na dziś”. Karty układa `today.cards`, ta sama reguła w pokazie i w bazie, codziennie od nowa. Gdy czegoś nie ma, kart jest mniej i licznik mówi prawdę.
- **„Plan na dziś”** (`PlanDoor.tsx` → `plan/Today.tsx`): jeden guzik z jednym zdaniem, który rośnie w cały ekran.
- **Koło doby** (`Dial.tsx`, ekran `guest.hours`): widać tylko tyle godzin naprzód, ile o lokalach wiemy (12). Lokal trzyma swoje miejsce na wzgórzu, dopóki jest otwarty (`crowd.ts`).
- Piętro ma od początku swój kolor i wysokość, a środek buduje się dopiero, gdy ktoś się zbliża (`When` w `Floors.tsx`). Warstwy (`will-change`) są tylko pod `[data-moving]`, na czas ruchu.
- Zabawka, nie pudełko: rzeczy stoją na kolorze piętra, bez ramek. Palec prowadzi 1:1, ruch da się złapać w połowie, to samo działa jednym stuknięciem i z klawiatury.
- **Lista**: pas w kolorze lokalu, trzy wielkości na zmianę (`BEAT` w `Band.tsx`). Pociągnięcie w lewo zapisuje, w prawo zostaje „wstecz” ekranu. „Karty” (`Deck.tsx`) pokazują po jednym, a kolor następnego wypływa z jego okna. U góry stoją dwa słowa: „Otwarte teraz” i „Wszystkie”; odległość jest w minutach i metrach, a cena słowem.
- **Krawędź piętra**: `edge` w `Pietro`. Dwa sąsiednie piętra nigdy nie są cięte tak samo.

## Mapa i prowadzenie

- „W pobliżu” na starcie pokazuje same pinezki i jedną kartę: najbliższy **otwarty** lokal. Ludzie i Odkryte to dwie ostatnie kategorie w tym samym rzędzie. Jedyna liczba stoi na guziku „Lista”: „3 otwarte do 15 min”. Krąg z minutami otwiera się dopiero pod słowem „Zasięg”.
- Ja to większa kulka z literą albo zdjęciem, zawsze na wierzchu; podpis pinezki ustępuje jej na drugą stronę. Brak sieci mówi o sobie chwilę i zwija się do znaczka.
- Lód jest obrazkiem, słowa mówią wprost: „Odwiedź lokal i zbliż telefon, a jego kawałek mapy się odsłoni”.
- Prowadzenie (`guest/dojazd`) zapowiada każdy zakręt drogi, także gdy ulica skręca razem z nią. Bez położenia jest tylko podgląd od środka miasta: bez godziny, bez strzałek, z jednym guzikiem „Licz ode mnie”.

## Plan

- Planer pyta o jedno naraz: pytanie i pięć słów, a pokrętło po dotknięciu. Na niskim telefonie (poniżej 700 px) zaczyna się od samego pytania.
- Większa kwota nigdy nie daje tańszego planu na dzień, a gdy coś z jedzeniem jest otwarte, plan tam zagląda. Tak samo liczy baza.
- Cały plan, od guzika w Odkrywaj po drogę w trakcie, ma nocą ten sam granat (`Screen ground="dusk"`).
- Co potrafią palce, mówi zdanie nad przystankami i pokazuje pierwszy z nich; znika, gdy ręka raz to zrobi.

## Firma i miasto

- W rogu panelu firmy i administracji stoi „Na miasto” (`shell/Corner.tsx`), to samo słowo i to samo miejsce wszędzie. Mojej twarzy tam nie ma: gościnny Profil należy do miasta, a dolne menu zawsze do świata, w którym jestem.
- Pulpit zaczyna od tego, co czeka na decyzję; wykres godzin otwiera się z liczby.
- „Mam lokal” na powitaniu i w Profilu to ta sama droga (`biz/start`): najpierw co daje TAPI i ile kosztuje po próbie, potem nazwa lokalu, a o konto pytamy dopiero, gdy nazwa jest wpisana. Kto zajrzał tam z powitania i zawrócił, znowu stoi na powitaniu.
- Przy kasie jest jedno zdanie, zależne od telefonu: „Zbliż telefon do znaczka TAPI przy kasie” albo „Zeskanuj kod przy kasie”.

## Logo lokalu

- Jeden kształt w każdej wielkości: kwadrat z rogiem 28 % boku, od 24 do 96 px. `<ZnakLokalu>` rysuje go wszędzie: na oknie, kaflu, karcie lokalu, wizytówce, pinezce mapy, rezerwacji, w czacie.
- Bez logo: pierwsza litera nazwy w jasnej pinezce, w kolorze lokalu. Ten sam kształt i rozmiar, więc nikt nie wygląda na pominiętego.
- Logo wgrane bez tła leży na bieli, a bardzo jasne na ciemnym, więc nigdy nie zlewa się z tabliczką (`plateFor`).
- Na zdjęciu i na krawędzi okna logo dostaje białą obwódkę (`rim`). Cienka linia wewnątrz trzyma białe logo na białym tle.
- Nazwa stoi obok logo (`<PodpisLokalu>`); litery rosną razem z nim. Na zdjęciu oboje leżą na białej tabliczce, której róg pasuje do rogu logo.

| Gdzie | Bok |
|---|---|
| wiersz listy, na zdjęciu | 30 px |
| wizytówka | 32 px |
| kafel wąski / szeroki | 34 / 42 px |
| nazwa z podpisem w liście | 40–48 px |
| nagłówek lokalu | do 96 px |

## Kafel i siatka

- Pięć wielkości: `s`, `m`, `l`, `wysokie`, `szerokie`. Wielkość jest **życzeniem**: siatka nie zostawia dziur i nie zmienia kolejności, więc lista „najbliżej” pozostaje listą „najbliżej”.
- Bez podanych wielkości siatka sama robi rytm różnych pól. Równe kafelki są zakazane.
- Każdy kafel lokalu ma **nazwę i logo**. W wąskim polu logo (34 px) stoi w prawym górnym rogu, w szerokim (od 250 px) przed nazwą (42 px). Gdy słowo nie mieści się obok logo, logo wchodzi nad nazwę, a nazwa dostaje całą szerokość.
- Litery mają swój pas u góry na czystym kolorze. Rzecz, rama zdjęcia i logo nigdy na nie nie wchodzą.
- Trzy wyglądy: **rzecz** na kolorze (domyślny), **zdjęcie** w ramie pod literami, 7 px od krawędzi, róg 19 px (gdy nie ma wycinka), **okno** (duże pola). Bez zdjęcia rysunek stoi w jasnej pinezce.
- Rzecz stoi w prawym dolnym rogu, 10 px od krawędzi, i zajmuje najwyżej 74 % szerokości pola (w wysokim do 90 %). Ręka albo stół ucięte na zdjęciu dochodzą do samej krawędzi. Nic nie wychodzi poza pole.
- Zamknięte: spokojniejsze pole i przygaszona rzecz, litery tak samo czytelne.
- Pod palcem pole bierze sąsiadom 22 px szerokości i 12 px wysokości, odstępy zostają. Po filtrze pola jadą na nowe miejsca, usunięte maleją i znikają, nowe wchodzą jedno po drugim.

## Ruch

Są dwa rodzaje ruchu i każdy ma jedno narzędzie z `motion`:

- **Samo dojeżdża** (zakładka, ekran, arkusz, karta, odbicie po puszczeniu palca): `glide()`. Cała sprężyna jest policzona z góry i oddana telefonowi, więc jedzie równo także wtedy, gdy skrypt buduje następny ekran, a skrypt w czasie ruchu niczego nie pisze. Przepis: „Ruch” w `docs/ZESTAW.md`.
- **Leży pod palcem**: `Spring` i `onDraw`, jeden do trzech elementów naraz. Zegar staje, gdy nic się nie rusza. Puszczony palec oddaje rzecz w `glide({ velocity })`.

Kolejność jest zawsze ta sama: w tej samej klatce odpowiada to, co dotknięte, nowy ekran się maluje (`await ready(el)`), potem rusza, a ciężka reszta dochodzi, gdy wszystko stanie (`afterMotion`). Te same nazwy sprężyn działają w obu narzędziach:

| Nazwa | Sztywność / tłumienie | Do czego |
|---|---|---|
| `press`, `release` | 620 / 30, 620 / 17 | nacisk, puszczenie z odbiciem |
| `grow`, `shrink` | 170 / 23, 210 / 26 | okno rośnie, wraca |
| `regrow`, `hold` | 300 / 26, 260 / 30 | nowe miejsce blisko, daleko (bez przeskoku) |
| `choose`, `tab` | 320 / 22, 230 / 25 | wybór w pasku, zmiana zakładki |
| `fling`, `flood`, `recoil` | 270 / 25, 185 / 23, 420 / 20 | rzut palcem, zalanie kolorem, odbicie |

- Ruszamy tylko `transform` i `opacity`. `clip-path`, `filter`, `mask`, wymiarów, easingu `linear(…)` z punktami, `steps()` i dodawania animacji telefon nie poprowadzi bez skryptu. Niczego, co ma w środku słowa albo zdjęcia, nie przycinamy w ruchu: telefon malowałby wtedy cały ekran od nowa w każdej klatce. Nie czytamy układu w trakcie ruchu.
- **Zakładka** wjeżdża od strony, po której leżą jej drzwi, a stara lekko się odsuwa. Menu odpowiada w klatce dotknięcia, nowy ekran maluje się w następnej, zakryty, i dopiero gotowy rusza z miejsca (`#openTab` w `shell/stage.ts`).
- **Ekran i arkusz** wyrastają z dotkniętej rzeczy: jedna płaska plama w jej kolorze i kształcie (`Spot` w `shell/morph.ts`) rozciąga się na szkło, w niej pojawia się gotowy ekran, a wspólne zdjęcie i nazwa przelatują na swoje miejsca.
- Cały lot jest policzony z góry i oddany telefonowi jako klatki (`shell/film.ts`): jedzie równo także wtedy, gdy skrypt jeszcze buduje ekran. Palec może go złapać w każdej chwili i dostaje to miejsce i tę prędkość, które widzi oko.
- **Schowana zakładka nic nie kosztuje**: nie ma warstw i się nie maluje, a zostaje przewinięta tam, gdzie była. Pod aparatem stoi cały widok.
- **Cofanie palcem** działa na każdym otwartym ekranie, z dowolnego miejsca: ekran idzie za palcem, pod nim widać poprzedni, jedna trzecia szerokości albo rozpęd cofa. Robi to rama, nie ekrany. Strona w środku ekranu (krok, pokój) mówi o sobie `useBackPage` (`shell/pages.ts`). Rzecz, która sama jedzie na boki, ma pierwszeństwo, dopóki nie stoi na początku; od samej krawędzi cofanie działa nad wszystkim. Niezapisane zmiany pytają tak samo jak przy strzałce.
- Obraz jest zdekodowany, zanim zacznie rosnąć. Pętle stoją poza ekranem. Najwyżej jedno rozmycie tła naraz.
- `prefers-reduced-motion`: nic nie jeździ i nic się nie ugina, zostaje łagodne przenikanie.
- Arkusz nie zamyka się tym samym dotknięciem, które go otworzyło. Dwa szybkie stuknięcia nie robią dwóch rzeczy.

## Wibracje i dźwięki

Tylko z `feel`. Telefon zna dziewięć stuknięć i nie zna siły, więc czulej znaczy lżej i gęściej, nie mocniej: ciężkie zostaje dla tego, co naprawdę ląduje. Zapis (`feel/patterns.ts`) idzie do telefonu raz i telefon gra go sam; ząbek spóźniony o ponad 90 ms przepada, zamiast grzechotać po palcu.

| Nazwa | Kiedy |
|---|---|
| `ugiecie`, potem `dotyk` | palec siada, palec puszcza: dwa różne znaki, pod każdym guzikiem same z siebie (`feel/hands.ts`) |
| `przeskok` | ząbek: następna karta, pole paska, liczba, reakcja, zakładka, najwyżej jeden na 32 ms |
| `prog` | dalej niż do połowy: jeśli puścisz teraz, to się stanie (powrót, zamknięcie arkusza, przesunięcie decyzji); z powrotem `przeskok` |
| `kres` | koniec listy, koła, talii: miękko i miękko |
| `zatrzask`, `klocek`, `opor`, `rozped` | chwyciło, rzecz siada, tego się nie da, rzut |
| `szept`, `narasta`, `pekniecie` | połowa przytrzymania, całe przytrzymanie (`fill()`, jeden zapis, milknie z palcem), otwarty kupon |
| `bum`, `punkty`, `stempel` | telefon dotknął stojaka, punkty, pieczątka |
| `lod`, `rysa` | tafla lodu pęka na odkrytym miejscu, cienka rysa pod krokiem |
| `mgla`, `oferta`, `swiat` | odsłonięta mapa, nowa oferta, wejście do Firmy albo Panelu |
| `zgoda`, `odmowa`, `cofnij` | decyzje |
| `poszlo`, `przyszlo`, `reakcja`, `glosno`, `konfetti`, `losowanie`, `naklejka` | czat |

Dźwięki to jedna rodzina: siedem nagrań i reszta liczona w `bridge/synth.ts` tą samą miękką pałeczką, w tym samym pokoju, na dźwiękach wspólnych dla nagrań (A, H, D, E). To, co towarzyszy palcowi, jest cichsze od każdego zdarzenia, a to, co wraca często, ma dwie albo trzy odmiany. Po zmianie: `node assets/sounds/make.mjs`.

**Przytrzymaj, przesuń, puść** to jeden gest (`kit/slideOver.ts`): reakcje i guziki pod wiadomością, przytrzymane miejsce (`shell/Held.tsx`: Zapisz, Trasa, Wyślij znajomym), zakładki na dole. Puszczenie obok niczego nie robi.

## Zanim powiesz „gotowe”

320, 360, 390 i 430 px; tekst 130 %; dzień i noc; długa nazwa i jedno bardzo długie słowo; pusto, błąd, brak sieci; ograniczony ruch; sama klawiatura. Potem obejrzyj zrzut własnymi oczami i klatki przejścia, nie tylko początek i koniec.
