'use client';

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Icon, type IconName } from '@tapi/kit/icons';
import k from '@/styles/pokaz.module.css';

export interface PokazPlace {
  id: string;
  name: string;
  what: string;
  sign: ReactNode;
  window: ReactNode;
  menu: { name: string; price: string }[];
}
export interface PokazWords {
  tabs: [discover: string, near: string, scan: string];
  say: [string, string, string];
  menu: string;
  back: string;
  found: string;
  freeze: string;
  tap: string;
  points: string;
  visit: string;
  again: string;
  demo: string;
}
interface Props {
  place: PokazPlace;
  /** Places under the ice, the first one is `place`. */
  near: { id: string; name: string; paint: CSSProperties; small: ReactNode }[];
  map: ReactNode;
  stand: ReactNode;
  words: PokazWords;
  /** One paint for each screen: of the place, of the sky, of the sun. */
  paints: [CSSProperties, CSSProperties, CSSProperties];
  /** Points of a first visit, from the rules of the app. */
  points: number;
  title?: ReactNode;
  /** The phone alone, without the big words beside it. */
  bare?: boolean | undefined;
}

const ICONS: readonly IconName[] = ['pin', 'map', 'scan'];

/* ── ice: a net of crooked squares, always the same one ── */
const [COLS, ROWS] = [5, 8];
interface Floe { points: string; x: number; y: number; light: number; turn: number }
function floes(): Floe[] {
  let seed = 7;
  const next = (): number => { seed = (seed * 16_807) % 2_147_483_647; return seed / 2_147_483_647; };
  const [w, h] = [390 / COLS, 620 / ROWS];
  const net = Array.from({ length: ROWS + 1 }, (_, r) => Array.from({ length: COLS + 1 }, (_, c) => [
    c * w + (c > 0 && c < COLS ? (next() - 0.5) * w * 0.62 : 0), r * h + (r > 0 && r < ROWS ? (next() - 0.5) * h * 0.62 : 0),
  ] as const));
  const out: Floe[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const corners = [net[r]![c]!, net[r]![c + 1]!, net[r + 1]![c + 1]!, net[r + 1]![c]!];
      const [x, y] = [0, 1].map((i) => corners.reduce((sum, corner) => sum + corner[i as 0 | 1], 0) / 4) as [number, number];
      out.push({ points: corners.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' '), x, y, light: next(), turn: (next() - 0.5) * 70 });
    }
  }
  return out;
}
/** Where the places stand on the little map, in its own units. */
const SPOTS = [[128, 236], [282, 168], [246, 372], [92, 420]] as const;
/** How far around a finger the ice breaks. */
const REACH = 46;

/** A phone one can touch: open a place, break the ice of the map, tap the stand. Sample places, and nothing is saved. */
export function Pokaz({ place, near, map, stand, words, points, paints, title, bare = false }: Props) {
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(false);
  const ice = useMemo(floes, []);
  // One hole is there from the start: it shows that there is a city under the ice.
  const [broken, setBroken] = useState<ReadonlySet<number>>(() => new Set(ice.flatMap((floe, i) => (Math.hypot(floe.x - SPOTS[0][0], floe.y - SPOTS[0][1] + 24) < 62 ? [i] : []))));
  const [taps, setTaps] = useState(0);
  const field = useRef<HTMLDivElement>(null);

  const crack = (event: PointerEvent): void => {
    if (event.type === 'pointermove' && event.pointerType === 'mouse' && !event.buttons) return;
    const box = field.current?.getBoundingClientRect();
    if (!box) return;
    const [x, y] = [((event.clientX - box.left) / box.width) * 390, ((event.clientY - box.top) / box.height) * 620];
    const hit = ice.flatMap((floe, i) => (!broken.has(i) && Math.hypot(floe.x - x, floe.y - y) < REACH ? [i] : []));
    if (!hit.length) return;
    setBroken((before) => new Set([...before, ...hit]));
    if ('vibrate' in navigator && navigator.userActivation?.hasBeenActive) navigator.vibrate(8);
  };
  const found = near.filter((_, i) => {
    const [x, y] = SPOTS[i] ?? [0, 0];
    return ice.every((floe, n) => broken.has(n) || Math.hypot(floe.x - x, floe.y - y) > 40);
  });
  const show = (to: number): void => { setTab(to); if (to === tab) setOpen(false); };

  return (
    <div className={k.pokaz} data-bare={bare || undefined}>
      {!bare && paints.map((paint, i) => <div key={i} className={k.paint} data-on={i === tab || undefined} data-hue="" style={paint} aria-hidden="true" />)}
      {title}
      <div className={k.phone} data-hue="" style={paints[tab]}>
        <div className={k.glass}>
          {/* 1. a place in its window */}
          <div className={k.screen} data-on={tab === 0 || undefined} inert={tab !== 0} data-hue="" style={paints[0]}>
            <div className={k.discover}>
              <p className={k.name}>{place.name}</p>
              <p className={k.sub}>{place.sign}<span>{place.what}</span></p>
              <button type="button" className={k.open} onClick={() => setOpen(true)} aria-label={`${place.name}: ${words.menu}`} inert={open}>{place.window}</button>
            </div>
            <div className={k.card} data-open={open || undefined} inert={!open}>
              <button type="button" className={k.back} onClick={() => setOpen(false)} aria-label={words.back}><Icon name="back" size={20} weight={2.4} /></button>
              <p className={k.cardName}>{place.name}</p>
              <div className={k.sheet}>
                <p className={k.menuWord}>{words.menu}</p>
                <ul role="list">{place.menu.map((dish) => <li key={dish.name}><span>{dish.name}</span><b>{dish.price}</b></li>)}</ul>
              </div>
            </div>
          </div>

          {/* 2. the city under ice */}
          <div className={k.screen} data-on={tab === 1 || undefined} inert={tab !== 1} data-hue="" style={paints[1]}>
            <div ref={field} className={k.map} onPointerDown={crack} onPointerMove={crack}>
              {map}
              {near.map((one, i) => {
                const [x, y] = SPOTS[i] ?? [0, 0];
                return <span key={one.id} className={k.spot} data-found={found.includes(one) || undefined} data-hue="" style={{ ...one.paint, left: `${(x / 390) * 100}%`, top: `${(y / 620) * 100}%` }}>{one.small}<b>{one.name}</b></span>;
              })}
              <svg viewBox="0 0 390 620" preserveAspectRatio="none" aria-hidden="true">
                {ice.map((floe, i) => <polygon key={i} points={floe.points} data-broken={broken.has(i) || undefined} style={{ '--light': floe.light, '--turn': `${floe.turn}deg` } as CSSProperties} />)}
              </svg>
            </div>
            <p className={k.found} role="status"><b>{found.length}</b> / {near.length} <span>{words.found}</span></p>
            <button type="button" className={k.freeze} onClick={() => setBroken(new Set())} disabled={!broken.size}>{words.freeze}</button>
          </div>

          {/* 3. a tap on the stand */}
          <div className={k.screen} data-on={tab === 2 || undefined} inert={tab !== 2} data-hue="" style={paints[2]}>
            <div className={k.scan} data-tapped={taps > 0 || undefined}>
              <button type="button" className={k.stand} onClick={() => { setTaps(taps + 1); if ('vibrate' in navigator) navigator.vibrate([12, 40, 24]); }} aria-label={words.tap}>
                {taps > 0 && <span key={taps} className={k.waves}><i /><i /><i /></span>}
                {stand}
              </button>
              <div className={k.after} role="status">
                {taps > 0 ? <p key={taps} className={k.stamp}><b>+{points}</b><span>{words.points}</span></p> : <p className={k.tapWord}>{words.tap}</p>}
              </div>
              {taps > 0 && <p className={k.visit}>{words.visit}</p>}
            </div>
          </div>

          <div className={k.nav} role="tablist" aria-label={words.demo}>
            <span className={k.door} style={{ '--at': tab } as CSSProperties} aria-hidden="true" />
            {words.tabs.map((name, i) => (
              <button key={name} type="button" role="tab" aria-selected={i === tab} onClick={() => show(i)}><Icon name={ICONS[i] ?? 'pin'} size={22} weight={2} /><span>{name}</span></button>
            ))}
          </div>
        </div>
      </div>
      {!bare && (
        <div className={k.say}>
          {words.say.map((line, i) => {
            const [word = '', ...rest] = line.split('\n');
            return <button key={word} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}><b>{word}</b><span>{rest.join(' ')}</span></button>;
          })}
          <p>{words.demo}</p>
        </div>
      )}
    </div>
  );
}
