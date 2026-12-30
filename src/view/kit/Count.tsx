import { useLayoutEffect, useRef } from 'react';
import { calm, onDraw, Spring } from '../motion/spring';
import { feel, type FeelName } from '../feel/feel';
import { Word, type WordProps } from './Word';

const group = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

export interface CountProps extends Omit<WordProps, 'children' | 'lines'> {
  value: number;
  format?(value: number): string;
  /** Counts up from here when it appears. Without it the number is simply there. */
  from?: number;
  /** What the hand feels when it lands. `punkty` (with the coin) only for points that somebody has just got. */
  land?: FeelName;
}

/** A number that runs to its new value. A screen reader hears only the result. */
export function Count({ value, format = group, from, land = 'przeskok', ...word }: CountProps) {
  const box = useRef<HTMLSpanElement>(null);
  const spring = useRef<Spring | null>(null);
  spring.current ??= new Spring(from ?? value, { k: 90, c: 19 });
  const text = format(value);
  useLayoutEffect(() => {
    const s = spring.current;
    if (!s || s.p === value) return;
    if (calm()) return void s.set(value);
    // Letters keep the shape of the final number, so nothing is measured on the way.
    const span = box.current?.querySelector('.k-word > span');
    const off = onDraw(() => {
      if (span) span.textContent = s.still ? text : format(Math.max(0, Math.round(s.p)));
      if (!s.still) return;
      off();
      feel(land);
    });
    s.to(value);
    return () => {
      off();
      s.stop();
      if (span) span.textContent = text;
    };
  }, [value, text]);
  return (
    <span ref={box} className="k-count" style={{ '--grow': word.grow ?? 1 } as React.CSSProperties}>
      <Word lines={1} {...word} label={word.label ?? text}>{text}</Word>
    </span>
  );
}
