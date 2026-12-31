/** The town kept in the app as features for MapLibre, with the names of OpenMapTiles, so that `townLayers` can draw them. */
import { eachShape, FILLED, unitsOf, type Group, type MiniData } from './mini';

type Ring = [number, number][];
export interface TownFeature {
  type: 'Feature';
  id: number;
  properties: Record<string, string | number>;
  geometry: { type: 'MultiPolygon'; coordinates: Ring[][] } | { type: 'MultiLineString'; coordinates: Ring[] } | { type: 'LineString'; coordinates: Ring };
}

const SAID: Record<Group, TownFeature['properties']> = {
  green: { layer: 'landcover', class: 'grass' },
  garden: { layer: 'landcover', class: 'grass', subclass: 'park' },
  sand: { layer: 'landcover', class: 'sand' },
  stream: { layer: 'waterway', class: 'stream' },
  water: { layer: 'water', class: 'lake' },
  river: { layer: 'waterway', class: 'river' },
  square: { layer: 'transportation', class: 'path' },
  path: { layer: 'transportation', class: 'path' },
  street: { layer: 'transportation', class: 'minor' },
  avenue: { layer: 'transportation', class: 'primary' },
  motorway: { layer: 'transportation', class: 'motorway' },
  rail: { layer: 'transportation', class: 'rail' },
  roof0: { layer: 'building', roof: 0 },
  roof1: { layer: 'building', roof: 1 },
  roof2: { layer: 'building', roof: 2 },
};
/** Corners in one portion: handing them over takes a phone a few hundredths of a second. */
const AT_ONCE = 4200;

/** More than zero: the outside of a shape. A hole turns the other way and comes right after the shape it is in. */
const areaOf = (points: readonly number[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i += 2) {
    const next = (i + 2) % points.length;
    sum += points[i]! * points[next + 1]! - points[next]! * points[i + 1]!;
  }
  return sum;
};

/** In portions: all of it at once would hold the main thread of a slow phone for a third of a second. The town first, then what lies around. */
export function townPortions({ around, ...town }: MiniData): TownFeature[][] {
  const first = sheetPortions(town, 0);
  return around ? [...first, ...sheetPortions(around, first.flat().length)] : first;
}

function sheetPortions(data: Pick<MiniData, 'at' | 'grid' | 'shapes' | 'names'>, before: number): TownFeature[][] {
  const units = unitsOf(data) * 2 ** 14;
  const [ox, oy] = data.at;
  const degrees = (x: number, y: number): [number, number] => {
    const wx = ox / 2 ** 14 + x / units;
    const wy = oy / 2 ** 14 + y / units;
    return [Number((wx * 360 - 180).toFixed(6)), Number(((Math.atan(Math.sinh(Math.PI * (1 - 2 * wy))) * 180) / Math.PI).toFixed(6))];
  };
  const portions: TownFeature[][] = [];
  let some: TownFeature[] = [];
  let corners = 0;
  let id = before;
  let now: Group | null = null;
  /** Lines, or the first ring of a shape with its holes behind it. */
  let lines: Ring[] = [];
  let shapes: Ring[][] = [];
  const close = () => {
    if (!now || !(lines.length + shapes.length)) return;
    some.push({
      type: 'Feature', id: ++id, properties: SAID[now],
      geometry: FILLED.has(now) ? { type: 'MultiPolygon', coordinates: shapes } : { type: 'MultiLineString', coordinates: lines },
    });
    lines = [];
    shapes = [];
    if (corners < AT_ONCE) return;
    portions.push(some);
    some = [];
    corners = 0;
  };
  let held = 0;
  eachShape(data.shapes, (group, points) => {
    const filled = FILLED.has(group);
    const hole = filled && areaOf(points) < 0;
    if (group !== now || (held > AT_ONCE / 2 && !hole)) {
      close();
      now = group;
      held = 0;
    }
    const ring: Ring = [];
    for (let k = 0; k < points.length; k += 2) ring.push(degrees(points[k]!, points[k + 1]!));
    corners += ring.length;
    held += ring.length;
    if (!filled) return void lines.push(ring);
    ring.push(ring[0]!);
    const outside = hole ? shapes.at(-1) : undefined;
    if (outside) outside.push(ring);
    else shapes.push([ring]);
  });
  close();
  for (const [x, y, turn, length, name] of data.names ?? []) {
    const dx = (Math.cos((turn * Math.PI) / 180) * length) / 2;
    const dy = (Math.sin((turn * Math.PI) / 180) * length) / 2;
    some.push({ type: 'Feature', id: ++id, properties: { layer: 'transportation_name', class: 'minor', name }, geometry: { type: 'LineString', coordinates: [degrees(x - dx, y - dy), degrees(x + dx, y + dy)] } });
  }
  if (some.length) portions.push(some);
  return portions;
}
