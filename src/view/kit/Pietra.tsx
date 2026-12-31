/** The long way down: every floor is a sheet of its own colour, and the next sheet slides over it together with its floor. */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { barwa, type Barwa } from '../theme/tokens';
import { watchSize } from './okno/watch';

interface Light {
  node: HTMLElement;
  sheet: HTMLElement;
  hue: Barwa | null;
  top: number;
  /** Where its edge stands on the screen, in pixels. */
  seen: number;
}
/** How the sheet is cut at the top. By itself: a card with round corners. */
export type Edge = 'wave' | 'ticket' | 'arc' | 'torn' | 'steps' | 'tilt';
interface Way {
  add(node: HTMLElement, hue: Barwa | null, edge: Edge | undefined): () => void;
}
const WayContext = createContext<Way | null>(null);

export interface PietraProps {
  children: ReactNode;
  /** The hue the reader is on now: for the field of the menu (`useLight` of the shell). `null` over a floor without its own light. */
  onHue?(hue: Barwa | null): void;
  /** The element that scrolls. By itself the nearest `Screen`. */
  className?: string;
}

/** The round corners of a sheet, as in `.pietra-sky > i`: a sheet that has arrived stands this much higher, so they are not seen. */
const CORNER = 34;
/** Whose colour the menu takes: that of the floor which holds the lower part of the screen, where the menu stands. */
const HOLDS = 0.66;

/**
 * Put it inside a `Screen scroll`; its children are `<Pietro hue={…}>`. The sheets only move, so two colours are never mixed:
 * lime over sky would be mint, orange over sky a grey, wherever the finger stops.
 */
export function Pietra({ children, onHue, className }: PietraProps) {
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const floors = useRef<Light[]>([]);
  const tell = useRef(onHue);
  tell.current = onHue;
  const again = useRef<() => void>(() => {});
  const [way] = useState<Way>(() => ({
    add(node, hue, edge) {
      const sheet = document.createElement('i');
      if (edge) sheet.dataset.edge = edge;
      if (hue !== null) for (const [name, value] of Object.entries(barwa(hue))) sheet.setAttribute(name, String(value));
      else sheet.dataset.bare = '';
      const one: Light = { node, sheet, hue, top: 1e6, seen: NaN };
      floors.current.push(one);
      floors.current.sort((a, b) => (a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      sky.current?.replaceChildren(...floors.current.map((floor) => floor.sheet));
      again.current();
      return () => {
        floors.current = floors.current.filter((other) => other !== one);
        sheet.remove();
        again.current();
      };
    },
  }));
  useLayoutEffect(() => {
    const el = root.current;
    const view = el?.closest<HTMLElement>('.k-view');
    if (!el || !view || !sky.current) return;
    sky.current.replaceChildren(...floors.current.map((floor) => floor.sheet));
    let hue: Barwa | null | undefined;
    let high = view.clientHeight;
    const shine = () => {
      const y = view.scrollTop;
      const all = floors.current;
      const at = all.map(({ top }, i) => (i ? Math.max(-CORNER, Math.round(top - y)) : -CORNER));
      all.forEach((floor, i) => {
        // Under the screen still, or under the next sheet already.
        const out = at[i]! >= high + CORNER || (at[i + 1] ?? 0) <= -CORNER;
        const seen = out ? 1e6 : at[i]!;
        if (seen === floor.seen) return;
        floor.seen = seen;
        floor.sheet.style.visibility = out ? 'hidden' : 'visible';
        if (!out) floor.sheet.style.transform = `translateY(${seen}px)`;
      });
      const now = all.findLast(({ top }) => y + high * HOLDS > top)?.hue ?? null;
      if (now !== hue) tell.current?.((hue = now));
    };
    const lay = () => {
      high = view.clientHeight;
      const zero = view.getBoundingClientRect().top - view.scrollTop;
      for (const floor of floors.current) {
        floor.top = floor.node.getBoundingClientRect().top - zero;
        floor.seen = NaN;
      }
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
  return (
    <WayContext value={way}>
      <div ref={sky} className="pietra-sky" aria-hidden="true" />
      <div ref={root} className={`pietra ${className ?? ''}`}>{children}</div>
    </WayContext>
  );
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
