/** The long way down: every floor is a sheet of its own colour, and the next sheet slides over it together with its floor. */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { barwa, type Barwa } from '../theme/tokens';
import { cutOf, type Edge } from './brzeg';
import { watchSize } from './okno/watch';

export type { Edge } from './brzeg';

interface Light {
  node: HTMLElement;
  /** As long as the floor; its sheet sticks to the top of the screen on the way. */
  way: HTMLElement;
  hue: Barwa | null;
  edge: Edge | undefined;
  top: number;
}
interface Way {
  add(node: HTMLElement, hue: Barwa | null, edge: Edge | undefined): () => void;
}
const WayContext = createContext<Way | null>(null);

export interface PietraProps {
  children: ReactNode;
  /** The hue the reader is on now: for the field of the menu (`useLight` of the shell). `null` over a floor without its own light. */
  onHue?(hue: Barwa | null): void;
  /**
   * What stands over the scroll at the top (a town, the search) keeps a strip of the colour under itself, so letters do not run
   * through letters. A hue: that of the first floor, when its own sheet lies under something.
   */
  veil?: Barwa | true;
  className?: string;
}

/** The round corners of a sheet, as in `.pietra-sky i`: a sheet that has arrived stands this much higher, so they are not seen. */
const CORNER = 34;
/** Whose colour the menu takes: that of the floor which holds the lower part of the screen, where the menu stands. */
const HOLDS = 0.66;

/**
 * Put it inside a `Screen scroll`; its children are `<Pietro hue={…}>`. The sheets only move, so two colours are never mixed:
 * lime over sky would be mint, orange over sky a grey, wherever the finger stops. Each sheet sticks by itself (`position: sticky`):
 * the phone moves it together with the page, and no script runs while a finger scrolls.
 */
export function Pietra({ children, onHue, veil, className }: PietraProps) {
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const floors = useRef<Light[]>([]);
  const tell = useRef(onHue);
  tell.current = onHue;
  const first = veil === undefined || veil === true ? null : veil;
  const firstKey = first === null ? '' : JSON.stringify(barwa(first));
  const own = useRef(first);
  own.current = first;
  const again = useRef<() => void>(() => {});
  const [way] = useState<Way>(() => ({
    add(node, hue, edge) {
      const way = document.createElement('b');
      const sheet = way.appendChild(document.createElement('i'));
      trim(sheet, edge);
      dye(sheet, hue);
      const one: Light = { node, way, hue, edge, top: 1e6 };
      floors.current.push(one);
      floors.current.sort((a, b) => (a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      sky.current?.replaceChildren(...floors.current.map((floor) => floor.way));
      again.current();
      return () => {
        floors.current = floors.current.filter((other) => other !== one);
        way.remove();
        again.current();
      };
    },
  }));
  useLayoutEffect(() => {
    const el = root.current;
    const view = el?.closest<HTMLElement>('.k-view');
    const under = sky.current;
    if (!el || !view || !under) return;
    under.replaceChildren(...floors.current.map((floor) => floor.way));
    let hue: Barwa | null | undefined;
    let high = view.clientHeight;
    let tall = 0;
    let shown = '';
    const shade = (y: number) => {
      const [over, below] = (strip.current?.children ?? []) as unknown as [HTMLElement?, HTMLElement?];
      if (!over || !below) return;
      const all = floors.current;
      const at = Math.max(0, all.findLastIndex(({ top }, i) => i > 0 && top <= y));
      const next = all[at + 1];
      const cut = next && next.top - y < tall ? Math.round(next.top - y) : null;
      const now = `${at} ${cut} ${y > 6}`;
      if (now === shown) return;
      shown = now;
      strip.current!.toggleAttribute('data-on', y > 6);
      dye(over, at || own.current === null ? (all[at]?.hue ?? null) : own.current);
      over.style.clipPath = cut === null ? '' : `inset(0 0 ${Math.max(0, tall - cut - CORNER)}px)`;
      below.hidden = cut === null;
      if (cut === null || !next) return;
      dye(below, next.hue);
      trim(below, next.edge);
      Object.assign(below.style, { transform: `translateY(${cut}px)`, height: `${tall - cut}px` });
    };
    const shine = () => {
      const y = view.scrollTop;
      shade(y);
      const now = floors.current.findLast(({ top }) => y + high * HOLDS > top)?.hue ?? null;
      if (now !== hue) tell.current?.((hue = now));
    };
    const lay = () => {
      high = view.clientHeight;
      const { top, bottom } = el.getBoundingClientRect();
      const zero = view.getBoundingClientRect().top - view.scrollTop;
      tall = (strip.current?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
      const all = floors.current;
      for (const floor of all) floor.top = floor.node.getBoundingClientRect().top - zero;
      const { paddingTop, paddingBottom } = getComputedStyle(view);
      // A browser measures what sticks from the inside of the padding.
      under.style.setProperty('--pad', paddingTop);
      const end = Math.max(high, bottom - zero + parseFloat(paddingBottom));
      // Only as much as the page has: a sheet sticking out below would make it longer.
      under.style.height = `${end}px`;
      all.forEach((floor, i) => {
        const from = i ? floor.top : Math.min(0, top - zero) - CORNER;
        const next = all[i + 1]?.top;
        // It stays until the next one has covered the whole screen, its corners too.
        Object.assign(floor.way.style, { top: `${from}px`, height: `${(next ?? end) + high + 2 * CORNER - from}px` });
      });
      shown = '';
      shine();
    };
    again.current = lay;
    lay();
    const offs = [watchSize(el, lay), watchSize(view, lay)];
    view.addEventListener('scroll', shine, { passive: true });
    return () => {
      offs.forEach((off) => off());
      view.removeEventListener('scroll', shine);
      again.current = () => {};
    };
  }, []);
  const veiled = veil !== undefined;
  useEffect(() => again.current(), [firstKey, veiled]);
  return (
    <WayContext value={way}>
      <div ref={sky} className="pietra-sky" aria-hidden="true" />
      {veiled ? <div ref={strip} className="pietra-veil" aria-hidden="true"><i /><i hidden /></div> : null}
      <div ref={root} className={`pietra ${className ?? ''}`}>{children}</div>
    </WayContext>
  );
}
/** Without an edge of its own a sheet is a card with round corners. */
function trim(sheet: HTMLElement, edge: Edge | undefined): void {
  if (edge) sheet.dataset.edge = edge;
  else delete sheet.dataset.edge;
  sheet.style.setProperty('--cut', edge ? cutOf(edge) : '');
}
function dye(sheet: HTMLElement, hue: Barwa | null): void {
  if (hue !== null) for (const [name, value] of Object.entries(barwa(hue))) sheet.setAttribute(name, String(value));
  sheet.toggleAttribute('data-bare', hue === null);
}

export interface PietroProps {
  children: ReactNode;
  /** Its light. Without it the ground of the screen is seen. */
  hue?: Barwa;
  title?: string;
  /** At the right of the heading. */
  aside?: ReactNode;
  /** As high as the screen, so the heading of the next floor just looks out. Default: yes. */
  full?: boolean;
  /** Two neighbours should not be cut the same way. */
  edge?: Edge;
  id?: string;
}

/** One floor: a heading as wide as the poster of the wall, and one thing to do. */
export function Pietro({ children, hue, title, aside, full = true, edge, id }: PietroProps) {
  const el = useRef<HTMLElement>(null);
  const way = useContext(WayContext);
  const kept = useRef(hue);
  kept.current = hue;
  const key = hue === undefined ? null : JSON.stringify(barwa(hue));
  useEffect(() => (el.current && way ? way.add(el.current, kept.current ?? null, edge) : undefined), [way, key, edge]);
  return (
    <section ref={el} id={id} className="pietro" data-full={full || undefined} data-cut={edge} {...(hue !== undefined && barwa(hue))} aria-label={title}>
      {title ? <Naglowek aside={aside}>{title}</Naglowek> : null}
      {children}
    </section>
  );
}

/** The heading of a floor: 37, 42 or 46 px with the phone; longer words get narrower letters, never a third line. */
export const Naglowek = ({ children, aside, as: Tag = 'h2' }: { children: string; aside?: ReactNode; as?: 'h1' | 'h2' }) => (
  <div className="naglowek-row">
    <Tag className="naglowek" data-long={children.length > 14 || undefined}>{children}</Tag>
    {aside}
  </div>
);
