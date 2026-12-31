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
import { FOG } from '../config/business';
import { smooth } from '../motion/spring';
import { tilesOf, worldPerMetre, worldPx } from './geo';
import { layers, WALLS } from './style';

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
}
interface Sheet extends Pick<MiniData, 'at' | 'size' | 'grid'> {
  /** Quarters of a tile, so that a street far away costs nothing. */
  cells: Cell[];
}
export interface Mini extends Omit<MiniData, 'shapes' | 'around'>, Sheet {
  around?: Sheet;
}
const CELLS_IN_TILE = 4;

/* Small numbers as one letter, larger ones as two, three or four. Packs squeeze such text much better than base64. */
const LETTERS = ' !#$%&()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~';
const BASE = LETTERS.length;
const ONE = 75;

/** Every shape in turn: x, y, x, y… The list is used again for the next one. */
export function eachShape(shapes: string, take: (group: Group, points: readonly number[]) => void): void {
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
  for (const group of GROUPS) {
    for (let left = next(); left > 0; left--) {
      points.length = 0;
      for (let corners = next(); corners > 0; corners--) {
        x += next();
        y += next();
        points.push(x, y);
      }
      take(group, points);
    }
  }
}

export const openMini = ({ around, shapes, ...rest }: MiniData): Mini => ({
  ...rest, cells: cellsOf(rest, shapes), ...(around ? { around: { at: around.at, size: around.size, grid: around.grid, cells: cellsOf(around, around.shapes) } } : {}),
});

function cellsOf(sheet: Pick<MiniData, 'grid'>, shapes: string): Cell[] {
  const side = unitsOf(sheet) / CELLS_IN_TILE;
  const cells = new Map<number, Cell>();
  eachShape(shapes, (group, points) => {
    const key = Math.floor(points[0]! / side) * 4096 + Math.floor(points[1]! / side);
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { box: [Infinity, Infinity, -Infinity, -Infinity], paths: {} }));
    const { box } = cell;
    const path = (cell.paths[group] ??= new Path2D());
    for (let k = 0; k < points.length; k += 2) {
      const x = points[k]!;
      const y = points[k + 1]!;
      if (k) path.lineTo(x, y);
      else path.moveTo(x, y);
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
    if (FILLED.has(group)) path.closePath();
  });
  return [...cells.values()];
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
  /** The mist over the town, thin where somebody has been: like fogLayer.ts, without its billows. */
  mist?: { opacity: number; holes: readonly LatLng[] };
  /** Only one of so many strips from the top: a large picture is painted a strip at a time, so that no finger waits for it. */
  strip?: { at: number; of: number };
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

  const roofs: readonly Group[] = ['roof0', 'roof1', 'roof2'];
  for (const layer of layers({ colors, font: { family: 'sans-serif' }, riverM: mini.riverM })) {
    const groups = layer.id === 'roof' ? roofs : PAINTS[layer.id];
    if (!groups || zoom < (layer.minzoom ?? 0) || zoom >= (layer.maxzoom ?? 24)) continue;
    const paint = (layer.paint ?? {}) as Record<string, unknown>;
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
  if (look.mist && look.mist.opacity > 0) layMist(ctx, look, look.mist, ratio);
  if (font && mini.names) writeNames(ctx, mini, { ...look, ratio, font }, town);
  ctx.restore();
  return performance.now() - began;
}

/** Cut on a canvas of its own, and not a sharp one: it has no edges. */
function layMist(ctx: CanvasRenderingContext2D, look: MiniLook, { opacity, holes }: { opacity: number; holes: readonly LatLng[] }, ratio: number): void {
  const veil = document.createElement('canvas');
  const small = Math.min(1, ratio) / 2;
  veil.width = Math.ceil(look.width * small);
  veil.height = Math.ceil(look.height * small);
  const pen = veil.getContext('2d');
  if (!pen) return;
  pen.fillStyle = look.colors.fog;
  pen.fillRect(0, 0, veil.width, veil.height);
  pen.globalCompositeOperation = 'destination-out';
  const r = FOG.clearRadiusM * 1.3 * worldPerMetre(look.center.lat) * worldPx(look.zoom) * small;
  for (const hole of holes) {
    const at = projectMini(look, hole);
    const [x, y] = [at.x * small, at.y * small];
    if (x < -r || y < -r || x > veil.width + r || y > veil.height + r) continue;
    const gone = pen.createRadialGradient(x, y, 0, x, y, r);
    for (let i = 0; i <= 8; i++) gone.addColorStop(i / 8, `rgba(0,0,0,${1 - smooth(smooth((i / 8) * 1.3, 0.42, 1.3), 0.08, 0.92)})`);
    pen.fillStyle = gone;
    pen.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = opacity;
  ctx.drawImage(veil, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalAlpha = 1;
  veil.width = veil.height = 0;
}

/** One name of a street in a place, never upside down, never on another one. */
function writeNames(ctx: CanvasRenderingContext2D, { names = [] }: Mini, { colors, font, ratio, width, height, zoom }: MiniLook & { font: string; ratio: number }, { unit, left, top }: { unit: number; left: number; top: number }): void {
  const size = Math.min(15.5, 11.5 + Math.max(0, zoom - 14.5) * 1.15);
  const taken: { x: number; y: number; r: number }[] = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const [nx, ny, turn, length, name] of names) {
    const x = left + nx * unit;
    const y = top + ny * unit;
    ctx.font = `600 ${size}px ${font}`;
    const long = ctx.measureText(name).width;
    if (long > length * unit * 1.1 || x < 0 || y < 0 || x > width || y > height) continue;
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
