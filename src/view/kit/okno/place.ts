/** Where the photograph and the thing in front of it lie, for a window anywhere between a pin and a whole screen. */
import type { Box } from '../../motion/body';
import { clamp, lerp } from '../../motion/spring';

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

/** In a pin the thing is a little wider than the window; on a screen it fills it. */
const REACH = { pin: 1.2, full: 1.06 };
/** No more than this over what covers the box: a photograph from a phone has no more pixels. */
const MOST = { pin: 2.3, full: 1.7 };

export function photoSpot(box: Box, { ratio, focal, zoom = 1, cut }: Scene, part: number): Spot {
  const cover = Math.max(box.w, box.h * ratio) + 1;
  const at = cut?.at;
  const place = (state: 'pin' | 'full'): Spot => {
    if (!at || !cut) return hold(box, ratio, cover * (state === 'pin' ? 1.04 * zoom : 1), focal, 0.5, state === 'pin' ? 0.45 : 0.5);
    const w = clamp((REACH[state] * box.w) / at.w, cover, cover * MOST[state]) * (state === 'pin' ? zoom : 1);
    const middle = { x: at.x + at.w / 2, y: at.y + (at.w * ratio) / cut.ratio / 2 };
    return hold(box, ratio, w, middle, 0.5, state === 'pin' ? 0.55 : 0.56);
  };
  return part <= 0 ? place('pin') : part >= 1 ? place('full') : between(place('pin'), place('full'), part);
}

export const POSE: NonNullable<Cut['pose']> = { pin: [0.6, 0.76, 0.92], full: [0.5, 0.6, 0.98] };

export function cutSpot(box: Box, scene: Scene, photo: Spot, part: number): Spot {
  const { cut, ratio } = scene;
  if (!cut) return photo;
  if (cut.at) return { x: photo.x + cut.at.x * photo.w, y: photo.y + (cut.at.y * photo.w) / ratio, w: cut.at.w * photo.w };
  const { pin, full } = cut.pose ?? POSE;
  const put = ([x, y, w]: Pose): Spot => ({ x: box.x + x * box.w - (w * box.w) / 2, y: box.y + y * box.h - (w * box.w) / cut.ratio / 2, w: w * box.w });
  return between(put(pin), put(full), part);
}

/**
 * How far the thing may come out of the window. Where it was cut off by the edge of its own photograph it stops at the
 * frame, or a sleeve would end in the air with a straight cut. `null`: nothing holds it.
 */
export interface Out {
  left: number;
  right: number;
  /** How low it may come out on each side of the window. */
  low: { left: number; right: number };
}
export function outside(box: Box, { cut, ratio }: Scene): Out | null {
  if (!cut) return null;
  const { at } = cut;
  const edge = 0.012;
  const left = !!at && at.x < edge;
  const right = !!at && at.x + at.w > 1 - edge;
  const cutLow = !!at && at.y + (at.w * ratio) / cut.ratio > 1 - edge * 1.6;
  const behind = cut.behind ?? (cutLow ? 0.62 : undefined);
  if (!left && !right && behind === undefined) return null;
  const low = behind === undefined ? box.y + 2 * box.h : box.y + behind * box.h;
  // On the side where it was cut off, only its top comes out over the arch: a straight side in the air looks broken.
  const tip = box.y + box.w * 0.3;
  return {
    left: left ? box.x : box.x - box.w,
    right: right ? box.x + box.w : box.x + 2 * box.w,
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
  const y = Math.min(box.y, at.y);
  const right = Math.max(box.x + box.w, Math.min(at.x + at.w, held?.right ?? Infinity));
  // A sleeve that ends at the frame does not come out under it.
  const low = held ? Math.min(Math.max(held.low.left, held.low.right), box.y + box.h * 1.04) : Infinity;
  return { x, y, w: right - x, h: Math.max(box.y + box.h, Math.min(at.y + at.w / cut.ratio, low)) - y };
}
