/** The town kept in the app as features for MapLibre, with the names of OpenMapTiles, so that `townLayers` can draw them. */
import type { LatLng } from '../api/contract';
import { hueFrom } from './houses';
import { areaOf, FILLED, readShapes, unitsOf, type Group, type MiniData } from './mini';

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
/** Reading them stops so often. */
const READ_MS = 6;

/** In portions: all of it at once would hold the main thread of a slow phone for a third of a second. The town first, then what lies around. */
export function* townPortions({ around, ...town }: MiniData, middle: LatLng): Generator<TownFeature[]> {
  const hue = hueFrom(middle);
  const last = yield* sheetPortions(town, 0, hue);
  if (around) yield* sheetPortions(around, last, hue);
}

/** Returns the last number it has given. An empty portion: it has read for a while, and somebody else may want the processor. */
function* sheetPortions(data: Pick<MiniData, 'at' | 'grid' | 'shapes' | 'names'>, before: number, hue: ReturnType<typeof hueFrom>): Generator<TownFeature[], number> {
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
  /** Houses of one colour go together. */
  let hues = new Map<number, Ring[][]>();
  const close = () => {
    if (!now || !(lines.length + shapes.length + hues.size)) return;
    if (lines.length) some.push({ type: 'Feature', id: ++id, properties: SAID[now], geometry: { type: 'MultiLineString', coordinates: lines } });
    if (shapes.length) some.push({ type: 'Feature', id: ++id, properties: SAID[now], geometry: { type: 'MultiPolygon', coordinates: shapes } });
    for (const [n, houses] of hues) some.push({ type: 'Feature', id: ++id, properties: { ...SAID[now], hue: n }, geometry: { type: 'MultiPolygon', coordinates: houses } });
    lines = [];
    shapes = [];
    hues = new Map();
    if (corners < AT_ONCE) return;
    portions.push(some);
    some = [];
    corners = 0;
  };
  let held = 0;
  let outside: Ring[] | null = null;
  const perTile = unitsOf(data);
  const more = readShapes(data.shapes, (group, points) => {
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
    if (hole && outside) return void outside.push(ring);
    outside = [ring];
    if (!group.startsWith('roof')) return void shapes.push(outside);
    const n = hue(Array.from({ length: points.length / 2 }, (_, k) => [ox + points[2 * k]! / perTile, oy + points[2 * k + 1]! / perTile] as const));
    if (!hues.has(n)) hues.set(n, []);
    hues.get(n)!.push(outside);
  });
  while (more(READ_MS)) yield portions.shift() ?? [];
  close();
  for (const [x, y, turn, length, name] of data.names ?? []) {
    const dx = (Math.cos((turn * Math.PI) / 180) * length) / 2;
    const dy = (Math.sin((turn * Math.PI) / 180) * length) / 2;
    some.push({ type: 'Feature', id: ++id, properties: { layer: 'transportation_name', class: 'minor', name }, geometry: { type: 'LineString', coordinates: [degrees(x - dx, y - dy), degrees(x + dx, y + dy)] } });
  }
  if (some.length) portions.push(some);
  yield* portions;
  return id;
}
