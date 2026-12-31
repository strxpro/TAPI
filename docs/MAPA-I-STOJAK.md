# Mapa i stojak: jak ich użyć

Import tylko z `src/view/map` i `src/view/stand`. Ciężki kod budzi się przy pierwszym użyciu; `preloadMap()` i `preloadStand()` budzą go wcześniej.

## Mapa
```tsx
const map = useRef<CityMapHandle>(null);
<CityMap ref={map} theme="dark" locale="pl" pins={pins} selectedId={id} fog={fog} padding={{ bottom: 320 }}
  onPin={(pin) => open(pin.id)} onGroup={(pins) => list(pins)} onTap={close} style={{ position: 'absolute', inset: 0 }} />
```
- `pins`: `{ id, lat, lng, label, tone: { field, ink }, state, offer?, sponsored? }`. `state`: `open` duża kropka, `closed` mała, `visited` cynobrowa. `offer` = punkt w środku. `sponsored` zawsze dopisuje „Reklama”. Nazwę ma tylko pinezka wybrana (`selectedId`).
- `tone` z `theme`: jasny motyw `const [field, ink] = pairOf(toneFor(id), 'light')`, ciemny odwrotnie `const [ink, field] = pairOf(toneFor(id), 'dark')`, bo ciemne pole ginie pod lodem. `theme={look()}`.
- `fog`: wynik `tap.fog`. To, czego gość nie odkrył, leży pod lodem pociętym na zimne, niebieskie tafle (ok. 84 m, każda innej jasności, ze światłem na krawędzi i cieniem w szczelinie): miasto pod nimi gaśnie. Odkryte ma pełne kolory i brzeg z wyłamanych tafli. Jak mocno: `LOOK` w `ice.ts`, `VEIL` w `colors.ts`; test pilnuje, że nazwy da się czytać na każdej tafli. Bez pola = bez lodu, `null` = wszystko pod lodem. `fogProgress(fog)` liczy uczciwy procent.
- Po stuknięciu: podaj `hold={miejsce}`, a w chwili odsłonięcia wywołaj `map.current.reveal(miejsce)`: rysy biegną od lokalu, tafle rozpadają się i spadają jedna po drugiej (1,7 s). Dźwięk i wibrację (`lod`) gra sama mapa, nie dokładaj swoich. Od razu po otwarciu mapy zrób to w `onReady={(map) => …}`.
- `trail`: ścieżki, którymi gość szedł. Zostają na mapie jako kroki, lodu wzdłuż nich nie ma, a gdy dojdzie krok, tafla pęka pod nogami (`rysa`). Działa tylko razem z `fog`. Nie zmienia procentu: ten liczą wizyty.
```tsx
const { trail, step, forget } = useTrail(myId);          // tylko w tym telefonie, nigdy nie jest wysyłane
useEffect(() => { if (me) step(me); }, [me, step]);      // każde położenie z dokładnością, gdy mapa jest otwarta
<CityMap fog={fog} trail={trail} … />
```
  Łączy tylko to, co telefon naprawdę widział: przerwa, skok albo tramwaj zaczynają nową ścieżkę. `forget()` kasuje wszystko (na przykład przy usuwaniu konta).
- Uchwyt: `flyTo(at, { zoom, ms })`, `fit(points)`, `reveal(at)`, `center()`, `zoom()`. Lot zwraca `arrived` albo `interrupted` (palec przejął). Wywołane przed startem mapy czekają na nią.
- `padding` = miejsce zajęte przez paski i arkusz; środek mapy sam się przesuwa.
- `town={town}` z `useTown()`: mapa tej miejscowości (bez `town` Kraków). Skoczów, Cieszyn (z czeskim brzegiem Olzy), Pszczyna, Kraków, Bolonia i Santa Teresa Gallura mają środek miasta zapisany w aplikacji: widać go w pierwszej klatce i bez sieci (dalej, na kilka kilometrów, woda, zieleń i główne drogi), a żywa mapa wchodzi potem dokładnie w to samo miejsce. Inne miejscowości czekają na sieć. `preloadMini(town.id)` wczytuje paczkę wcześniej.
- `live={false}`: zostaje sama mapa z aplikacji (zwykłe płótno, bez WebGL). Jeździ do pinezek i słucha palców tak samo, tylko kończy się tam, gdzie wycinek. `fixed`: palec dotyka pinezek, ale nie przesuwa mapy.
- `picker={{ onPick }}`: ustawianie drzwi lokalu, pinezka stoi, mapa jeździ. Lodu i lokali wtedy nie ma.
- `route={{ kind: 'straight', points }}` zawsze mówi „w linii prostej”. `walk` tylko z prawdziwej usługi tras.
- `user={{ lat, lng, accuracyM }}`, `markers` (przystanki planu), `onMove`, `onLongPress`, `onStatus` (`tiles`, `sketch` = bez sieci, `none` = telefon bez WebGL 2).
- W aplikacji podaj `onLink`, żeby podpis OpenStreetMap otwierał się poza widokiem. Podpisu nie wolno zasłonić ani usunąć.
- Kolory: `GUEST_LIGHT`, `GUEST_DARK` albo własne `colors`; pinezki przez `--tmap-field`, `--tmap-on-field`, `--tmap-page`, `--tmap-accent`.

## Kawałek mapy, który się rozwija (`MapPiece`)
Pasek mapy w środku przewijanej strony. Pociągnięcie w górę albo dotknięcie rozwija go na cały ekran pod palcem, w dół zwija. Ruch można złapać w połowie. To cały czas jedna mapa: rozwijanie tylko otwiera okno.
```tsx
const piece = useRef<PieceHandle>(null);
<MapPiece ref={piece} town={town} height={200} tip={74} pins={pins} selectedId={venue.id} onPin={(pin) => karuzela(pin.id)}
  renderPin={…} theme={look()} locale={locale} full={{ top: 128, bottom: 320 }} onStage={(stage) => …}>
  {({ grip, open, fold }) => <ListaWPoblizu uchwyt={grip} />}
</MapPiece>
```
- Bierze wszystko, co `CityMap` (pinezki, `user`, `markers`, `route`, `fog`…), oprócz `padding`, `live` i `fixed`: tym steruje sam. Żywa mapa budzi się dopiero, gdy pasek się rozwija.
- `height` = pasek. `tip` = na jakiej wysokości paska stoi wybrany lokal (domyślnie środek); podaj tam czubek ramki z karuzeli. `corners` = rogi paska.
- Sam jedzie do `selectedId` w 420 ms. Gdy mapę ma prowadzić palec na karuzeli, daj `follow={false}` i w `onDraw` wołaj `piece.current.map.look({ lat, lng, zoom })`, a na końcu `look(null)`.
- `full` = co zasłania pełną mapę (nagłówek, pasek zakładek, lista). `children` leżą na pełnej mapie i odsłaniają się razem z nią, na przykład lista „W pobliżu” przyklejona do dołu.
- Uchwyt: `unfold()`, `fold()`, `put(true | false)` bez ruchu, `open` (sprężyna 0–1: tym porusza się karuzela, która się zwija), `grip` (rozłóż na uchwycie listy, wtedy ciągnie całość w dół), `map`.
- Koło przybliżania (`guest/mapa/Dial.tsx`, na mapie w Odkrywaj przez `guest/miasto/Wheel.tsx`) stoi schowane za obiema krawędziami. Nic nie leży na mapie: `edge.ts` słucha palca, który zaczął do 28 px od krawędzi, i zabiera go mapie dopiero przy ruchu w pionie. Dotknięcie, przesunięcie w bok i dwa palce zostają mapy. Raz na telefon obie krawędzie wychylają się same (`tapi.map.edges`).
- `onStage`: `shut`, `moving`, `full`. „Wstecz” przy `full` ma wołać `fold()`.
- Pasek leży w stronie, a pełna mapa przykrywa pole przewijania, w którym siedzi: nagłówek i zakładki muszą być nad nim (`--piece-level`, domyślnie 4), a rodzice paska nie mogą mieć `overflow: hidden`, `transform` ani własnego `z-index` niższego niż następne piętra.
- `soft`: mapa jako tło za czymś. Zwinięta jest lekko zamazana, przy rozwijaniu sama się wyostrza. To jeden mały obraz całego miasta, więc jazda za karuzelą nic nie maluje; nie dokładaj `filter: blur`. Jak bardzo jest blada, mówi `opacity` na `.tmap`.
- `swipe="page"`: przesunięcie w górę na pasku przewija ekran, a mapę rozwija dotknięcie albo pociągnięcie `grip` (gdy pasek zajmuje dużą część ekranu, inaczej nie da się go minąć). Domyślnie `map`: pasek idzie za palcem.
- Własny guzik do rozwijania: `button={false}` i `unfold()`. Zostaw jakiś guzik, bo nie każdy pociągnie.
- Gdy pełna mapa jest gdzie indziej: `onAsk`. Dotknięcie woła je zamiast rozwijać (tak „Odkrywaj” otwiera „W pobliżu”).

## Stojak
```tsx
<Stand3D ref={stand} venue="Młynek" payload={makeLink('stand', code)} color="black" lang="pl" onTouch={() => feel('bum')} />
```
- `payload` puste = bez kodu. Pisz tam tylko prawdziwy kod stojaka, bo ten QR naprawdę się skanuje.
- `color` `black` / `white`, `finish` `matte` / `gloss`, `caption`, `hint`, `logo`, `accent` (domyślnie cynober), `autoplay` `turn` / `sway` / `false`, `paused`.
- `stand.current.tap()`: telefon dotyka stojaka, `onTouch` = chwila na wibrację. `faceFront()` ustawia przodem.
- Słaby telefon, brak WebGL lub `quality="still"` = zdjęcie w tej samej pozie, z tym samym kodem. `standStill(print)` daje sam adres zdjęcia.

## Mapy w aplikacji
`src/view/assets/mapy/<miejscowość>.ts`, każda to osobna paczka na żądanie. Powstają z OpenStreetMap (licencja ODbL, podpis zawsze na mapie) poleceniem z `tools/mapy/README.md`. Nowa miejscowość = wpis w `tools/mapy/miejscowosci.py`, wycięcie, linijka w `src/view/map/minis.ts` i w `cities.ts`. Test pilnuje, że każdy lokal z listy ma dookoła 300 m ulic: gdy dojdzie dalszy, powiększ `reach`. `grid` i `houses` decydują o wadze (Kraków ok. 88 kB w pliku, Pszczyna 37).

## Pamięć grafiki
Naraz rysuje jeden obraz WebGL. Nowszy zabiera miejsce starszemu, a po jego zamknięciu starszy wraca w to samo miejsce. Po 5 s poza ekranem lub w tle pamięć jest oddana. Ktoś trzeci z WebGL: `holdGl({ take, drop })` z `src/view/map`.

## Sprawdzanie
`node tests/e2e/run.mjs map` (`TAPI_MAP_SHOTS=1` zostawia zrzuty) i `node src/view/stand/dev/check.mjs [folder]`. Po zmianie modelu, świateł lub pozy: `node src/view/stand/dev/render.mjs`.
