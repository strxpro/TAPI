/** A name as wide as its place: a short one in wide letters, a long one in narrow ones, on as many lines as it needs. */

/** Widths of the letters: 75 %, 100 % and 125 %. Between them the font is a straight line. */
export type Widths = readonly [narrow: number, normal: number, wide: number];
export type Measure = (text: string) => Widths;

export interface Line {
  text: string;
  /** px */
  size: number;
  /** For `font-stretch`, %. */
  stretch: number;
}
export interface FitOptions {
  /** Size in px the letters have when there is room for them. */
  max: number;
  /** Room for all the lines together, px. */
  height?: number;
  /** At most this many lines. Default 3. */
  lines?: number;
}
/** Of a line, in sizes of its letters. */
export const LEADING = 0.94;
/** Between letters, in sizes. */
export const TRACK = -0.03;
/** Kerning only ever makes a line shorter; this is for the rounding. */
const SPARE = 0.992;
/** Shorter than this a line looks better than one that shouts. */
const WIDEST = 1.12;

function line(text: string, width: number, max: number, measure: Measure): Line {
  const [narrow, normal, wide] = measure(text);
  const room = width * SPARE;
  if (wide * max <= room) return { text, size: Math.min(max * WIDEST, room / wide), stretch: 125 };
  if (narrow * max >= room) return { text, size: room / narrow, stretch: 75 };
  const em = room / max;
  const stretch = em < normal ? 75 + (25 * (em - narrow)) / (normal - narrow) : 100 + (25 * (em - normal)) / (wide - normal);
  return { text, size: max, stretch };
}

/** A word of one or two letters ("u", "w", "di") goes with the next one, never at the end of a line. */
function pieces(text: string): string[] {
  const words = text.trim().split(/\s+/);
  const kept: string[] = [];
  for (let i = 0; i < words.length; i++) {
    let word = words[i]!;
    while (/^\p{L}{1,2}$/u.test(words[i]!) && i + 1 < words.length) word += `\u00a0${words[++i]!}`;
    kept.push(word);
  }
  return kept;
}
/** Every way of putting the words on `count` lines. Names have few words, so there are few ways. */
function* ways(words: readonly string[], count: number): Generator<string[]> {
  if (count === 1) return void (yield [words.join(' ')]);
  for (let i = 1; i <= words.length - count + 1; i++) for (const rest of ways(words.slice(i), count - 1)) yield [words.slice(0, i).join(' '), ...rest];
}

/** Words of one or two letters stay with the next one: "do 21:00", "u Ciotki". */
export const tie = (text: string): string => text.replace(/(^|[\s\u00a0])(\p{L}{1,2})\s+(?=\S)/gu, '$1$2\u00a0');

/** How to write `text` in `width` px. A new line in the text is a line that has to stay. */
export function fit(text: string, width: number, { max, height = Infinity, lines = 3 }: FitOptions, measure: Measure): Line[] {
  if (!text.trim() || width <= 0) return [];
  const given = text.split('\n').filter((part) => part.trim());
  let best: Line[] = [];
  let mark = -Infinity;
  const words = pieces(text);
  const options: Iterable<string[]>[] = given.length > 1 ? [[given]] : [];
  if (given.length < 2) for (let count = 1; count <= Math.min(lines, words.length, 5); count++) options.push(ways(words.slice(0, 9).concat(words.length > 9 ? [words.slice(9).join(' ')] : []), count));
  for (const option of options) {
    for (const split of option) {
      const made = split.map((part) => line(part, width, max, measure));
      const tall = made.reduce((sum, { size }) => sum + size * LEADING, 0);
      const squeeze = Math.min(1, height / tall);
      const sizes = made.map(({ size }) => size * squeeze);
      const small = Math.min(...sizes);
      // Big letters first, then as few lines as that takes, then letters close to their natural width.
      const strain = made.reduce((sum, { stretch }) => sum + Math.abs(stretch - 104), 0) / made.length;
      const score = Math.min(small, max * 0.8) * 10 - made.length * max * 0.9 - strain * max * 0.02 - (Math.max(...sizes) - small) * 1.5;
      if (score > mark) {
        mark = score;
        best = made.map((each, i) => ({ ...each, size: sizes[i]! }));
      }
    }
  }
  return best;
}
