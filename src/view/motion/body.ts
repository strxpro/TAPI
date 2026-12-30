/** The outline of a block. A hit block bends its edges: arcs with flat ends, never a kink in a corner. */
import { clamp, lerp, smooth, Spring, SPRINGS } from './spring';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Corners from the top left, clockwise. `round` = as much as fits. */
export type Radii = readonly [Corner, Corner, Corner, Corner];
export type Corner = number | 'round';
export type Bend = readonly [top: number, right: number, bottom: number, left: number];
const FLAT: Bend = [0, 0, 0, 0];
/** A quarter of a circle, like `border-radius`, so nothing jumps when the outline is handed back to CSS. */
const ROUND = 1 - 0.5523;

export function outline({ x, y, w, h }: Box, radii: Radii, bend: Bend = FLAT): string {
  let [a, b, c, d] = radii.map((r) => (r === 'round' ? Math.min(w, h) / 2 : r)) as [number, number, number, number];
  const fit = Math.min(1, w / (a + b || 1), h / (b + c || 1), w / (d + c || 1), h / (a + d || 1));
  a *= fit;
  b *= fit;
  c *= fit;
  d *= fit;
  const X = x + w;
  const Y = y + h;
  const n = (...values: number[]) => values.map((v) => v.toFixed(2)).join(' ');
  const across = (from: number, to: number, at: number, by: number) => {
    const off = by * clamp(Math.abs(to - from) / 90, 0, 1);
    if (Math.abs(off) < 0.15) return `L${n(to, at)}`;
    const mid = (from + to) / 2;
    const q = (to - from) / 4;
    return `C${n(from + q, at, mid - q, at + off, mid, at + off)}C${n(mid + q, at + off, to - q, at, to, at)}`;
  };
  const down = (from: number, to: number, at: number, by: number) => {
    const off = by * clamp(Math.abs(to - from) / 90, 0, 1);
    if (Math.abs(off) < 0.15) return `L${n(at, to)}`;
    const mid = (from + to) / 2;
    const q = (to - from) / 4;
    return `C${n(at, from + q, at + off, mid - q, at + off, mid)}C${n(at + off, mid + q, at, to - q, at, to)}`;
  };
  const k = ROUND;
  return (
    `M${n(x + a, y)}${across(x + a, X - b, y, -bend[0])}C${n(X - b * k, y, X, y + b * k, X, y + b)}` +
    `${down(y + b, Y - c, X, bend[1])}C${n(X, Y - c * k, X - c * k, Y, X - c, Y)}` +
    `${across(X - c, x + d, Y, bend[2])}C${n(x + d * k, Y, x, Y - d * k, x, Y - d)}` +
    `${down(Y - d, y + a, x, -bend[3])}C${n(x, y + a * k, x + a * k, y, x + a, y)}Z`
  );
}

/** Corners on the way from a block (0) to a full screen (1). */
export const radiiBetween = (home: Radii, w: number, h: number, part: number): Radii =>
  home.map((r) => lerp(r === 'round' ? Math.min(w, h) / 2 : r, part > 0.995 ? 0 : 46, smooth(part, 0, 0.5))) as unknown as Radii;

/** Four edges that ring after a hit. */
export class Edges {
  readonly springs = [0, 1, 2, 3].map(() => new Spring(0, SPRINGS.edge)) as [Spring, Spring, Spring, Spring];
  /** Speed outwards in px/s; negative = inwards. */
  hit(top: number, right = top, bottom = top, left = right): void {
    [top, right, bottom, left].forEach((v, i) => this.springs[i]?.kick(v));
  }
  get still(): boolean {
    return this.springs.every((s) => s.still);
  }
  get bend(): Bend {
    return [this.springs[0].p, this.springs[1].p, this.springs[2].p, this.springs[3].p];
  }
}
