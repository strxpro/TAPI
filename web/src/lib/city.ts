import type { VenueCard } from '@tapi/api/contract';

/** The frame of src/assets/miasto.svg, the same numbers as in scripts/map.mjs. */
const VIEW = { lat: 50.0535, lng: 19.9455, w: 1600, h: 1200, lngPx: 26_000, latPx: 40_470 };

export interface Spot { place: VenueCard; x: number; y: number; wide: boolean; left: boolean }

/**
 * Places on the drawing of the city, in parts of its width and height,
 * far enough from each other to be read. `wide`: only a wide map has room for it. `left`: a neighbour stands
 * where the name would be. */
export function spotsOf(places: readonly VenueCard[], most: number): Spot[] {
  const out: Spot[] = [];
  for (const place of places) {
    const x = 0.5 + ((place.lng - VIEW.lng) * VIEW.lngPx) / VIEW.w;
    const y = 0.5 + ((VIEW.lat - place.lat) * VIEW.latPx) / VIEW.h;
    if (x < 0.28 || x > 0.74 || y < 0.34 || y > 0.86) continue;
    const near = Math.min(...out.map((other) => Math.hypot((other.x - x) * 4, (other.y - y) * 3)));
    if (near < 0.24) continue;
    out.push({ place, x, y, wide: near < 0.27, left: false });
    if (out.length === most) break;
  }
  for (const spot of out) spot.left = out.some((other) => other.x > spot.x && other.x - spot.x < 0.12 && Math.abs(other.y - spot.y) < 0.08);
  return out;
}
