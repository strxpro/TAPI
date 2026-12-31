/**
 * The letter "t" as something that bends: its foot curls into a ramp, its arms droop, its body swells round the ball
 * inside. With everything at rest it is the "t" of the sign, point for point. Units of the sign: baseline y = 0, y grows down.
 */
import { WORD } from '../word';
import { mix } from './motion';

type Point = readonly [number, number];
/** One corner of the outline, remembered as a place on the line of the letter (`at`) and a distance from it (`off`). */
interface Bone {
  zone: 'top' | 'stem' | 'arc' | 'tail';
  at: number;
  off: number;
  x: number;
  y: number;
}
export interface Shape {
  /** 0 the foot of the sign, 1 the ramp. A little below 0 and above 1 when it springs. */
  bend: number;
  /** Pressed down (+) or stretched up (−), as a part of its height. */
  squash: number;
  /** How far the top goes sideways. */
  lean: number;
  /** How far the ends of the bar hang. */
  droop: number;
  /** Where along the line the ball is (null: no ball inside) and how much the letter swells there. */
  ball: number | null;
  swell: number;
}

const [MID, FOOT, KNEE, R0, L0, HALF] = [35.5, -12.5, -71, 25, 13.5, 15.5];
/** The rounded end of the foot is moved, not stretched. */
const END = 5.5;
const CAP = 7;
/** The ramp: a wider turn, a longer tail and how far it turns up. */
const RAMP = { r: 33, tail: 40, turn: (62 * Math.PI) / 180, thick: 1.06 };
const Q = Math.PI / 2;

/** Never shorter than in the sign, also when the foot springs past it. */
const tailOf = (bend: number): number => mix(L0, RAMP.tail, Math.max(0, bend));

interface Spot {
  x: number;
  y: number;
  /** The way out of the line. */
  nx: number;
  ny: number;
}
/** A place on the middle line: `zone` and how far in it (stem and tail 0–1, arc as an angle). */
function line(zone: Bone['zone'], at: number, bend: number): Spot {
  const r = mix(R0, RAMP.r, bend);
  const knee = FOOT - r;
  if (zone === 'stem') return { x: MID, y: mix(KNEE, knee, at), nx: -1, ny: 0 };
  if (zone === 'arc') return { x: MID + r - r * Math.cos(at), y: knee + r * Math.sin(at), nx: -Math.cos(at), ny: Math.sin(at) };
  const all = tailOf(bend);
  const left = (1 - at) * L0;
  const long = left < END ? all - left : (all - END) * ((at * L0) / (L0 - END));
  // The turn is made before the end, the last piece is straight: the ball leaves in one clear direction and the end keeps its corners.
  const bow = bend > 0 ? all - CAP : all;
  const k = (RAMP.turn * bend) / bow;
  const on = Math.min(long, bow);
  const a = k * on;
  const rest = long - on;
  const flat = Math.abs(k) < 1e-5;
  return {
    x: MID + r + (flat ? on : Math.sin(a) / k) + rest * Math.cos(a),
    y: FOOT - (flat ? 0 : (1 - Math.cos(a)) / k) - rest * Math.sin(a),
    nx: Math.sin(a),
    ny: Math.cos(a),
  };
}
function tailAt(long: number, bend: number): Spot {
  const all = tailOf(bend);
  const left = all - long;
  return line('tail', left < END ? 1 - left / L0 : ((long / (all - END)) * (L0 - END)) / L0, bend);
}

/** The same line by its length, counted from the top of the letter, with the way forward. */
export function track(s: number, bend: number): { x: number; y: number; dx: number; dy: number; end: number } {
  const r = mix(R0, RAMP.r, bend);
  const straight = FOOT - r + 137;
  const arc = r * Q;
  const end = straight + arc + tailOf(bend);
  if (s <= straight) return { x: MID, y: s - 137, dx: 0, dy: 1, end };
  const p = s <= straight + arc ? line('arc', (s - straight) / r, bend) : tailAt(s - straight - arc, bend);
  return { x: p.x, y: p.y, dx: p.ny, dy: -p.nx, end };
}
function lengthAt(b: Bone, bend: number): number {
  const r = mix(R0, RAMP.r, bend);
  const straight = FOOT - r + 137;
  if (b.zone === 'top') return b.y + 137;
  if (b.zone === 'stem') return mix(KNEE, FOOT - r, b.at) + 137;
  if (b.zone === 'arc') return straight + r * b.at;
  const left = (1 - b.at) * L0;
  return straight + r * Q + (left < END ? tailOf(bend) - left : (tailOf(bend) - END) * ((b.at * L0) / (L0 - END)));
}

function bone([x, y]: Point): Bone {
  if (y < KNEE) return { zone: 'top', at: 0, off: x - MID, x, y };
  if (y <= FOOT - R0) return { zone: 'stem', at: (y - KNEE) / (FOOT - R0 - KNEE), off: MID - x, x, y };
  if (x <= MID + R0) {
    const dx = x - MID - R0;
    const dy = y - FOOT + R0;
    return { zone: 'arc', at: Math.atan2(dy, -dx), off: Math.hypot(dx, dy) - R0, x, y };
  }
  return { zone: 'tail', at: (x - MID - R0) / L0, off: y - FOOT, x, y };
}

/** Handles of the curves are bent as points lying almost on their corner and pulled out to full length after: every join stays smooth. */
const NEAR = 0.04;
/** The outline of the sign, cut into short curves so it can bend anywhere. */
const OUTLINE: readonly Bone[] = (() => {
  const out: Point[] = [];
  let p: Point = [0, 0];
  let first: Point = p;
  const cut = (a: Point, b: Point, c: Point, d: Point, pieces: number): void => {
    const on = (t: number, i: 0 | 1): number => { const u = 1 - t; return u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i]; };
    const way = (t: number, i: 0 | 1): number => { const u = 1 - t; return 3 * (u * u * (b[i] - a[i]) + 2 * u * t * (c[i] - b[i]) + t * t * (d[i] - c[i])); };
    const h = NEAR / pieces / 3;
    for (let i = 0; i < pieces; i++) {
      const [t0, t1] = [i / pieces, (i + 1) / pieces];
      out.push([on(t0, 0) + way(t0, 0) * h, on(t0, 1) + way(t0, 1) * h], [on(t1, 0) - way(t1, 0) * h, on(t1, 1) - way(t1, 1) * h], [on(t1, 0), on(t1, 1)]);
    }
  };
  const straight = (q: Point): void => {
    const far = Math.hypot(q[0] - p[0], q[1] - p[1]);
    cut(p, [mix(p[0], q[0], 1 / 3), mix(p[1], q[1], 1 / 3)], [mix(p[0], q[0], 2 / 3), mix(p[1], q[1], 2 / 3)], q, Math.max(1, Math.round(far / 9)));
    p = q;
  };
  for (const [, command, rest = ''] of WORD.parts.t.matchAll(/([MVHCZ])([^MVHCZ]*)/g)) {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (command === 'M') {
      p = first = [a, b];
      out.push(p);
    } else if (command === 'V') straight([p[0], a]);
    else if (command === 'H') straight([a, p[1]]);
    else if (command === 'C') {
      const far = Math.hypot(e - p[0], f - p[1]);
      cut(p, [a, b], [c, d], [e, f], far > 30 ? 6 : far > 12 ? 4 : 1);
      p = [e, f];
    } else straight(first);
  }
  return out.map(bone);
})();

/** What the whole letter does to any point on it, so the ball inside goes with it. */
export function whole(x: number, y: number, s: Shape): Point {
  const up = -y / 137;
  return [MID + (x - MID) * (1 + s.squash * 0.55) + s.lean * up * Math.abs(up), y * (1 - s.squash)];
}
const f = (v: number): string => (Math.round(v * 100) / 100).toString();

function put(b: Bone, s: Shape): Point {
  const thick = b.zone === 'top' || b.zone === 'stem' ? 1 : mix(1, RAMP.thick, Math.max(0, s.bend));
  const onBody = b.zone !== 'top' || Math.abs(b.off) <= HALF + 0.6;
  let { x, y } = b;
  let off = b.off * thick;
  if (s.ball !== null && onBody) off += Math.sign(off) * s.swell * Math.exp(-(((lengthAt(b, s.bend) - s.ball) / 13) ** 2));
  if (b.zone === 'top') {
    if (onBody) x = MID + off;
    else y += s.droop * Math.max(0, (Math.abs(b.off) - HALF) / 23) ** 1.5;
  } else {
    const p = line(b.zone, b.at, s.bend);
    x = p.x + p.nx * off;
    y = p.y + p.ny * off;
  }
  return whole(x, y, s);
}
/** The outline now. */
export function outlineOf(s: Shape): string {
  const pts = OUTLINE.map((b) => put(b, s));
  const pull = ([px, py]: Point, [hx, hy]: Point): string => `${f(px + (hx - px) / NEAR)} ${f(py + (hy - py) / NEAR)}`;
  let p = pts[0]!;
  let d = `M${f(p[0])} ${f(p[1])}`;
  for (let i = 1; i < pts.length; i += 3) {
    const q = pts[i + 2]!;
    d += `C${pull(p, pts[i]!)} ${pull(q, pts[i + 1]!)} ${f(q[0])} ${f(q[1])}`;
    p = q;
  }
  return `${d}Z`;
}
