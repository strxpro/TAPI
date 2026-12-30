# Mapa i stojak: jak ich użyć

Import tylko z `src/view/map` i `src/view/stand`. Ciężki kod budzi się przy pierwszym użyciu; `preloadMap()` i `preloadStand()` budzą go wcześniej.

## Mapa
```tsx
const map = useRef<CityMapHandle>(null);
<CityMap ref={map} theme="dark" locale="pl" pins={pins} selectedId={id} fog={fog} padding={{ bottom: 320 }}
  onPin={(pin) => open(pin.id)} onGroup={(pins) => list(pins)} onTap={close} style={{ position: 'absolute', inset: 0 }} />
```
- `pins`: `{ id, lat, lng, label, tone: { field, ink }, state, offer?, sponsored? }`. `state`: `open` duża kropka, `closed` mała, `visited` cynobrowa. `offer` = punkt w środku. `sponsored` zawsze dopisuje „Reklama”. Nazwę ma tylko pinezka wybrana (`selectedId`).
- `tone` z `theme`: jasny motyw `const [field, ink] = pairOf(toneFor(id), 'light')`, ciemny odwrotnie `const [ink, field] = pairOf(toneFor(id), 'dark')`, bo ciemne pole ginie we mgle. `theme={look()}`.
- `fog`: wynik `tap.fog`. Bez pola = bez mgły, `null` = wszystko zakryte. `fogProgress(fog)` liczy uczciwy procent.
- Po stuknięciu: podaj `hold={miejsce}`, a w chwili odsłonięcia wywołaj `map.current.reveal(miejsce)`. Od razu po otwarciu mapy zrób to w `onReady={(map) => …}`.
- Uchwyt: `flyTo(at, { zoom, ms })`, `fit(points)`, `reveal(at)`, `center()`, `zoom()`. Lot zwraca `arrived` albo `interrupted` (palec przejął). Wywołane przed startem mapy czekają na nią.
- `padding` = miejsce zajęte przez paski i arkusz; środek mapy sam się przesuwa.
- `picker={{ onPick }}`: ustawianie drzwi lokalu, pinezka stoi, mapa jeździ. Mgły i lokali wtedy nie ma.
- `route={{ kind: 'straight', points }}` zawsze mówi „w linii prostej”. `walk` tylko z prawdziwej usługi tras.
- `user={{ lat, lng, accuracyM }}`, `markers` (przystanki planu), `onMove`, `onLongPress`, `onStatus` (`tiles`, `sketch` = bez sieci, `none` = telefon bez WebGL 2).
- W aplikacji podaj `onLink`, żeby podpis OpenStreetMap otwierał się poza widokiem. Podpisu nie wolno zasłonić ani usunąć.
- Kolory: `GUEST_LIGHT`, `GUEST_DARK` albo własne `colors`; pinezki przez `--tmap-field`, `--tmap-on-field`, `--tmap-page`, `--tmap-accent`.

## Stojak
```tsx
<Stand3D ref={stand} venue="Młynek" payload={makeLink('stand', code)} color="black" lang="pl" onTouch={() => feel('bum')} />
```
- `payload` puste = bez kodu. Pisz tam tylko prawdziwy kod stojaka, bo ten QR naprawdę się skanuje.
- `color` `black` / `white`, `finish` `matte` / `gloss`, `caption`, `hint`, `logo`, `accent` (domyślnie cynober), `autoplay` `turn` / `sway` / `false`, `paused`.
- `stand.current.tap()`: telefon dotyka stojaka, `onTouch` = chwila na wibrację. `faceFront()` ustawia przodem.
- Słaby telefon, brak WebGL lub `quality="still"` = zdjęcie w tej samej pozie, z tym samym kodem. `standStill(print)` daje sam adres zdjęcia.

## Pamięć grafiki
Naraz rysuje jeden obraz WebGL. Nowszy zabiera miejsce starszemu, a po jego zamknięciu starszy wraca w to samo miejsce. Po 5 s poza ekranem lub w tle pamięć jest oddana. Ktoś trzeci z WebGL: `holdGl({ take, drop })` z `src/view/map`.

## Sprawdzanie
`node tests/e2e/run.mjs map` (`TAPI_MAP_SHOTS=1` zostawia zrzuty) i `node src/view/stand/dev/check.mjs [folder]`. Po zmianie modelu, świateł lub pozy: `node src/view/stand/dev/render.mjs`.
