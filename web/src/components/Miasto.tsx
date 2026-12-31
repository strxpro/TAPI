'use client';

import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '@tapi/kit/icons';
import m from '@/styles/miasto.module.css';

export interface Slide {
  id: string;
  name: string;
  /** "Kawiarnia, otwarte do 18:00" */
  note: string;
  href: string;
  /** Its colours, from lib/barwa.ts. */
  paint: CSSProperties;
  window: ReactNode;
  sign: ReactNode;
}
interface Props {
  slides: Slide[];
  /** Width of the longest name in em: all names of the list have one size. */
  em: number;
  title: ReactNode;
  children: ReactNode;
  words: { pick: string; enter: string };
}

/** Before this many px nobody knows whether the finger scrolls the page or pushes the window. */
const DECIDE = 8;

/**
 * The first screen: the window on the left, the names on the right. A name or a push of the window brings the next place,
 * and its colour floods the page out of the window in two waves. A flood lies on the one before, so any number of them
 * can be on the way at once and nothing waits for an animation.
 */
export function Miasto({ slides, em, title, children, words }: Props) {
  const [at, setAt] = useState(0);
  const [floods, setFloods] = useState<{ key: number; slide: number }[]>([]);
  const next = useRef(1);
  const stage = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number; t: number; on: boolean; moved: boolean } | null>(null);
  const pushed = useRef(false);

  const go = (to: number): void => {
    const slide = (to + slides.length) % slides.length;
    if (slide === at) return;
    setAt(slide);
    setFloods((before) => [...before.slice(-2), { key: next.current++, slide }]);
  };
  const lean = (x: number, held: boolean): void => {
    const el = stage.current;
    if (!el) return;
    el.style.setProperty('--push', `${x}px`);
    el.toggleAttribute('data-held', held);
  };
  const down = (event: PointerEvent): void => {
    if (event.button) return;
    pushed.current = false;
    grip.current = { x: event.clientX, y: event.clientY, t: event.timeStamp, on: false, moved: false };
  };
  const move = (event: PointerEvent<HTMLDivElement>): void => {
    const g = grip.current;
    if (!g) return;
    const [dx, dy] = [event.clientX - g.x, event.clientY - g.y];
    if (!g.on) {
      if (Math.hypot(dx, dy) < DECIDE) return;
      if (Math.abs(dy) > Math.abs(dx)) { grip.current = null; return; }
      g.on = true;
      g.x = event.clientX;
      pushed.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    lean(event.clientX - g.x, true);
  };
  const up = (event: PointerEvent<HTMLDivElement>): void => {
    const g = grip.current;
    grip.current = null;
    if (!g?.on) return;
    const dx = event.clientX - g.x;
    const speed = dx / Math.max(1, event.timeStamp - g.t);
    lean(0, false);
    if (event.type !== 'pointercancel' && (Math.abs(dx) > event.currentTarget.offsetWidth * 0.24 || Math.abs(speed) > 0.45)) go(at + (dx < 0 ? 1 : -1));
  };
  const click = (event: MouseEvent): void => { if (pushed.current) event.preventDefault(); };
  const keys = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const to = (at + step + slides.length) % slides.length;
    go(to);
    event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus();
  };
  const now = slides[at];

  return (
    <section className={m.miasto} data-hue="" style={now?.paint}>
      <div className={m.ground} data-hue="" style={slides[0]?.paint} aria-hidden="true" />
      {floods.map(({ key, slide }) => <div key={key} className={m.flood} data-hue="" style={slides[slide]?.paint} aria-hidden="true"><i /><i /></div>)}
      <div className={m.in}>
        <h1 className={m.title}>{title}</h1>
        {now && (
          <>
            <div ref={stage} className={m.stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={click} onDragStart={(event) => event.preventDefault()}>
              {slides.map((slide, i) => (
                <a key={slide.id} className={m.window} href={slide.href} data-at={i === at ? 'on' : (i - at + slides.length) % slides.length <= slides.length / 2 ? 'next' : 'before'} data-hue="" style={slide.paint} aria-label={`${words.enter}: ${slide.name}`} aria-hidden={i !== at} tabIndex={i === at ? 0 : -1}>
                  {slide.window}
                </a>
              ))}
            </div>
            <div className={m.side}>
            <div className={m.names} role="tablist" aria-orientation="vertical" aria-label={words.pick} style={{ '--em': em } as CSSProperties} onKeyDown={keys}>
              {slides.map((slide, i) => (
                <button key={slide.id} type="button" role="tab" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => go(i)}>
                  <span>{slide.name}</span>
                </button>
              ))}
            </div>
            <a className={m.enter} href={now.href}>{now.sign}<span key={now.id}>{now.note}</span><Icon name="arrow" size={18} weight={2.6} /></a>
            </div>
          </>
        )}
        <div className={m.low}>{children}</div>
      </div>
    </section>
  );
}
