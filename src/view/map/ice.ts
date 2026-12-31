/**
 * The ice over everything that is still to be found. It is cut into plates once, by the ground and not by the screen: the map kept in the app
 * and the live one (iceLayer.ts) draw the same cracks in the same places. A plate that has been walked over or visited is gone as a whole.
 */
import type { LatLng } from '../api/contract';
import { FOG } from '../config/business';
import type { MapColors } from './colors';
import { toWorld, worldPerMetre, worldPx } from './geo';

/** From the middle of one plate to the next one, m. */
export const PLATE_M = 84;
/** After so many plates the pattern begins again. A power of two. */
export const REPEAT = 16;
/** So far on both sides of a walked path the ice is gone, m. */
export const WALK_M = 52;
/** Plates smaller than this on the screen have no lines between them, px. */
export const LINES_FROM = 11;
export const LINES = { all: 24, width: 1.15, strength: 0.62 } as const;

export interface Plate {
  /** Middle of the plate, m from the corner of its square. */
  x: number;
  y: number;
  /** Corners around it: x, y, x, y… */
  rim: readonly number[];
  /** Which plate lies behind the side that begins at each corner: di, dj, di, dj… */
  beside: readonly number[];
  /** 0–1, its own. */
  luck: number;
}

/** What is still under the ice and what is not. */
export interface Ice {
  /** Plates are counted from here: the middle of the town. */
  anchor: LatLng;
  opacity: number;
  /** Plates that are gone: `keyOf`. */
  open: ReadonlySet<number>;
  /** Where the guest has walked. */
  trail: readonly (readonly LatLng[])[];
}

/** The same numbers on every phone, so the ice never changes its shape. */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const throwOf = dice(20261231);
const SEEDS = Array.from({ length: REPEAT * REPEAT }, () => ({ x: 0.5 + (throwOf() - 0.5) * 0.8, y: 0.5 + (throwOf() - 0.5) * 0.8, luck: throwOf() }));
const wrap = (i: number): number => i & (REPEAT - 1);
const seedAt = (i: number, j: number) => SEEDS[wrap(j) * REPEAT + wrap(i)]!;

const MADE: (Plate | undefined)[] = [];
/** The plate in a square: everything that lies closer to its middle than to any other one. */
export function plateAt(i: number, j: number): Plate {
  const id = wrap(j) * REPEAT + wrap(i);
  return (MADE[id] ??= cut(wrap(i), wrap(j)));
}

function cut(i: number, j: number): Plate {
  const { x: sx, y: sy, luck } = seedAt(i, j);
  let rim = [-2, -2, 3, -2, 3, 3, -2, 3];
  let beside = [0, 0, 0, 0, 0, 0, 0, 0];
  // The nearest ones first: most of the others then have nothing left to cut.
  for (const reach of [1, 2]) for (let dj = -reach; dj <= reach; dj++) {
    for (let di = -reach; di <= reach; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== reach) continue;
      const other = seedAt(i + di, j + dj);
      const nx = other.x + di - sx;
      const ny = other.y + dj - sy;
      const far = (nx * (other.x + di + sx) + ny * (other.y + dj + sy)) / 2;
      const over = (k: number): number => rim[k]! * nx + rim[k + 1]! * ny - far;
      let reaches = false;
      for (let k = 0; k < rim.length && !reaches; k += 2) reaches = over(k) > 0;
      if (!reaches) continue;
      const points: number[] = [];
      const sides: number[] = [];
      for (let k = 0; k < rim.length; k += 2) {
        const next = (k + 2) % rim.length;
        const a = over(k);
        const b = over(next);
        if (a <= 0) {
          points.push(rim[k]!, rim[k + 1]!);
          sides.push(beside[k]!, beside[k + 1]!);
        }
        if (a <= 0 === b <= 0) continue;
        const t = a / (a - b);
        points.push(rim[k]! + (rim[next]! - rim[k]!) * t, rim[k + 1]! + (rim[next + 1]! - rim[k + 1]!) * t);
        // Coming out, the new side begins here; going back in, the old one goes on.
        if (a <= 0) sides.push(di, dj);
        else sides.push(beside[k]!, beside[k + 1]!);
      }
      rim = points;
      beside = sides;
    }
  }
  // To a decimetre, so that two plates share their corner exactly.
  const round = (value: number): number => Math.round(value * PLATE_M * 10) / 10;
  return { x: round(sx), y: round(sy), rim: rim.map(round), beside, luck };
}

const HALF = 4096;
export const keyOf = (i: number, j: number): number => (i + HALF) * 2 * HALF + (j + HALF);
export const cellOf = (key: number): [number, number] => [Math.floor(key / (2 * HALF)) - HALF, (key % (2 * HALF)) - HALF];

/** Metres east and south of the anchor. */
export function metresFrom(anchor: LatLng): (at: LatLng) => { x: number; y: number } {
  const from = toWorld(anchor);
  const per = worldPerMetre(anchor.lat);
  return (at) => {
    const { x, y } = toWorld(at);
    return { x: (x - from.x) / per, y: (y - from.y) / per };
  };
}

/** Adds every plate whose middle is closer than `far` metres, and always the one under that very point. */
function openAround(open: Set<number>, { x, y }: { x: number; y: number }, far: number): void {
  const reach = Math.max(far, PLATE_M * 1.5);
  const [left, right] = [Math.floor((x - reach) / PLATE_M), Math.floor((x + reach) / PLATE_M)];
  const [top, bottom] = [Math.floor((y - reach) / PLATE_M), Math.floor((y + reach) / PLATE_M)];
  if (left < -HALF || right >= HALF || top < -HALF || bottom >= HALF) return;
  let [nearest, under] = [Infinity, 0];
  for (let j = top; j <= bottom; j++) {
    for (let i = left; i <= right; i++) {
      const plate = plateAt(i, j);
      const away = Math.hypot(i * PLATE_M + plate.x - x, j * PLATE_M + plate.y - y);
      if (away < far) open.add(keyOf(i, j));
      if (away < nearest) [nearest, under] = [away, keyOf(i, j)];
    }
  }
  open.add(under);
}

/** Plates that a place opens around itself. */
export function platesAround(anchor: LatLng, at: LatLng): Set<number> {
  const open = new Set<number>();
  openAround(open, metresFrom(anchor)(at), FOG.clearRadiusM);
  return open;
}

/** Everything that is open: around the places and along the walked paths. */
export function openPlates(anchor: LatLng, places: readonly LatLng[], trail: Ice['trail'] = []): Set<number> {
  const open = new Set<number>();
  const place = metresFrom(anchor);
  for (const at of places) openAround(open, place(at), FOG.clearRadiusM);
  for (const line of trail) {
    let before: { x: number; y: number } | null = null;
    for (const point of line) {
      const here = place(point);
      const steps = before ? Math.max(1, Math.ceil(Math.hypot(here.x - before.x, here.y - before.y) / (WALK_M / 2))) : 1;
      for (let step = 1; step <= steps; step++) {
        const t = step / steps;
        openAround(open, before ? { x: before.x + (here.x - before.x) * t, y: before.y + (here.y - before.y) * t } : here, WALK_M);
      }
      before = here;
    }
  }
  return open;
}

/** How thick the ice looks at its edge, px. */
export const thickness = (platePx: number): number => Math.min(6, Math.max(1.5, platePx * 0.075));
/** 0–1: how well the lines between plates of this size are seen. */
export const linesAt = (platePx: number): number => Math.min(1, Math.max(0, (platePx - LINES_FROM) / (LINES.all - LINES_FROM)));

/** Sides where the ice ends: calls with both corners (m from the anchor) and whether the ice lies north of them, so that its thickness is seen. */
export function edges(open: Iterable<number>, isOpen: (i: number, j: number) => boolean, each: (ax: number, ay: number, bx: number, by: number, north: boolean) => void): void {
  for (const key of open) {
    const [i, j] = cellOf(key);
    const { rim, beside } = plateAt(i, j);
    for (let k = 0; k < rim.length; k += 2) {
      if (isOpen(i + beside[k]!, j + beside[k + 1]!)) continue;
      const next = (k + 2) % rim.length;
      const [ax, bx] = [i * PLATE_M + rim[k]!, i * PLATE_M + rim[next]!];
      // Corners go around clockwise (y is down), so the ice above a side is the one passed to the right.
      each(ax, j * PLATE_M + rim[k + 1]!, bx, j * PLATE_M + rim[next + 1]!, bx > ax);
    }
  }
}

export interface IceView {
  /** The anchor on the picture, px. */
  x: number;
  y: number;
  /** px in a metre. */
  scale: number;
  width: number;
  height: number;
  /** Only what lies between these two heights is painted. */
  from?: number;
  to?: number;
}
export const iceScale = (anchor: LatLng, zoom: number): number => worldPerMetre(anchor.lat) * worldPx(zoom);

/** The ice on an ordinary canvas. The transform of `ctx` already says how many of its pixels are one of the screen. */
export function layIce(ctx: CanvasRenderingContext2D, { open, opacity }: Ice, colors: MapColors, { x, y, scale, width, height, from = 0, to = height }: IceView): void {
  const size = PLATE_M * scale;
  const [left, top] = [Math.floor(-x / size) - 1, Math.floor((from - y) / size) - 1];
  const [right, bottom] = [Math.floor((width - x) / size) + 1, Math.floor((to - y) / size) + 1];
  const outline = (i: number, j: number) => {
    const { rim } = plateAt(i, j);
    for (let k = 0; k < rim.length; k += 2) {
      const [px, py] = [x + (i * PLATE_M + rim[k]!) * scale, y + (j * PLATE_M + rim[k + 1]!) * scale];
      if (k) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  const seen: number[] = [];
  for (const key of open) {
    const [i, j] = cellOf(key);
    if (i >= left && i <= right && j >= top && j <= bottom) seen.push(key);
  }
  ctx.save();
  // All around, the other way than the plates: they are holes in it.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, height);
  ctx.lineTo(width, height);
  ctx.lineTo(width, 0);
  ctx.closePath();
  for (const key of seen) outline(...cellOf(key));
  ctx.fillStyle = colors.fog;
  ctx.globalAlpha = opacity;
  ctx.fill();

  const lines = linesAt(size);
  if (lines > 0) {
    ctx.beginPath();
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) if (!open.has(keyOf(i, j))) outline(i, j);
    ctx.strokeStyle = colors.crack;
    ctx.lineWidth = LINES.width;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = LINES.strength * lines;
    ctx.stroke();
  }

  const thick = thickness(size);
  const [side, rim] = [new Path2D(), new Path2D()];
  edges(seen, (i, j) => open.has(keyOf(i, j)), (ax, ay, bx, by, north) => {
    const [x1, y1, x2, y2] = [x + ax * scale, y + ay * scale, x + bx * scale, y + by * scale];
    rim.moveTo(x1, y1);
    rim.lineTo(x2, y2);
    if (!north) return;
    side.moveTo(x1, y1);
    side.lineTo(x2, y2);
    side.lineTo(x2, y2 + thick);
    side.lineTo(x1, y1 + thick);
    side.closePath();
  });
  ctx.fillStyle = colors.iceSide;
  ctx.globalAlpha = 1;
  ctx.fill(side);
  ctx.strokeStyle = colors.crack;
  ctx.lineCap = 'round';
  ctx.lineWidth = LINES.width * 1.5;
  ctx.stroke(rim);
  ctx.restore();
}

/** Where the guest has walked: steps, one after another. */
export function layTrail(ctx: CanvasRenderingContext2D, { trail }: Ice, colors: MapColors, project: (at: LatLng) => { x: number; y: number }, zoom: number): void {
  if (!trail.length) return;
  const width = trailWidth(zoom);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const line of trail) {
    line.forEach((point, i) => {
      const { x, y } = project(point);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
  }
  ctx.strokeStyle = colors.trail;
  ctx.lineWidth = width;
  ctx.setLineDash([0.1 * width, TRAIL_GAP * width]);
  ctx.stroke();
  ctx.restore();
}
export const TRAIL_GAP = 1.9;
export const TRAIL_WIDTH = [[12, 2.2], [15, 4], [18, 7]] as const;
function trailWidth(zoom: number): number {
  const [[z0, w0], [z1, w1], [z2, w2]] = TRAIL_WIDTH;
  const mix = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));
  return zoom < z1 ? mix(w0, w1, (zoom - z0) / (z1 - z0)) : mix(w1, w2, (zoom - z1) / (z2 - z1));
}
