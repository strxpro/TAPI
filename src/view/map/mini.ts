/**
 * The middle of a town drawn on an ordinary canvas: what stands there in the first frame, long before MapLibre wakes up, and
 * instead of it where a still picture is enough. It is painted from the same layers as the live map (`style.ts`), in the same
 * place to a pixel, so the live map can simply fade in over it.
 *
 *   const mini = openMini(await miniOf('pl-skoczow'));     // about 30 kB, opened in a few milliseconds
 *   drawMini(canvas, mini, { center, zoom, width: 390, height: 200, colors: GUEST_LIGHT });
 *   projectMini({ center, zoom, width: 390, height: 200 }, venue)   // → { x, y } of a pin
 *
 * No MapLibre here: this file goes with the first screen.
 */
import type { LatLng } from '../api/contract';
import type { MapColors } from './colors';
import { tilesOf } from './geo';
import { iceScale, layIce, layTrail, type Ice } from './ice';
import { hueFrom } from './houses';
import { layers, perMetre, sideOf, STOREYS, TALLER, WALLS } from './style';

/** Written by tools/mapy/wytnij.py into src/view/assets/mapy. */
export interface MiniData {
  /** The north-west corner, in tiles of zoom 14. */
  at: readonly [x: number, y: number];
  /** In units of the drawing. */
  size: readonly [width: number, height: number];
  /** One unit: how many 4096ths of a tile. */
  grid: number;
  /** How wide the river is, metres: the light along the middle of it follows. */
  riverM: number;
  /** `GROUPS` one after another: how many shapes, then of each how many corners and the way from one to the next. */
  shapes: string;
  /** Street names: where, which way (degrees), how long the straight piece is, and the name. The most important first. */
  names?: readonly (readonly [x: number, y: number, turn: number, length: number, name: string])[];
  /** What lies around it for a few kilometres, with a hole where this map is: water, greens and main roads. */
  around?: Pick<MiniData, 'at' | 'size' | 'grid' | 'shapes'>;
}

const GROUPS = ['green', 'garden', 'sand', 'stream', 'water', 'river', 'square', 'path', 'street', 'avenue', 'motorway', 'rail', 'roof0', 'roof1', 'roof2'] as const;
export type Group = (typeof GROUPS)[number];
/** Shapes that are filled: their last corner joins the first. */
export const FILLED: ReadonlySet<Group> = new Set<Group>(['green', 'garden', 'sand', 'water', 'square', 'roof0', 'roof1', 'roof2']);
/** So many units of the drawing are one tile of zoom 14. */
export const unitsOf = ({ grid }: Pick<MiniData, 'grid'>): number => 4096 / grid;

/** What stands in one part of the town. */
interface Cell {
  /** Of everything in it, in units: west, north, east, south. */
  box: [number, number, number, number];
  paths: Partial<Record<Group, Path2D>>;
  /** The same houses once more, each of the three roofs in its six colours: `roof * 6 + colour`. */
  houses: Path2D[];
}
interface Sheet extends Pick<MiniData, 'at' | 'size' | 'grid'> {
  /** Quarters of a tile, so that a street far away costs nothing. */
  cells: Cell[];
}
export interface Mini extends Omit<MiniData, 'shapes' | 'around'>, Sheet {
  around?: Sheet;
}
const CELLS_IN_TILE = 4;

/** More than zero: the outside of a shape. A hole turns the other way and comes right after the shape it is in. */
export const areaOf = (points: readonly number[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i += 2) {
    const next = (i + 2) % points.length;
    sum += points[i]! * points[next + 1]! - points[next]! * points[i + 1]!;
  }
  return sum;
};

/* Small numbers as one letter, larger ones as two, three or four. Packs squeeze such text much better than base64. */
const LETTERS = ' !#$%&()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~';
const BASE = LETTERS.length;
const ONE = 75;

type Take = (group: Group, points: readonly number[]) => void;
/** Every shape in turn: x, y, x, y… The list is used again for the next one. */
export const eachShape = (shapes: string, take: Take): void => void readShapes(shapes, take)(Infinity);

/** The same a portion at a time: every call reads for so many milliseconds and says if there is more. */
export function readShapes(shapes: string, take: Take): (ms: number) => boolean {
  const value = new Uint8Array(128);
  for (let i = 0; i < BASE; i++) value[LETTERS.charCodeAt(i)] = i;
  let i = 0;
  const digit = () => value[shapes.charCodeAt(i++)]!;
  const next = (): number => {
    const first = digit();
    let n = first;
    if (first >= ONE) {
      const more = first < BASE - 2 ? 1 : first === BASE - 2 ? 2 : 3;
      n = more === 1 ? first - ONE : 0;
      for (let k = 0; k < more; k++) n = n * BASE + digit();
      n += ONE;
    }
    return n & 1 ? -((n + 1) >> 1) : n >> 1;
  };
  let x = 0;
  let y = 0;
  const points: number[] = [];
  let group = -1;
  let left = 0;
  return (ms) => {
    const until = ms === Infinity ? ms : performance.now() + ms;
    for (let read = 1; ; read++) {
      while (!left) {
        if (++group >= GROUPS.length) return false;
        left = next();
      }
      left--;
      points.length = 0;
      for (let corners = next(); corners > 0; corners--) {
        x += next();
        y += next();
        points.push(x, y);
      }
      take(GROUPS[group]!, points);
      if (read % 24 === 0 && until !== Infinity && performance.now() > until) return true;
    }
  };
}

/** `town`: its middle; the colours of the houses are counted from it. */
export function openMini(data: MiniData, town: LatLng): Mini {
  const { mini, more } = opening(data, town);
  more(Infinity);
  return mini;
}
/** The same without holding up a finger: a few milliseconds at a time, and in between whatever else waits. */
export async function openMiniSoftly(data: MiniData, town: LatLng): Promise<Mini> {
  const { mini, more } = opening(data, town);
  while (more(PORTION_MS)) await new Promise((next) => setTimeout(next));
  return mini;
}
const PORTION_MS = 6;
function opening({ around, shapes, ...rest }: MiniData, town: LatLng): { mini: Mini; more: (ms: number) => boolean } {
  const own = cellsOf(rest, shapes, town);
  const wide = around && cellsOf(around, around.shapes, town);
  const mini: Mini = { ...rest, cells: [], ...(around ? { around: { at: around.at, size: around.size, grid: around.grid, cells: [] } } : {}) };
  return {
    mini,
    more(ms) {
      if (own.more(ms) || wide?.more(ms)) return true;
      mini.cells = own.cells();
      if (mini.around && wide) mini.around.cells = wide.cells();
      return false;
    },
  };
}

const ROOFS = ['roof0', 'roof1', 'roof2'] as const;
function cellsOf(sheet: Pick<MiniData, 'at' | 'grid'>, shapes: string, town: LatLng): { more: (ms: number) => boolean; cells: () => Cell[] } {
  const units = unitsOf(sheet);
  const side = units / CELLS_IN_TILE;
  const cells = new Map<number, Cell>();
  const hue = hueFrom(town);
  let house: Path2D | null = null;
  const more = readShapes(shapes, (group, points) => {
    const key = Math.floor(points[0]! / side) * 4096 + Math.floor(points[1]! / side);
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { box: [Infinity, Infinity, -Infinity, -Infinity], paths: {}, houses: [] }));
    const { box } = cell;
    const roof = ROOFS.indexOf(group as (typeof ROOFS)[number]);
    const path = (cell.paths[group] ??= new Path2D());
    // A yard goes with its house, whatever it is far from.
    if (roof < 0) house = null;
    else if (!house || areaOf(points) > 0) {
      const corners = Array.from({ length: points.length / 2 }, (_, k) => [sheet.at[0] + points[2 * k]! / units, sheet.at[1] + points[2 * k + 1]! / units] as const);
      house = cell.houses[roof * 6 + hue(corners)] ??= new Path2D();
    }
    for (let k = 0; k < points.length; k += 2) {
      const x = points[k]!;
      const y = points[k + 1]!;
      if (k) {
        path.lineTo(x, y);
        house?.lineTo(x, y);
      } else {
        path.moveTo(x, y);
        house?.moveTo(x, y);
      }
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
    if (FILLED.has(group)) path.closePath();
    house?.closePath();
  });
  return { more, cells: () => [...cells.values()] };
}

export interface MiniView {
  center: LatLng;
  /** The same number as in MapLibre. */
  zoom: number;
  /** CSS pixels. */
  width: number;
  height: number;
  /** What is covered, as in <CityMap>: the middle moves away from it. */
  padding?: { top?: number; right?: number; bottom?: number; left?: number };
}

const middle = ({ width, height, padding: { top = 0, right = 0, bottom = 0, left = 0 } = {} }: MiniView): [number, number] =>
  [(width + left - right) / 2, (height + top - bottom) / 2];

/** Where a place is on the picture, CSS pixels from its corner: exactly where the live map puts it. */
export function projectMini(view: MiniView, at: LatLng): { x: number; y: number } {
  const tile = 512 * 2 ** (view.zoom - 14);
  const { x: cx, y: cy } = tilesOf(view.center);
  const { x, y } = tilesOf(at);
  const [mx, my] = middle(view);
  return { x: mx + (x - cx) * tile, y: my + (y - cy) * tile };
}

/** Whether the drawing covers the whole view. Outside of it there is only the land. */
export function coversMini({ at, size, grid }: Pick<MiniData, 'at' | 'size' | 'grid'>, view: MiniView): boolean {
  const units = unitsOf({ grid });
  const tile = 512 * 2 ** (view.zoom - 14);
  const { x: cx, y: cy } = tilesOf(view.center);
  const [mx, my] = middle(view);
  const left = cx - mx / tile;
  const top = cy - my / tile;
  return left >= at[0] && top >= at[1] && left + view.width / tile <= at[0] + size[0] / units && top + view.height / tile <= at[1] + size[1] / units;
}

/** The value of a style expression at a zoom. Only what `style.ts` writes: numbers and `interpolate` over the zoom. */
export function atZoom(value: unknown, zoom: number, fallback: number): number;
export function atZoom(value: unknown, zoom: number, fallback: readonly [number, number]): [number, number];
export function atZoom(value: unknown, zoom: number, fallback: number | readonly [number, number]): number | [number, number] {
  if (typeof value === 'number') return value;
  if (!Array.isArray(value) || value[0] !== 'interpolate') return typeof fallback === 'number' ? fallback : [...fallback];
  const base = (value[1] as [string, number?])[1] ?? 1;
  const stops: [number, number | [number, number]][] = [];
  for (let i = 3; i < value.length; i += 2) {
    const out = value[i + 1] as number | ['literal', [number, number]];
    stops.push([value[i] as number, typeof out === 'number' ? out : out[1]]);
  }
  const after = stops.findIndex(([z]) => z > zoom);
  if (after === 0) return stops[0]![1];
  if (after < 0) return stops[stops.length - 1]![1];
  const [z0, a] = stops[after - 1]!;
  const [z1, b] = stops[after]!;
  const t = base === 1 ? (zoom - z0) / (z1 - z0) : (base ** (zoom - z0) - 1) / (base ** (z1 - z0) - 1);
  return typeof a === 'number' ? a + ((b as number) - a) * t : [a[0] + ((b as [number, number])[0] - a[0]) * t, a[1] + ((b as [number, number])[1] - a[1]) * t];
}

/** Layer of the style → what it paints here. */
const PAINTS: Record<string, readonly Group[]> = {
  green: ['green'], garden: ['garden'], sand: ['sand'], stream: ['stream'], 'water-bank': ['water'], water: ['water'], shine: ['river'], square: ['square'], path: ['path'],
  'street-edge': ['street'], 'avenue-edge': ['avenue'], 'motorway-edge': ['motorway'], street: ['street'], avenue: ['avenue'], motorway: ['motorway'], rail: ['rail'],
  ...Object.fromEntries(Array.from({ length: WALLS }, (_, i) => [`wall-${i}`, ['roof0', 'roof1', 'roof2']])),
};

export interface MiniLook extends MiniView {
  colors: MapColors;
  /** Pixels of the screen for one CSS pixel. Default: those of this phone, at most 2, as in the live map. */
  ratio?: number;
  /** Letters for the names of streets, for a picture no live map replaces. Default: no names. */
  font?: string;
  /** The ice over what is still to be found, and the steps of the guest. */
  ice?: Ice;
  /** Only one of so many strips from the top: a large picture is painted a strip at a time, so that no finger waits for it. */
  strip?: { at: number; of: number };
  /** Houses are blocks, as they are seen by a camera that leans so far (degrees) and stands so far away (px; 0: too far to matter). Default: flat roofs. */
  eye?: { pitch: number; bearing: number; far: number };
}

/** Paints the town once. Returns the milliseconds it took. */
export function drawMini(canvas: HTMLCanvasElement, mini: Mini, look: MiniLook): number {
  const began = performance.now();
  const { colors, zoom, width, height, font, strip = { at: 0, of: 1 } } = look;
  const ratio = look.ratio ?? Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return 0;

  const { x: cx, y: cy } = tilesOf(look.center);
  const [mx, my] = middle(look);
  const tile = 512 * 2 ** (zoom - 14);
  const [first, last] = [Math.floor((h * strip.at) / strip.of), Math.floor((h * (strip.at + 1)) / strip.of)];
  const lay = (sheet: Sheet) => {
    /** CSS pixels in one unit. */
    const unit = tile / unitsOf(sheet);
    const left = mx - (cx - sheet.at[0]) * tile;
    const top = my - (cy - sheet.at[1]) * tile;
    /** The view in units, with room for wide lines and for roofs that stand north of their houses. */
    const air = 40 / unit;
    const seen = sheet.cells.filter(({ box: [x0, y0, x1, y1] }) =>
      x1 > -left / unit - air && y1 > (first / ratio - top) / unit - air && x0 < (width - left) / unit + air && y0 < (last / ratio - top) / unit + air);
    const stand = (dx = 0, dy = 0) => ctx.setTransform(ratio * unit, 0, 0, ratio * unit, ratio * (left + dx), ratio * (top + dy));
    return { unit, left, top, seen, stand };
  };
  const town = lay(mini);
  const sheets = mini.around ? [lay(mini.around), town] : [town];

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (strip.of > 1) {
    ctx.beginPath();
    ctx.rect(0, first, w, last - first);
    ctx.clip();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.land;
  ctx.fillRect(0, first, w, last - first);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const layer of layers({ colors, font: { family: 'sans-serif' }, riverM: mini.riverM })) {
    const groups = layer.id === 'roof' ? ROOFS : PAINTS[layer.id];
    if (!groups || zoom < (layer.minzoom ?? 0) || zoom >= (layer.maxzoom ?? 24)) continue;
    if (look.eye && layer.id.startsWith('wall-')) continue;
    if (look.eye && layer.id === 'roof') {
      ctx.globalAlpha = atZoom(paintOf(layer)['fill-opacity'], zoom, 1);
      for (const sheet of sheets) drawBlocks(ctx, sheet, look.eye, colors, { zoom, ratio, mx, my });
      ctx.globalAlpha = 1;
      continue;
    }
    const paint = paintOf(layer);
    // One layer after another over both sheets: where they meet, the water of one covers the bank of the other.
    if (layer.type === 'line') {
      ctx.globalAlpha = atZoom(paint['line-opacity'], zoom, 1);
      ctx.strokeStyle = paint['line-color'] as string;
      for (const { unit, seen, stand } of sheets) {
        ctx.lineWidth = atZoom(paint['line-width'], zoom, 1) / unit;
        stand();
        for (const group of groups) for (const { paths } of seen) paths[group] && ctx.stroke(paths[group]);
      }
    } else if (layer.type === 'fill') {
      const alpha = atZoom(paint['fill-opacity'], zoom, 1);
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      const shift = atZoom(paint['fill-translate'], zoom, [0, 0]);
      for (const { unit, seen, stand } of sheets) {
        stand(...shift);
        for (const [i, group] of groups.entries()) {
          ctx.fillStyle = layer.id === 'roof' ? colors.roofs[i]! : (paint['fill-color'] as string);
          ctx.strokeStyle = colors.wall;
          ctx.lineWidth = 1 / (unit * ratio);
          for (const { paths } of seen) {
            const path = paths[group];
            if (!path) continue;
            // Without the even-odd rule the yards of houses would be full.
            ctx.fill(path, 'evenodd');
            if (layer.id === 'roof') ctx.stroke(path);
          }
        }
      }
    }
  }
  ctx.globalAlpha = 1;
  if (look.ice) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const at = projectMini(look, look.ice.anchor);
    if (look.ice.opacity > 0) layIce(ctx, look.ice, colors, { ...at, scale: iceScale(look.ice.anchor, zoom), width, height, from: first / ratio, to: last / ratio });
    layTrail(ctx, look.ice, colors, (step) => projectMini(look, step), zoom);
  }
  ctx.restore();
  // A name may lie across two strips: written once, when all of the ground is there.
  if (font && mini.names && strip.at === strip.of - 1) {
    ctx.save();
    writeNames(ctx, mini, { ...look, ratio, font }, town);
    ctx.restore();
  }
  return performance.now() - began;
}

const paintOf = (layer: { paint?: unknown }): Record<string, unknown> => (layer.paint ?? {}) as Record<string, unknown>;

/** So many slices of a block at most, and one for so many pixels of its height. */
const SLICES = { most: 9, each: 2.2 } as const;
/**
 * A block is a pile of slices of itself. On a sheet that will lean back, a slice at a height is the same shape, only larger, seen from the
 * point the camera hangs over: exactly what a camera sees, with nothing three-dimensional to draw.
 */
function drawBlocks(ctx: CanvasRenderingContext2D, { unit, left, top, seen }: { unit: number; left: number; top: number; seen: Cell[] }, eye: NonNullable<MiniLook['eye']>, { blocks }: MapColors, { zoom, ratio, mx, my }: { zoom: number; ratio: number; mx: number; my: number }): void {
  const [tilt, turn] = [(eye.pitch * Math.PI) / 180, (eye.bearing * Math.PI) / 180];
  const [ox, oy] = [mx - eye.far * Math.sin(tilt) * Math.sin(turn), my + eye.far * Math.sin(tilt) * Math.cos(turn)];
  const over = eye.far * Math.cos(tilt);
  /** The slice `h` px over the ground. */
  const lift = (h: number) => {
    if (!eye.far) {
      const away = h * Math.tan(tilt);
      return ctx.setTransform(ratio * unit, 0, 0, ratio * unit, ratio * (left + away * Math.sin(turn)), ratio * (top - away * Math.cos(turn)));
    }
    const k = over / Math.max(over * 0.2, over - h);
    ctx.setTransform(ratio * unit * k, 0, 0, ratio * unit * k, ratio * (ox + (left - ox) * k), ratio * (oy + (top - oy) * k));
  };
  const metre = perMetre(zoom) * atZoom(['interpolate', ['linear'], ['zoom'], ...TALLER.flat()], zoom, 1);
  const cast = Math.min(26, 6 * metre);
  ctx.setTransform(ratio * unit, 0, 0, ratio * unit, ratio * (left + cast), ratio * (top + cast * 0.65));
  ctx.fillStyle = blocks.shadow;
  for (const { paths } of seen) for (const roof of ROOFS) paths[roof] && ctx.fill(paths[roof], 'evenodd');
  // From the ground up through all of the houses at once: what is higher always hides what is lower.
  const most = Math.max(...STOREYS) * metre;
  const step = most / Math.min(SLICES.most, Math.max(2, Math.round(most / SLICES.each)));
  const cuts = [...STOREYS.map((storeys, roof) => ({ h: storeys * metre, roof, top: true })), ...STOREYS.flatMap((storeys, roof) =>
    Array.from({ length: Math.ceil((storeys * metre) / step) }, (_, k) => ({ h: k * step, roof, top: false })))].sort((a, b) => a.h - b.h);
  for (const { h, roof, top: last } of cuts) {
    lift(h);
    for (let hue = 0; hue < 6; hue++) {
      const house = blocks.houses[hue]!;
      ctx.fillStyle = last ? house : sideOf(blocks, house, h / (STOREYS[roof]! * metre));
      for (const { houses } of seen) {
        const path = houses[roof * 6 + hue];
        if (path) ctx.fill(path, 'evenodd');
      }
    }
  }
}

/** Widths of the names, for letters of one pixel. */
const wide = new Map<string, number>();
/** One name of a street in a place, never upside down, never on another one. */
function writeNames(ctx: CanvasRenderingContext2D, { names = [] }: Mini, { colors, font, ratio, width, height, zoom }: MiniLook & { font: string; ratio: number }, { unit, left, top }: { unit: number; left: number; top: number }): void {
  const size = Math.min(15.5, 11.5 + Math.max(0, zoom - 14.5) * 1.15);
  const taken: { x: number; y: number; r: number }[] = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `600 ${size}px ${font}`;
  for (const [nx, ny, turn, length, name] of names) {
    const x = left + nx * unit;
    const y = top + ny * unit;
    if (x < 0 || y < 0 || x > width || y > height) continue;
    // Measuring is what costs here, and a name is as long as it was in the picture before.
    const key = `${font} ${name}`;
    let long = (wide.get(key) ?? 0) * size;
    if (!long) wide.set(key, (long = ctx.measureText(name).width) / size);
    if (long > length * unit * 1.1) continue;
    const r = long / 2 + 10;
    if (taken.some((t) => Math.hypot(t.x - x, t.y - y) < (t.r + r) * 0.72)) continue;
    taken.push({ x, y, r });
    const angle = (turn * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle) * ratio, Math.sin(angle) * ratio];
    ctx.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio);
    ctx.strokeStyle = colors.labelHalo;
    ctx.lineWidth = 3.6;
    ctx.strokeText(name, 0, 0);
    ctx.fillStyle = colors.labelStreet;
    ctx.fillText(name, 0, 0);
  }
}
