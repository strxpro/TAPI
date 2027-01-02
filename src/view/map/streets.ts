/**
 * The streets of a town as something one can walk along. It is made from the map that the app carries (mini.ts), so it works
 * without a network, and nobody else hears where the guest is going.
 *
 *   const streets = await openStreetsSoftly(DATA);          // up to a third of a second of work, in small pieces
 *   const way = findWay(streets, me, venue, 'walk');        // null: too far from any street, or no way there
 *   const on = follow(way, streets.plane(me));              // how far along, how far aside
 *   nextTurn(way, on.m)                                     // „za 80 m w lewo”
 *
 * What the drawing does not know is not here either: one-way streets, bans and timetables. That is enough for feet and for a
 * bike, never for a car.
 */
import type { LatLng } from '../api/contract';
import { tilesOf, toLatLng } from './geo';
import { eachShape, unitsOf, type Group, type MiniData } from './mini';

export type Gait = 'walk' | 'bike';
/** Metres from the north-west corner of the drawing: x to the east, y to the south. */
export interface Spot {
  x: number;
  y: number;
}
export type Side = 'left' | 'right' | 'half-left' | 'half-right' | 'back';
export interface Turn {
  /** Metres from the beginning of the way. */
  m: number;
  side: Side;
  /** The street that begins here, when the map knows its name. */
  street?: string;
}
export interface Way {
  gait: Gait;
  /** The line itself, from the first street to the last one. */
  line: readonly Spot[];
  /** Metres from the beginning to each point of the line. */
  at: readonly number[];
  metres: number;
  turns: readonly Turn[];
  /** Where it was asked from and to. What is between them and the line is not on any street: a yard, a square, a park. */
  from: Spot;
  to: Spot;
  /** The street one starts on. */
  street?: string;
}

/** What may be walked. Along a motorway nobody goes. */
const WALKED: Partial<Record<Group, { walk: number; bike: number }>> = {
  // How gladly: a metre there counts as so many.
  path: { walk: 0.94, bike: 1.12 },
  square: { walk: 0.94, bike: 1.3 },
  street: { walk: 1, bike: 1 },
  avenue: { walk: 1.12, bike: 1.3 },
};
/** The drawing is straightened by about two metres and rounded to one: ends that should meet may stand so far apart, m. */
const GAP = 7;
/** An end of a path often stops at the kerb. */
const PATH_GAP = 13;
/** Two lines that cross with no corner of either there may be a bridge: worth it only when it saves this much, m. */
const DOUBT = 14;
const KNOWN_CORNER = 4;
/** Farther from the nearest street than this, there is no honest way, m. */
export const REACH = 260;
/** Side of a square in the index of segments, m. */
const CELL = 45;

export interface Streets {
  /** Metres in one unit of the drawing. */
  unit: number;
  size: Spot;
  plane(at: LatLng): Spot;
  back(at: Spot): LatLng;
  /** Is it inside the drawing at all. */
  holds(at: LatLng): boolean;
  /** @internal */ graph: Graph;
}
interface Graph {
  x: number[];
  y: number[];
  /** For each node its edges, one after another. */
  edges: number[][];
  a: number[];
  b: number[];
  long: number[];
  /** Which way of walking it is, and the name of the street. */
  kind: number[];
  name: number[];
  names: string[];
  /** 1 for nodes from which one can get to almost everywhere. */
  main: Uint8Array;
  index: Map<number, number[]>;
}

const KINDS = ['path', 'square', 'street', 'avenue'] as const;
/** A step between two lines in one place: it has no length and belongs to neither. */
const LINK = 4;
/** Everything is inside the drawing or a step beside it, so a key is never negative for long. */
const cellKey = (x: number, y: number): number => Math.floor(x / CELL) * 65_536 + Math.floor(y / CELL);

interface Segment {
  line: number;
  a: number;
  b: number;
  cuts: { t: number; node: number }[];
}

type Drawing = Pick<MiniData, 'at' | 'size' | 'grid' | 'shapes' | 'names'>;

/** All at once, for tests and small towns. */
export function openStreets(data: Drawing): Streets {
  const work = opening(data);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
/** A piece of the work, ms: the rest of the frame belongs to what moves on the screen. */
const PIECE = 6;
/** The same between the frames of whatever is moving. */
export async function openStreetsSoftly(data: Drawing): Promise<Streets> {
  const work = opening(data);
  for (;;) {
    const until = performance.now() + PIECE;
    do {
      const step = work.next();
      if (step.done) return step.value;
    } while (performance.now() < until);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function* opening(data: Drawing): Generator<void, Streets> {
  const units = unitsOf(data);
  const north = toLatLng({ x: data.at[0], y: data.at[1] + data.size[1] / units / 2 });
  const unit = (40_075_016.686 * Math.cos((north.lat * Math.PI) / 180)) / 2 ** 14 / units;

  const g: Graph = { x: [], y: [], edges: [], a: [], b: [], long: [], kind: [], name: [], names: [], main: new Uint8Array(0), index: new Map() };
  const node = (x: number, y: number): number => (g.x.push(x), g.y.push(y), g.edges.push([]), g.x.length - 1);
  const known = new Map<number, number>();
  const corner = (ux: number, uy: number): number => {
    const key = (ux + 4096) * 65_536 + uy + 4096;
    let id = known.get(key);
    if (id === undefined) known.set(key, (id = node(ux * unit, uy * unit)));
    return id;
  };

  const kinds: number[] = [];
  const ends: { node: number; line: number; reach: number }[] = [];
  const segments: Segment[] = [];
  /** How many lines meet in a corner. An end nobody else comes to is looked after below. */
  const met = new Map<number, number>();
  const seen = new Set<number>();
  eachShape(data.shapes, (group, points) => {
    const kind = KINDS.indexOf(group as (typeof KINDS)[number]);
    if (kind < 0) return;
    const line = kinds.push(kind) - 1;
    const ids: number[] = [];
    for (let i = 0; i < points.length; i += 2) {
      const id = corner(points[i]!, points[i + 1]!);
      if (ids[ids.length - 1] !== id) ids.push(id);
    }
    if (group === 'square' && ids.length > 2) ids.push(ids[0]!);
    seen.clear();
    for (const id of ids) if (!seen.has(id)) seen.add(id), met.set(id, (met.get(id) ?? 0) + 1);
    for (let i = 1; i < ids.length; i++) segments.push({ line, a: ids[i - 1]!, b: ids[i]!, cuts: [] });
    if (group !== 'square' && ids.length > 1) for (const end of [ids[0]!, ids[ids.length - 1]!]) ends.push({ node: end, line, reach: group === 'path' ? PATH_GAP : GAP });
  });

  // Which segments pass through a square of the town.
  const near = new Map<number, number[]>();
  const cellsOf = (x0: number, y0: number, x1: number, y1: number, take: (key: number) => void): void => {
    for (let x = Math.floor(Math.min(x0, x1) / CELL); x <= Math.floor(Math.max(x0, x1) / CELL); x++)
      for (let y = Math.floor(Math.min(y0, y1) / CELL); y <= Math.floor(Math.max(y0, y1) / CELL); y++) take(x * 65_536 + y);
  };
  segments.forEach(({ a, b }, i) => cellsOf(g.x[a]!, g.y[a]!, g.x[b]!, g.y[b]!, (key) => {
    const there = near.get(key);
    if (there) there.push(i);
    else near.set(key, [i]);
  }));

  const links: [number, number, number][] = [];
  // Two lines that cross in the middle of both. Flat numbers: a large town has a few hundred thousand pairs of neighbours.
  const count = segments.length;
  const [X0, Y0, X1, Y1] = [new Float64Array(count), new Float64Array(count), new Float64Array(count), new Float64Array(count)];
  for (let i = 0; i < count; i++) {
    const { a, b } = segments[i]!;
    X0[i] = g.x[a]!, Y0[i] = g.y[a]!, X1[i] = g.x[b]!, Y1[i] = g.y[b]!;
  }
  yield;
  for (const [key, here] of near) {
    yield;
    for (let i = 0; i < here.length; i++) {
      const one = here[i]!;
      const ax = X0[one]!, ay = Y0[one]!, bx = X1[one]!, by = Y1[one]!;
      const west = Math.min(ax, bx), east = Math.max(ax, bx), north = Math.min(ay, by), south = Math.max(ay, by);
      for (let j = i + 1; j < here.length; j++) {
        const two = here[j]!;
        const cx = X0[two]!, cy = Y0[two]!, dx = X1[two]!, dy = Y1[two]!;
        if ((cx < west && dx < west) || (cx > east && dx > east) || (cy < north && dy < north) || (cy > south && dy > south)) continue;
        const turn = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
        if (Math.abs(turn) < 1e-9) continue;
        const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / turn;
        const s = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / turn;
        if (t < 0 || t > 1 || s < 0 || s > 1) continue;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        const p = segments[one]!;
        const q = segments[two]!;
        // The pair may meet in several squares of the index: it counts in the one where they cross.
        if (cellKey(x, y) !== key || p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b) continue;
        const [mine, other] = [node(x, y), node(x, y)];
        p.cuts.push({ t, node: mine });
        q.cuts.push({ t: s, node: other });
        const sure = [p.a, p.b, q.a, q.b].some((id) => Math.hypot(g.x[id]! - x, g.y[id]! - y) < KNOWN_CORNER);
        links.push([mine, other, sure ? 0 : DOUBT]);
      }
    }
  }
  // An end that stops just before another line.
  for (const { node: id, line, reach } of ends) {
    if ((met.get(id) ?? 0) > 1) continue;
    yield;
    const [x, y] = [g.x[id]!, g.y[id]!];
    let best: { segment: Segment; t: number; far: number } | null = null;
    cellsOf(x - reach, y - reach, x + reach, y + reach, (key) => {
      for (const i of near.get(key) ?? []) {
        const segment = segments[i]!;
        if (segment.line === line) continue;
        const foot = footOn(g, segment.a, segment.b, x, y);
        if (foot.far <= reach && (!best || foot.far < best.far)) best = { segment, ...foot };
      }
    });
    if (!best) continue;
    const { segment, t, far } = best as { segment: Segment; t: number; far: number };
    const [a, b] = [segment.a, segment.b];
    const foot = t <= 0 ? a : t >= 1 ? b : node(g.x[a]! + (g.x[b]! - g.x[a]!) * t, g.y[a]! + (g.y[b]! - g.y[a]!) * t);
    if (t > 0 && t < 1) segment.cuts.push({ t, node: foot });
    links.push([id, foot, far]);
  }

  yield;
  const named = namesOf(data, segments, g, unit, near);
  g.names = named.names;
  const edge = (a: number, b: number, long: number, kind: number, name: number): void => {
    const id = g.a.push(a) - 1;
    g.b.push(b);
    g.long.push(long);
    g.kind.push(kind);
    g.name.push(name);
    g.edges[a]!.push(id);
    g.edges[b]!.push(id);
  };
  yield;
  for (const { line, a, b, cuts } of segments) {
    cuts.sort((p, q) => p.t - q.t);
    let from = a;
    for (const { node: to } of [...cuts, { t: 1, node: b }]) {
      edge(from, to, Math.hypot(g.x[to]! - g.x[from]!, g.y[to]! - g.y[from]!), kinds[line]!, named.of[line] ?? -1);
      from = to;
    }
  }
  for (const [a, b, long] of links) edge(a, b, long, LINK, -1);

  yield;
  g.main = mainOf(g);
  yield;
  g.a.forEach((a, i) => {
    if (g.kind[i] === LINK || !g.main[a]) return;
    cellsOf(g.x[a]!, g.y[a]!, g.x[g.b[i]!]!, g.y[g.b[i]!]!, (key) => {
      const there = g.index.get(key);
      if (there) there.push(i);
      else g.index.set(key, [i]);
    });
  });
  const plane = (at: LatLng): Spot => {
    const { x, y } = tilesOf(at);
    return { x: (x - data.at[0]) * units * unit, y: (y - data.at[1]) * units * unit };
  };
  const size = { x: data.size[0] * unit, y: data.size[1] * unit };
  return {
    unit, size, graph: g, plane,
    back: ({ x, y }) => toLatLng({ x: x / unit / units + data.at[0], y: y / unit / units + data.at[1] }),
    holds: (at) => {
      const { x, y } = plane(at);
      return x >= 0 && y >= 0 && x <= size.x && y <= size.y;
    },
  };
}

/** The nearest point of a segment. */
function footOn(g: Graph, a: number, b: number, x: number, y: number): { t: number; far: number } {
  const [ax, ay] = [g.x[a]!, g.y[a]!];
  const [dx, dy] = [g.x[b]! - ax, g.y[b]! - ay];
  const long = dx * dx + dy * dy;
  const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
  return { t, far: Math.hypot(ax + dx * t - x, ay + dy * t - y) };
}

/** Which line carries which name. The drawing keeps one place for each name, in the middle of its longest straight piece. */
function namesOf(data: Pick<MiniData, 'names'>, segments: readonly Segment[], g: Graph, unit: number, near: ReadonlyMap<number, number[]>): { names: string[]; of: Record<number, number> } {
  const names: string[] = [];
  const of: Record<number, number> = {};
  for (const [ux, uy, turn, , name] of data.names ?? []) {
    const [x, y] = [ux * unit, uy * unit];
    let best: { line: number; far: number } | null = null;
    for (const i of near.get(cellKey(x, y)) ?? []) {
      const { a, b, line } = segments[i]!;
      const { far } = footOn(g, a, b, x, y);
      const way = (Math.atan2(g.y[b]! - g.y[a]!, g.x[b]! - g.x[a]!) * 180) / Math.PI;
      const off = Math.abs(((way - turn + 270) % 180) - 90);
      if (far < 7 && off < 14 && (!best || far < best.far)) best = { line, far };
    }
    if (best && of[best.line] === undefined) of[best.line] = names.push(name) - 1;
  }
  return { names, of };
}

/** Yards and paths that touch nothing are left out: nobody may be led into a dead end. */
function mainOf(g: Graph): Uint8Array {
  const of = new Int32Array(g.x.length).fill(-1);
  let [best, most, groups] = [-1, 0, 0];
  for (let start = 0; start < of.length; start++) {
    if (of[start] !== -1) continue;
    let sum = 0;
    const todo = [start];
    of[start] = groups;
    while (todo.length) {
      const n = todo.pop()!;
      for (const e of g.edges[n]!) {
        sum += g.long[e]!;
        const next = g.a[e] === n ? g.b[e]! : g.a[e]!;
        if (of[next] === -1) of[next] = groups, todo.push(next);
      }
    }
    if (sum > most) [best, most] = [groups, sum];
    groups++;
  }
  return Uint8Array.from(of, (group) => (group === best ? 1 : 0));
}

/** Off the streets one goes straight, but slowly: over grass, past a fence, m and how many times dearer. */
const ALSO = 18;
const ROUGH = 1.7;
interface Foot extends Spot {
  edge: number;
  t: number;
  far: number;
}
/** The nearest streets: the one in front of the door, and those only a few steps farther, because it may be the wrong side of a square. */
function nearest(g: Graph, { x, y }: Spot, reach: number): Foot[] {
  const found = new Map<number, Foot>();
  let best = Infinity;
  for (let ring = 0; ring * CELL <= reach + CELL; ring++) {
    if (best + ALSO < (ring - 1) * CELL) break;
    const [cx, cy] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        for (const edge of g.index.get((cx + i) * 65_536 + cy + j) ?? []) {
          const [a, b] = [g.a[edge]!, g.b[edge]!];
          const { t, far } = footOn(g, a, b, x, y);
          if (far > reach || far > best + ALSO) continue;
          found.set(edge, { edge, t, far, x: g.x[a]! + (g.x[b]! - g.x[a]!) * t, y: g.y[a]! + (g.y[b]! - g.y[a]!) * t });
          best = Math.min(best, far);
        }
      }
    }
  }
  return [...found.values()].filter(({ far }) => far <= best + ALSO).sort((a, b) => a.far - b.far).slice(0, 8);
}

/** A* over the streets. */
export function findWay({ graph: g, plane }: Streets, from: LatLng, to: LatLng, gait: Gait): Way | null {
  const [begin, finish] = [plane(from), plane(to)];
  const [starts, goals] = [nearest(g, begin, REACH), nearest(g, finish, REACH)];
  if (!starts.length || !goals.length) return null;
  const made = (points: Spot[], corners: { i: number; name: number }[], street: number): Way => wayOf(g, points, corners, street, gait, begin, finish);

  const cost = (edge: number): number => {
    const kind = g.kind[edge]!;
    return kind === LINK ? g.long[edge]! : g.long[edge]! * WALKED[KINDS[kind]!]![gait];
  };
  const cheapest = 0.94;
  const count = g.x.length;
  const best = new Float64Array(count).fill(Infinity);
  /** The edge one came by; −2 and less: from the place `starts[-2 - by]`. */
  const came = new Int32Array(count).fill(-1);
  const heap = new Heap();
  const guess = (n: number): number => Math.hypot(g.x[n]! - finish.x, g.y[n]! - finish.y) * cheapest;
  const open = (n: number, value: number, by: number): void => {
    if (value >= best[n]!) return;
    best[n] = value;
    came[n] = by;
    heap.push(n, value + guess(n));
  };
  let [last, goal, whole] = [-1, goals[0]!, Infinity];
  /** Without a single corner: both ends stand on one street. */
  let same: [Foot, Foot] | null = null;
  starts.forEach((start, i) => {
    open(g.a[start.edge]!, start.far * ROUGH + cost(start.edge) * start.t, -2 - i);
    open(g.b[start.edge]!, start.far * ROUGH + cost(start.edge) * (1 - start.t), -2 - i);
    for (const end of goals) {
      const straight = start.edge === end.edge ? (start.far + end.far) * ROUGH + cost(start.edge) * Math.abs(start.t - end.t) : Infinity;
      if (straight < whole) [same, whole] = [[start, end], straight];
    }
  });
  const arrive = new Map<number, { end: Foot; more: number }[]>();
  for (const end of goals) {
    for (const [n, part] of [[g.a[end.edge]!, end.t], [g.b[end.edge]!, 1 - end.t]] as const) arrive.set(n, [...(arrive.get(n) ?? []), { end, more: cost(end.edge) * part + end.far * ROUGH }]);
  }
  while (heap.size) {
    const { node: n, value } = heap.pop();
    if (value >= whole) break;
    if (value > best[n]! + guess(n) + 1e-6) continue;
    for (const { end, more } of arrive.get(n) ?? []) if (best[n]! + more < whole) [last, goal, whole, same] = [n, end, best[n]! + more, null];
    for (const edge of g.edges[n]!) open(g.a[edge] === n ? g.b[edge]! : g.a[edge]!, best[n]! + cost(edge), edge);
  }
  if (same) return made(same, [], g.name[(same as [Foot, Foot])[0].edge]!);
  if (last < 0) return null;

  const path: { node: number; by: number }[] = [];
  for (let n = last; ; ) {
    const by = came[n]!;
    path.push({ node: n, by });
    if (by < 0) break;
    n = g.a[by] === n ? g.b[by]! : g.a[by]!;
  }
  path.reverse();
  const start = starts[-2 - path[0]!.by]!;
  const points: Spot[] = [start];
  const corners: { i: number; name: number }[] = [];
  path.forEach(({ node: n }, k) => {
    const here = { x: g.x[n]!, y: g.y[n]! };
    const before = points[points.length - 1]!;
    if (Math.hypot(here.x - before.x, here.y - before.y) > 0.05) points.push(here);
    // Where nothing else begins, a bend of the street is not a turn. A link is a step onto another line in the same place.
    if (g.edges[n]!.length > 2) corners.push({ i: points.length - 1, name: g.name[path[k + 1]?.by ?? goal.edge]! });
  });
  points.push(goal);
  return made(points, corners, g.name[start.edge]!);
}

class Heap {
  #node: number[] = [];
  #value: number[] = [];
  get size(): number {
    return this.#node.length;
  }
  push(node: number, value: number): void {
    let i = this.#node.push(node) - 1;
    this.#value.push(value);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.#value[up]! <= value) break;
      this.#swap(i, up);
      i = up;
    }
  }
  pop(): { node: number; value: number } {
    const top = { node: this.#node[0]!, value: this.#value[0]! };
    const [node, value] = [this.#node.pop()!, this.#value.pop()!];
    if (this.#node.length) {
      this.#node[0] = node;
      this.#value[0] = value;
      for (let i = 0; ; ) {
        let low = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < this.#node.length && this.#value[k]! < this.#value[low]!) low = k;
        if (low === i) break;
        this.#swap(i, low);
        i = low;
      }
    }
    return top;
  }
  #swap(i: number, j: number): void {
    [this.#node[i], this.#node[j]] = [this.#node[j]!, this.#node[i]!];
    [this.#value[i], this.#value[j]] = [this.#value[j]!, this.#value[i]!];
  }
}

/** So far on both sides of a corner one looks to say which way it turns, m. */
const LOOK = 16;
/** Two corners closer than this are one turn: a street that goes on a few steps aside. */
const ONE_TURN = 18;
/** The way turned so much, degrees, between so many metres before a place and after it: it has to be said. */
const BEND = 40;
const STRIDE = 10;
/** From one pavement to the other, m. */
const ASIDE = 12;

function wayOf(g: Graph, points: Spot[], corners: readonly { i: number; name: number }[], street: number, gait: Gait, from: Spot, to: Spot): Way {
  const line = points.filter((p, i) => i === 0 || i === points.length - 1 || Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y) > 0.05);
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.y - line[i - 1]!.y));
  const metres = at[at.length - 1]!;
  const way: Way = { gait, line, at, metres, turns: [], from, to, ...(street >= 0 && { street: g.names[street]! }) };
  const turns: Turn[] = [];
  let i = 0;
  while (i < corners.length) {
    const m = at[Math.min(corners[i]!.i, at.length - 1)]!;
    let j = i;
    while (j + 1 < corners.length && at[Math.min(corners[j + 1]!.i, at.length - 1)]! - m < ONE_TURN) j++;
    const end = at[Math.min(corners[j]!.i, at.length - 1)]!;
    const side = sideOf(turnBetween(way, m - 0.01, end + 0.01));
    // In the last steps the pin is seen; in the first ones nobody has gone anywhere yet.
    if (side && m > 4 && metres - end > 8) {
      const name = corners.slice(i, j + 1).map(({ name }) => name).findLast((one) => one >= 0) ?? -1;
      // The sharpest corner of the few is where one turns.
      let [where, most] = [m, 0];
      for (let k = i; k <= j; k++) {
        const here = at[Math.min(corners[k]!.i, at.length - 1)]!;
        const bend = Math.abs(turnBetween(way, here - 0.01, here + 0.01, 7));
        if (bend > most + 1) [where, most] = [here, bend];
      }
      turns.push({ m: where, side, ...(name >= 0 && { street: g.names[name]! }) });
    }
    i = j + 1;
  }
  // The way itself has the last word: a street that bends where nothing else begins, and a step aside and back, which together turn nowhere.
  const bends = bendsOf(way).filter(({ m }) => m > 4 && metres - m > 8).flatMap(({ m, turn }): Turn[] => {
    const side = sideOf(turn);
    const name = corners.findLast(({ i: k }) => at[Math.min(k, at.length - 1)]! < m + STRIDE)?.name ?? street;
    const known = turns.find((one) => Math.abs(one.m - m) < ONE_TURN && one.side.includes('left') === turn < 0);
    return side ? [known ? { ...known, m } : { m, side, ...(name >= 0 && { street: g.names[name]! }) }] : [];
  });
  return { ...way, turns: [...bends, ...turns.filter((one) => bends.every(({ m }) => Math.abs(m - one.m) >= ONE_TURN))].sort((a, b) => a.m - b.m) };
}

/** Every place where the way turns by more than `BEND` within `2 * STRIDE` metres. Two to the same side close together are one, a few steps aside and back are none. */
export function bendsOf(way: Pick<Way, 'line' | 'at' | 'metres'>): { m: number; turn: number }[] {
  const found: { m: number; turn: number; from: number; to: number; most: number }[] = [];
  for (const m of way.at.slice(1, -1)) {
    const turn = turnBetween(way, m - 0.01, m + 0.01, STRIDE);
    if (Math.abs(turn) < BEND) continue;
    const last = found[found.length - 1];
    if (!last || m - last.to > ONE_TURN || last.turn < 0 !== turn < 0) {
      found.push({ m, turn, from: m, to: m, most: Math.abs(turn) });
      continue;
    }
    last.to = m;
    if (Math.abs(turn) > last.most) [last.m, last.most] = [m, Math.abs(turn)];
    const whole = turnBetween(way, last.from - 0.01, m + 0.01, STRIDE);
    last.turn = whole < 0 === turn < 0 && Math.abs(whole) > last.most ? whole : Math.sign(turn) * last.most;
  }
  for (let i = found.length - 2; i >= 0; i--) {
    const [a, b] = [found[i]!, found[i + 1]];
    if (!b || b.from - a.to > ASIDE || a.turn < 0 === b.turn < 0) continue;
    const whole = a.turn + b.turn;
    found.splice(i, 2, ...(Math.abs(whole) < BEND ? [] : [{ ...(whole < 0 === a.turn < 0 ? a : b), turn: whole }]));
  }
  return found.map(({ m, turn }) => ({ m, turn }));
}

/** How much one turns between two places of the way, degrees, right is plus. */
function turnBetween(way: Pick<Way, 'line' | 'at' | 'metres'>, a: number, b: number, look = LOOK): number {
  const before = bearing(spotAt(way, a - look), spotAt(way, a));
  const after = bearing(spotAt(way, b), spotAt(way, b + look));
  return ((after - before + 540) % 360) - 180;
}
function sideOf(turn: number): Side | null {
  const most = Math.abs(turn);
  if (most < 32) return null;
  if (most > 150) return 'back';
  return most < 58 ? (turn < 0 ? 'half-left' : 'half-right') : turn < 0 ? 'left' : 'right';
}

/** Degrees from the north, clockwise. */
export const bearing = (a: Spot, b: Spot): number => ((Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI + 360) % 360;

export function spotAt({ line, at, metres }: Pick<Way, 'line' | 'at' | 'metres'>, m: number): Spot {
  if (m <= 0) return line[0]!;
  if (m >= metres) return line[line.length - 1]!;
  let [low, high] = [0, at.length - 1];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (at[middle]! <= m) low = middle;
    else high = middle;
  }
  const t = (m - at[low]!) / Math.max(1e-6, at[high]! - at[low]!);
  const [a, b] = [line[low]!, line[high]!];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Which way one looks when walking there: a little ahead, so that a corner is taken in a curve. */
export function headingAt(way: Way, m: number, ahead = 14): number {
  const a = Math.max(0, Math.min(m, way.metres - 2) - ahead * 0.35);
  return bearing(spotAt(way, a), spotAt(way, Math.min(way.metres, a + ahead)));
}

/** Where on the way somebody is: `m` metres from the beginning, `aside` metres from the line. `last` keeps loops from jumping. */
export function follow(way: Way, me: Spot, last?: number): { m: number; aside: number } {
  let best = { m: 0, aside: Infinity };
  let ranked = Infinity;
  for (let i = 1; i < way.line.length; i++) {
    const [a, b] = [way.line[i - 1]!, way.line[i]!];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((me.x - a.x) * dx + (me.y - a.y) * dy) / long)) : 0;
    const aside = Math.hypot(a.x + dx * t - me.x, a.y + dy * t - me.y);
    const m = way.at[i - 1]! + (way.at[i]! - way.at[i - 1]!) * t;
    // Of two places equally near the one closer to where one just was is right.
    const rank = aside + (last === undefined ? 0 : Math.min(40, Math.abs(m - last) * 0.05));
    if (rank < ranked) [ranked, best] = [rank, { m, aside }];
  }
  return best;
}

export const nextTurn = (way: Way, m: number): Turn | null => way.turns.find((turn) => turn.m > m + 1) ?? null;

/** On our own streets, where the length is known: a calm step and a calm bike. */
const A_MINUTE: Record<Gait, number> = { walk: 78, bike: 220 };
/** With the steps from the door to the street and from the street to the door. */
export const wholeM = (way: Way): number =>
  way.metres + Math.hypot(way.from.x - way.line[0]!.x, way.from.y - way.line[0]!.y) + Math.hypot(way.to.x - way.line[way.line.length - 1]!.x, way.to.y - way.line[way.line.length - 1]!.y);
export const minutesOf = (metres: number, gait: Gait): number => Math.max(1, Math.round(metres / A_MINUTE[gait]));
