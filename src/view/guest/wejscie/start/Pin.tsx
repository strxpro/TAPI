/** The pin itself, on the glass: one element, moved by its springs. */
import { useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { PIN, pinPath } from '../../../kit';
import { onDraw } from '../../../motion';
import { barwa } from '../../../theme';
import type { Held } from './held';

/** The "t" of the sign, inside a pin 100 wide. */
export const T = 'M31 44V37C31 35.6 32 34.6 33.4 34.6H39.2C40.4 34.6 41.2 33.8 41.2 32.6V20.6C41.2 19.2 42.2 18.2 43.6 18.2H53.2C54.6 18.2 55.6 19.2 55.6 20.6V32.6C55.6 33.8 56.4 34.6 57.6 34.6H66.6C68 34.6 69 35.6 69 37V44C69 45.4 68 46.4 66.6 46.4H57.6C56.4 46.4 55.6 47.2 55.6 48.4V58.4C55.6 62.8 57.8 64.8 62 64.8C64 64.8 65.4 64.4 66.8 63.8C68.2 63.2 69.4 64 69.4 65.4V73.4C69.4 74.6 68.8 75.4 67.6 75.9C65 77 62.2 77.6 58.6 77.6C47.6 77.6 41.2 71.4 41.2 60.2V48.4C41.2 47.2 40.4 46.4 39.2 46.4H33.4C32 46.4 31 45.4 31 44Z';

/** `onPlay`: a keyboard or a screen reader has no finger to drag with. */
export function PinView({ held, label, onPlay, onPointerDown }: { held: Held; label: string; onPlay(): void; onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void }) {
  const el = useRef<HTMLButtonElement>(null);
  // Before the first picture, or it would be seen for a moment in the corner of the glass.
  useLayoutEffect(() => {
    const draw = () => {
      if (!el.current) return;
      const [x, y, w] = [held.x.p, held.y.p, Math.max(0, held.s.p)];
      const k = w / 100;
      el.current.style.willChange = held.still ? '' : 'transform';
      el.current.style.visibility = w > 1 ? 'visible' : 'hidden';
      // Turned around its middle: around its corner it would swing over the edge of the glass.
      el.current.style.transform = `translate(${(x - 50).toFixed(1)}px,${(y - 50 * PIN).toFixed(1)}px) rotate(${held.turn.p.toFixed(2)}deg) scale(${k.toFixed(4)})`;
    };
    draw();
    return onDraw(draw);
  }, [held]);
  return (
    <button ref={el} type="button" className="ws-pin" {...barwa(92)} aria-label={label} onPointerDown={onPointerDown} onClick={(event) => { if (event.detail === 0) onPlay(); }}>
      <svg viewBox={`0 0 100 ${100 * PIN}`} aria-hidden="true"><path d={pinPath(100)} /><path className="ws-pin-t" d={T} /></svg>
    </button>
  );
}
