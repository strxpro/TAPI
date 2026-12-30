/** "tapi" with the pin for a dot. With `draw` it writes itself: the letters one after another, then the pin drops. */
import type { CSSProperties } from 'react';
import './logo.css';

/** [path, starts at, takes], seconds of the original drawing. `--k` on any element around makes it faster. */
const STROKES = [
  ['M20 8V38c0 7 4 10 10 10', 0.06, 0.46],
  ['M10 20H31', 0.36, 0.28],
  ['M44 37a11 11 0 1022 0a11 11 0 10-22 0', 0.26, 0.62],
  ['M66 27V48', 0.58, 0.3],
  ['M88 37a11 11 0 1022 0a11 11 0 10-22 0', 0.48, 0.62],
  ['M88 27V60', 0.8, 0.34],
  ['M133 30V48', 0.92, 0.3],
] as const;

export const when = (at: number, takes: number): CSSProperties => ({ '--at': at, '--takes': takes }) as CSSProperties;

export function Logo({ width, draw = false }: { width: number; draw?: boolean }) {
  return (
    <svg className="logo" data-draw={draw || undefined} width={width} height={(width * 69) / 152} viewBox="0 -5 152 69" fill="none" role="img" aria-label="tapi">
      <g stroke="currentColor" strokeWidth="9" strokeLinecap="round">
        {STROKES.map(([d, at, takes]) => <path key={d} className="logo-line" pathLength="100" d={d} style={when(at, takes)} />)}
      </g>
      <g className="logo-pin" style={when(1.12, 0.62)}>
        <path className="logo-pin-body" d="M133 -1a11 11 0 0111 11c0 7.6-11 12-11 12s-11-4.4-11-12a11 11 0 0111-11z" />
        <circle className="logo-pin-hole" cx="133" cy="10" r="4.6" />
      </g>
    </svg>
  );
}
