/** The first look at the town: me and the nearest places, as close as it takes for their pins to stand apart. Pure numbers. */
import { metresBetween } from '../../api/nearby';
import type { LatLng } from '../../api/contract';
import { groundPx } from './minutes';

/** So many of the nearest ones at the most; the fewer there are, the closer the map may come. */
const FEW = 5;
const LEAST = 2;
/** Between the points of two pins, px. */
const APART = 54;
/** Nearer than this two doors are one house: no zoom that still shows a street takes them apart, m. */
const ONE_HOUSE = 28;
const CLOSEST = 16.4;
/** From here up the houses stand on the map: it gives up a place or two rather than go farther. */
const HOUSES = 14.4;
const FARTHEST = 11;
const STEP = 0.1;
/** The ground lies down: upwards the same metres take less room. */
const LIES = 0.72;
/** What stands over a point and under it, px: me, the sign of the nearest place with its photo and name, an ordinary pin. */
const ME = { side: 30, above: 30, below: 30 };
const SIGN = { side: 76, above: 152, below: 8 };
const LOW_SIGN = { side: 56, above: 92, below: 8 };
const PIN = { side: 30, above: 56, below: 8 };

export function lookAt(points: readonly LatLng[], me: LatLng | null, room: { width: number; height: number; /** So much of it is kept over the camera for what stands on the points, px. */ under?: number; /** A low phone: the big sign has no name. */ low?: boolean }): LatLng & { zoom: number } {
  const from = me ?? points[0]!;
  const east = metresBetween(from, { lat: from.lat, lng: from.lng + 0.01 }) * 100;
  const north = metresBetween(from, { lat: from.lat + 0.01, lng: from.lng }) * 100;
  for (let count = Math.min(FEW, points.length); ; count--) {
    const few = points.slice(0, count);
    const all = [...(me ? [{ ...ME, x: 0, y: 0 }] : []), ...few.map((at, i) => ({ ...(i ? PIN : room.low || count <= LEAST ? LOW_SIGN : SIGN), x: (at.lng - from.lng) * east, y: (from.lat - at.lat) * north * LIES }))];
    let least = Infinity;
    few.forEach((a, i) => few.slice(i + 1).forEach((b) => {
      const far = metresBetween(a, b);
      if (far > ONE_HOUSE) least = Math.min(least, far);
    }));
    for (let zoom = CLOSEST; zoom > FARTHEST; zoom -= STEP) {
      const ground = groundPx(from.lat, zoom);
      const last = count <= LEAST;
      if (!last && (zoom < HOUSES || least / ground < APART)) break;
      const [left, right] = [Math.min(...all.map((one) => one.x / ground - one.side)), Math.max(...all.map((one) => one.x / ground + one.side))];
      const [top, bottom] = [Math.min(...all.map((one) => one.y / ground - one.above)), Math.max(...all.map((one) => one.y / ground + one.below))];
      if ((right - left > room.width || bottom - top > room.height) && (!last || zoom - STEP > FARTHEST)) continue;
      return { lat: from.lat - (((top + bottom + (room.under ?? 0)) / 2) * ground) / LIES / north, lng: from.lng + (((left + right) / 2) * ground) / east, zoom };
    }
  }
}
