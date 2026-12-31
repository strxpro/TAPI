/** The crack that joins the places of a day. It runs where ice breaks: along the edges of the plates that lie on the map anyway. */
import { cellOf, keyOf, PLATE_M, plateAt } from '../../map/ice';

export interface Point {
  x: number;
  y: number;
}

/** Plates further from the straight way than this are not asked, in plates. */
const WIDE = 1.7;
/** How dear it is to leave the straight way: a small number makes a crack that wanders. */
const STRAY = 0.8;

const distanceTo = (p: Point, a: Point, b: Point): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};

/** Plates whose middle is closer to one of the points than `far`, and always the one under it. Metres from the anchor of the ice. */
export function platesNear(points: readonly Point[], far: number): Set<number> {
  const open = new Set<number>();
  for (const { x, y } of points) {
    const reach = Math.max(far, PLATE_M * 1.5);
    let [nearest, under] = [Infinity, 0];
    for (let j = Math.floor((y - reach) / PLATE_M); j <= Math.floor((y + reach) / PLATE_M); j++) {
      for (let i = Math.floor((x - reach) / PLATE_M); i <= Math.floor((x + reach) / PLATE_M); i++) {
        const plate = plateAt(i, j);
        const away = Math.hypot(i * PLATE_M + plate.x - x, j * PLATE_M + plate.y - y);
        if (away < far) open.add(keyOf(i, j));
        if (away < nearest) [nearest, under] = [away, keyOf(i, j)];
      }
    }
    open.add(under);
  }
  return open;
}

/** The corners of a plate, m from the anchor. */
export function rimOf(key: number): Point[] {
  const [i, j] = cellOf(key);
  const { rim } = plateAt(i, j);
  const points: Point[] = [];
  for (let k = 0; k < rim.length; k += 2) points.push({ x: i * PLATE_M + rim[k]!, y: j * PLATE_M + rim[k + 1]! });
  return points;
}

/** From one place to the next, m from the anchor. Begins and ends exactly at them. */
export function crackBetween(a: Point, b: Point): Point[] {
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  if (long < PLATE_M) return [a, b];
  const wide = WIDE * PLATE_M;
  const nodes = new Map<string, { at: Point; ways: Map<string, number>; far: number; from: string | null }>();
  // Neighbours share a corner to a decimetre.
  const idOf = ({ x, y }: Point): string => `${Math.round(x * 5)},${Math.round(y * 5)}`;
  const nodeOf = (at: Point) => {
    const id = idOf(at);
    const known = nodes.get(id) ?? { at, ways: new Map(), far: Infinity, from: null };
    nodes.set(id, known);
    return [id, known] as const;
  };
  for (let j = Math.floor((Math.min(a.y, b.y) - wide) / PLATE_M); j <= Math.floor((Math.max(a.y, b.y) + wide) / PLATE_M); j++) {
    for (let i = Math.floor((Math.min(a.x, b.x) - wide) / PLATE_M); i <= Math.floor((Math.max(a.x, b.x) + wide) / PLATE_M); i++) {
      const plate = plateAt(i, j);
      if (distanceTo({ x: i * PLATE_M + plate.x, y: j * PLATE_M + plate.y }, a, b) > wide) continue;
      const rim = rimOf(keyOf(i, j));
      rim.forEach((from, k) => {
        const to = rim[(k + 1) % rim.length]!;
        const [[one, first], [two, second]] = [nodeOf(from), nodeOf(to)];
        if (one === two) return;
        const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        const cost = Math.hypot(to.x - from.x, to.y - from.y) * (1 + (STRAY * distanceTo(middle, a, b)) / PLATE_M);
        first.ways.set(two, cost);
        second.ways.set(one, cost);
      });
    }
  }
  const nearest = (p: Point): string | null => {
    let best: [string | null, number] = [null, Infinity];
    for (const [id, { at }] of nodes) {
      const far = Math.hypot(at.x - p.x, at.y - p.y);
      if (far < best[1]) best = [id, far];
    }
    return best[0];
  };
  const [start, goal] = [nearest(a), nearest(b)];
  if (!start || !goal || start === goal) return [a, b];
  nodes.get(start)!.far = 0;
  /** Reached and not yet left: the only ones worth looking at. */
  const front = new Set([start]);
  for (;;) {
    let here: string | null = null;
    let least = Infinity;
    for (const id of front) {
      const { far } = nodes.get(id)!;
      if (far < least) [here, least] = [id, far];
    }
    if (here === null) return [a, b];
    const node = nodes.get(here)!;
    front.delete(here);
    if (here === goal) break;
    for (const [id, cost] of node.ways) {
      const next = nodes.get(id)!;
      if (node.far + cost >= next.far) continue;
      [next.far, next.from] = [node.far + cost, here];
      front.add(id);
    }
  }
  const way: Point[] = [];
  for (let id: string | null = goal; id; id = nodes.get(id)!.from) way.unshift(nodes.get(id)!.at);
  return [a, ...way, b];
}

/** Where ice is struck it cracks all around: a few cracks out of `at`, of uneven length. The same ones every time. */
export function star(at: Point, far: number): Point[][] {
  const first = (Math.abs(Math.round(at.x * 3 + at.y * 5)) % 100) / 16;
  return [1, 0.72, 0.9, 0.62, 0.82].map((long, i) => {
    const angle = first + ((i + (i % 2) * 0.24) * Math.PI * 2) / 5;
    return crackBetween(at, { x: at.x + Math.cos(angle) * far * long, y: at.y + Math.sin(angle) * far * long });
  });
}

/** Hair cracks off the main one, so that it looks like ice and not like a route. The same ones every time. */
export function branches(way: readonly Point[]): Point[][] {
  const made: Point[][] = [];
  for (let k = 1; k + 1 < way.length; k++) {
    const [from, at, to] = [way[k - 1]!, way[k]!, way[k + 1]!];
    const luck = (Math.abs(Math.round(at.x * 7) + Math.round(at.y * 13)) % 10) / 10;
    if (luck > 0.55) continue;
    // Out of the outer side of the bend.
    const [ux, uy] = [at.x - (from.x + to.x) / 2, at.y - (from.y + to.y) / 2];
    const size = Math.hypot(ux, uy);
    if (size < 2) continue;
    const long = PLATE_M * (0.28 + luck * 0.6);
    const bend = (luck - 0.25) * 0.9;
    const half = { x: at.x + ((ux / size) * long) / 2, y: at.y + ((uy / size) * long) / 2 };
    const [vx, vy] = [Math.cos(bend) * ux - Math.sin(bend) * uy, Math.sin(bend) * ux + Math.cos(bend) * uy];
    made.push([at, half, { x: half.x + ((vx / size) * long) / 2, y: half.y + ((vy / size) * long) / 2 }]);
  }
  return made;
}
