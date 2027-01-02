/** The line of the ring of stories: its way around a pin, a sign or a circle, and the colours of its pieces. For Otoczka.tsx and for whoever draws it on a canvas. */
import { clamp } from '../motion/spring';
import type { Points } from './okno/shape';

/** Yellow, pink, sky, orange, violet, lagoon. */
const CANDY = [92, 350, 230, 40, 296, 203] as const;
/** Closer than this on the wheel two colours are one for the eye. */
const NEAR = 38;
/** More pieces than this are a dotted line. */
export const MOST = 8;

type Curve = readonly [number, number, number, number, number, number, number, number];
const flat = (p: Points, a: number, b: number): Curve => [p[a]!, p[a + 1]!, p[a]!, p[a + 1]!, p[b]!, p[b + 1]!, p[b]!, p[b + 1]!];
const bow = (p: Points, a: number): Curve => p.slice(a, a + 8) as unknown as Curve;
/** The outline begins on the right shoulder, where the button stands, and goes clockwise. */
export function outline(p: Points): Curve[] {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = bow(p, 6);
  const mid = (a: number, b: number) => (a + b) / 2;
  const [ax, ay, bx, by, cx, cy] = [mid(x0, x1), mid(y0, y1), mid(x1, x2), mid(y1, y2), mid(x2, x3), mid(y2, y3)];
  const [dx, dy, ex, ey] = [mid(ax, bx), mid(ay, by), mid(bx, cx), mid(by, cy)];
  const [sx, sy] = [mid(dx, ex), mid(dy, ey)];
  return [[sx, sy, ex, ey, cx, cy, x3, y3], flat(p, 12, 14), bow(p, 14), bow(p, 20), flat(p, 26, 0), bow(p, 0), [x0, y0, ax, ay, dx, dy, sx, sy]];
}
const STEPS = 14;
export interface Way { d: string; long: number; at(part: number): readonly [number, number] }
export function wayOf(curves: readonly Curve[]): Way {
  const dots: (readonly [x: number, y: number, far: number])[] = [];
  let far = 0;
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of curves)
    for (let i = dots.length ? 1 : 0; i <= STEPS; i++) {
      const [t, u] = [i / STEPS, 1 - i / STEPS];
      const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      const last = dots.at(-1);
      if (last) far += Math.hypot(x - last[0], y - last[1]);
      dots.push([x, y, far]);
    }
  const n = (v: number) => v.toFixed(2);
  return {
    get d() { return `M${n(curves[0]![0])} ${n(curves[0]![1])}${curves.map(([, , ...rest]) => `C${rest.map(n).join(' ')}`).join('')}Z`; },
    long: far,
    at(part) {
      const goal = clamp(part, 0, 1) * far;
      const next = Math.max(1, dots.findIndex((dot) => dot[2] >= goal));
      const [a, b] = [dots[next - 1]!, dots[next]!];
      const k = (goal - a[2]) / Math.max(0.001, b[2] - a[2]);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    },
  };
}
/** The colours of the pieces, first to last. `name`: neighbours with one story each are not all of one colour. */
export function candyOf(ground: number | null, name = ''): readonly number[] {
  const first = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % CANDY.length;
  const all = [...CANDY.slice(first), ...CANDY.slice(0, first)];
  if (ground === null) return all;
  const free = all.filter((one) => Math.abs(((one - ground + 540) % 360) - 180) > NEAR);
  return free.length ? free : all;
}
