import { useEffect, useRef, useState, type ReactNode } from 'react';
import { calm, clamp, onDraw, Spring } from '../../motion';
import './biznes.css';

const POINTS = 14;

/**
 * A block that is full to `share` (0–1) of its height. The surface waves only while it moves: when the level
 * comes to rest the drawing stops too.
 */
export function Glass({ share, children }: { share: number; children: ReactNode }) {
  const full = useRef<HTMLDivElement>(null);
  const [level] = useState(() => new Spring(0, { k: 46, c: 7.5 }));
  const to = clamp(share, 0, 1);
  useEffect(() => {
    let time = 0;
    const draw = () => {
      const el = full.current;
      if (!el) return;
      const at = clamp(level.p, 0, 1);
      time += 0.09;
      const swing = calm() ? 0 : clamp(Math.abs(level.v) * 5, 0, 5);
      const line = Array.from({ length: POINTS + 1 }, (_, i) => {
        const x = i / POINTS;
        const y = (1 - at) * 100 + Math.sin(x * 9 + time * 2) * swing;
        return `${(x * 100).toFixed(1)}% ${clamp(y, 0, 100).toFixed(2)}%`;
      });
      el.style.clipPath = `polygon(${line.join(',')},100% 100%,0% 100%)`;
    };
    const off = onDraw(draw);
    if (calm()) level.set(to);
    else level.to(to);
    draw();
    return () => {
      off();
      level.stop();
    };
  }, [level, to]);
  return (
    <div className="bz-glass">
      <div>{children}</div>
      <div ref={full} className="bz-full" data-tone="flip" aria-hidden="true" style={{ clipPath: 'polygon(0 100%, 100% 100%, 0 100%)' }}>{children}</div>
    </div>
  );
}
