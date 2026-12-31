/** Distances and projections. Everything here is pure and has no idea a map exists. */
import type { LatLng } from '../api/contract';

const EARTH_M = 6_371_008.8;
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Metres in a straight line. */
export function distanceM(a: LatLng, b: LatLng): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lengthM(points: readonly LatLng[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += distanceM(points[i - 1], points[i]);
  return sum;
}

/** The point `m` metres along the line; its end when the line is shorter. */
export function alongM(points: readonly LatLng[], m: number): { at: LatLng; index: number } {
  let left = m;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const step = distanceM(a, b);
    if (left <= step && step > 0) {
      const t = left / step;
      return { at: { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }, index: i };
    }
    left -= step;
  }
  return { at: points[points.length - 1], index: points.length - 1 };
}

/** The first `share` (0–1) of a line: the shape of a line being drawn. */
export function partOfLine(points: readonly LatLng[], share: number): LatLng[] {
  if (share >= 1 || points.length < 2) return [...points];
  const { at, index } = alongM(points, lengthM(points) * Math.max(0, share));
  return [...points.slice(0, index), at];
}

/** Web Mercator, the whole world in 0–1 on both axes, y down. */
export interface World {
  x: number;
  y: number;
}
export function toWorld({ lat, lng }: LatLng): World {
  const s = Math.sin(rad(lat));
  return { x: lng / 360 + 0.5, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
}

/** The same in tiles of zoom 14: numbers that the map kept in the app is written in. */
export function tilesOf(at: LatLng): World {
  const { x, y } = toWorld(at);
  return { x: x * 2 ** 14, y: y * 2 ** 14 };
}
export function toLatLng({ x, y }: World): LatLng {
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** 14))) * 180) / Math.PI, lng: (x / 2 ** 14) * 360 - 180 };
}

/** Pixels across the whole world at a zoom, as MapLibre counts it. */
export const worldPx = (zoom: number): number => 512 * 2 ** zoom;

/** How much of the world (0–1) one metre is at this latitude. */
export const worldPerMetre = (lat: number): number => 1 / (2 * Math.PI * 6_378_137 * Math.cos(rad(lat)));

/** 85 → "85 m" (steps of 10), 1240 → "1,2 km". Rounded, because the source is never exact to a metre. */
export function formatDistance(m: number, locale: string): string {
  if (m < 995) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  const km = m / 1000;
  return `${km.toLocaleString(locale, { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
