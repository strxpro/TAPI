import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Key, type ReactNode } from 'react';
import { calm } from '../../motion/spring';
import { lettersReady, whenLetters } from '../okno/measure';
import { watchSize } from '../okno/watch';
import type { Wielkosc } from './bands';
import { HangContext } from './Kafel';
import { Slot, Wall } from './wall';

export interface SiatkaProps {
  /**
   * `<Kafel key={…}>`, or your own component that takes `size` and gives back one `<Kafel>`. The `key` is what tells
   * the grid that a field has moved and not been replaced.
   */
  children: ReactNode;
  /** The name of the list for a screen reader. */
  label?: string;
  /** Fields come in one after another when the grid is first shown. */
  enter?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** A copy of a field that has just been taken away: it shrinks on its old place while the others close the gap. */
function goodbye(host: HTMLElement, el: HTMLElement): void {
  const { top, bottom } = el.getBoundingClientRect();
  if (calm() || bottom < 0 || top > innerHeight) return;
  const copy = el.cloneNode(true) as HTMLElement;
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.style.zIndex = '0';
  delete copy.dataset.morph;
  host.append(copy);
  const gone = copy.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.8 }], { duration: 200, easing: 'cubic-bezier(0.4, 0, 0.7, 0.2)', fill: 'forwards' });
  gone.onfinish = gone.oncancel = () => copy.remove();
}

function Peg({ slot, wall, host, children }: { slot: Slot; wall(): Wall | null; host(): HTMLElement | null; children: ReactNode }) {
  const [hung] = useState(() => ({
    slot,
    grip: {
      hold: (...held: Parameters<Wall['hold']>) => wall()?.hold(...held),
      drop: () => wall()?.drop(),
      again: () => wall()?.again(),
    },
  }));
  useLayoutEffect(() => {
    slot.placed = false;
    return () => {
      const on = host();
      if (on && slot.skin && wall()) goodbye(on, slot.skin.el);
      slot.stop();
    };
  }, [slot, wall, host]);
  return <HangContext value={hung}>{children}</HangContext>;
}

/** A living grid: fields of different sizes without holes. A new order, a filter or another size, and they glide to their new places. */
export function Siatka({ children, label, enter = true, className, style }: SiatkaProps) {
  const host = useRef<HTMLDivElement>(null);
  const letter = useRef<HTMLElement>(null);
  const wall = useRef<Wall | null>(null);
  const slots = useRef(new Map<Key, Slot>());
  const [on] = useState(() => ({ wall: () => wall.current, host: () => host.current }));
  const list = Children.toArray(children).filter(isValidElement<{ size?: Wielkosc }>);

  const order = list.map((child) => {
    const key = child.key!;
    let slot = slots.current.get(key);
    if (!slot) slots.current.set(key, (slot = new Slot()));
    slot.size = child.props.size;
    return slot;
  });

  const first = useRef(true);
  useLayoutEffect(() => {
    wall.current ??= new Wall(host.current!);
    const now = wall.current;
    now.slots = order;
    const here = new Set(order);
    for (const [key, slot] of slots.current) if (!here.has(slot)) slots.current.delete(key);
    now.arrange(first.current && !enter ? 'jump' : 'go');
    first.current = false;
  });
  useLayoutEffect(() => {
    const el = host.current!;
    let width = el.clientWidth;
    const offs = [
      watchSize(el, ({ w }) => {
        if (w === width) return;
        width = w;
        wall.current?.arrange('jump');
      }),
      // The person has changed the size of the letters on the phone.
      watchSize(letter.current!, () => wall.current?.again()),
    ];
    return () => {
      offs.forEach((off) => off());
      wall.current?.end();
      wall.current = null;
      first.current = true;
    };
  }, []);
  useEffect(() => {
    if (!lettersReady()) void whenLetters.then(() => wall.current?.arrange('jump'));
  }, []);

  return (
    <div ref={host} className={`siatka ${className ?? ''}`} style={style} {...(label && { role: 'group', 'aria-label': label })}>
      <i ref={letter} className="siatka-letter" aria-hidden="true" />
      {list.map((child, i) => <Peg key={child.key} slot={order[i]!} {...on}>{child}</Peg>)}
    </div>
  );
}
