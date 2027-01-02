/** Small pictures drawn a few at a time, first the ones at the top: a grid of faces never holds the finger up. */
import { useEffect, useRef, useState } from 'react';

const AT_ONCE = 5;
/** A breath between two handfuls, ms: one frame. */
const BREATH = 16;

/** `key` names what they all show; until a new one is drawn, the old one stays in its place. */
export function useDrawn(key: string, count: number, draw: (n: number) => string): readonly (string | undefined)[] {
  const [drawn, setDrawn] = useState<readonly (string | undefined)[]>([]);
  const hand = useRef(draw);
  hand.current = draw;
  useEffect(() => {
    let timer = 0;
    const from = (start: number) => {
      const some = Array.from({ length: Math.min(AT_ONCE, count - start) }, (_, i) => hand.current(start + i));
      setDrawn((old) => Array.from({ length: count }, (_, n) => some[n - start] ?? old[n]));
      if (start + AT_ONCE < count) timer = window.setTimeout(from, BREATH, start + AT_ONCE);
    };
    timer = window.setTimeout(from, 0, 0);
    return () => clearTimeout(timer);
  }, [key, count]);
  return drawn;
}
