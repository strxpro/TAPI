/**
 * The camera over the model of the town. Both maps count with these numbers (they are MapLibre's own), so a place stands on the same
 * pixel on the map kept in the app (a flat picture turned by CSS) and on the live one.
 *
 * `ground`: px on the land from the point in the middle, x to the right of the screen when north is up, y down.
 * `screen`: px on the screen from the same point.
 */
import type { LatLng } from '../api/contract';
import { tilesOf, toLatLng } from './geo';
import type { Padding } from './types';

export interface Stance {
  /** How far it leans back, degrees. 0: straight from above. */
  pitch: number;
  /** Which way of the compass is up, degrees. */
  bearing: number;
}
export const FLAT: Stance = { pitch: 0, bearing: 0 };
/** Nobody may lean farther: behind it there is a horizon. */
export const MOST = 60;

const RAD = Math.PI / 180;
/** The camera stands 1.5 of the height of the map away: its angle of view is 36.87°. */
export const eyeOf = (height: number): number => 1.5 * height;

/** The whole town is seen more from above, a street from between its houses. */
const LEANS = [[11.5, 24], [13, 40], [14.6, 50], [17, 55]] as const;
export function pitchAt(zoom: number): number {
  const after = LEANS.findIndex(([z]) => z > zoom);
  if (after === 0) return LEANS[0][1];
  if (after < 0) return LEANS[LEANS.length - 1]![1];
  const [[z0, a], [z1, b]] = [LEANS[after - 1]!, LEANS[after]!];
  return a + ((b - a) * (zoom - z0)) / (z1 - z0);
}

export interface Point {
  x: number;
  y: number;
}
/** Where a point of the ground is seen, and how much smaller (<1) or bigger than in the middle everything is there. */
export function toScreen({ x, y }: Point, { pitch, bearing }: Stance, eye: number): Point & { scale: number } {
  if (!pitch && !bearing) return { x, y, scale: 1 };
  const [cos, sin] = [Math.cos(bearing * RAD), Math.sin(bearing * RAD)];
  const [u, v] = [x * cos + y * sin, -x * sin + y * cos];
  const scale = eye / Math.max(eye * 0.02, eye - v * Math.sin(pitch * RAD));
  return { x: u * scale, y: v * Math.cos(pitch * RAD) * scale, scale };
}
/** The point of the ground under a pixel. Above the horizon: far away. */
export function toGround({ x, y }: Point, { pitch, bearing }: Stance, eye: number): Point {
  if (!pitch && !bearing) return { x, y };
  const [c, s] = [Math.cos(pitch * RAD), Math.sin(pitch * RAD)];
  const v = (y * eye) / Math.max(eye * 0.08, eye * c + y * s);
  const u = (x * (eye - v * s)) / eye;
  const [cos, sin] = [Math.cos(bearing * RAD), Math.sin(bearing * RAD)];
  return { x: u * cos - v * sin, y: u * sin + v * cos };
}

const tilePx = (zoom: number): number => 512 * 2 ** (zoom - 14);
export interface Seen extends Stance {
  center: LatLng;
  zoom: number;
  /** The middle of what is free, px from the corner of the map. */
  middle: readonly [x: number, y: number];
  height: number;
}
export function placeOn(at: LatLng, { center, zoom, middle: [mx, my], height, ...stance }: Seen): Point & { scale: number } {
  const [p, c, tile] = [tilesOf(at), tilesOf(center), tilePx(zoom)];
  const { x, y, scale } = toScreen({ x: (p.x - c.x) * tile, y: (p.y - c.y) * tile }, stance, eyeOf(height));
  return { x: mx + x, y: my + y, scale };
}
export function groundOn({ x, y }: Point, { center, zoom, middle: [mx, my], height, ...stance }: Seen): LatLng {
  const [c, tile] = [tilesOf(center), tilePx(zoom)];
  const g = toGround({ x: x - mx, y: y - my }, stance, eyeOf(height));
  return toLatLng({ x: c.x + g.x / tile, y: c.y + g.y / tile });
}

/** How to stand so that all the points are seen in what is free. */
export function fitView(points: readonly LatLng[], { width, height, free, most, least, lean }: { width: number; height: number; /** Room kept from each edge, px: what is covered and a margin. */ free: Padding; most: number; least: number; /** 0–1 */ lean: number }): { center: LatLng; zoom: number; padding: Padding } {
  const wide = Math.max(40, width - free.left - free.right);
  const tall = Math.max(40, height - free.top - free.bottom);
  const all = points.map(tilesOf);
  const [xs, ys] = [all.map(({ x }) => x), all.map(({ y }) => y)];
  let center = toLatLng({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
  let zoom = Math.min(most, Math.max(least, 14 + Math.log2(Math.min(wide / Math.max(1e-9, Math.max(...xs) - Math.min(...xs)), tall / Math.max(1e-9, Math.max(...ys) - Math.min(...ys))) / 512)));
  const middle = [(width + free.left - free.right) / 2, (height + free.top - free.bottom) / 2] as const;
  if (lean) {
    // What is far is small and what is near is big: a few looks through the camera settle it.
    for (let i = 0; i < 7; i++) {
      const seen: Seen = { center, zoom, middle, height, pitch: lean * pitchAt(zoom), bearing: 0 };
      const at = points.map((point) => placeOn(point, seen));
      const [px, py] = [at.map(({ x }) => x), at.map(({ y }) => y)];
      const [l, r, t, b] = [Math.min(...px), Math.max(...px), Math.min(...py), Math.max(...py)];
      center = groundOn({ x: (l + r) / 2, y: (t + b) / 2 }, seen);
      zoom = Math.min(most, Math.max(least, zoom + 0.9 * Math.log2(Math.min(wide / Math.max(1, r - l), tall / Math.max(1, b - t)))));
    }
  }
  return { center, zoom, padding: free };
}
