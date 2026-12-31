/** The way from the whole city to one door, as one number 0–3. No React, no DOM: the dial and its keys count here. */
import type { LatLng } from '../../api/contract';
import { clamp, lerp, smooth } from '../../motion/spring';

export const LEVELS = ['city', 'district', 'street', 'door'] as const;
export type Level = (typeof LEVELS)[number];
/** Zoom of the map at each of them. */
export const ZOOMS = [12.4, 14.2, 16.2, 18.2] as const;
export const LAST = LEVELS.length - 1;
/** How far past the last one the door gives in. */
export const INSIDE = 0.34;
/** Teeth between two levels. */
export const TEETH = 8;
/** One comfortable movement of a thumb, px: the whole way, door included. */
export const SWEEP = 420;

export function zoomAt(turn: number): number {
  const t = clamp(turn, 0, LAST);
  const i = Math.min(LAST - 1, Math.floor(t));
  return lerp(ZOOMS[i]!, ZOOMS[i + 1]!, t - i);
}
export function turnAt(zoom: number): number {
  const z = clamp(zoom, ZOOMS[0], ZOOMS[LAST]!);
  const i = Math.max(0, ZOOMS.findIndex((_, k) => k === LAST - 1 || z <= ZOOMS[k + 1]!));
  return i + (z - ZOOMS[i]!) / (ZOOMS[i + 1]! - ZOOMS[i]!);
}
export const nearestLevel = (turn: number): number => clamp(Math.round(turn), 0, LAST);

/**
 * Where a thumb that went `dy` px (up is closer) has turned the dial that stood at `from`. `up` and `down` is the room it
 * has: however low it started, both ends are within its reach. Past the last level the dial gives way harder and harder.
 */
export function turnBy(from: number, dy: number, room: { up: number; down: number }): number {
  const whole = LAST + INSIDE;
  const usual = SWEEP / whole;
  const way = -dy;
  const px = way > 0 ? Math.min(usual, room.up / Math.max(0.01, whole - from)) : Math.min(usual, room.down / Math.max(0.01, from));
  return clamp(from + way / Math.max(8, px), 0, whole);
}
/** What the map and the dial show of a turn: the last stretch, before the door, moves only a little. */
export const shownAt = (turn: number): number => (turn <= LAST ? turn : LAST + (turn - LAST) * 0.45);

/**
 * The camera on its way to a place: at `from` it looks where it did, at the door the place is in the middle. Between them
 * the place slides over the screen in a straight line. The way back is the same way.
 */
export function wayTo(from: LatLng & { zoom: number }, to: LatLng | null, zoom: number): LatLng & { zoom: number } {
  if (!to || zoom <= from.zoom) return { lat: from.lat, lng: from.lng, zoom };
  const end = Math.max(from.zoom + 0.6, Math.min(from.zoom + 2, ZOOMS[LAST]! - 0.4));
  const left = (1 - smooth(zoom, from.zoom, end)) * 2 ** (from.zoom - zoom);
  return { lat: to.lat + (from.lat - to.lat) * left, lng: to.lng + (from.lng - to.lng) * left, zoom };
}
