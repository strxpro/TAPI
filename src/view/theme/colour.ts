/**
 * One hue in, a whole set of colours out. The hue comes from the photograph of a place (or from its kind), the
 * light comes from here, so every letter can be read on every field: `tokens.test.ts` measures all of it.
 */
export type Look = 'light' | 'dark';

/** Plum so deep that it reads as black: warm beside every paint, and never green. */
export const INK = '#1C1626';
export const WHITE = '#FFFFFF';

/** Five steps of one hue, and what is written on them. */
export interface Tones {
  /** The ground of a screen. */
  mist: string;
  /** A quiet field: a bubble, a second button. */
  pale: string;
  /** The light around a window, a coloured tile. */
  glow: string;
  /** The strong paint. One thing at a time. */
  full: string;
  /** Letters and lines in colour; also a field for `mist` letters. */
  deep: string;
  /** Letters on `full`. */
  onfull: string;
  /** Cards, letters, quiet letters, a hairline. */
  surf: string;
  ink: string;
  sub: string;
  hair: string;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const turn = (hue: number) => ((hue % 360) + 360) % 360;

function linear(L: number, C: number, H: number): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

/** OKLCH as a hex colour. A colour the screen cannot show loses strength, never its hue or light. */
export function oklch(L: number, C: number, H: number): string {
  const shows = (c: number) => linear(L, c, H).every((v) => v > -0.0005 && v < 1.0005);
  let c = C;
  if (!shows(c)) {
    let low = 0;
    for (let i = 0; i < 12; i++) {
      const mid = (low + c) / 2;
      if (shows(mid)) low = mid;
      else c = mid;
    }
    c = low;
  }
  const byte = (v: number) => Math.round(255 * (v <= 0.0031308 ? 12.92 * clamp(v) : 1.055 * clamp(v) ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
  return `#${linear(L, c, H).map(byte).join('')}`;
}

/**
 * The night is plum, and the colour of the screen shines into it: the two are added, not painted over each other.
 * Dark orange, yellow, lime and mint are brown, olive and forest, so what they add is their brighter neighbour, red on
 * one side and blue on the other, and less of it the closer they are to `MOSS`. `plum` and `own`: how strong each is.
 * What such a colour may not add, plum adds for it, or the night of yellow would be a dusty grey.
 */
const PLUM = 304;
const MOSS = 110;
const [RED, BLUE] = [20, 222] as const;
function night(L: number, plum: number, own: number, hue: number): string {
  const murky = hue > RED && hue < BLUE;
  const far = Math.abs(hue - MOSS) / (hue < MOSS ? MOSS - RED : BLUE - MOSS);
  const lent = murky ? own * far ** 0.6 : own;
  const [p, h] = [PLUM, murky ? (hue < MOSS ? RED : BLUE) : hue].map((deg) => (deg * Math.PI) / 180) as [number, number];
  const deep = plum + own - lent;
  const a = deep * Math.cos(p) + lent * Math.cos(h);
  const b = deep * Math.sin(p) + lent * Math.sin(h);
  return oklch(L, Math.hypot(a, b), (Math.atan2(b, a) * 180) / Math.PI);
}

/**
 * The strong paint is not equally light all around the circle: yellow is strong when it is light, orange when it is
 * deep. These are the papers of the owner's favourite sketch, the hues between them lie between.
 */
const PAINT: readonly (readonly [hue: number, L: number, C: number])[] = [
  [5, 0.72, 0.195], [22, 0.72, 0.19], [37, 0.72, 0.19], [62, 0.8, 0.168], [92, 0.88, 0.178], [125, 0.875, 0.19], [150, 0.86, 0.18],
  [166, 0.86, 0.16], [203, 0.845, 0.13], [232, 0.8, 0.13], [262, 0.755, 0.14], [293, 0.775, 0.14], [325, 0.79, 0.165], [354, 0.82, 0.12],
];
function paint(hue: number): [L: number, C: number] {
  const h = turn(hue);
  const at = PAINT.findIndex(([edge]) => edge > h);
  const [b, a] = at <= 0 ? [PAINT[0]!, PAINT.at(-1)!] : [PAINT[at]!, PAINT[at - 1]!];
  const part = turn(h - a[0]) / turn(b[0] - a[0]);
  const t = part * part * (3 - 2 * part);
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** The paint of the owner's panel. Too dark for ink: the only field with white letters. */
export const COBALT = '#2F5BFF';
export const COBALT_HUE = 266;

const memo = new Map<string, Tones>();
/** The colours of a hue, 0–360. `cobalt`: the strong paint of the panel instead of the usual one. */
export function tones(hue: number, look: Look = 'light', cobalt = false): Tones {
  const h = Math.round(turn(hue)) % 360;
  const key = `${h}${look}${cobalt}`;
  const known = memo.get(key);
  if (known) return known;
  // Yellow needs more light and more strength to stay yellow, or it turns into sand.
  const sun = Math.max(0, 1 - Math.abs(h - 95) / 32);
  // Letters in dark yellow are olive: they lean towards amber.
  const shade = h - 18 * sun;
  const full = cobalt ? COBALT : oklch(...paint(h), h);
  const onfull = cobalt ? WHITE : INK;
  const made: Tones =
    look === 'light'
      ? {
          mist: oklch(0.977 + 0.008 * sun, 0.024 + 0.016 * sun, h),
          pale: oklch(0.942 + 0.018 * sun, 0.056 + 0.03 * sun, h),
          glow: oklch(0.893 + 0.032 * sun, 0.108 + 0.03 * sun, h),
          full, onfull, surf: WHITE, ink: INK, sub: '#574E63', hair: 'rgba(28,22,38,0.1)',
          deep: oklch(0.47, 0.15, shade),
        }
      : {
          mist: night(0.232, 0.05, 0.03, h),
          pale: night(0.35, 0.062, 0.062, h),
          glow: night(0.43, 0.062, 0.1, h),
          full, onfull, surf: night(0.295, 0.055, 0.042, h), ink: oklch(0.98, 0.01, h), sub: oklch(0.85, 0.03, h), hair: 'rgba(255,255,255,0.14)',
          deep: oklch(0.87, 0.12, h),
        };
  memo.set(key, made);
  return made;
}

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** 0 black – 1 white. */
export const light = (hex: string): number =>
  channels(hex).reduce((sum, value, i) => {
    const c = value / 255;
    return sum + ([0.2126, 0.7152, 0.0722][i] ?? 0) * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);

export function contrast([a, b]: readonly [string, string]): number {
  const [low = 0, high = 0] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** `a` moved towards `b`, 0–1. */
export function mix(a: string, b: string, part: number): string {
  const to = channels(b);
  return `#${channels(a).map((from, i) => Math.round(from + ((to[i] ?? from) - from) * part).toString(16).padStart(2, '0')).join('')}`;
}
