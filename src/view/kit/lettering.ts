/**
 * How wide a word is and how to make it fill a box. Widths are read from the real font once per word, at five
 * points of the width axis; everything after that is arithmetic, so a word can be fitted again at any moment.
 */
import { clamp } from '../motion/spring';

/** Share of the font size, from the outlines of Anybody at 850. */
const CAP = 0.68;
const X_HEIGHT = 0.605;
const BASELINE = 0.7775;
const TRACKING = 0.012;

export const ANYBODY = { cap: CAP, baseline: BASELINE, tracking: TRACKING } as const;

function above(char: string): number {
  if (/[ŚŠŤŽ]/.test(char)) return 0.905;
  if (/[ŻŹĆŃÓÉÈÀÁÌÍÒÙÚÄÖÜČĚŘŇĎÂÊÎÔÛ]/.test(char)) return 0.85;
  if (/[bdfhklłijtńćśźżóéèàáìíòùúäöüčěřňšž()[\]|]/.test(char)) return 0.795;
  if (/[a-ząęçș]/.test(char)) return X_HEIGHT;
  if (/[-–—+·.,…•×]/.test(char)) return 0.5;
  return CAP + 0.005;
}
function below(char: string): number {
  if (/[gjpqyçș]/.test(char)) return 0.245;
  if (/[ąęĄĘ]/.test(char)) return 0.23;
  if (/[()[\]„]/.test(char)) return 0.3;
  if (/[Q,;]/.test(char)) return 0.19;
  return 0.01;
}

export interface Ink {
  up: number;
  down: number;
}
export function inkOf(text: string): Ink {
  let up = 0;
  let down = 0;
  for (const char of text) {
    if (char.trim() === '') continue;
    up = Math.max(up, above(char));
    down = Math.max(down, below(char));
  }
  return { up: up || CAP, down };
}

/* ───────────────────────────────────────────────────────── widths ── */

const STOPS = [50, 75, 100, 125, 150] as const;
const AT = 100;

export interface Widths {
  /** In em, one per stop. */
  em: readonly number[];
  /** What the phone does to font sizes on top of ours (Android's text size), 1 = nothing. */
  zoom: number;
}
const known = new Map<string, Widths>();
let ruler: HTMLElement | null = null;

export function widthsOf(text: string, weight: number): Widths {
  const key = `${weight}|${text}`;
  const found = known.get(key);
  if (found) return found;
  if (!ruler) {
    ruler = document.createElement('div');
    ruler.setAttribute('aria-hidden', 'true');
    ruler.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;contain:layout style;font:${AT}px/1 Anybody;letter-spacing:${TRACKING}em;white-space:pre`;
    for (const stop of STOPS) {
      const line = document.createElement('span');
      line.style.cssText = `position:absolute;font-stretch:${stop}%`;
      ruler.append(line);
    }
    document.body.append(ruler);
  }
  ruler.style.fontWeight = String(weight);
  const lines = [...ruler.children] as HTMLElement[];
  for (const line of lines) line.textContent = text;
  const zoom = (lines[0]?.offsetHeight ?? AT) / AT || 1;
  const widths: Widths = { em: lines.map((line) => line.offsetWidth / AT), zoom };
  if (ready) {
    if (known.size > 2000) known.clear();
    known.set(key, widths);
  }
  return widths;
}

function widthAt(em: readonly number[], stretch: number): number {
  const step = clamp((stretch - 50) / 25, 0, 4);
  const i = Math.min(3, Math.floor(step));
  const from = em[i] ?? 0;
  return from + ((em[i + 1] ?? from) - from) * (step - i);
}
/** The width axis at which the line is `target` em wide. */
function stretchFor(em: readonly number[], target: number, max: number): number {
  if (widthAt(em, max) <= target) return max;
  let low = 50;
  let high = max;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (widthAt(em, mid) > target) high = mid;
    else low = mid;
  }
  return low;
}

/* ──────────────────────────────────────────────────────── lines ── */

/** Every way to cut the text into `count` lines at spaces; the most even one first. */
function cut(text: string, count: number): string[] | null {
  // A one-letter word („u”, „z”, „w”) never ends a line: it goes with the next one.
  const words: string[] = [];
  let alone = '';
  for (const word of text.split(/ +/).filter(Boolean)) {
    if (/^\p{L}$/u.test(word)) { alone += `${word} `; continue; }
    words.push(alone + word);
    alone = '';
  }
  if (alone) words.push(alone.trim());
  if (words.length < count) return null;
  if (count === 1) return [words.join(' ')];
  let best: string[] | null = null;
  let score = Infinity;
  const walk = (from: number, left: number, done: string[]): void => {
    if (left === 1) {
      const lines = [...done, words.slice(from).join(' ')];
      const longest = Math.max(...lines.map((line) => line.length));
      if (longest < score) {
        score = longest;
        best = lines;
      }
      return;
    }
    for (let i = from + 1; i <= words.length - left + 1; i++) walk(i, left - 1, [...done, words.slice(from, i).join(' ')]);
  };
  walk(0, count, []);
  return best;
}

export interface LineFit {
  text: string;
  size: number;
  stretch: number;
  left: number;
  /** Top of a box one font size high, the way CSS places it with line-height 1. */
  top: number;
  width: number;
}
export interface FitOptions {
  align?: 'start' | 'middle' | 'end';
  valign?: 'top' | 'middle' | 'bottom';
  weight?: number;
  /** Widest letters allowed, 50–150. */
  max?: number;
  /** Highest font size, px. */
  maxSize?: number;
  /** Exactly this many lines (when there are enough words). */
  lines?: number;
}

/** Over this many characters a name goes into two lines. */
export const LONG = 12;
const LEADING = 0.09;

function sizeOf(lines: string[], w: number, h: number, weight: number, maxSize: number): number {
  const ink = lines.map(inkOf);
  const tall = ink.reduce((sum, { up, down }) => sum + up + down, 0) + LEADING * (lines.length - 1);
  const wide = Math.max(...lines.map((line) => widthAt(widthsOf(line, weight).em, 50)));
  return Math.min(h / tall, wide ? (w * 0.997) / wide : Infinity, maxSize);
}

/** The width of the letter changes first, its height only when the narrowest letters do not fit. */
export function fit(text: string, w: number, h: number, options: FitOptions = {}): LineFit[] {
  const { align = 'start', valign = 'bottom', weight = 850, max = 150, maxSize = Infinity } = options;
  const clean = text.trim();
  if (!clean || w < 2 || h < 2) return [];
  let lines: string[];
  if (clean.includes('\n')) lines = clean.split('\n').map((line) => line.trim()).filter(Boolean);
  else {
    const counts = options.lines ? [options.lines] : clean.length > LONG ? [2, 3, 1] : [1];
    lines = [clean];
    let best = 0;
    for (const count of counts) {
      const way = cut(clean, count);
      if (!way) continue;
      // Three lines only when they are clearly bigger than two.
      const size = sizeOf(way, w, h, weight, maxSize) * (count === 3 ? 0.8 : 1);
      if (size > best) {
        best = size;
        lines = way;
      }
    }
  }
  const size = sizeOf(lines, w, h, weight, maxSize);
  const inks = lines.map(inkOf);
  const tall = (inks.reduce((sum, { up, down }) => sum + up + down, 0) + LEADING * (lines.length - 1)) * size;
  const first = inks[0] ?? { up: CAP, down: 0 };
  const last = inks.at(-1) ?? first;
  let y = valign === 'top' ? 0 : h - tall;
  if (valign === 'middle') {
    // The eye centres the capitals, not the tails; the tails still have to stay inside.
    const caps = tall - last.down * size - Math.max(0, first.up - 0.795) * size;
    y = clamp((h - caps) / 2 - Math.max(0, first.up - 0.795) * size, 0, h - tall);
  }
  return lines.map((line, i) => {
    const ink = inks[i] ?? first;
    const { em, zoom } = widthsOf(line, weight);
    const stretch = stretchFor(em, (w * 0.997) / size, max);
    const width = widthAt(em, stretch) * size;
    const left = align === 'middle' ? (w - width) / 2 : align === 'end' ? w - width : 0;
    const top = y - (BASELINE - ink.up) * size;
    y += (ink.up + ink.down + LEADING) * size;
    return { text: line, size: size / zoom, stretch, left, top, width };
  });
}

/** Letters of one line that is being typed: first they get narrower, then smaller, but never under `least`. */
export function squeeze(text: string, w: number, size: number, max: number, least: number): { size: number; stretch: number } {
  if (!text || w < 2) return { size, stretch: max };
  const { em } = widthsOf(text, 850);
  const room = w * 0.99;
  return { size: Math.max(least, Math.min(size, room / widthAt(em, 50))), stretch: stretchFor(em, room / size, max) };
}

/* ────────────────────────────────────────────────────── the font ── */

let ready = false;
const waiting = new Set<() => void>();
/** The font lies in the document, so this takes a few milliseconds. Await it before the first render. */
export const fontReady: Promise<void> = Promise.all(
  ['850 20px Anybody', '650 20px Anybody'].map((font) => document.fonts.load(font, 'aą')),
).then(
  () => undefined,
  () => undefined,
).then(() => {
  ready = true;
  known.clear();
  waiting.forEach((then) => then());
  waiting.clear();
});
export const isFontReady = (): boolean => ready;
export function whenFont(then: () => void): () => void {
  if (ready) return () => {};
  waiting.add(then);
  return () => void waiting.delete(then);
}
