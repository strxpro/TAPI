/** A name as big as its place lets it be. The letters always have one width; a long name gets smaller or takes another line. */

/** Width of a text written in letters of 1 px. */
export type Measure = (text: string) => number;

export interface Line {
  text: string;
  /** px, the same for every line of one name. */
  size: number;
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

/** Words of one or two letters stay with the next one, a unit with its number: "do 21:00", "u Ciotki", "0 zł". */
export const tie = (text: string): string => text.replace(/(^|[\s\u00a0])(\p{L}{1,2})\s+(?=\S)/gu, '$1$2\u00a0').replace(/(\d)\s+(?=(?:zł|€|min|km|m|h)(?!\p{L}))/gu, '$1\u00a0');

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
      const wide = split.map(measure);
      const widest = Math.max(...wide);
      const size = Math.min(max, (width * SPARE) / widest, height / (split.length * LEADING));
      // Big letters first, then as few lines as that takes, then lines of a similar length.
      const score = Math.min(size, max * 0.8) * 10 - split.length * max * 0.9 - (1 - Math.min(...wide) / widest) * max * 0.4;
      if (score > mark) {
        mark = score;
        best = split.map((line) => ({ text: line, size }));
      }
    }
  }
  return best;
}
