# Zestaw

Wszystko z `../../kit`. Ekran nie ma własnych kolorów, czasów ani wibracji. Podgląd: `node tools/build-view.mjs --entry=src/view/kit/showcase.tsx --out=/tmp/kit.html`, potem `kit.html#s=city` (też `okno kafle siatka znak guziki papier stolik adresy choosing venue today queue form dense states hard scanner icons`, dalej `&zoom=130`). Kod przykładów: `src/view/kit/showcase-scenes.tsx`. Wzorzec całego ekranu: `src/view/guest/miasto/City.tsx`.

```tsx
<Screen scroll>
  <PageHead eyebrow="Czwartek, 18:24 · Kraków" title="Zapisane" small="12 miejsc" />
  <SectionHead aside={3}>Lokale</SectionHead>
  {venues.map((v, i) => <VenueRow key={v.id} … turn={i} />)}
</Screen>
```

## Ekran i nagłówki

| Komponent | Użycie |
|---|---|
| `Screen` | `scroll` = zwykły ekran. `onClose` daje strzałkę „Wróć” po lewej, `left` tekst obok (× mają tylko arkusze), `footer` stoi nad klawiaturą, `nav={false}` bez miejsca na pasek |
| `PageHead` | `eyebrow title sub small tool end`: duży tytuł zakładki; po przewinięciu zostaje niski pasek: `tool`, `small`, `end`. Na ekranie z × dodaj `bar={false}` |
| `SectionHead` | `<SectionHead aside={6} live>Dziś w mieście</SectionHead>`; `aside` to liczba albo mały przycisk |
| `SheetHead` | `<SheetHead title="Filtruj i sortuj" action={<TextButton …/>} onClose={() => close()} />`; pierwszy w arkuszu. `onClose` stawia okrągły × w prawym rogu: ma go każdy arkusz Znajomych i rozmowy, bo kreski u góry nikt nie czyta jako „zamknij” |
| `Eyebrow`, `Steps` | mały nagłówek grupy; `<Steps at={2} of={4} label="Krok 2 z 4" />` |
| `Line`, `Stack` | obok siebie (zawijają się, gdy ciasno) i pod sobą, odstęp 10 px |

## Okno, kafel, siatka

| Komponent | Użycie |
|---|---|
| `Okno` | `<Okno size={96} photo={v.cover} kind={v.kind} />`: nieruchome. Rosnące: element w rozmiarze rodzica, `open={sprężyna}` albo `ref.draw(część, { box, pop })`, w środku napisy, które pojawiają się razem ze zdjęciem. Ramka na stronie: `open={0.93} corner={36}`, rzecz sama się w niej mieści |
| `Siatka` + `Kafel` | `<Siatka label="Miejsca">{lista.map((v) => <Kafel key={v.id} title note kind photo onPress />)}</Siatka>`. Zmień listę, a pola pojadą na nowe miejsca. `key` musi iść za lokalem, nie za numerem |
| `Kafel` | `logo={v.logo}` przy każdym lokalu (`null` = pierwsza litera; bez tej właściwości pole nie jest lokalem), `size` (`s m l wysokie szerokie`, bez niego rytm), `look` (`rzecz zdjecie okno`, dobiera się sam), `field` (`full glow surf ink`), `big` (liczba), `dim` (zamknięte), `mine` (biała krawędź), `corner` (zakładka), `wait`. Poza siatką podaj `height` |
| `Wycinek` | sama rzecz: `<Wycinek cut={…} size={120} edge />`, bez `cut` rysunek rodzaju |
| `Nazwa` | nazwa na całą szerokość, zawsze jedną szerokością liter: `<Nazwa max={96} lines={2}>Mlask</Nazwa>`. Długa maleje albo bierze następny wiersz |
| `ZnakLokalu` | logo lokalu: `<ZnakLokalu venue={v} size={40} />`, 24–96 px. `rim` na zdjęciu, `alt` tylko wtedy, gdy nazwy nie ma obok. Przyjmuje `VenueRef`, `VenueCard`, `ContactCard` |
| `PodpisLokalu` | logo z nazwą: `<PodpisLokalu venue={v} note="Burgery, do 1:00" size={44} />`; `plate` = biała tabliczka na zdjęcie, `as="h2"` = nagłówek, `end` = coś po prawej |
| `sampleLogo` | logo lokalu z pokazu: `sampleLogo('mlask')`. Rysunki są w osobnej paczce i wczytują się, gdy pierwszy jest na widoku |
| `PinShape`, `pinPath`, `windowPath` | sam kształt: znak, ramka, `clip-path`, SVG |
| `useElastic` | uginanie i rozciąganie dla rzeczy, która nie jest kaflem |

`onPress` kafla daje `press.pin`: pinezkę w środku pola, z której ma wyrosnąć okno.

## Karty i wiersze

| Komponent | Użycie |
|---|---|
| `Block` | biała karta 20 px: `pad morph onPress(press)`. Bez `onPress` to zwykłe pudełko |
| `VenueRow` | zdjęcie w pinezce, nazwa, ocena, godziny, zakładka: `saved onSave saveLabel ad note turn`. `sign={v}` kładzie na zdjęciu logo lokalu |
| `Talia` | stos wizytówek: `cards={[{ id, name, what, street, picture, logo, kind, hue, phone }]}`; logo jest na przodzie, z tyłu i na wystających kartach |
| `EventCard` w `Rail` | karta ze zdjęciem w rzędzie przesuwanym w bok |
| `EventRow` | wydarzenie z kafelkiem daty |
| `List` + `Item` | ustawienia i spisy: `icon sub end onPress swipe`; strzałka pojawia się sama przy `onPress` |
| `Stat` | `<Stat icon="tap" name="Wizyty" value={48} note="+3 dziś" />`, dwa w `Line` |
| `Bars` | słupki; kreska zero zostaje, nic nie jest dorysowane |
| `Photo`, `Person`, `Qr`, `Stamp` | zdjęcie z danych albo próbka; bez zdjęcia rysunek rodzaju lokalu, nigdy gradient. `Person` to zdjęcie, awatar narysowany w TAPI albo litera: daj mu `avatar` z odpowiedzi serwera i nic więcej |

## Dotykanie

| Komponent | Użycie |
|---|---|
| `Button` | 56 px. `look`: `main` (akcent, jeden na ekran), `ink`, `quiet` (biały), `soft`; `icon arrow busy size="small"` |
| `IconButton` | `<IconButton icon="filter" label="Filtry" badge={2} onPress />`; `size` od 36, pole palca zawsze 44 |
| `TextButton`, `CloseButton` | słowo w akcencie; × |
| `Kule` (`guest/rejestracja/Kule`) | `<Kule label="Co lubisz?" value={ids} onChange={setIds} />`: kula zainteresowań pod palcem, wypełnia rodzica, który daje jej wysokość. Każda kulka to pole wyboru, przy ograniczonym ruchu płaska siatka |
| `Chip`, `Chips` | jeden albo grupa z wyborem wielu. Rząd do krawędzi: `<div className="k-chips" data-line="">` |
| `Segments` | 2–4 części, czarna pigułka jedzie pod wybraną |
| `Switch`, `SwitchRow` | włącz/wyłącz; `SwitchRow` to cała karta z opisem |
| `OptionCard` | karta z kółkiem: `value onPress sub icon`; owiń w `role="radiogroup"` |
| `SearchField`, `Field`, `Area`, `Digits` | szukanie, pole z etykietą i błędem pod spodem, dłuższy tekst, kod |
| `Stepper`, `Days`, `Times` | liczba osób, dzień, godzina |
| `Slide` | „Przesuń, żeby odebrać”; `onDone` zwraca `false` = wraca |
| `Hold`, `Decide` | przytrzymaj (usuwanie); karta tak/nie w kolejce |
| `Wachlarz` | wybór jednym ruchem palca: przytrzymaj, przesuń po znakach, puść na jednym; puszczenie obok chowa. `choices value at finger room over floor onPick onClose`. Miejsce, które się trzyma, samo zatrzymuje przewijanie (opis w pliku) |
| `ScanFrame` | ramka skanera; obraz z kamery leży pod nią |

## Ruch

Wszystko z `../../motion`. Co samo dojeżdża, jedzie przez `glide()`; `Spring` i `onDraw` zostają dla tego, co leży pod palcem.

| Pomocnik | Użycie |
|---|---|
| `glide` | `glide(el, { from: { x: 390 }, to: { x: 0 }, feel: 'tab' })`. Miejsce: `x y scale scaleX scaleY rotate opacity`. Bez `from` rusza stamtąd, gdzie rzecz jest teraz, także w połowie drogi i z tą samą prędkością. `opacity: [0, 1]`, `delay`, a dla procentów albo innej kolejności ``draw: (at) => `translateX(${at.x}%)` `` |
| uchwyt | `await go.finished` (`false` = coś przejęło ruch), `go.at()` (miejsce i prędkość, bez czytania strony), `go.stop()` (zostaje w miejscu i oddaje je palcowi), `go.jump()` |
| `ready` | `if (await ready(el)) glide(el, …)`: ekran jest w dokumencie i namalowany, dopiero potem rusza (`false` = już go nie ma) |
| `afterMotion` | `useEffect(() => afterMotion(() => setMore(true)), [])`: reszta listy, mapa i liczenie czekają, aż wszystko stanie, po jednej rzeczy naraz |

Wiersz, który wraca po puszczeniu palca (`Item` w `kit/List.tsx`). Przed: sprężyna pisze styl w każdej klatce, aż stanie.

```tsx
const [x] = useState(() => new Spring(0, SPRINGS.recoil));
useEffect(() => onDraw(() => { row.style.transform = `translateX(${x.p}px)`; }), []);
onStart({ dx }) { from = x.p - dx; }
onMove({ dx })  { x.set(from + dx); }
onEnd({ vx })   { x.to(0, vx); }
```

Po: skrypt pisze tylko pod palcem, resztę drogi zna telefon.

```tsx
onStart({ dx }) { at = go?.stop().place.x ?? 0; from = at - dx; }
onMove({ dx })  { at = from + dx; move(row, `translate(${at}px, 0px)`); }
onEnd({ vx })   { go = glide(row, { from: { x: at }, to: { x: 0 }, velocity: { x: vx }, feel: 'recoil' }); }
```

Nowy ekran:

```tsx
next.style.opacity = '0.01'; // na swoim miejscu, na wierzchu, jeszcze niewidoczny
if (!(await ready(next))) return;
glide(old, { to: { x: -60 }, feel: 'tab' });
if (await glide(next, { from: { x: width, opacity: 1 }, to: { x: 0, opacity: 1 }, feel: 'tab' }).finished) drop(old);
```

- `glide` jest właścicielem `transform` i `opacity` w stylu elementu: nie wpisuj ich w `style` Reacta ani nie ruszaj tego samego elementu drugim sposobem. Dwa niezależne ruchy to dwa elementy, jeden w drugim.
- Ekranu, który czeka poza szkłem, telefon może w ogóle nie namalować. Dlatego czeka na swoim miejscu z `opacity: 0.01`.
- Po końcu zostaje zwykły styl, bez animacji i bez `will-change`. Przy ograniczonym ruchu rzecz jest od razu na miejscu i gra tylko `opacity`.
- Nie montuj niczego między `glide()` a `finished`. Telefon pojedzie dalej, ale nowy kawałek ekranu pojawi się z opóźnieniem.

## Stany i rozmowa

| Komponent | Użycie |
|---|---|
| `Wait` | `rows={5}` albo `blocks={[1, [1, 1]]}`: miejsce na treść, ten sam układ |
| `Empty`, `Problem`, `Offline` | rysunek, zdanie, jedno wyjście: `next={{ name, onPress }}`, `onAgain` |
| `say(tekst, { undo })` | krótka wiadomość nad paskiem; `over: y` stawia ją tuż nad kartą, na którą odpowiada palec; znika, gdy otwiera się arkusz |
| `Icon`, `Doodle`, `KIND_ICON` | jedyny zestaw ikon: `kit/icons.tsx`. Brakuje ikony = prośba w raporcie |
| `Text`, `Word`, `Count`, `Pair` | tekst (`row body sub small note`), nagłówek, liczba, para obok siebie |

Klasy: `.k-eyebrow` (małe wersaliki), `.k-tag` (plakietka), `.k-acc` (słowo w akcencie), `.k-square` (ikona na jasnym polu), `.k-rise` z `--turn` (wejście jedno po drugim), `.k-pop` (liczba, która podskakuje).

`Choice`, `Toggle` i `BigToggle` są po to, żeby starsze ekrany się składały; wyglądają jak `Segments`. W nowym kodzie bierz `Segments`, `SwitchRow` albo `OptionCard`. Kolory klocków (`toneFor`, `pink`, `amber`…) zostają dla pieczątek i awatarów, nie dla kart.

## Zasady

1. Kolory tylko ze zmiennych opisanych w `docs/DESIGN.md`. `{...barwa(lokal)}` ubiera wszystko w środku w kolor lokalu.
2. Karta rośnie w ekran, gdy obie strony mają ten sam `morph` (`venue-<id>`); przekaż `press` do `router.push(…, press)`. Zdjęcie i nazwę niosą `.k-photo` i `.k-word`; inne elementy oznacz `data-share="photo"` albo `"name"`.
3. Awatar ma w zakładce własne miejsce (`--avatar-room`). Nic pod nim nie stawiaj.
4. Tekst nie mniejszy niż 12,5 px.
5. Wibracje grają same w komponentach. Własny `<button>`: `data-press` i `feel('dotyk')`.
6. Długa nazwa zawija się, nie znika. Sprawdź 320 px, tekst 130 %, ciemny wygląd i ograniczony ruch.

## Stara sekcja → komponent

| W pierwotnym projekcie | Teraz |
|---|---|
| nagłówek „Dobry wieczór”, zwarty pasek | `PageHead` |
| szukanie i lejek | `SearchField` (albo pole, które otwiera arkusz) + `IconButton badge` |
| karta AI Planner | `Block` z `.c-plan` w `guest/miasto` |
| „Dziś w mieście” | `SectionHead live` + `Rail` + `EventCard` |
| kategorie, dni | `Chip` w `.k-chips[data-line]` |
| „Rezerwuj online”, ustawienia z suwakiem | `SwitchRow` |
| lista lokali, Zapisane | `VenueRow` |
| nadchodzące wydarzenia | `EventRow` |
| filtry i sortowanie | `SheetHead`, `Chips`, `OptionCard` |
| skaner | `ScanFrame`, `Digits` |
| wizytówka, menu lokalu | `Photo`, `Word`, `Line` z `Button`, `Segments`, `List` |
| Zaplanuj wyjazd, samouczek | `Steps`, `OptionCard`, `Button arrow` |
| Profil, Pomoc, Język | `Person`, `Stat`, `List` + `Item` |
| Znajomi, Zaproś | `Item start={<Person/>}`, `Qr` |
| Firma: liczby, wykres | `Stat`, `Bars`, `Segments` |
| nowy kupon, Smart Stand | `Field`, `Stepper`, `OptionCard` |
| odbiór nagrody | `Slide`, `Stamp` |
| usuwanie konta | `Hold` |
| pakiety | `OptionCard`, `Button` |
| toast | `say()` |
| awatar, nawigacja, arkusze, podgląd sąsiada | rama (`src/view/shell`), nie zestaw |
