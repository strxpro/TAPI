/**
 * The one rule of the design as arithmetic: the space has a fixed volume, and when one block grows the others
 * give way. Used by the server for the first picture and by the browser for every next one.
 */
export type Shape = 'soft' | 'round' | 'arch';
export interface Rect { x: number; y: number; w: number; h: number }
export interface Plan {
  /** How many blocks lie in each row. */
  rows: readonly number[];
  /** What the scroll walks through: the rows, or the blocks of the only row. */
  along: 'rows' | 'items';
  /** How many of them are open at once. */
  open: number;
}

const GAP = 6;
/** What is left of a block that waits for its turn. */
const STRIP = 10;

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const share = (weights: number[], room: number): number[] => {
  const free = Math.max(0, room - GAP * (weights.length - 1) - STRIP * weights.length);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((weight) => STRIP + (free * weight) / sum);
};
export const steps = ({ rows, along }: Plan): number => (along === 'rows' ? rows.length : (rows[0] ?? 0));

/** `at` runs from 0 to 1, `push` says how much more room each block asks for (a finger, a pointer, focus). */
export function squeeze(plan: Plan, width: number, height: number, at: number, push: (i: number) => number = () => 0): Rect[] {
  const count = steps(plan);
  const half = Math.min(plan.open, count) / 2;
  const middle = half - 0.5 + at * Math.max(0, count - 2 * half);
  const weight = (i: number): number => 1 - smooth(half - 0.15, half + 0.85, Math.abs(i - middle) + 0.001);
  let first = 0;
  const starts = plan.rows.map((n) => (first += n) - n);
  const pushOf = (row: number): number => {
    let most = 0;
    for (let i = 0; i < (plan.rows[row] ?? 0); i++) most = Math.max(most, push((starts[row] ?? 0) + i));
    return most;
  };
  const heights = share(plan.rows.map((_, row) => (plan.along === 'rows' ? weight(row) * (1 + (row % 2) * 0.12) + 0.45 * pushOf(row) : 1)), height);
  const rects: Rect[] = [];
  let y = 0;
  plan.rows.forEach((n, row) => {
    const start = starts[row] ?? 0;
    const widths = share(Array.from({ length: n }, (_, i) =>
      (plan.along === 'items' ? weight(i) : 1 + ((row + i) % 2 ? 0.22 : 0)) + 0.5 * push(start + i)), width);
    let x = 0;
    for (const w of widths) {
      rects.push({ x, y, w, h: heights[row] ?? 0 });
      x += w + GAP;
    }
    y += (heights[row] ?? 0) + GAP;
  });
  return rects;
}

/** The size a block is drawn in: the one it has when its turn comes. Everything else is a transform of it. */
export function resting(plan: Plan, width: number, height: number): { w: number; h: number }[] {
  const count = steps(plan);
  const span = Math.max(1e-6, count - Math.min(plan.open, count));
  let row = 0;
  let left = plan.rows[0] ?? 0;
  const total = plan.rows.reduce((a, b) => a + b, 0);
  return Array.from({ length: total }, (_, i) => {
    while (left === 0) left = plan.rows[++row] ?? 1;
    left--;
    const mine = plan.along === 'rows' ? row : i;
    const at = Math.min(1, Math.max(0, (mine + 0.5 - Math.min(plan.open, count) / 2) / span));
    const rect = squeeze(plan, width, height, at)[i];
    return { w: rect?.w ?? width, h: rect?.h ?? height };
  });
}

/** Corners stay corners while the block is scaled: the radius is divided by the scale of each axis. */
export function corners(shape: Shape, { w, h }: Rect, sx: number, sy: number, radius: number): string {
  const top = Math.min(shape === 'soft' ? radius : shape === 'arch' ? Math.min(w / 2, h * 0.7) : Math.min(w, h) / 2, w / 2, h / 2);
  const low = Math.min(shape === 'round' ? top : radius, w / 2, h / 2);
  const n = (value: number) => `${value.toFixed(1)}px`;
  return `${n(top / sx)} ${n(top / sx)} ${n(low / sx)} ${n(low / sx)} / ${n(top / sy)} ${n(top / sy)} ${n(low / sy)} ${n(low / sy)}`;
}
