/** The circle of minutes: how far one walks in so many, how big the circle is on the screen then, and how close the map comes for it. */
import { PLANNER } from '../../config/business';
import { clamp } from '../../motion/spring';

/** Where the ring rests. After the last one there is the whole town. */
export const STOPS = [5, 10, 15, 20, 30] as const;
export const WHOLE = STOPS.length;
/** As in `minutesOnFoot`: streets are longer than a straight line. */
const A_MINUTE = PLANNER.walkMPerMin / PLANNER.streetFactor;
export const metresOf = (minutes: number): number => minutes * A_MINUTE;
export const minutesOf = (metres: number): number => metres / A_MINUTE;

/** Radius of the ring for each rest, in widths of the screen: pulled, it grows a little and the town under it shrinks a lot. */
const REACH = [0.33, 0.42, 0.48, 0.53, 0.58, 0.65] as const;
/** On a wide window the ring stays in reach of a hand, on a low phone it is still a ring one can hold. */
const WIDEST = 430;
const NARROWEST = 236;
/** So many widths of the ring go into the height that is left: the ground lies down. */
const LIES = 1.26;
export const roomFor = (width: number, height: number): number => clamp(Math.min(width, height * LIES), NARROWEST, WIDEST);

export interface Reach {
  /** Px of the ground from the middle to the ring at a rest (`WHOLE`: at the edge of the town). */
  at(stop: number): number;
  /** Metres for px, between rests too. */
  metres(px: number): number;
  /** The rest nearest to px. */
  stop(px: number): number;
  least: number;
  most: number;
}
/** `room`: from `roomFor` · `wholeM`: from the middle to the last place. */
export function reachOf(room: number, wholeM: number): Reach {
  const px = REACH.map((part) => part * room);
  const far = [...STOPS.map(metresOf), Math.max(metresOf(STOPS[WHOLE - 1]!) * 1.15, wholeM)];
  return {
    at: (stop) => px[stop]!,
    metres(r) {
      const i = clamp(px.findIndex((one) => one >= r), 1, WHOLE);
      const [a, b] = r >= px[WHOLE]! ? [WHOLE - 1, WHOLE] : [i - 1, i];
      const part = (r - px[a]!) / (px[b]! - px[a]!);
      // Two and a half minutes at the least: a smaller ring is nobody's walk.
      return clamp(far[a]! + (far[b]! - far[a]!) * part, metresOf(2.5), far[WHOLE]! * 1.05);
    },
    stop: (r) => px.reduce((best, one, i) => (Math.abs(one - r) < Math.abs(px[best]! - r) ? i : best), 0),
    least: px[0]! * 0.86,
    most: px[WHOLE]!,
  };
}

const GROUND_M = 78271.517;
const RAD = Math.PI / 180;
/** Metres in one px of the ground. */
export const perPx = (lat: number, zoom: number): number => (GROUND_M * Math.cos(lat * RAD)) / 2 ** zoom;
/** So close that `metres` are `px`. */
export const zoomFor = (lat: number, metres: number, px: number): number => Math.log2((GROUND_M * Math.cos(lat * RAD) * px) / metres);
/** Metres of ground in one pixel. */
export const groundPx = (lat: number, zoom: number): number => (GROUND_M * Math.cos(lat * RAD)) / 2 ** zoom;

/** The first rest with at least so many places in it: the map never begins with an empty ring. */
export const ENOUGH = 6;
export function firstStop(distances: readonly number[]): number {
  const stop = STOPS.findIndex((minutes) => distances.filter((m) => m <= metresOf(minutes)).length >= Math.min(ENOUGH, distances.length));
  return stop < 0 ? WHOLE : stop;
}
