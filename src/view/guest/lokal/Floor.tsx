/**
 * The page of a venue is a poster that unfolds: one sheet of paper under another, each with an edge cut in its own way and with its
 * own light. A sheet swings down once, when its upper edge comes onto the screen, and from then on it is an ordinary piece of the page.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { barwa, hueFor, type Barwa } from '../../theme';
import './plakat.css';

const teeth = (count: number, one: (i: number, w: number) => string): string => Array.from({ length: count }, (_, i) => one(i, 390 / count)).join('');
/** Heights of torn paper: written down, so that a sheet is torn in the same place every time. */
const TORN = [9, 3, 12, 6, 15, 8, 2, 10, 5, 14, 7, 11, 3, 9, 16, 6, 12, 4, 8, 13, 5, 10, 2, 9, 14, 6, 11, 4, 12, 7] as const;

/** `h` high and 390 wide. What is above the line belongs to the sheet before. */
const EDGES = {
  wave: { h: 30, d: 'M0 16C42 -7 92 -5 140 11S232 36 282 18 358 -5 390 8V31H0Z' },
  /** Bitten out by the punch of a ticket. */
  holes: { h: 13, d: `M0 14V0${teeth(13, () => 'h5a10 10 0 0 0 20 0h5')}V14Z` },
  torn: { h: 18, d: `M0 19V8${TORN.map((y, i) => `L${((i + 1) * 390) / TORN.length} ${y}`).join('')}V19Z` },
  /** A hill. */
  dome: { h: 46, d: 'M0 47V46C62 15 126 0 195 0S328 15 390 46V47Z' },
  /** The flap of an envelope that hangs from the sheet above. */
  flap: { h: 58, d: 'M0 59V0L181 50Q195 57 209 50L390 0V59Z' },
  ice: { h: 34, d: 'M0 35V20L31 5 52 23 84 1 118 27 139 12 171 31 204 6 228 21 262 2 291 26 317 9 346 29 371 11 390 22V35Z' },
  /** Roofs of a town. */
  roofs: { h: 46, d: 'M0 47V30h18V16l17-14 17 14v14h22V20h30v14h10V22l22-12 22 12v12h16V12h12V4h8v8h14v20h18V24l20-16 20 16v10h14V18h32v14h12V20l19-13 19 13v12h18V47Z' },
} as const;
/** `none`: straight, for a sheet that begins with something hanging of its own. */
export type Edge = keyof typeof EDGES | 'none';

/** `plain` paper, `soft` light of the venue, `full` its paint. */
export type Paint = 'plain' | 'soft' | 'full';

export interface FloorProps {
  part: string;
  edge?: Edge;
  paint?: Paint;
  hue?: Barwa;
  className?: string;
  children: ReactNode;
}
export function Floor({ part, edge = 'wave', paint = 'plain', hue, className, children }: FloorProps) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => {
      const now = entries.at(-1);
      if (!now?.isIntersecting) return;
      // Whoever jumps into the middle of the page finds it already lying there.
      if (now.boundingClientRect.top > (now.rootBounds?.height ?? 0) * 0.3) el.dataset.swings = '';
      seen.disconnect();
    }, { threshold: 0 });
    seen.observe(el);
    const done = (event: AnimationEvent) => event.target === el && el.removeAttribute('data-swings');
    el.addEventListener('animationend', done);
    return () => {
      seen.disconnect();
      el.removeEventListener('animationend', done);
    };
  }, []);
  const cut = edge === 'none' ? null : EDGES[edge];
  return (
    <section ref={box} className={['l-part l-floor', className].filter(Boolean).join(' ')} data-part={part} data-paint={paint} data-edge={edge} {...(hue !== undefined && barwa(hue))}>
      {cut ? <svg className="l-edge" viewBox={`0 0 390 ${cut.h}`} style={{ height: cut.h }} preserveAspectRatio="none" aria-hidden="true"><path d={cut.d} /></svg> : null}
      {children}
    </section>
  );
}

/** Papers of the poster, all of them light. Lime stays with the places that are lime themselves. */
const PAPERS = [5, 37, 92, 203, 232, 293, 325] as const;
const apart = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);
/** Three small lights that are seen on this paper. */
export const lightsOn = (paper: number): number[] => [92, 325, 232, 37, 5].filter((one) => apart(one, paper) > 40).slice(0, 3);
/** The three papers that go with the colour of a venue: a neighbour, one from the side, and the opposite one. Never one that could be taken for its own. */
export function papersFor(what: Barwa): { near: number; side: number; far: number } {
  const own = hueFor(what);
  const free = PAPERS.filter((one) => apart(one, own) > 32);
  const nearest = (wanted: number, not: readonly number[]) => free.filter((one) => !not.includes(one)).sort((a, b) => Math.abs(apart(a, own) - wanted) - Math.abs(apart(b, own) - wanted))[0] ?? own;
  const far = nearest(180, []);
  const near = nearest(55, [far]);
  return { far, near, side: nearest(110, [far, near]) };
}
