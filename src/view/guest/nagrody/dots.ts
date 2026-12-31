/** Where the dots of a stamp stand: at even steps along a pin that is a little bigger than the window inside it. */
import { PIN, pinPts } from '../../kit/okno/shape';

export interface Dot {
  x: number;
  y: number;
}
const STEPS = 28;

/** From the point of the pin and round by the left side. `x` and `y` are px from the corner of the inner pin. */
export function dotsAround(width: number, gap: number, count: number): Dot[] {
  const w = width + 2 * gap;
  const p = pinPts({ x: -gap, y: -gap, w, h: w * PIN });
  const at = (i: number): Dot => ({ x: p[i] ?? 0, y: p[i + 1] ?? 0 });
  const way: Dot[] = [];
  const curve = (from: Dot, a: Dot, b: Dot, to: Dot) => {
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS;
      const u = 1 - t;
      const mix = (k: 'x' | 'y') => u ** 3 * from[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t ** 3 * to[k];
      way.push({ x: mix('x'), y: mix('y') });
    }
  };
  // The path of `pinPts` goes round by the left, the top and the right, and ends in the point: here it starts there.
  way.push(at(20));
  curve(at(20), at(22), at(24), at(26));
  way.push(at(0));
  curve(at(0), at(2), at(4), at(6));
  curve(at(6), at(8), at(10), at(12));
  way.push(at(14));
  curve(at(14), at(16), at(18), at(20));
  const far = [0];
  for (let i = 1; i < way.length; i++) far.push((far[i - 1] ?? 0) + Math.hypot((way[i]?.x ?? 0) - (way[i - 1]?.x ?? 0), (way[i]?.y ?? 0) - (way[i - 1]?.y ?? 0)));
  const whole = far.at(-1) ?? 0;
  let i = 1;
  return Array.from({ length: count }, (_, n) => {
    const goal = (whole * n) / count;
    while (i < way.length - 1 && (far[i] ?? 0) < goal) i++;
    const [a, b] = [way[i - 1] ?? at(20), way[i] ?? at(20)];
    const [from, to] = [far[i - 1] ?? 0, far[i] ?? 0];
    const part = to > from ? (goal - from) / (to - from) : 0;
    return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
  });
}

/** How many of them say this part. One that is not full yet is not drawn, and something is never nothing. */
export const dotsFor = (part: number, count: number): number => (part <= 0 ? 0 : part >= 1 ? count : Math.min(count - 1, Math.max(1, Math.floor(part * count))));
