/**
 * A ball made of nineteen balls. On the plane they are a honeycomb: one, six around it, twelve around those. Nineteen
 * cover the plane without a gap, so whichever way it is turned, the one that goes under the edge comes back on the
 * other side, and every one is there exactly once. Pure numbers; the unit is the distance between two neighbours.
 */
export interface Point {
  x: number;
  y: number;
}
const ROW = Math.sqrt(3) / 2;
const cell = (q: number, r: number): Point => ({ x: q + r / 2, y: r * ROW });

/** From the middle outwards, so the first of a list lies in front. */
export const CELLS: readonly Point[] = [0, 1, 2].flatMap((ring) => {
  const found: { at: Point; turn: number }[] = [];
  for (let q = -ring; q <= ring; q++) {
    for (let r = -ring; r <= ring; r++) {
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) !== ring) continue;
      const at = cell(q, r);
      found.push({ at, turn: Math.atan2(at.y, at.x) });
    }
  }
  return found.sort((a, b) => a.turn - b.turn).map(({ at }) => at);
});

/** After this step the honeycomb of nineteen repeats itself. */
const A = cell(5, -2);
const B = cell(2, 3);
const AREA = A.x * B.y - A.y * B.x;
const NEAR = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ({ x: i * A.x + j * B.x, y: i * A.y + j * B.y })));

/** The copy of a point that is nearest to the front. */
export function wrap(x: number, y: number): Point {
  const u = Math.round((x * B.y - y * B.x) / AREA);
  const v = Math.round((A.x * y - A.y * x) / AREA);
  const [bx, by] = [x - u * A.x - v * B.x, y - u * A.y - v * B.y];
  let best = { x: bx, y: by };
  for (const step of NEAR) {
    const [nx, ny] = [bx + step.x, by + step.y];
    if (nx * nx + ny * ny < best.x * best.x + best.y * best.y - 1e-9) best = { x: nx, y: ny };
  }
  return best;
}

/** No copy is further from the front than half of a repeat before another one is nearer: there lies the edge of the ball. */
const EDGE = Math.sqrt(19) / 2;
/** Radius of the ball. */
export const RADIUS = EDGE / (Math.PI / 2);

/** Below 1 the balls stay big longer and shrink only near the edge, so they touch one another. */
const SWELL = 0.62;

export interface Seen extends Point {
  /** 1 in front, 0 at the edge and behind it. */
  scale: number;
}
/** Bent over the ball: in the middle as on the plane, towards the edge closer together and smaller. */
export function bend({ x, y }: Point): Seen {
  const far = Math.hypot(x, y);
  if (far < 1e-6) return { x: 0, y: 0, scale: 1 };
  const turn = far / RADIUS;
  if (turn >= Math.PI / 2) return { x: (x / far) * RADIUS, y: (y / far) * RADIUS, scale: 0 };
  const out = (RADIUS * Math.sin(turn)) / far;
  return { x: x * out, y: y * out, scale: Math.cos(turn) ** SWELL };
}

/** Where the honeycomb has to be so that the cell nearest to the front stands exactly there. */
export function settle(x: number, y: number): Point & { index: number } {
  let index = 0;
  let least = Infinity;
  let by: Point = { x: 0, y: 0 };
  CELLS.forEach((at, i) => {
    const spot = wrap(at.x + x, at.y + y);
    const far = Math.hypot(spot.x, spot.y);
    if (far < least) [least, index, by] = [far, i, spot];
  });
  return { x: x - by.x, y: y - by.y, index };
}
