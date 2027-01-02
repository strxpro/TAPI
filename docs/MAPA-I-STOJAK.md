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

## Miasto w tle (`Backdrop`)
Jeden gotowy obrazek miejscowości pod karuzelą na Odkrywaj: bez płótna, bez filtra, bez silnika mapy. Import wprost: `from '../../map/Backdrop'`.
```tsx
const town = useRef<BackdropHandle>(null);
{hasBackdrop(id) && <Backdrop ref={town} town={id} theme={look()} seen={0.34} width={w} height={h} tip={74} start={venue} />}
town.current?.look({ lat, lng }); // w każdej klatce karuzeli: rusza się jedna warstwa, nic się nie maluje
```
- `tip` = na jakiej wysokości paska stoi wybrany lokal, `seen` = jak bardzo obraz widać. Podpis „© OpenStreetMap” musi być na ekranie.
- Obrazki robi `node tools/mapy/tlo.mjs` z tych samych wycinków co mapa (dzień i noc, razem ok. 140 kB). Nowa miejscowość albo nowe kolory mapy = uruchom go od nowa.

## Koło przybliżania
`guest/mapa/Dial.tsx` stoi schowane za obiema krawędziami. Nic nie leży na mapie: `edge.ts` słucha palca, który zaczął do 28 px od krawędzi, i zabiera go mapie dopiero przy ruchu w pionie. Dotknięcie, przesunięcie w bok i dwa palce zostają mapy. Raz na telefon obie krawędzie wychylają się same (`tapi.map.edges`).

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
Naraz rysuje jeden obraz WebGL. Nowszy zabiera miejsce starszemu, a po jego zamknięciu starszy wraca w to samo miejsce. Zakładka, której nie widać, i wszystko pod aparatem oddaje pamięć od razu: żywa mapa znika, a płótna mapy z aplikacji mają szerokość 0 i malują się od nowa po powrocie, po kawałku. Mapa przewinięta poza ekran i aplikacja w tle mają na to 5 s. Ktoś trzeci z WebGL: `holdGl({ take, drop })` z `src/view/map`.

## Sprawdzanie
`node tests/e2e/run.mjs map` (`TAPI_MAP_SHOTS=1` zostawia zrzuty) i `node src/view/stand/dev/check.mjs [folder]`. Po zmianie modelu, świateł lub pozy: `node src/view/stand/dev/render.mjs`.
