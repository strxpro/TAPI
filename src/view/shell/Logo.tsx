/**
 * The sign: the word `tapi`, or the "t" alone. The letters take the colour of the text around them.
 *
 *   <Logo width={98} />               the pin is the sun of the brand: on white, on a pale or dark ground, on a photo
 *   <Logo width={98} pin="ink" />     the pin in the colour of the letters: on a strong ground of its own colour
 *   <Mark size={48} />
 *
 * With `draw` the word stands up letter by letter and the pin lands on the "i".
 */
import type { CSSProperties } from 'react';
import { barwa } from '../theme';
import { MARK, WORD, WORD_SMALL } from './word';
import './logo.css';

type Pin = 'sun' | 'ink';
const SUN = 92;
const dress = (pin: Pin) => (pin === 'sun' ? barwa(SUN) : {});

export function Logo({ width, pin = 'sun', draw = false }: { width: number; pin?: Pin; draw?: boolean }) {
  const { box, parts, pin: piece } = (width * WORD.box.h) / WORD.box.w < 32 ? WORD_SMALL : WORD;
  return (
    <svg className="logo" data-pin={pin} data-draw={draw || undefined} width={width} height={(width * box.h) / box.w} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label="tapi">
      {(['t', 'a', 'p', 'i'] as const).map((letter, turn) => <path key={letter} className="logo-letter" style={{ '--turn': turn } as CSSProperties} fillRule="evenodd" d={parts[letter]} />)}
      <path className="logo-pin" d={piece} {...dress(pin)} />
    </svg>
  );
}

/** `size` is the height of the letter with its pin. */
export function Mark({ size, pin = 'sun' }: { size: number; pin?: Pin }) {
  return (
    <svg className="logo" data-pin={pin} width={size * 0.72} height={size} viewBox="-56 -78.2 113.4 157" role="img" aria-label="tapi">
      <path className="logo-letter" d={MARK.parts.t} />
      <path className="logo-pin" d={MARK.pin} {...dress(pin)} />
    </svg>
  );
}
