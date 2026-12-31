/**
 * Fields of different sizes on a phone, without holes. They lie in bands as wide as the screen: two beside each
 * other, a tall one beside two, or one alone. The order never changes, so a list sorted by distance stays sorted;
 * a size is a wish, and gives way where it would leave a hole.
 */
import type { Box } from '../../motion/body';
import { clamp } from '../../motion/spring';

export type Wielkosc = 's' | 'm' | 'l' | 'wysokie' | 'szerokie';

/** Which fields stand in which column, by their number in the list. */
export interface Band {
  cols: readonly (readonly number[])[];
  /** Of the first column in the width, 0–1. */
  share: number;
  /** Of the upper field in a column of two. */
  cut: number;
  /** px at 350 px of width and the usual letters. */
  height: number;
}
/** A band in px. */
export interface Laid {
  cols: Band['cols'];
  y: number;
  h: number;
  /** Width of the first column. */
  x: number;
  /** Height of the upper field, for each column. */
  cut: readonly number[];
}

export const GAP = 8;
const WIDTH = 350;
/** A column is never narrower than this at rest, and than that when its neighbour takes room from it. */
const NARROW = 122;
const SQUEEZED = 92;
const HEIGHT = { s: 172, m: 196, pair: 236, tall: 356, l: 296, szerokie: 148, alone: 164 } as const;
/** Two fields of the same size are still not the same: a wall of equal tiles is what nobody looks at. */
const WOBBLE = [0.07, -0.08, 0.05, -0.055, 0.085, -0.045] as const;
const WEIGHT: Record<Wielkosc, number> = { s: 1, m: 1.36, l: 1, wysokie: 1.12, szerokie: 1 };
/** Sizes nobody has asked for. Sixteen fields, then again. */
const RHYTHM = ['m', 's', 's', 'm', 'wysokie', 's', 's', 'szerokie', 's', 'm', 's', 'wysokie', 's', 'm', 's', 'l'] as const satisfies readonly Wielkosc[];
const SHORT: Record<number, readonly Wielkosc[]> = { 1: ['l'], 2: ['m', 's'], 3: ['wysokie', 's', 's'], 4: ['m', 's', 's', 'm'], 5: ['m', 's', 's', 'wysokie', 's'] };

const whole = (size: Wielkosc) => size === 'l' || size === 'szerokie';

export function plan(wanted: readonly (Wielkosc | undefined)[]): Band[] {
  const n = wanted.length;
  const sizes = wanted.map((size, i): Wielkosc => size ?? (SHORT[n] ?? RHYTHM)[i % 16] ?? 's');
  const kept: number[][] = [];
  for (let i = 0; i < n; ) {
    const run = [i, i + 1, i + 2].filter((at) => at < n);
    const stop = run.findIndex((at) => whole(sizes[at]!));
    const free = stop < 0 ? run : run.slice(0, stop);
    const three = free.length === 3 && free.filter((at) => sizes[at] === 'wysokie').length === 1;
    const now = free.length ? free.slice(0, three ? 3 : 2) : [i];
    kept.push(now);
    i += now.length;
  }
  // One small field left alone goes to the two before it; three and one make two pairs.
  for (let b = 1; b < kept.length; b++) {
    const [last, before] = [kept[b]!, kept[b - 1]!];
    if (last.length !== 1 || whole(sizes[last[0]!]!) || before.length === 1) continue;
    if (before.length === 2) kept.splice(b - 1, 2, [...before, ...last]);
    else kept.splice(b - 1, 2, before.slice(0, 2), [before[2]!, ...last]);
    b--;
  }
  return kept.map((group, b): Band => {
    const wobble = WOBBLE[b % WOBBLE.length]!;
    const size = (at: number) => sizes[group[at]!]!;
    const [one, two, three] = group as [number, number?, number?];
    if (two === undefined) return { cols: [[one]], share: 1, cut: 1, height: whole(size(0)) ? HEIGHT[size(0) as 'l' | 'szerokie'] : HEIGHT.alone };
    if (three === undefined) {
      const [a, z] = [WEIGHT[size(0)], WEIGHT[size(1)]];
      const height = [size(0), size(1)].includes('wysokie') ? HEIGHT.pair : [size(0), size(1)].includes('m') ? HEIGHT.m : HEIGHT.s;
      return { cols: [[one], [two]], share: a / (a + z) + (a === z ? wobble : wobble * 0.3), cut: 1, height: height + wobble * 120 };
    }
    // The tall one stands where its turn is: first = on the left, later = on the right.
    const tall = Math.max(0, group.findIndex((at) => sizes[at] === 'wysokie'));
    const others = group.filter((_, at) => at !== tall);
    const cols = tall === 0 ? [[one], others] : [others, [group[tall]!]];
    return { cols, share: 0.5 + wobble * (tall === 0 ? 0.6 : -0.6), cut: 0.5 + wobble * 0.5, height: HEIGHT.tall };
  });
}

/** Widths of all the fields. Heights wait until the letters have been measured in them. */
export function widths(bands: readonly Band[], W: number): number[] {
  const out: number[] = [];
  for (const { cols, share } of bands) {
    const x = firstColumn(cols.length, share, W);
    cols.forEach((col, c) => col.forEach((i) => (out[i] = cols.length === 1 ? W : c ? W - GAP - x : x)));
  }
  return out;
}
const firstColumn = (cols: number, share: number, W: number): number => {
  if (cols === 1) return W;
  const least = Math.min(NARROW, (W - GAP) / 2);
  return Math.round(clamp((W - GAP) * share, least, W - GAP - least));
};

/** `need(i)`: the least height of a field, px. `scale`: how much bigger the letters of the phone are. */
export function lay(bands: readonly Band[], W: number, need: (i: number) => number, scale = 1): { bands: Laid[]; height: number } {
  // Bigger letters need higher fields, but not as much: the picture may stay as it is.
  const k = clamp(W / WIDTH, 0.94, 1.14) * (1 + (scale - 1) * 0.55);
  let y = 0;
  const laid = bands.map(({ cols, share, cut, height }): Laid => {
    const wish = Math.round(height * k);
    const h = Math.max(wish, ...cols.map((col) => col.reduce((sum, i) => sum + need(i), GAP * (col.length - 1))));
    const cuts = cols.map((col) => (col.length === 1 ? h : clamp(Math.round((h - GAP) * cut), need(col[0]!), h - GAP - need(col[1]!))));
    const made = { cols, y, h, x: firstColumn(cols.length, share, W), cut: cuts };
    y += h + GAP;
    return made;
  });
  return { bands: laid, height: Math.max(0, y - GAP) };
}

export interface Push {
  /** The field under the finger. */
  i: number;
  /** 0–1. */
  amount: number;
  /** How far the finger has pulled, px, already with the resistance of rubber. */
  x: number;
  y: number;
}
/** What a field under a finger takes from the others, px. */
export const TAKES = { w: 22, h: 12 } as const;

/** Where everything lies. A field that is held takes room from its neighbours: together they are as big as before. */
export function boxesOf(bands: readonly Laid[], W: number, push: Push | null = null): Box[] {
  const out: Box[] = [];
  const at = push ? bands.findIndex(({ cols }) => cols.some((col) => col.includes(push.i))) : -1;
  /** How far the line under a band has moved. */
  const lines = bands.map(() => 0);
  let side = 0;
  let split: { col: number; by: number } | null = null;
  if (push && at >= 0) {
    const { cols } = bands[at]!;
    const c = cols.findIndex((col) => col.includes(push.i));
    const row = cols[c]!.indexOf(push.i);
    const two = cols[c]!.length === 2;
    if (cols.length === 2) side = push.amount * TAKES.w * (c ? -1 : 1) + push.x;
    if (two) split = { col: c, by: push.amount * TAKES.h * (row ? -1 : 1) + push.y };
    if (at > 0 && row === 0) lines[at - 1] = -push.amount * TAKES.h * 0.5 + push.y;
    if (row === cols[c]!.length - 1) lines[at] = push.amount * TAKES.h * 0.5 + push.y;
  }
  bands.forEach(({ cols, y, h, x, cut }, b) => {
    const top = y + (lines[b - 1] ?? 0);
    const bottom = y + h + lines[b]!;
    const first = cols.length === 1 ? W : clamp(x + (b === at ? side : 0), SQUEEZED, W - GAP - SQUEEZED);
    cols.forEach((col, c) => {
      const left = c ? first + GAP : 0;
      const w = c ? W - left : first;
      if (col.length === 1) return void (out[col[0]!] = { x: left, y: top, w, h: bottom - top });
      const line = y + cut[c]! + (b === at && split?.col === c ? split.by : 0);
      out[col[0]!] = { x: left, y: top, w, h: line - top };
      out[col[1]!] = { x: left, y: line + GAP, w, h: bottom - line - GAP };
    });
  });
  return out;
}
