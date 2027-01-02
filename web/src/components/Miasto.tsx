'use client';

import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '@tapi/kit/icons';
import m from '@/styles/miasto.module.css';

export interface Slide {
  id: string;
  name: string;
  href: string;
  /** Its colours, from lib/barwa.ts. */
  paint: CSSProperties;
  window: ReactNode;
  sign: ReactNode;
}
interface Props {
  slides: Slide[];
  title: readonly [before: string, word: string];
  /** Width of the word in em. */
  em: number;
  children: ReactNode;
  words: { next: string; enter: string };
}

/** Before this many px nobody knows whether the finger scrolls the page or pushes the pin. */
const DECIDE = 8;

/**
 * The first screen is the sign of the app in large: the pin stands as the dot over the „i” of the word, with a place in
 * it. A tap (the title asks for one) or a push brings the next place, and its colour floods the page from under the
 * finger in two waves. A flood lies on the one before, so any number of them can be on the way and nothing waits.
 */
export function Miasto({ slides, title: [before, word], em, children, words }: Props) {
  const [at, setAt] = useState(0);
  const [floods, setFloods] = useState<{ key: number; slide: number; x: number; y: number }[]>([]);
  const key = useRef(1);
  const page = useRef<HTMLElement>(null);
  const pin = useRef<HTMLButtonElement>(null);
  const grip = useRef<{ x: number; y: number; t: number; on: boolean } | null>(null);
  const pushed = useRef(false);

  const go = (by: 1 | -1, x: number, y: number): void => {
    if (slides.length < 2) return;
    const slide = (at + by + slides.length) % slides.length;
    const top = page.current?.getBoundingClientRect().top ?? 0;
    setAt(slide);
    setFloods((all) => [...all.slice(-2), { key: key.current++, slide, x, y: y - top }]);
  };
  const lean = (x: number, held: boolean): void => {
    pin.current?.style.setProperty('--push', `${x}px`);
    pin.current?.toggleAttribute('data-held', held);
  };
  const down = (event: PointerEvent): void => {
    if (event.button) return;
    pushed.current = false;
    grip.current = { x: event.clientX, y: event.clientY, t: event.timeStamp, on: false };
  };
  const move = (event: PointerEvent<HTMLElement>): void => {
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
  const up = (event: PointerEvent<HTMLElement>): void => {
    const g = grip.current;
    grip.current = null;
    if (!g?.on) return;
    const dx = event.clientX - g.x;
    const speed = dx / Math.max(1, event.timeStamp - g.t);
    lean(0, false);
    if (event.type !== 'pointercancel' && (Math.abs(dx) > event.currentTarget.offsetWidth * 0.24 || Math.abs(speed) > 0.45)) go(dx < 0 ? 1 : -1, event.clientX, event.clientY);
  };
  /** The keyboard has no place on the screen: then the colour comes out of the middle of the pin. */
  const click = (event: MouseEvent<HTMLElement>): void => {
    if (pushed.current) { pushed.current = false; return; }
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    go(1, event.detail ? event.clientX : left + width / 2, event.detail ? event.clientY : top + height / 2);
  };
  const now = slides[at];

  return (
    <section ref={page} className={m.miasto} data-hue="" style={{ ...now?.paint, '--em': em, '--drop': /[gjpqy]/.test(word) ? 0.19 : 0, '--n': before.length } as CSSProperties}>
      <div className={m.ground} data-hue="" style={slides[0]?.paint} aria-hidden="true" />
      {floods.map(({ key: id, slide, x, y }) => <div key={id} className={m.flood} data-hue="" style={{ ...slides[slide]?.paint, '--x': `${x}px`, '--y': `${y}px` } as CSSProperties} aria-hidden="true"><i /><i /></div>)}
      <div className={m.in} data-accent={/[^a-z]$/.test(word) ? '' : undefined}>
        <h1 className={m.title}>{before} <span>{word}</span></h1>
        {now && (
          <a className={m.enter} href={now.href} aria-label={`${words.enter}: ${now.name}`}>
            <span key={now.id} className={m.enterIn}>{now.sign}<b>{now.name}<Icon name="arrow" size={18} weight={2.8} /></b></span>
          </a>
        )}
        <div className={m.word}>
          <span aria-hidden="true">{word.charAt(0)}</span>
          <span className={m.i}>
            <span aria-hidden="true">{word.charAt(1)}</span>
            {now && (
              <button ref={pin} type="button" className={m.pin} aria-label={words.next} data-still={floods.length ? undefined : ''} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click} onDragStart={(event) => event.preventDefault()}>
                {slides.map((slide, i) => <span key={slide.id} className={m.window} data-at={i === at ? 'on' : (i - at + slides.length) % slides.length <= slides.length / 2 ? 'next' : 'before'}>{slide.window}</span>)}
              </button>
            )}
          </span>
          <span aria-hidden="true">{word.slice(2)}</span>
        </div>
        <div className={m.low}>{children}</div>
      </div>
    </section>
  );
}
