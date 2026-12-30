# Zestaw Klocki: jak z niego budować

Wszystko z jednego miejsca. Ekran nie ma własnych kolorów, czasów ani wibracji. Podgląd: `node tools/build-view.mjs --entry=src/view/kit/showcase.tsx --out=/tmp/kit.html`, potem `kit.html?s=city` (też `venue form states words today dense queue`, `&theme=dark`, `&zoom=130`). Kod przykładów: `src/view/kit/showcase-scenes.tsx`.

```tsx
import { Screen, Stack, Line, Block, Word, Text } from '../../kit';
```

## Układ

**Screen**: `left right onClose tone scroll nav footer scrollRef onScroll`. Bez `scroll` klocki dzielą całą wysokość; ze `scroll` każdy klocek potrzebuje `height`. `nav` zostawia miejsce na pasek (domyślnie tak, gdy nie ma `onClose`). `footer` stoi nad klawiaturą.
```tsx
<Screen left="Kraków" right={<TextButton onPress={search}>{t('search')}</TextButton>}>
  <Stack>
    <Block tone={toneFor(v.id)} grow={1.4} morph={`venue-${v.id}`}
      onPress={(press) => router.push('guest.venue', { venueId: v.id }, press)}>
      <Word>{v.name}</Word>
      <Text>Kawa do 20</Text>
    </Block>
    <Line><Block onPress={dice}><Word align="middle" valign="middle">Nie wiem</Word></Block><Block tone="amber" shape="arch" /></Line>
  </Stack>
</Screen>
```

**Stack, Line**: `grow gap height`. Dzieci dostają miejsce według `grow` (domyślnie 1). Zmiana `grow`, dodanie albo usunięcie klocka animuje się samo. W przewijanym ekranie `<Stack height={420}>` znów dzieli wysokość.

**Block**
| Prop | Znaczenie |
|---|---|
| `tone` | patrz „Kolory”; domyślnie `block` |
| `shape` | `soft`, `round`, `arch`, `pill` |
| `grow` | udział w miejscu; `0` = tyle, ile treść |
| `height`, `radius`, `pad` | px; `pad={0}` dla zdjęcia |
| `onPress(press)` | `press = { point, rect, morph? }`; idzie prosto do `router.push(…, press)`, a `press.point` do `worlds.enter(…, { origin })` |
| `morph` | id wspólnego elementu; nowy ekran ma ten sam `morph` (atrybut `data-morph`) |
| `tempo` | sprężyna zmiany rozmiaru; `choose`, gdy to wybór |
| `born` | rozmiar w pierwszej klatce nowego ekranu (1 = zwykły): jeden klocek, który rozpada się na kilka |
| `label` | dla czytnika, gdy same litery nie mówią, co się stanie |
| `ref` | `BlockHandle`: `hit(60)` wygina krawędzie, `scale(1.2, SPRINGS.press)` zabiera miejsce sąsiadom |

Klocek w klocku: `tone="tint"` (15 %), `deep` (27 %, tylko duże litery), `flip` (odwrócona para). Promień środka = promień klocka minus odstęp.

## Litery

**Word**: jedno lub dwa słowa albo liczba. Wypełnia miejsce, które dostanie: najpierw szerokością litery, potem wysokością; ponad 12 znaków łamie na dwie linie, `\n` wymusza.
`align` start/middle/end, `valign` top/middle/bottom (domyślnie bottom), `height` (gdy ekran się przewija), `heading` 1–3, `maxSize`, `max` (najszersza litera 50–150), `lines`, `weight`, `label`.
```tsx
<Word heading={1} height={112}>{venue.name}</Word>
```

**Count**: `value format from` + wszystko z `Word`. Dobija do nowej wartości i ląduje cicho (`przeskok`). `land="punkty"` (moneta) tylko przy naprawdę zdobytych punktach: `<Count value={points} from={before} land="punkty" />`.

**Text**: `kind` = `row` 27, `sub` 25 (domyślnie), `body` 20, `small` 18, `quote` (cudzy głos), `note` 16,5. `read` do długiego czytania, `lines` ucina (nigdy nazwy lokalu), `align`, `as`.
**Pair**: dwa końce linii: `<Pair kind="row"><span>Shoyu</span><span>42 zł</span></Pair>`.

## Czynności

**Button**: `<Button onPress={save} busy={saving}>Zapisz</Button>`; `tone`, `size="small"`, `disabled`, `grow` w ekranie stałej wysokości.
**CloseButton**, **TextButton** (słowo, które coś robi, 44 px pod palcem).

**Hold**: tylko to, czego nie da się cofnąć. `label` mówi cały skutek, bo z niego powstaje też pytanie Tak / Nie dla czytnika.
```tsx
<Hold label={t('claimFor', { points: 80 })} busy={claim.busy} onDone={claimIt} height={150}>
  <Word>Gyoza</Word>
  <Pair><span>80 pkt</span><span>{t('hold')}</span></Pair>
</Hold>
```
Dwa krótkie stuknięcia (albo jedno z czytnika) pokazują pytanie Tak / Nie w miejscu klocka. Po `onDone` klocek zostaje pełny. Ustaw `busy` na czas wywołania: gdy wróci na `false`, da się przytrzymać znowu. `onDone`, które zwróci `false` (albo obietnicę `false`), to odmowa: klocek od razu się opróżnia. Nie trzeba do tego `key`.

**Decide**: jedna sprawa, dwie drogi. `id` nowej sprawy = następna karta. `onDecide` zwraca `false` albo rzuca, gdy się nie udało: karta wraca. `waiting` = kolory czekających.
```tsx
const card = useRef<DecideHandle>(null);
<Decide ref={card} id={item.id} yes="Tak" no="Nie" yesDone="Jest w TAPI" waiting={['lemon', 'sky']}
  onDecide={(side) => {
    next();
    say(side === 'yes' ? 'Jest w TAPI' : 'Odmowa', { at: 'top', undo: () => { card.current?.back(side); previous(); } });
  }}>
  <Photo photo={item.photo} radius={34} grow={2.6} />
  <Word grow={2}>{'Wpuścić\nBułkę?'}</Word>
</Decide>
```

**say**: `say('Zapisane')`, `say('Usunięte', { undo })`; `tone`, `action`, `urgent`, `at: 'top'` (gdy na dole są przyciski). Krótko po fakcie, nigdy zamiast wyniku. `<Messages screen={top} />` montuje raz szkielet aplikacji; gdy `screen` się zmieni, wiadomość z góry schodzi na dół i nie zasłania nowego ekranu.

## Wybór

**Choice**: jedno z kilku, wybrany klocek rośnie. Opcja z `open` otwiera się w środku i ściska resztę (Menu / Stolik). `axis` x/y, `height` albo `grow`, `letters="text"` dla długich nazw.
```tsx
<Choice label="Wygląd" value={look} onChange={setLook}
  options={[{ id: 'light', name: 'Jasny' }, { id: 'dark', name: 'Ciemny' }]} />
```
**Toggle**: dwa klocki; podaj oba słowa w obu stanach.
```tsx
<Toggle label="Lokal" value={open} onChange={setOpen} on={['Otwarte', 'Zamknij']} off={['Otwórz', 'Zamknięte dziś']} onTone="open" offTone="open" />
```
Krótkie słowa (do 12 znaków) są wielkie same; `letters="text"` wymusza zwykłe. `tone` = kolor niewybranego. **BigToggle**: ten sam przełącznik jako główna czynność ekranu; `off={[co zrobić, jak jest]}`.
**Chips**: kilka naraz: `options value={string[]} onChange label max line` (`line` = jedna przewijana linia).
**Stepper**: `<Stepper label="Ile osób" value={2} onChange={setPeople} min={1} max={12} text="2 osoby" />`
**Days**: `days={[{ date: '2027-01-05', disabled, note }]} value onChange label today`. **Times**: `times={[{ time: '18:30', disabled }]} value onChange label columns`. Oba przyjmują daty i godziny lokalu, nie telefonu. `Chips`, `Days` i `Times` na kolorowym klocku: `tone="tint" activeTone="flip"`. `Stepper` i `Times` leżą na klocku, nie na gołym tle.

## Pola

**Field**: `label value onChange error hint end tone look` i zwykłe atrybuty `input`. Etykieta leży w pustym polu i zostaje nad tekstem. `look="word"` = wielkie litery do szukania i nazw; długie słowo je zmniejsza.
```tsx
<Field label="E-mail" type="email" inputMode="email" autoComplete="email" value={mail} onChange={setMail} error={problem} />
```
**Area**: dłuższy tekst, rośnie sam: `label value onChange max rows error hint`.
**Digits**: kod w kratkach; wklejanie i kod z wiadomości działają same. `<Digits label="Kod z e-maila" value={code} onChange={setCode} onDone={verify} busy={busy} error={wrong} autoFocus />`. `letters` = kod kuponu.

## Listy i obrazy

**List, Item**: gęste ekrany. `List`: `title aside tone scroll grow`. `Item`: `sub start end onPress morph strong disabled swipe`. Długa nazwa łamie się między słowami, a `end` schodzi wtedy pod spód. To, co robi `swipe`, musi się dać zrobić także w otwartym wierszu.
```tsx
<List title="Dziś" aside="12">
  <Item start={<Person name={b.name} silent />} sub="18:30" end="4 os." onPress={open}
    swipe={{ name: 'Usuń', tone: 'flip', onAct: remove }}>{b.name}</Item>
</List>
```
**Photo**: `photo` to `Photo` z kontraktu, id przykładowego zdjęcia (`ramen-1`) albo `null`. `shape` fill/round/soft, `size`, `height`, `radius`, `grow`, `alt`. Pilnuje punktu ostrości i koloru pod spodem.
**Person**: `<Person name="Kasia Nowak" id={p.id} avatar={p.avatar} size={44} />`; `silent`, gdy imię stoi obok.
**Bars**: `<Bars label="Stuknięcia" bars={[{ id: 'pn', name: 'pn', value: 12, label: 'poniedziałek, 12' }]} value={day} onSelect={setDay} height={220} />`. Połóż na klocku `tone="number"`.
**Qr**: `<Qr value={url} size={220} />`, zawsze czarny na białym. **Stamp**: `<Stamp hit date="12 gru">Młynek</Stamp>`; `hit` = spada teraz.

## Stany (obowiązkowe)

```tsx
if (q.status === 'loading') return <Wait blocks={[1.6, [1, 1.9], 0.4]} />;        // te same proporcje, co gotowy ekran; w liście rows={6}
<Problem onAgain={q.refetch}>Serwer nie odpowiedział.</Problem>
<Offline onAgain={q.refetch} />
<Empty title="Cicho tu" next={{ name: 'Znajdź kawę', onPress: go }}>Tu pojawią się Twoje rezerwacje.</Empty>
```
W przewijanym ekranie dodaj `height={300}`.

## Kolory

- Miejsca: `toneFor(venueId)` → `pink amber indigo forest lemon wine teal sky lime`. Zawsze z id, nigdy z listy.
- Znaczenia, każdy świat ma swoje: `block active card number yes no open nav`.
- `action`: cynober, tylko środkowa akcja i jej ślady. `biz`, `admin`: drzwi do innego świata.
- W CSS: `var(--f)` pole, `var(--i)` litery, `var(--ground)`, `var(--ink)`, `var(--gap)`, `var(--t-row|sub|body|small|nav)`, `var(--nav-room)`.
- Poza CSS (mapa, WebGL): `pairOf(tone, look, world)`, `mix`, `onTheme` z `src/view/theme`.

## Ruch i wibracje

- `feel('klocek')`: nazwy w DESIGN.md. Klocki, pola i wybory wibrują same; dodaj tylko własne momenty (`punkty`, `mgla`, `oferta`, `bum`).
- Własny ruch: `src/view/motion`. `new Spring(0, SPRINGS.grow)`, `.to(cel, prędkość)`, `.set(x)`, `onDraw(() => …)` (tylko zapis `transform`), `useDrag({ axis, onMove, onEnd })` daje prędkość w px/s, `Grow` = klocek rośnie w ekran i wraca pod palcem, `calm()` = ograniczony ruch.
- Nie czytaj układu w `onDraw`. Nie animuj `width`, `height`, `top`, `box-shadow`.

## Szkielet aplikacji

Raz: `import '../kit'` (kolory i pismo), `await fontReady` przed pierwszym renderem, `setWorld(world)`, `setLook(scheme)`, `<Messages above="nav" />`.
