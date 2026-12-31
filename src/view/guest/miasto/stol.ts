/**
 * Things lying on a table: they slide, turn, push one another and stop. Pure numbers, so that it can be checked without a screen.
 * A thing with its word under it is a soft-cornered box; two of them never lie on each other.
 */
export interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Turn of the thing, degrees. The word under it stays straight. */
  a: number;
  w: number;
  /** Half of its width and of its height, px. */
  rx: number;
  ry: number;
  /** Where it lies when nobody touches the table. */
  hx: number;
  hy: number;
  /** In a hand: it goes where the finger goes and gives way to nobody. */
  held?: boolean;
}
export interface Room2 { w: number; h: number }

/** Speed lost in a second (e-times). */
const RUB = 2.7;
const HOME = 26;
const BOUNCE = 0.62;
const WALL = 0.55;
/** Slower than this it lies, px/s. */
const STILL = 5;
/** Corners of the box: 2 would be an ellipse, more is squarer. */
const P = 3.4;
const STEP = 0.008;
/** Nothing turns over: a cup would spill. */
const TURN = 48;

/** 1 = they touch, less = one lies on the other. */
export function apart(a: Puck, b: Puck): number {
  return (Math.abs((b.x - a.x) / (a.rx + b.rx)) ** P + Math.abs((b.y - a.y) / (a.ry + b.ry)) ** P) ** (1 / P);
}

/** Pushes two things off each other. Returns how hard they have met, px/s. */
function meet(a: Puck, b: Puck): number {
  const [sx, sy] = [a.rx + b.rx, a.ry + b.ry];
  let [dx, dy] = [b.x - a.x, b.y - a.y];
  if (!dx && !dy) dx = 0.1;
  const d = apart(a, b);
  if (d >= 1) return 0;
  // Straight out of the side they have met with.
  let nx = Math.sign(dx) * Math.abs(dx / sx) ** (P - 1) / sx;
  let ny = Math.sign(dy) * Math.abs(dy / sy) ** (P - 1) / sy;
  const long = Math.hypot(nx, ny) || 1;
  nx /= long;
  ny /= long;
  const deep = Math.min((1 / Math.max(d, 0.2) - 1) * Math.abs(dx * nx + dy * ny), 40);
  const [ia, ib] = [a.held ? 0 : 1 / (a.rx * a.ry), b.held ? 0 : 1 / (b.rx * b.ry)];
  const all = ia + ib;
  if (!all) return 0;
  a.x -= (nx * deep * ia) / all;
  a.y -= (ny * deep * ia) / all;
  b.x += (nx * deep * ib) / all;
  b.y += (ny * deep * ib) / all;
  const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (speed >= 0) return 0;
  const kick = (-(1 + BOUNCE) * speed) / all;
  const side = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
  if (!a.held) {
    a.vx -= kick * ia * nx;
    a.vy -= kick * ia * ny;
    a.w += side * 0.14;
  }
  if (!b.held) {
    b.vx += kick * ib * nx;
    b.vy += kick * ib * ny;
    b.w += side * 0.14;
  }
  return -speed;
}

function wall(one: Puck, { w, h }: Room2): number {
  let hit = 0;
  const [left, right, top, low] = [one.rx, Math.max(one.rx, w - one.rx), one.ry, Math.max(one.ry, h - one.ry)];
  if (one.x < left || one.x > right) {
    one.x = one.x < left ? left : right;
    const out = one.x === left ? -one.vx : one.vx;
    if (out > 0 && !one.held) {
      hit = out;
      one.vx *= -WALL;
      one.w += one.vy * 0.2;
    }
  }
  if (one.y < top || one.y > low) {
    one.y = one.y < top ? top : low;
    const out = one.y === top ? -one.vy : one.vy;
    if (out > 0 && !one.held) {
      hit = Math.max(hit, out);
      one.vy *= -WALL;
      one.w -= one.vx * 0.2;
    }
  }
  return hit;
}

export interface Moment {
  /** The hardest meeting of this step, px/s. */
  hit: number;
  still: boolean;
}
/**
 * `home` = everything drifts back to its own place (the page has shaken the table); without it things stay where they were
 * pushed. `extra` = what else can push them: a finger, a place that has landed in the middle.
 */
export function play(all: readonly Puck[], room: Room2, dt: number, home: boolean, extra: readonly Puck[] = []): Moment {
  let hit = 0;
  const n = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    for (const one of all) {
      if (one.held) continue;
      if (home) {
        one.vx += (one.hx - one.x) * HOME * h;
        one.vy += (one.hy - one.y) * HOME * h;
      }
      const left = Math.exp(-RUB * (home ? 2.2 : 1) * h);
      one.vx *= left;
      one.vy *= left;
      // It wants to lie the way it was laid, and rolls a little with its speed.
      one.w += (-one.a * 38 + one.vx * 0.5) * h;
      one.w *= Math.exp(-5 * h);
      one.a = Math.max(-TURN, Math.min(TURN, one.a + one.w * h));
      one.x += one.vx * h;
      one.y += one.vy * h;
    }
    for (let a = 0; a < all.length; a++) {
      for (let b = a + 1; b < all.length; b++) hit = Math.max(hit, meet(all[a]!, all[b]!));
      for (const other of extra) hit = Math.max(hit, meet(all[a]!, other));
    }
    for (const one of all) hit = Math.max(hit, wall(one, room));
  }
  const still = !all.some((one) => one.held || Math.hypot(one.vx, one.vy) > STILL || Math.abs(one.w) > 4 || Math.abs(one.a) > 1.5
    || (home && Math.hypot(one.hx - one.x, one.hy - one.y) > 1.5));
  if (still) for (const one of all) one.vx = one.vy = one.w = 0;
  return { hit, still };
}

/** Of the table, how much the things may cover: they need room to be pushed. */
const FULL = 0.68;
/** How high a table must be for these things. */
export const highFor = (sizes: readonly { rx: number; ry: number }[], w: number): number =>
  Math.ceil(Math.max(2 * Math.max(...sizes.map(({ ry }) => ry)), sizes.reduce((sum, { rx, ry }) => sum + 4 * rx * ry, 0) / (w * FULL)));

/** A steady number for a word, 0–1: the table is laid the same way every time. */
const chance = (seed: number): number => ((Math.sin(seed * 127.1 + 11.7) * 43758.5453) % 1 + 1) % 1;

/** Lays things on an empty table as if they had been put down one by one: left, right, never in a grid and never on each other. */
export function lay(sizes: readonly { rx: number; ry: number }[], width: number): { all: Puck[]; h: number } {
  for (let more = 0; ; more += 26) {
    const room = { w: width, h: highFor(sizes, width) + more };
    const all = sizes.map(({ rx, ry }, i): Puck => {
      const x = width * (i % 2 ? 0.74 : 0.26) + (chance(i + 1) - 0.5) * 46;
      const y = ((i + 0.6) / sizes.length) * room.h + (chance(i + 9) - 0.5) * 20;
      return { x, y, vx: 0, vy: 0, a: 0, w: 0, rx, ry, hx: 0, hy: 0 };
    });
    for (let i = 0; i < 400; i++) {
      for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) meet(all[a]!, all[b]!);
      for (const one of all) wall(one, room);
    }
    const free = all.every((one, i) => all.every((other, k) => k <= i || apart(one, other) > 0.985));
    if (!free && more < 400) continue;
    for (const one of all) Object.assign(one, { hx: one.x, hy: one.y, vx: 0, vy: 0, w: 0, a: 0 });
    return { all, h: room.h };
  }
}
