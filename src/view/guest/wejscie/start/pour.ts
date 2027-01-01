/**
 * How the colour of the next step comes in: out of the pin, or out of what was just touched. Every way is a single number
 * from 0 (nothing) to 1 (the whole glass), so a finger can stop it anywhere.
 */
import { clamp, lerp, smooth } from '../../../motion/spring';
import { PIN, windowPath } from '../../../kit/okno/shape';

export interface Glass {
  w: number;
  h: number;
  /** The pin where the step before leaves it: its middle and width. */
  pin: { x: number; y: number; s: number };
  /** The stand of the second step. */
  stand: { x: number; y: number };
}
export type Pour = (part: number, glass: Glass) => string;
type Point = readonly [x: number, y: number];

const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
/** A soft line through points; it goes on from where the path is. */
function soft(points: readonly Point[]): string {
  let d = `L${at(...points[0]!)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [[x, y], [nx, ny]] = [points[i]!, points[i + 1]!];
    d += `Q${at(x, y)} ${at((x + nx) / 2, (y + ny) / 2)}`;
  }
  return `${d}L${at(...points.at(-1)!)}`;
}
/** Points across the glass, a little over both edges. */
const across = (w: number, y: (x: number) => number, n = 26): Point[] => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(-12, w + 12, i / n); return [x, y(x)] as const; });
const bell = (v: number) => Math.exp(-v * v);
const TURN = Math.PI * 2;

/** The pin is a window: it grows until it is the glass. */
export const door: Pour = (part, { w, h, pin }) => {
  const box = { x: pin.x - pin.s / 2, y: pin.y - (pin.s * PIN) / 2, w: pin.s, h: pin.s * PIN };
  const p = smooth(part, 0, 1) * 0.4 + part * 0.6;
  return windowPath({ x: lerp(box.x, 0, p), y: lerp(box.y, 0, p), w: lerp(box.w, w, p), h: lerp(box.h, h, p) }, smooth(p, 0.42, 0.98), 0);
};
/** A splash where the phone met the stand. */
export const splash: Pour = (part, { w, h, stand }) => {
  const far = Math.hypot(Math.max(stand.x, w - stand.x), Math.max(stand.y, h - stand.y)) * 1.06;
  const wild = (1 - part) ** 0.7;
  const points: Point[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * TURN;
    const r = far * part ** 1.25 * (1 + wild * (0.34 * Math.cos(a * 7 + 0.8) + 0.2 * Math.cos(a * 11 - 1.4)));
    points.push([stand.x + Math.cos(a) * r, stand.y + Math.sin(a) * r]);
  }
  return `M${at(...points[0]!)}${soft(points)}Z`;
};
/** The hill behind „Dalej”, `peak` px from the top at its highest; `flat` is where its sides lie. */
export function hill(w: number, h: number, peak: number, flat: number, x = w / 2): string {
  const wide = Math.max(84, w * 0.235);
  return `M-12 ${(h + 60).toFixed(0)}${soft(across(w, (now) => flat + (peak - flat) * bell((now - x) / wide), 30))}L${w + 12} ${(h + 60).toFixed(0)}Z`;
}
/** Pulled up by its hill: the edge stays under the finger, the sides come after it. */
export const pulled = (part: number, { w, h }: { w: number; h: number }, rest: number, x: number): string => {
  const peak = lerp(rest, -30, part);
  const lag = Math.min(h + 6 - peak, lerp(h + 6 - rest, 190, clamp(part * 4, 0, 1))) * (1 - smooth(part, 0.55, 1));
  return hill(w, h, peak, peak + lag, x);
};

/** From step to step, in their order. */
export const POURS: readonly Pour[] = [door, splash];
