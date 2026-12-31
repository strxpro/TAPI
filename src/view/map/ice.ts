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
/** Plates smaller than this on the screen are one sheet, px; from `LINES_ALL` on each of them is a block of its own. */
export const LINES_FROM = 9;
const LINES_ALL = 40;
/**
 * What makes it ice and not a pale map: every plate has a tone of its own, light on the sides turned to the sun and shade on the others,
 * and between two plates one looks into the dark. How strongly, 0–1.
 */
export const LOOK = { lighter: 0.42, darker: 0.2, light: 0.78, shade: 0.34, gap: 0.62, rim: 1.8, drop: 0.2 } as const;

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

const between = (low: number, value: number, high: number): number => Math.min(high, Math.max(low, value));
/** How thick the ice looks at its edge, px. */
export const thickness = (platePx: number): number => between(1.5, platePx * 0.11, 10);
/** Half of the gap between two plates, and how far the light on their sides reaches in, px. */
export const gapAt = (platePx: number): number => between(0.45, platePx * 0.013, 1.5);
export const bevelAt = (platePx: number): number => between(1, platePx * 0.05, 5);
/** 0–1: how much of all that is seen on plates of this size. */
export const linesAt = (platePx: number): number => between(0, (platePx - LINES_FROM) / (LINES_ALL - LINES_FROM), 1);

const TONES = [-1, -0.3, 0.35, 1] as const;
/** −1…1: how much darker or lighter this plate is than the others. */
export const toneOf = (luck: number): number => TONES[Math.min(3, Math.floor(((luck * 5) % 1) * 4))]!;
/** −1…1: how much light falls on a side of a plate. The sun stands in the north-west, as it does over the houses. */
export function lightOn(ax: number, ay: number, bx: number, by: number): number {
  // Corners go around clockwise (y is down), so the way out of the plate is on the left.
  const sun = ((by - ay) * -0.5 - (bx - ax) * -0.866) / (Math.hypot(bx - ax, by - ay) || 1);
  return sun > 0.5 ? 1 : sun > 0 ? 0.4 : sun > -0.5 ? -0.4 : -1;
}

/**
 * The broken edge. Every side where the ice ends keeps teeth of the plate that is gone: `tooth` gets their corners (the last one is the tip),
 * `rim` the free sides between ice and town, and whether the town lies south of them, so that the thickness of the ice is seen. m from the anchor.
 */
export function edges(
  open: Iterable<number>, isOpen: (i: number, j: number) => boolean,
  tooth: (ax: number, ay: number, bx: number, by: number, tx: number, ty: number) => void,
  rim: (ax: number, ay: number, bx: number, by: number, south: boolean) => void,
): void {
  for (const key of open) {
    const [i, j] = cellOf(key);
    const plate = plateAt(i, j);
    const [ox, oy, sides] = [i * PLATE_M, j * PLATE_M, plate.rim];
    const [mx, my] = [ox + plate.x, oy + plate.y];
    for (let k = 0; k < sides.length; k += 2) {
      if (isOpen(i + plate.beside[k]!, j + plate.beside[k + 1]!)) continue;
      const next = (k + 2) % sides.length;
      const [ax, ay, bx, by] = [ox + sides[k]!, oy + sides[k + 1]!, ox + sides[next]!, oy + sides[next + 1]!];
      const some = (n: number): number => (plate.luck * 97 + k * 0.618 + n * 0.381) % 1;
      // Two teeth on a long side, one on a short one.
      const split = Math.hypot(bx - ax, by - ay) > PLATE_M * 0.45 ? 0.32 + 0.36 * some(1) : 1;
      let [px, py] = [ax, ay];
      for (const [from, to, n] of split < 1 ? [[0, split, 2], [split, 1, 4]] as const : [[0, 1, 2]] as const) {
        const [ex, ey] = [ax + (bx - ax) * to, ay + (by - ay) * to];
        const along = from + (to - from) * (0.25 + 0.5 * some(n));
        const deep = 0.08 + 0.34 * some(n + 1) ** 1.5;
        const [cx, cy] = [ax + (bx - ax) * along, ay + (by - ay) * along];
        const [tx, ty] = [cx + (mx - cx) * deep, cy + (my - cy) * deep];
        tooth(px, py, ex, ey, tx, ty);
        rim(px, py, tx, ty, tx > px);
        rim(tx, ty, ex, ey, ex > tx);
        [px, py] = [ex, ey];
      }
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
/** A tooth of the broken edge hides nearly everything: it is seen from its side. */
export const TOOTH = 0.9;
export const iceScale = (anchor: LatLng, zoom: number): number => worldPerMetre(anchor.lat) * worldPx(zoom);

/** The ice on an ordinary canvas, in the same order as in iceLayer.ts. The transform of `ctx` already says how many of its pixels are one of the screen. */
export function layIce(ctx: CanvasRenderingContext2D, { open, opacity }: Ice, colors: MapColors, { x, y, scale, width, height, from = 0, to = height }: IceView): void {
  const size = PLATE_M * scale;
  const [left, top] = [Math.floor(-x / size) - 1, Math.floor((from - y) / size) - 1];
  const [right, bottom] = [Math.floor((width - x) / size) + 1, Math.floor((to - y) / size) + 1];
  const seen: number[] = [];
  for (const key of open) {
    const [i, j] = cellOf(key);
    if (i >= left && i <= right && j >= top && j <= bottom) seen.push(key);
  }
  const shape = (path: CanvasPath, points: readonly number[], ox = 0, oy = 0) => {
    for (let k = 0; k < points.length; k += 2) {
      const [px, py] = [x + (ox + points[k]!) * scale, y + (oy + points[k + 1]!) * scale];
      if (k) path.lineTo(px, py);
      else path.moveTo(px, py);
    }
    path.closePath();
  };
  const fill = (path: Path2D, color: string, alpha: number) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fill(path);
  };
  ctx.save();
  // All around, the other way than the plates: they are holes in it.
  const sheet = new Path2D();
  sheet.moveTo(0, 0);
  sheet.lineTo(0, height);
  sheet.lineTo(width, height);
  sheet.lineTo(width, 0);
  sheet.closePath();
  for (const key of seen) {
    const [i, j] = cellOf(key);
    shape(sheet, plateAt(i, j).rim, i * PLATE_M, j * PLATE_M);
  }
  fill(sheet, colors.fog, opacity);

  const lines = linesAt(size);
  if (lines > 0) {
    const bevel = bevelAt(size) / scale;
    const [tones, lights, gaps] = [new Map<number, Path2D>(), new Map<number, Path2D>(), new Path2D()];
    const of = (paths: Map<number, Path2D>, level: number): Path2D => {
      const path = paths.get(level) ?? new Path2D();
      paths.set(level, path);
      return path;
    };
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        if (open.has(keyOf(i, j))) continue;
        const { rim, x: mx, y: my, luck } = plateAt(i, j);
        const [ox, oy] = [i * PLATE_M, j * PLATE_M];
        shape(of(tones, toneOf(luck)), rim, ox, oy);
        shape(gaps, rim, ox, oy);
        for (let k = 0; k < rim.length; k += 2) {
          const next = (k + 2) % rim.length;
          const [ax, ay, bx, by] = [rim[k]!, rim[k + 1]!, rim[next]!, rim[next + 1]!];
          const far = ((bx - ax) * (my - ay) - (by - ay) * (mx - ax)) / (Math.hypot(bx - ax, by - ay) || 1);
          const t = Math.min(1, bevel / Math.max(far, 0.1));
          shape(of(lights, lightOn(ax, ay, bx, by)), [ax, ay, bx, by, bx + (mx - bx) * t, by + (my - by) * t, ax + (mx - ax) * t, ay + (my - ay) * t], ox, oy);
        }
      }
    }
    for (const [tone, path] of tones) fill(path, tone > 0 ? colors.crack : colors.iceSide, lines * Math.abs(tone) * (tone > 0 ? LOOK.lighter : LOOK.darker));
    for (const [light, path] of lights) fill(path, light > 0 ? colors.crack : colors.iceSide, lines * Math.abs(light) * (light > 0 ? LOOK.light : LOOK.shade));
    ctx.strokeStyle = colors.iceSide;
    ctx.lineWidth = gapAt(size) * 2;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = LOOK.gap * lines;
    ctx.stroke(gaps);
  }

  const thick = thickness(size);
  const [drops, sides, teeth, rims] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const wall = (path: Path2D, x1: number, y1: number, x2: number, y2: number, down: number) => {
    path.moveTo(x1, y1);
    path.lineTo(x2, y2);
    path.lineTo(x2, y2 + down);
    path.lineTo(x1, y1 + down);
    path.closePath();
  };
  edges(seen, (i, j) => open.has(keyOf(i, j)), (...points) => shape(teeth, points), (ax, ay, bx, by, south) => {
    const [x1, y1, x2, y2] = [x + ax * scale, y + ay * scale, x + bx * scale, y + by * scale];
    rims.moveTo(x1, y1);
    rims.lineTo(x2, y2);
    if (!south) return;
    wall(drops, x1, y1, x2, y2, thick * 2);
    wall(sides, x1, y1, x2, y2, thick);
  });
  fill(drops, colors.iceSide, LOOK.drop);
  fill(sides, colors.iceSide, 1);
  fill(teeth, colors.fog, TOOTH);
  ctx.strokeStyle = colors.crack;
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  ctx.lineWidth = LOOK.rim;
  ctx.stroke(rims);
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
