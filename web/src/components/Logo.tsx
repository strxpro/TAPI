import type { CSSProperties } from 'react';
import { WORD } from '@tapi/shell/word';

const { box, parts, pin } = WORD;

/** The sign of the app, „Wycięte okno”. `drawn`: the letters stand up one after another and the pin lands on the „i”. */
export function Logo({ drawn = false }: { drawn?: boolean }) {
  const late = (wait: number) => ({ '--wait': `${wait}s` }) as CSSProperties;
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} fill="currentColor" aria-hidden="true">
      {(['t', 'a', 'p', 'i'] as const).map((letter, i) => <path key={letter} fillRule="evenodd" d={parts[letter]} {...(drawn ? { 'data-pop': '', style: late(i * 0.09) } : {})} />)}
      <path d={pin} {...(drawn ? { 'data-drop': '', style: late(0.5) } : {})} />
    </svg>
  );
}
