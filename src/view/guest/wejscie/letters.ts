/** Where every letter of a typed text stands when the text is as big as its room allows. Pure numbers, no React. */
export interface Letter {
  sign: string;
  /** Left edge and baseline of the line, in px of the room. */
  x: number;
  y: number;
}
export interface Laid {
  size: number;
  letters: Letter[];
  /** Before each letter and after the last one: where the caret can stand. */
  stops: { x: number; y: number }[];
  height: number;
}
export interface Room {
  width: number;
  height: number;
  /** The biggest and the smallest letters, px. */
  most: number;
  least: number;
}
export const LINE = 1.02;
const MOST_LINES = 4;

/** An address breaks before "@", a name after a space; a long word in the middle, when nothing else helps. */
function breaksOf(signs: readonly string[], mail: boolean): number[] {
  const at: number[] = [];
  signs.forEach((sign, i) => {
    if (!i) return;
    if (mail ? sign === '@' || (sign === '.' && i > 2) || '-_+'.includes(signs[i - 1]!) : signs[i - 1] === ' ' || signs[i - 1] === '-') at.push(i);
  });
  return at;
}
/** `advance`: how far a letter of 1 px pushes the next one. */
export function lay(text: string, room: Room, advance: (sign: string) => number, mail = false): Laid {
  const signs = [...text];
  const wide = signs.map(advance);
  const sums = [0];
  for (const one of wide) sums.push(sums.at(-1)! + one);
  const span = (from: number, to: number): number => sums[to]! - sums[from]!;
  const fits = (rows: number[]): number => {
    const edges = [0, ...rows, signs.length];
    let longest = 0.01;
    for (let i = 1; i < edges.length; i++) longest = Math.max(longest, span(edges[i - 1]!, edges[i]!));
    return Math.min(room.most, room.width / longest, room.height / ((rows.length + 1) * LINE));
  };
  const good = breaksOf(signs, mail);
  let rows: number[] = [];
  let size = fits(rows);
  const better = (next: number[], worth = 1.12): void => {
    // Another line has to be worth it.
    const now = fits(next);
    if (now > size * worth) [rows, size] = [next, now];
  };
  // A name in an address stays whole as long as the letters stay big: "ola.k" and "@poczta.pl", not "ola" and ".k@poczta.pl".
  const sign = mail ? signs.indexOf('@') : -1;
  if (sign > 0) better([sign]);
  for (const a of good) better([a], sign > 0 ? 1.5 : 1.12);
  for (const a of good) for (const b of good) if (b > a) better([a, b], sign > 0 ? 1.5 : 1.12);
  // Nothing to break at and still small: cut into equal pieces.
  for (let n = 2; n <= MOST_LINES && size < Math.min(room.most, room.width / 7) && signs.length > 11; n++) {
    better(Array.from({ length: n - 1 }, (_, i) => Math.round(((i + 1) * signs.length) / n)));
  }
  size = Math.max(room.least, size);
  const letters: Letter[] = [];
  const stops: { x: number; y: number }[] = [];
  let line = 0;
  let from = 0;
  signs.forEach((one, i) => {
    if (rows[line] === i) {
      line++;
      from = i;
    }
    const spot = { x: span(from, i) * size, y: line * LINE * size };
    letters.push({ sign: one, ...spot });
    stops.push(spot);
  });
  stops.push({ x: span(from, signs.length) * size, y: line * LINE * size });
  return { size, letters, stops, height: (rows.length + 1) * LINE * size };
}

/** The gap between letters nearest to a finger. */
export function stopNear({ stops, size }: Laid, x: number, y: number): number {
  let best = 0;
  let least = Infinity;
  stops.forEach((stop, i) => {
    const far = Math.abs(stop.x - x) + Math.abs(stop.y + (size * LINE) / 2 - y) * 4;
    if (far < least) [best, least] = [i, far];
  });
  return best;
}
