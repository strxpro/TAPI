/** Once a year: the ice over the town cracks, turns into the colours of all its places and flies up; then one sentence. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { VenueKind } from '../../../api/contract';
import { useT } from '../../../i18n/core';
import { feel } from '../../../kit';
import { plateAt } from '../../../map/ice';
import { calm } from '../../../motion';
import { barwa } from '../../../theme';
import { copy } from './copy';
import { play } from './sheet';
import { wished } from './year';
import './rok.css';

/** ms: first one sees the town as it always is; the sentence can be read twice; it takes this long to go. */
const [BEFORE, STAYS, GOES] = [420, 6_500, 320];
/** Four plates of the map as they are, the roundest ones, each in the colour of a kind. */
const TILES: readonly (readonly [i: number, j: number, kind: VenueKind])[] = [[0, 3, 'sweets'], [9, 2, 'other'], [5, 14, 'culture'], [0, 14, 'restaurant']];
const cut = (i: number, j: number): string => {
  const { rim } = plateAt(i, j);
  const [xs, ys] = [rim.filter((_, k) => k % 2 === 0), rim.filter((_, k) => k % 2 === 1)];
  const [left, top, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  return `polygon(${xs.map((x, k) => `${(((x - left) / w) * 100).toFixed(1)}% ${(((ys[k]! - top) / h) * 100).toFixed(1)}%`).join(',')})`;
};

/** `low`: where the bar at the bottom begins, px. */
export default function Show({ year, low, onEnd }: { year: number; low: number; onEnd(): void }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const ice = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const [wish, setWish] = useState(calm);
  const [gone, setGone] = useState(false);

  useLayoutEffect(() => {
    if (calm()) return;
    const [room, tip] = [box.current!.getBoundingClientRect(), box.current!.parentElement?.querySelector('.od-spot')?.getBoundingClientRect()];
    const y = Math.min(low - 190, Math.max(low * 0.4, tip ? tip.bottom - room.top : 0));
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      stop = play({ ice: ice.current!, air: air.current!, place: { w: room.width, h: room.height, top: y - room.height * 0.13, hit: { x: room.width / 2, y } }, wish: () => setWish(true), over: () => {} });
    }, BEFORE);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
    // It plays once, for the screen as it was found.
  }, []);
  useEffect(() => {
    if (!wish) return;
    // Whoever has gone before the end will see it the next time.
    wished(year);
    const lands = setTimeout(() => feel('stempel'), calm() ? 0 : 260);
    const leaves = setTimeout(() => setGone(true), STAYS);
    return () => { clearTimeout(lands); clearTimeout(leaves); };
  }, [wish, year]);
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(onEnd, GOES);
    return () => clearTimeout(timer);
  }, [gone, onEnd]);

  return (
    <div ref={box} className="ny">
      <canvas ref={ice} aria-hidden="true" />
      <canvas ref={air} aria-hidden="true" />
      <p className="k-sr" role="status">{wish ? `${year}. ${t('wish')}` : ''}</p>
      {wish ? (
        <button type="button" className="ny-card" data-gone={gone || undefined} style={{ bottom: `calc(100% - ${low}px + 16px)` }} aria-label={t('close')} onClick={() => { feel('dotyk'); setGone(true); }}>
          <span className="ny-year" aria-hidden="true">
            {String(year).split('').map((digit, k) => {
              const [i, j, kind] = TILES[k % TILES.length]!;
              return <i key={k} style={{ '--k': k } as CSSProperties}><u style={{ clipPath: cut(i, j) }} /><b data-theme="light" {...barwa(kind)} style={{ clipPath: cut(i, j) }}><span style={{ clipPath: cut(i, j) }}>{digit}</span></b></i>;
            })}
          </span>
          <span className="ny-wish" aria-hidden="true">{t('wish')}</span>
        </button>
      ) : null}
    </div>
  );
}
