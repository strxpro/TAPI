/** The way so far in one thing: the pin at the top fills up, a layer of colour for every step. It never moves; pulled down it opens into the rainbow. */
import { useEffect, useRef } from 'react';
import { PIN, pinPath } from '../../../kit';
import { onDraw, clamp, Spring, SPRINGS } from '../../../motion';
import { barwa } from '../../../theme';

const TALL = 100 * PIN;
export interface LayersProps {
  hues: readonly number[];
  /** How many layers there are now, with the part of the next one. */
  level(): number;
  size: number;
}
export function Layers({ hues, level, size }: LayersProps) {
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const latest = useRef(level);
  latest.current = level;
  useEffect(() => {
    const slosh = new Spring(0, SPRINGS.gum);
    let before = latest.current();
    const draw = () => {
      const now = latest.current();
      // What pours in makes a wave, and the wave calms down by itself.
      if (Math.abs(now - before) > 0.004) slosh.to(0, clamp(slosh.v + (now - before) * 420, -170, 170));
      before = now;
      const top = Math.ceil(now) - 1;
      hues.forEach((_, i) => {
        const path = paths.current[i];
        if (!path) return;
        const [low, high] = [i, Math.min(i + 1, now)].map((v) => TALL * (1 - (v! / hues.length) * 0.96 - 0.02)) as [number, number];
        path.style.visibility = now > i ? 'visible' : 'hidden';
        if (now <= i) return;
        const lean = i === top ? clamp(slosh.p, -12, 12) * 0.9 : 0;
        // Each layer goes down under the one before it: no seam between two colours.
        path.setAttribute('d', `M-4 ${(high + lean).toFixed(1)}Q25 ${(high + lean - 5 * Math.sign(lean || 1) * Math.min(1, Math.abs(lean) / 5)).toFixed(1)} 50 ${high.toFixed(1)}T104 ${(high - lean).toFixed(1)}V${(low + 1.5).toFixed(1)}H-4Z`);
      });
    };
    draw();
    return onDraw(draw);
  }, [hues]);
  return (
    <svg className="ws-layers" width={size} height={size * PIN} viewBox={`-6 -6 112 ${TALL + 12}`} aria-hidden="true">
      <clipPath id="ws-layers"><path d={pinPath(100)} /></clipPath>
      <path className="ws-layers-in" d={pinPath(100)} />
      <g clipPath="url(#ws-layers)">{hues.map((hue, i) => <path key={i} ref={(el) => { paths.current[i] = el; }} className="ws-layer-of" {...barwa(hue)} />)}</g>
      <path className="ws-layers-rim" d={pinPath(100)} />
    </svg>
  );
}
