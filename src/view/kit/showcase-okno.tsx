/** The window, the fields and the grid, with a place that has a cut-out, one that has only a photo and one that has nothing. */
import { useRef, useState } from 'react';
import type { Photo } from '../api/contract';
import { Spring, SPRINGS } from '../motion/spring';
import { barwa } from '../theme';
import { Button, Chip, IconButton, Kafel, Line, Nazwa, Okno, Screen, Siatka, Text, useElastic, Wycinek, type Cut, type KafelProps } from './index';
// Pexels 16767766. Only for this page: it is not a part of the app.
import { sampleLogo } from './znak/samples';
import burger from './showcase-photos/burger.webp';
import burgerCut from './showcase-photos/burger-cut.webp';

const CUT: Cut = { ref: burgerCut, width: 570, height: 640, at: { x: 0.0708, y: 0.2623, w: 0.9292 } };
const BURGER: Photo & { cut: Cut } = { id: 'burger', ref: burger, width: 1040, height: 1495, color: '#dfb234', focal: { x: 0.5, y: 0.5 }, cut: CUT };

type Place = Pick<KafelProps, 'title' | 'note' | 'kind' | 'photo' | 'hue' | 'dim' | 'mine' | 'logo'> & { id: string };
const PLACES: readonly Place[] = [
  { id: 'mlask', logo: sampleLogo('mlask'), title: 'Mlask', note: 'Burgery, do 1:00', kind: 'restaurant', hue: 91, photo: BURGER },
  { id: 'hortensja', logo: sampleLogo('hortensja'), title: 'Podwórko u Ciotki Hortensji', note: 'Kawiarnia, do 23:30', kind: 'cafe', photo: 'ogrod-1' },
  { id: 'kino', logo: null, title: 'Kino Pod Baranami', note: 'Kino, do 23:00', kind: 'culture' },
  { id: 'trzask', logo: sampleLogo('trzask'), title: 'Trzask', note: 'Winyle, do 20:00', kind: 'shop', photo: 'winyle-1' },
  { id: 'galgan', logo: sampleLogo('galgan'), title: 'Gałgan', note: 'Lody, do 21:00', kind: 'sweets' },
  { id: 'dziupla', logo: null, title: 'Dziupla', note: 'Bar, od 17:00', kind: 'bar', dim: true },
  { id: 'dlugie', logo: null, title: 'Konstantynopolitańczykowianeczka', note: 'Uroda, do 17:00', kind: 'beauty' },
  { id: 'kromus', logo: sampleLogo('kromus'), title: 'Kromuś', note: 'Piekarnia, od 6:00', kind: 'sweets', photo: 'piekarnia-1', dim: true },
  { id: 'lomot', logo: sampleLogo('lomot'), title: 'Łomot', note: 'Klub, do 5:00', kind: 'club' },
  { id: 'hotel', logo: null, title: 'Pod Różą', note: 'Hotel', kind: 'stay' },
  { id: 'mlask2', logo: sampleLogo('mlask'), title: 'Mlask na Zabłociu', note: 'Burgery, do 23:00', kind: 'restaurant', photo: BURGER, mine: true },
];

export function Grid() {
  const [list, setList] = useState(PLACES);
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState('Przytrzymaj pole albo je pociągnij.');
  const some = (now: boolean) => {
    setOpen(now);
    setList(now ? PLACES.filter(({ dim }) => !dim) : PLACES);
  };
  return (
    <Screen scroll>
      <Line><Chip on={open} onPress={() => some(!open)}>Otwarte</Chip><Chip on={false} onPress={() => setList([...list].reverse())}>Odwróć</Chip></Line>
      <Text kind="sub">{said}</Text>
      <Siatka label="Miejsca">
        {list.map(({ id, ...place }) => <Kafel key={id} {...place} onPress={({ pin }) => setSaid(`${place.title}: okno ${Math.round(pin.w)} na ${Math.round(pin.h)}`)} />)}
      </Siatka>
    </Screen>
  );
}

export function Tiles() {
  const [saved, setSaved] = useState(false);
  const mark = <IconButton icon="bookmark" size={36} label="Zapisz" on={saved} onPress={() => setSaved(!saved)} />;
  return (
    <Screen scroll>
      <Siatka label="Wielkości">
        <Kafel key="l" size="l" logo={sampleLogo('mlask')} title="Mlask" note="Burgery, do 1:00" kind="restaurant" hue={91} photo={BURGER} onPress={() => {}} />
        <Kafel key="s" size="s" big={11} title="otwartych" field="ink" onPress={() => {}} />
        <Kafel key="m" size="m" title="Relacje" photo="piekarnia-1" kind="sweets" corner={mark} onPress={() => {}} />
        <Kafel key="w" size="szerokie" title="Lemoniada za 0 zł" note="Dziupla, dziś do 19:00" kind="bar" onPress={() => {}} />
        <Kafel key="t" size="wysokie" logo={sampleLogo('mlask')} title="Mlask" note="Burgery, do 1:00" kind="restaurant" photo={BURGER} corner={mark} onPress={() => {}} />
        <Kafel key="s2" size="s" logo={null} title="Kino Pod Baranami" note="Kino, do 23:00" kind="culture" field="surf" onPress={() => {}} />
        <Kafel key="s3" size="s" title="" wait />
      </Siatka>
      <Kafel height={150} title="Sam, poza siatką" note="Też ugina się pod palcem" kind="shop" onPress={() => {}} />
      <Line>{([false, true] as const).map((edge) => <Wycinek key={String(edge)} cut={CUT} size={92} edge={edge} />)}<Wycinek kind="cafe" hue="cafe" size={72} /></Line>
    </Screen>
  );
}

/** Something that is not a field and is still made of rubber. */
function Rubber() {
  const skin = useRef<HTMLDivElement>(null);
  const elastic = useElastic(skin);
  return (
    <div {...elastic} className="demo-rubber" style={{ position: 'relative', zIndex: 1, touchAction: 'pan-y' }}>
      <div ref={skin} {...barwa(355)} style={{ display: 'flex', alignItems: 'center', gap: 12, height: 72, padding: '0 20px', background: 'var(--full)', color: 'var(--onfull)', borderRadius: 'var(--r-card)' }}>
        <span data-art=""><Wycinek kind="sweets" size={52} /></span><b className="t-sub">Pociągnij w bok</b>
      </div>
    </div>
  );
}

/** So far apart that what steps out of one window does not touch the next. */
const ROW = { display: 'flex', alignItems: 'end', gap: 22, padding: '8px 6px' } as const;

export function Windows() {
  const [part] = useState(() => new Spring(0, SPRINGS.grow));
  const [open, setOpen] = useState(false);
  const three = [['Mlask', BURGER, 91], ['Trzask', 'winyle-1', 232], ['Kino', null, 131]] as const;
  return (
    <Screen scroll>
      <div style={ROW}>{[24, 40, 64, 96].map((size) => <Okno key={size} size={size} photo={BURGER} hue={91} />)}</div>
      <div style={ROW}>{three.map(([name, photo, hue]) => <Okno key={name} size={96} photo={photo} hue={hue} kind="culture" alt={name} />)}</div>
      <Rubber />
      <div {...barwa(232)} style={{ height: 220 }}><Okno className="demo-alive" photo="winyle-1" cut={null} home={({ w, h }) => ({ x: w / 2 - 90, y: 6, w: 180, h: h - 12 })} glow alive /></div>
      <div {...barwa(91)} style={{ position: 'relative', height: 420, background: 'var(--full)', overflow: 'hidden', borderRadius: 'var(--r-card)' }}>
        <Okno photo={BURGER} kind="restaurant" tall={1.3} open={part}><div style={{ position: 'absolute', left: 20, right: 20, bottom: 20 }}><Nazwa max={96}>Mlask</Nazwa></div></Okno>
      </div>
      <Button onPress={() => { part.tune(open ? SPRINGS.shrink : SPRINGS.grow).to(open ? 0 : 1); setOpen(!open); }}>{open ? 'Zamknij' : 'Otwórz'}</Button>
      {three.map(([name, photo, hue]) => (
        <div key={name} {...barwa(hue)} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {[0, 0.3, 0.6, 1].map((at) => <div key={at} style={{ height: 180, overflow: 'hidden', background: 'var(--glow)', borderRadius: 14 }}><Okno photo={photo} kind="culture" open={at} tall={1.4} /></div>)}
        </div>
      ))}
    </Screen>
  );
}
