import 'server-only';
import table from './letters.json';

/*
 * A word fills its block, on any screen and before any script runs: the server knows how wide every letter of
 * Anybody is, picks the width axis and hands the size to CSS in container units. The rule is the one of the
 * app (src/view/kit/lettering.ts): the width of the letter changes first, its height only when it must.
 */

const WIDTHS: Record<string, number[]> = table;
const STOPS = [50, 75, 100, 125, 150] as const;
const TRACKING = 0.012;
const BASELINE = 0.7775;
const LEADING = 0.09;
const X = WIDTHS['x'] ?? [];

const widthOf = (text: string, stop: number): number =>
  [...text].reduce((sum, char) => sum + ((WIDTHS[char] ?? X)[stop] ?? 600) / 1000 + TRACKING, 0);
function widthAt(text: string, stretch: number): number {
  const step = Math.min(3.9999, Math.max(0, (stretch - 50) / 25));
  const i = Math.floor(step);
  const from = widthOf(text, i);
  return from + (widthOf(text, i + 1) - from) * (step - i);
}
function stretchFor(text: string, target: number, max: number): number {
  if (widthAt(text, max) <= target) return max;
  let low = STOPS[0] as number;
  let high = max;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (widthAt(text, mid) > target) high = mid;
    else low = mid;
  }
  return low;
}

const above = (c: string): number =>
  /[ŚŠŤŽ]/.test(c) ? 0.905 : /[ŻŹĆŃÓÉÈÀÁÌÍÒÙÚÄÖÜČ]/.test(c) ? 0.85 : /[bdfhklłijtńćśźżóéèàáìíòùúäöüčěřňšž()[\]|%/?!„”“’]/.test(c) ? 0.795 : /[a-ząęı]/.test(c) ? 0.605 : /[-–—+·.,…•×]/.test(c) ? 0.5 : 0.685;
const below = (c: string): number => (/[gjpqyç]/.test(c) ? 0.245 : /[ąęĄĘ]/.test(c) ? 0.23 : /[()[\]„]/.test(c) ? 0.3 : /[Q,;]/.test(c) ? 0.19 : 0.01);

/** Every way to cut the text into `count` lines, the most even one. */
function cut(text: string, count: number): string[] | null {
  const words = text.split(/ +/).filter(Boolean);
  if (words.length < count) return null;
  let best: string[] | null = null;
  let score = Infinity;
  const walk = (from: number, left: number, done: string[]): void => {
    const rest = words.slice(from).join(' ');
    if (left === 1) {
      const lines = [...done, rest];
      const longest = Math.max(...lines.map((line) => widthOf(line, 0)));
      if (longest < score) { score = longest; best = lines; }
      return;
    }
    for (let i = from + 1; i <= words.length - left + 1; i++) walk(i, left - 1, [...done, words.slice(from, i).join(' ')]);
  };
  walk(0, count, []);
  return best;
}

export interface Fitted {
  /** Font size in % of the width of the box. */
  size: number;
  lines: { text: string; stretch: number; up: number; down: number }[];
}
export interface FitBox {
  /** Width of the place for the words divided by its height. */
  ratio: number;
  /** "\n" cuts by hand, a number asks for that many lines, left out = whatever is biggest. */
  lines?: number;
  max?: number;
}

export function fit(text: string, { ratio, lines: wanted, max = 150 }: FitBox): Fitted {
  const ways = text.includes('\n')
    ? [text.split('\n').map((line) => line.trim())]
    : (wanted ? [wanted] : text.length > 12 ? [1, 2, 3, 4] : [1]).map((count) => cut(text, count)).filter((way) => way !== null);
  let best: { size: number; lines: string[] } = { size: 0, lines: [text] };
  for (const lines of ways.length ? ways : [[text]]) {
    const tall = lines.reduce((sum, line) => sum + inkOf(line).up + inkOf(line).down, 0) + LEADING * (lines.length - 1);
    const size = Math.min(1 / ratio / tall, 0.985 / Math.max(...lines.map((line) => widthAt(line, 50))));
    if (size > best.size) best = { size, lines };
  }
  return {
    size: best.size * 100,
    lines: best.lines.map((line) => ({ text: line, stretch: stretchFor(line, 0.985 / best.size, max), ...inkOf(line) })),
  };
}
function inkOf(line: string): { up: number; down: number } {
  const chars = [...line].filter((c) => c.trim());
  return { up: Math.max(0.5, ...chars.map(above)), down: Math.max(0.01, ...chars.map(below)) };
}
export const LINE = { baseline: BASELINE, leading: LEADING } as const;

/** For link previews, drawn with one cut of the font (width 75): the biggest size at which the words fit. */
export function poster(text: string, w: number, h: number): { size: number; lines: string[] } {
  const ways = text.includes('\n') ? [text.split('\n')] : [1, 2, 3, 4].map((count) => cut(text, count)).filter((way) => way !== null);
  let best = { size: 0, lines: [text] };
  for (const lines of ways) {
    const size = Math.floor(Math.min(h / (lines.length * 0.92 + 0.1), (w * 0.97) / Math.max(...lines.map((line) => widthOf(line, 1)))));
    if (size > best.size) best = { size, lines };
  }
  return best;
}
