/**
 * Groups pins so that no two things on the map touch. Every group stands exactly on one of its
 * pins, and those are chosen at least `space` pixels apart, so there is nothing left to collide.
 */
import type { LatLng } from '../api/contract';
import { toWorld, worldPx } from './geo';

export interface Clusterable extends LatLng {
  id: string;
  state?: 'open' | 'closed' | 'visited';
  offer?: boolean;
  sponsored?: boolean;
}

export interface Group<P extends Clusterable> {
  /** The pin it stands on. */
  lead: P;
  /** Everything inside, the lead first. One element = an ordinary pin. */
  pins: P[];
}

/** Zoom moves smoothly, groups change in half steps. Rounded down: in between, gaps only grow. */
export const zoomStep = (zoom: number): number => Math.floor(zoom * 2 + 1e-6) / 2;

/** The word „Reklama” under a pin is never covered by a neighbour: that much more room, px. */
const AD_ROOM = 20;

/** Who keeps their place when it gets tight. Being an ad is no reason. */
const weight = (pin: Clusterable): number => (pin.offer ? 4 : 0) + (pin.state === 'visited' ? 2 : 0) + (pin.state === 'closed' ? 0 : 1);

export function cluster<P extends Clusterable>(
  pins: readonly P[],
  zoom: number,
  space: number,
  selectedId: string | null = null,
): Group<P>[] {
  const scale = worldPx(zoom);
  const order = pins
    .map((pin) => ({ pin, w: weight(pin) }))
    .sort((a, b) => b.w - a.w || (a.pin.id < b.pin.id ? -1 : 1));

  const wide = space + AD_ROOM;
  const groups: Group<P>[] = [];
  const grid = new Map<string, { x: number; y: number; group: Group<P> }[]>();
  let selected: Group<P> | null = null;

  for (const { pin } of order) {
    // The selected pin is never hidden in a group. It is drawn on top of its neighbours.
    if (pin.id === selectedId) {
      selected = { lead: pin, pins: [pin] };
      continue;
    }
    const world = toWorld(pin);
    const x = world.x * scale;
    const y = world.y * scale;
    const cx = Math.floor(x / wide);
    const cy = Math.floor(y / wide);
    let best: Group<P> | null = null;
    let bestD = 1;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const near of grid.get(`${gx}:${gy}`) ?? []) {
          const apart = pin.sponsored || near.group.lead.sponsored ? wide : space;
          const d = ((near.x - x) ** 2 + (near.y - y) ** 2) / (apart * apart);
          if (d < bestD) {
            bestD = d;
            best = near.group;
          }
        }
      }
    }
    if (best) {
      best.pins.push(pin);
      continue;
    }
    const group: Group<P> = { lead: pin, pins: [pin] };
    groups.push(group);
    const key = `${cx}:${cy}`;
    const cell = grid.get(key);
    if (cell) cell.push({ x, y, group });
    else grid.set(key, [{ x, y, group }]);
  }
  if (selected) groups.push(selected);
  return groups;
}

/** How much taller than wide a pin with its name is. */
const TALL = 0.87;
const FAR = 400;
/**
 * For every group: the distance to the nearest other one, px, and no more than 400. The selected one is left out of
 * the count of its neighbours: it stands above them, so they need not shrink.
 */
export function roomAround<P extends Clusterable>(groups: readonly Group<P>[], zoom: number, selectedId: string | null = null): Map<string, number> {
  const scale = worldPx(zoom);
  const at = groups.map(({ lead }) => ({ id: lead.id, x: toWorld(lead).x * scale, y: toWorld(lead).y * scale })).sort((a, b) => a.x - b.x);
  const room = new Map(at.map(({ id }) => [id, FAR]));
  for (let i = 0; i < at.length; i++) {
    const a = at[i]!;
    for (let j = i + 1; j < at.length && at[j]!.x - a.x < FAR; j++) {
      const b = at[j]!;
      const far = Math.max(b.x - a.x, Math.abs(b.y - a.y) * TALL);
      if (b.id !== selectedId && far < room.get(a.id)!) room.set(a.id, far);
      if (a.id !== selectedId && far < room.get(b.id)!) room.set(b.id, far);
    }
  }
  return room;
}

/** The first half step at which the group falls apart, `null` when it never does (one building). */
export function splitZoom<P extends Clusterable>(pins: readonly P[], from: number, space: number, max: number): number | null {
  for (let zoom = zoomStep(from) + 0.5; zoom <= max; zoom += 0.5) {
    if (cluster(pins, zoom, space).length > 1) return zoom;
  }
  return null;
}
