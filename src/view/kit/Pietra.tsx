/** The long way down: every floor has its own light, and the light of the next one comes over it while the page is scrolled. */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { smooth } from '../motion/spring';
import { barwa, type Barwa } from '../theme/tokens';
import { watchSize } from './okno/watch';

interface Light {
  node: HTMLElement;
  sheet: HTMLElement;
  hue: Barwa | null;
  top: number;
  seen: number;
}
interface Way {
  add(node: HTMLElement, hue: Barwa | null): () => void;
}
const WayContext = createContext<Way | null>(null);

export interface PietraProps {
  children: ReactNode;
  /** The hue the reader is on now: for the field of the menu (`useLight` of the shell). `null` over a floor without its own light. */
  onHue?(hue: Barwa | null): void;
  /** The element that scrolls. By itself the nearest `Screen`. */
  className?: string;
}

/** When the next floor is this high on the screen its colour begins, and how long it takes, in parts of the screen. */
const BEGINS = 0.62;
const TAKES = 0.44;

/**
 * Put it inside a `Screen scroll`; its children are `<Pietro hue={…}>`. Only the opacity of still sheets changes, so a
 * colour never jumps and nothing is painted again.
 */
export function Pietra({ children, onHue, className }: PietraProps) {
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const floors = useRef<Light[]>([]);
  const tell = useRef(onHue);
  tell.current = onHue;
  const again = useRef<() => void>(() => {});
  const [way] = useState<Way>(() => ({
    add(node, hue) {
      const sheet = document.createElement('i');
      if (hue !== null) for (const [name, value] of Object.entries(barwa(hue))) sheet.setAttribute(name, String(value));
      else sheet.dataset.bare = '';
      const one: Light = { node, sheet, hue, top: 1e6, seen: -1 };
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
      const at = all.map(({ top }, i) => (i ? smooth(y + high * BEGINS - top, 0, high * TAKES) : 1));
      all.forEach((floor, i) => {
        const seen = (at[i + 1] ?? 0) >= 1 ? 0 : at[i]!;
        if (seen === floor.seen) return;
        floor.seen = seen;
        floor.sheet.style.opacity = seen.toFixed(3);
        floor.sheet.style.visibility = seen ? 'visible' : 'hidden';
      });
      const now = all.findLast(({ top }) => y + high * 0.4 > top)?.hue ?? null;
      if (now !== hue) tell.current?.((hue = now));
    };
    const lay = () => {
      high = view.clientHeight;
      const zero = view.getBoundingClientRect().top - view.scrollTop;
      for (const floor of floors.current) {
        floor.top = floor.node.getBoundingClientRect().top - zero;
        floor.seen = -1;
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
  id?: string;
}

/** One floor: a heading as wide as the poster of the wall, and one thing to do. */
export function Pietro({ children, hue, title, aside, full = true, id }: PietroProps) {
  const el = useRef<HTMLElement>(null);
  const way = useContext(WayContext);
  const kept = useRef(hue);
  kept.current = hue;
  const key = hue === undefined ? null : JSON.stringify(barwa(hue));
  useEffect(() => (el.current && way ? way.add(el.current, kept.current ?? null) : undefined), [way, key]);
  return (
    <section ref={el} id={id} className="pietro" data-full={full || undefined} {...(hue !== undefined && barwa(hue))} aria-label={title}>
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
