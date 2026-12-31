/**
 * How the colour of the next step comes in: out of the pin at the top, or out of what was just touched. Seven steps, seven
 * ways, every one of them a single number from 0 (nothing) to 1 (the whole glass), so a finger can stop it anywhere.
 */
import { clamp, lerp, smooth } from '../../../motion/spring';
import { PIN, windowPath } from '../../../kit/okno/shape';

export interface Glass {
  w: number;
  h: number;
  /** The pin with the layers, at the top. */
  sign: { x: number; y: number };
  /** The pin where the step before leaves it: its middle and width. */
  pin: { x: number; y: number; s: number };
  /** The stand of the third step, the seam of the ticket, the middle of the table and of the capsule. */
  stand: { x: number; y: number };
  seam: number;
  table: { x: number; y: number };
  shell: number;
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
/** Strongest in the middle of the way, nothing at both ends. */
const swell = (part: number) => Math.sin(Math.PI * clamp(part, 0, 1));
const TURN = Math.PI * 2;

/** It runs down out of the pin at the top: a tongue first, then the whole curtain. */
export const curtain: Pour = (part, { w, h, sign }) => {
  const base = lerp(-80, h + 30, smooth(part, 0.06, 1) * 0.55 + part * 0.45);
  const live = swell(part);
  const y = (x: number) => base + live * (190 * bell((x - sign.x) / 62) + 34 * Math.sin(x / 47 + part * 7) + 17 * Math.sin(x / 21 - part * 10));
  return `M-12 -90${soft(across(w, y))}L${at(w + 12, -90)}Z`;
};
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
/** The ticket is torn along its holes, and behind the paper is the next colour. */
export const tear: Pour = (part, { w, h, seam }) => {
  const HOLE = 22;
  const n = Math.ceil(w / HOLE) + 1;
  const open = (x: number) => { const p = clamp(part * 1.75 - clamp(x / w, 0, 1) * 0.75, 0, 1); return p * p * (3 - 2 * p); };
  const edge = (up: boolean, x: number) => lerp(seam, up ? -26 : h + 26, open(x));
  let [top, bottom] = [`M${at(-HOLE / 2, edge(true, 0))}`, ''];
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * HOLE;
    const bump = 24 * clamp(open(x - HOLE / 2) * 14, 0, 1);
    top += `Q${at(x - HOLE / 2, (edge(true, x) + edge(true, x - HOLE)) / 2 - bump)} ${at(x, edge(true, x))}`;
    bottom = `Q${at(x - HOLE / 2, (edge(false, x) + edge(false, x - HOLE)) / 2 + bump)} ${at(x - HOLE, edge(false, x - HOLE))}${bottom}`;
  }
  const end = (n - 0.5) * HOLE;
  return `${top}L${at(end, edge(false, end))}${bottom}Z`;
};
/** Two colours come from both sides and meet on the line between the two places. */
export const LEAN = 46;
export const meet: Pour = (part, { w, h }) => {
  const p = part * 0.7 + smooth(part, 0, 1) * 0.3;
  const push = swell(part);
  const line = (y: number) => w / 2 + LEAN / 2 - LEAN * (y / h);
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= 14; i++) {
    const y = lerp(-10, h + 10, i / 14);
    left.push([lerp(-14, line(y), p) + push * (62 * bell((y / h - 0.66) / 0.2) - 10), y]);
    right.push([lerp(w + 14, line(y), p) - push * (62 * bell((y / h - 0.36) / 0.2) - 10), y]);
  }
  return `M-90 -10${soft(left)}L-90 ${h + 10}ZM${w + 90} -10${soft(right)}L${w + 90} ${h + 10}Z`;
};
/** Once around the table, the way the pin will go. */
export const round: Pour = (part, { w, h, table }) => {
  const far = Math.hypot(w, h) * 1.1;
  const goes = part * TURN;
  const bend = 0.5 * swell(part);
  const begin = Math.PI / 2;
  const spot = (a: number, r: number): Point => [table.x + Math.cos(a) * r, table.y + Math.sin(a) * r];
  let d = `M${at(table.x, table.y)}L${at(...spot(begin, far))}`;
  const last = Math.max(0, goes - bend);
  for (let a = 0.2; a < last; a += 0.2) d += `L${at(...spot(begin + a, far))}`;
  // The edge that goes first is bent like a sail.
  for (let i = 8; i > 0; i--) d += `L${at(...spot(begin + goes - bend * (i / 8) ** 2, (far * i) / 8))}`;
  return `${d}Z`;
};
/** Two halves with a wave between them: the capsule shuts. */
export const shut: Pour = (part, { w, h, shell }) => {
  const p = part * 0.75 + smooth(part, 0, 1) * 0.25;
  const wave = (x: number) => Math.sin((x / w) * TURN * 1.5 + part * 3) * (10 + 16 * swell(part));
  const lid = across(w, (x) => lerp(-40, shell, p) + wave(x) + swell(part) * 46 * bell((x / w - 0.5) / 0.32));
  const bowl = across(w, (x) => lerp(h + 40, shell, p) + wave(x) + 0.6);
  return `M-12 -60${soft(lid)}L${w + 12} -60ZM-12 ${h + 60}${soft(bowl)}L${w + 12} ${h + 60}Z`;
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
export const POURS: readonly Pour[] = [curtain, door, splash, tear, meet, round, shut];
