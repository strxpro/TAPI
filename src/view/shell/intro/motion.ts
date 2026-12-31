/** The mathematics of the welcome. Everything is solved for time, so any moment can be drawn at once, in any order. */
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const smooth = (x: number): number => x * x * (3 - 2 * x);
/** Starts and stops without any jolt: for the camera. */
export const softer = (x: number): number => x ** 3 * (x * (6 * x - 15) + 10);
/** On between `a` and `b`, with soft edges `da` and `db` long. */
export const hump = (t: number, a: number, da: number, b: number, db: number): number => smooth(span(t, a, a + da)) * (1 - smooth(span(t, b, b + db)));

/** A spring (stiffness k, damping c, mass 1): 0 at the start, comes to rest at 1. */
export function spring(ms: number, k: number, c: number): number {
  if (ms <= 0) return 0;
  const t = ms / 1000;
  const w = Math.sqrt(k);
  const z = c / (2 * w);
  if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
}
/** The same spring at rest, hit once with the speed `v` (units a second): it goes away and comes back to 0. */
export function push(ms: number, v: number, k: number, c: number): number {
  if (ms <= 0) return 0;
  const t = ms / 1000;
  const w = Math.sqrt(k);
  const z = Math.min(0.999, c / (2 * w));
  const d = w * Math.sqrt(1 - z * z);
  return (v / d) * Math.exp(-z * w * t) * Math.sin(d * t);
}

export type Matrix = readonly [number, number, number, number, number, number];
export const times = (p: Matrix, q: Matrix): Matrix => [
  p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1],
  p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
  p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5],
];
/** Stretched by `sx, sy` and turned about the point `ox, oy`, which then stands at `x, y`. */
export function place(x: number, y: number, sx = 1, sy = sx, deg = 0, ox = 0, oy = 0): Matrix {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const m = [c * sx, s * sx, -s * sy, c * sy] as const;
  return [m[0], m[1], m[2], m[3], x - m[0] * ox - m[2] * oy, y - m[1] * ox - m[3] * oy];
}
const n4 = (v: number): string => (Math.round(v * 1e4) / 1e4).toString();
const n2 = (v: number): string => (Math.round(v * 100) / 100).toString();
export const text = (m: Matrix): string => `matrix(${m.map(n4).join(',')})`;
const at = (m: Matrix, r: number, x: number, y: number): string => `${n2((m[0] * x + m[2] * y) * r + m[4])} ${n2((m[1] * x + m[3] * y) * r + m[5])}`;

/** Ball and pin are one shape: `u` 0 is a circle, 1 the pin of the sign, more is a drop pulled long. The middle of the round part is at 0, 0. */
export function drop(r: number, u: number, m: Matrix): string {
  const k = 0.5511;
  const side = 0.4 * (u < 1 ? u : Math.max(0, 1 - (u - 1) * 1.1));
  const q = clamp(u, 0, 1.25);
  const c1 = u < 1 ? mix(k, 1.053, u) : 1.053 - 0.16 * (u - 1);
  const cx = Math.max(0.03, mix(k, 0.102, q));
  const cy = mix(1, 1.453, u);
  const end = 1 + 0.489 * u;
  const p = (x: number, y: number): string => at(m, r, x, y);
  return `M${p(-1, 0)}C${p(-1, -k)} ${p(-k, -1)} ${p(0, -1)}C${p(k, -1)} ${p(1, -k)} ${p(1, 0)}C${p(1, side / 3)} ${p(1, (side * 2) / 3)} ${p(1, side)}`
    + `C${p(1, c1)} ${p(cx, cy)} ${p(0, end)}C${p(-cx, cy)} ${p(-1, c1)} ${p(-1, side)}C${p(-1, (side * 2) / 3)} ${p(-1, side / 3)} ${p(-1, 0)}Z`;
}

/** The glint on the ball: a short bow with round ends, painted on it, so it turns when the ball rolls. */
const BOW: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  const arc = (x: number, y: number, r: number, from: number, to: number): void => {
    const h = (4 / 3) * Math.tan((to - from) / 4);
    const [c0, s0, c1, s1] = [Math.cos(from), Math.sin(from), Math.cos(to), Math.sin(to)];
    if (!out.length) out.push([x + r * c0, y + r * s0]);
    out.push([x + r * (c0 - h * s0), y + r * (s0 + h * c0)], [x + r * (c1 + h * s1), y + r * (s1 - h * c1)], [x + r * c1, y + r * s1]);
  };
  const [a, b, r, w, q] = [(-172 * Math.PI) / 180, (-104 * Math.PI) / 180, 0.56, 0.115, Math.PI / 2];
  const [bx, by, ax, ay] = [r * Math.cos(b), r * Math.sin(b), r * Math.cos(a), r * Math.sin(a)];
  arc(0, 0, r + w, a, b);
  arc(bx, by, w, b, b + q);
  arc(bx, by, w, b + q, b + 2 * q);
  arc(0, 0, r - w, b, a);
  arc(ax, ay, w, a + 2 * q, a + 3 * q);
  arc(ax, ay, w, a + 3 * q, a + 4 * q);
  return out;
})();
export const glint = (r: number, m: Matrix): string => `${BOW.map(([x, y], i) => `${i === 0 ? 'M' : i % 3 === 1 ? 'C' : ' '}${at(m, r, x, y)}`).join('')}Z`;
