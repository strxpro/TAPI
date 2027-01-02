/** A hand that shows the move and steps aside as soon as somebody makes it. The only thing on the page that moves by itself. */
import type { CSSProperties } from 'react';

export function Finger({ way, word, at }: { way: 'slide' | 'tap' | 'rub'; word?: string; at?: CSSProperties }) {
  return (
    <span className="ws-finger" data-way={way} style={at} aria-hidden="true">
      <span>
        <svg viewBox="0 0 64 84" width="58" height="76"><path d="M20 47V13a7.500 7.500 0 0 1 15 0v23c0-4 2.500-6.500 6-6.500s5.500 2.300 5.800 5.500c.8-2 2.700-3 4.900-3 3.400 0 5.800 2.500 5.800 6.300V55c0 15-9 26-22 26-9.500 0-15.500-4-20-12L6.500 55.500c-1.900-3.500-.9-7 2-8.500 3-1.500 6-.5 8 2z" /></svg>
        {word ? <b>{word}</b> : null}
      </span>
    </span>
  );
}
