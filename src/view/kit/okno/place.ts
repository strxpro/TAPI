/** Where the photograph and the thing in front of it lie, for a window anywhere between a pin and a whole screen. */
import type { Box } from '../../motion/body';
import { clamp, lerp } from '../../motion/spring';
import { PIN, pinPts } from './shape';

/** A thing cut out of a photograph, on nothing. */
export interface Cut {
  /** Like `Photo.ref`: from the data, a sample, or an address (`blob:`, `data:`, `https:`). */
  ref: string;
  width: number;
  height: number;
  /** Where it lies in the photograph behind it, 0–1 of its width and height; `w` is its width. It then covers itself exactly. */
  at?: { x: number; y: number; w: number };
  /** From this height of the window down (0–1) it stays behind the frame, as if it grew out of the window. */
  behind?: number;
  /** For a thing from another picture: its centre in the window (0–1) and its width in widths of the window. */
  pose?: { pin: Pose; full: Pose };
}
export type Pose = readonly [x: number, y: number, w: number];

/** Left, top, width; the height follows from the picture. */
export interface Spot {
  x: number;
  y: number;
  w: number;
}
export interface Scene {
  /** Width / height. */
  ratio: number;
  focal: { x: number; y: number };
  /** `Photo.zoom`: how much closer a small window looks. The open one shows the whole picture again. */
  zoom?: number;
  cut?: { ratio: number; at?: Cut['at']; pose?: Cut['pose']; behind?: number } | null;
}

/** The picture `w` wide with its point `p` at the point `q` of the box, never showing an edge. */
function hold({ x, y, w: bw, h: bh }: Box, ratio: number, w: number, p: { x: number; y: number }, qx: number, qy: number): Spot {
  const h = w / ratio;
  return { x: x + clamp(qx * bw - p.x * w, bw - w, 0), y: y + clamp(qy * bh - p.y * h, bh - h, 0), w };
}
const between = (a: Spot, b: Spot, part: number): Spot => (part <= 0 ? a : part >= 1 ? b : { x: lerp(a.x, b.x, part), y: lerp(a.y, b.y, part), w: lerp(a.w, b.w, part) });

/** The thing sits in its window: it comes out of the frame by no more than this, in widths of the window. */
export const OUT = 0.06;
/** On a screen the thing fills the width. */
const REACH = { pin: 1 + 2 * OUT, full: 1.06 };
/** A tower or a tall glass is seen whole, not as a strip of it as wide as the window: no taller than this, in heights of the window. */
const TALL = 1.1;
/** No more than this over what covers the box: a photograph from a phone has no more pixels. */
const MOST = { pin: 2.3, full: 1.7 };

/** `framed`: the window stays half open, see `inFrame`. */
export function photoSpot(box: Box, { ratio, focal, zoom = 1, cut }: Scene, part: number, framed = false): Spot {
  const cover = Math.max(box.w, box.h * ratio) + 1;
  const at = cut?.at;
  if (framed && at && cut) {
    // The whole thing is seen; one taller than the frame shows its top, not its middle.
    const w = clamp(Math.min(REACH.full * box.w, 0.94 * box.h * cut.ratio) / at.w, cover, cover * MOST.full);
    const high = (at.w * w) / cut.ratio;
    return hold(box, ratio, w, { x: at.x + at.w / 2, y: at.y + (high / w) * ratio / 2 }, 0.5, Math.max(0.53, 0.05 + high / box.h / 2));
  }
  const place = (state: 'pin' | 'full'): Spot => {
    // With a thing cut out of it the window is measured for the thing, and `zoom` would push it out of the frame.
    if (!at || !cut) return hold(box, ratio, cover * (state === 'pin' ? 1.04 * zoom : 1), focal, 0.5, state === 'pin' ? 0.45 : 0.5);
    const w = clamp(Math.min(REACH[state] * box.w, TALL * box.h * cut.ratio) / at.w, cover, cover * MOST[state]);
    const high = (at.w * ratio) / cut.ratio;
    const middle = { x: at.x + at.w / 2, y: at.y + high / 2 };
    // Its top stands no higher than the frame allows, or it is as low as the photograph can go.
    const low = state === 'pin' ? Math.max(0.55, (((high * w) / ratio / 2 - OUT * box.w) / box.h) || 0) : 0.56;
    return hold(box, ratio, w, middle, 0.5, low);
  };
  return part <= 0 ? place('pin') : part >= 1 ? place('full') : between(place('pin'), place('full'), part);
}

/** The outline of the pin one wide, as short straight pieces. */
const outlines = new Map<number, readonly (readonly [x: number, y: number])[]>();
function outline(tall: number): readonly (readonly [number, number])[] {
  const key = Math.round(tall * 100) / 100;
  const known = outlines.get(key);
  if (known) return known;
  const p = pinPts({ x: 0, y: 0, w: 1, h: key });
  const at = (i: number): readonly [number, number] => [p[i]!, p[i + 1]!];
  const made: [number, number][] = [];
  const curve = (from: number, a: number, b: number, to: number) => {
    for (let i = 1; i <= 9; i++) {
      const t = i / 9;
      const u = 1 - t;
      const mix = (k: 0 | 1) => u * u * u * at(from)[k] + 3 * u * u * t * at(a)[k] + 3 * u * t * t * at(b)[k] + t * t * t * at(to)[k];
      made.push([mix(0), mix(1)]);
    }
  };
  curve(0, 2, 4, 6);
  curve(6, 8, 10, 12);
  made.push([p[14]!, p[15]!]);
  curve(14, 16, 18, 20);
  curve(20, 22, 24, 26);
  outlines.set(key, made);
  return made;
}
/** How far a point lies outside the pin, and which way back is the shortest. Inside: 0. */
export function beyond(x: number, y: number, tall: number): readonly [far: number, dx: number, dy: number] {
  const line = outline(tall);
  let inside = false;
  let best: readonly [number, number, number] = [Infinity, 0, 0];
  line.forEach(([ax, ay], i) => {
    const [bx, by] = line[(i + 1) % line.length]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0, 1);
    const [dx, dy] = [ax + t * (bx - ax) - x, ay + t * (by - ay) - y];
    const far = Math.hypot(dx, dy);
    if (far < best[0]) best = [far, dx, dy];
  });
  return inside ? [0, 0, 0] : best;
}

export const POSE: NonNullable<Cut['pose']> = { pin: [0.5, 0.56, 0.76], full: [0.5, 0.6, 0.98] };

/** A thing from another picture leaves room for the photograph it stands in, in widths of the window. */
const LENT = 0.76;
const seats = new Map<string, Pose>();
/**
 * The nearest place to the one asked for where the thing does not come out of the pin too far: moved to the middle first,
 * made smaller only as much as it must be. A thing is round rather than square, so its corners do not count.
 */
export function seat(asked: Pose, ratio: number, tall: number): Pose {
  const key = `${asked.join()}/${ratio.toFixed(3)}/${tall.toFixed(2)}`;
  const known = seats.get(key);
  if (known) return known;
  let [x, y, w] = [clamp(asked[0], 0, 1), clamp(asked[1], 0, 1) * tall, Math.min(asked[2], LENT, (tall + 2 * OUT) * ratio)];
  for (let turn = 0; turn < 90; turn++) {
    let worst: readonly [number, number, number] = [0, 0, 0];
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * 2 * Math.PI;
      // Between an ellipse and a box.
      const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.8;
      const out = beyond(x + (round(Math.cos(angle)) * w) / 2, y + (round(Math.sin(angle)) * w) / ratio / 2, tall);
      if (out[0] > worst[0]) worst = out;
    }
    const over = worst[0] - OUT * 0.9;
    if (over <= 0.001) break;
    x += (worst[1] / worst[0]) * over * 0.7;
    y += (worst[2] / worst[0]) * over * 0.7;
    w *= 0.992;
  }
  const made: Pose = [x, y / tall, w];
  seats.set(key, made);
  return made;
}

/** `tall`: height of the pin at rest in widths, when the box is already on its way to the screen. */
export function cutSpot(box: Box, scene: Scene, photo: Spot, part: number, tall = box.h / box.w): Spot {
  const { cut, ratio } = scene;
  if (!cut) return photo;
  if (cut.at) return { x: photo.x + cut.at.x * photo.w, y: photo.y + (cut.at.y * photo.w) / ratio, w: cut.at.w * photo.w };
  const { pin, full } = cut.pose ?? POSE;
  const put = ([x, y, w]: Pose): Spot => ({ x: box.x + x * box.w - (w * box.w) / 2, y: box.y + y * box.h - (w * box.w) / cut.ratio / 2, w: w * box.w });
  return part >= 1 ? put(full) : between(put(seat(pin, cut.ratio, Math.max(PIN, tall))), put(full), part);
}

/**
 * Where the thing stops at the frame instead of coming out in front of it: on a side where it was cut off by the edge of
 * its own photograph (a sleeve would end in the air with a straight cut) and on one where it would come out too far.
 * `null`: nothing holds it.
 */
export interface Out {
  left: number;
  right: number;
  top: number;
  /** How low it may come out on each side of the window. */
  low: { left: number; right: number };
}

/**
 * A window that stays half open is a frame on the page, wide and low, and not a stop on the way to the screen. A thing from
 * another picture gets smaller and moves until it stands in the frame; its foot may go behind the lower edge.
 */
export function inFrame(box: Box, { x, y, w }: Spot, ratio: number): Spot {
  const most = OUT * 0.9 * box.w;
  const wide = Math.min(w, LENT * box.w, 1.16 * box.h * ratio);
  const high = wide / ratio;
  const top = clamp(y + w / ratio / 2 - high / 2, box.y - most, Math.max(box.y - most, box.y + box.h - high * 0.86));
  return { x: clamp(x + (w - wide) / 2, box.x - most, box.x + box.w + most - wide), y: top, w: wide };
}

/** `framed`: where the thing from its own photograph lies in a window that stays half open. */
export function outside(box: Box, scene: Scene, tall = box.h / box.w, framed?: Spot): Out | null {
  const { cut, ratio } = scene;
  // A thing from another picture has been given a place where it fits.
  if (!cut?.at) return cut?.behind === undefined ? null : { left: box.x - box.w, right: box.x + 2 * box.w, top: box.y - box.h, low: { left: box.y + cut.behind * box.h, right: box.y + cut.behind * box.h } };
  const { at } = cut;
  // Too tall for a low frame: it stays in its photograph, without a straight cut in the air above.
  if (framed && framed.y < box.y - OUT * box.w) return { left: box.x, right: box.x + box.w, top: box.y, low: { left: box.y, right: box.y } };
  const edge = 0.012;
  // Big enough for the pixel of spare that every photograph has.
  const pin = { x: 0, y: 0, w: 1000, h: 1000 * Math.max(PIN, tall) };
  const by = pin.w / box.w;
  const rest = framed ? { x: (framed.x - box.x) * by, y: (framed.y - box.y) * by, w: framed.w * by } : cutSpot(pin, scene, photoSpot(pin, scene, 0), 0);
  const most = OUT * 1.15 * pin.w;
  const left = at.x < edge || rest.x < -most;
  const right = at.x + at.w > 1 - edge || rest.x + rest.w > pin.w + most;
  const top = at.y < edge || rest.y < -most;
  // Below the widest part of the window the thing goes behind the frame: there the pin gets narrow and the thing does not.
  const low = box.y + (cut.behind ?? 0.6) * box.h;
  // On the side where it was cut off, only its top comes out over the arch: a straight side in the air looks broken.
  const tip = box.y + box.w * 0.3;
  return {
    left: left ? box.x : box.x - box.w,
    right: right ? box.x + box.w : box.x + 2 * box.w,
    top: top ? box.y : box.y - box.h,
    low: { left: left ? Math.min(low, tip) : low, right: right ? Math.min(low, tip) : low },
  };
}

/** The least box around the pin and everything that steps out of it, in the same px as `box`. */
export function around(box: Box, scene: Scene): Box {
  const { cut } = scene;
  if (!cut) return box;
  const at = cutSpot(box, scene, photoSpot(box, scene, 0), 0);
  const held = outside(box, scene);
  const x = Math.min(box.x, Math.max(at.x, held?.left ?? -Infinity));
  const y = Math.min(box.y, Math.max(at.y, held?.top ?? -Infinity));
  const right = Math.max(box.x + box.w, Math.min(at.x + at.w, held?.right ?? Infinity));
  const low = held ? Math.max(held.low.left, held.low.right) : Infinity;
  return { x, y, w: right - x, h: Math.max(box.y + box.h, Math.min(at.y + at.w / cut.ratio, low)) - y };
}
