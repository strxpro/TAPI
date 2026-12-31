/**
 * One hue in, a whole set of colours out. The hue comes from the photograph of a place (or from its kind), the
 * light comes from here, so every letter can be read on every field: `tokens.test.ts` measures all of it.
 */
export type Look = 'light' | 'dark';

export const INK = '#10241F';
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
 * The strong paint is not equally light all around the circle: yellow is strong when it is light, orange when it is
 * deep. These are the papers of the owner's favourite sketch, the hues between them lie between.
 */
const PAINT: readonly (readonly [hue: number, L: number, C: number])[] = [
  [15, 0.755, 0.15], [37, 0.705, 0.192], [62, 0.79, 0.165], [92, 0.875, 0.175], [112, 0.875, 0.18], [131, 0.835, 0.185], [150, 0.82, 0.17],
  [166, 0.835, 0.165], [195, 0.835, 0.12], [232, 0.79, 0.115], [262, 0.745, 0.125], [293, 0.768, 0.131], [325, 0.785, 0.15], [355, 0.823, 0.113],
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
  // Dark yellow is olive: its shades lean towards amber.
  const shade = h - 18 * sun;
  const full = cobalt ? COBALT : oklch(...paint(h), h);
  const onfull = cobalt ? WHITE : INK;
  const made: Tones =
    look === 'light'
      ? {
          mist: oklch(0.977 + 0.008 * sun, 0.02 + 0.014 * sun, h),
          pale: oklch(0.944 + 0.016 * sun, 0.048 + 0.03 * sun, h),
          glow: oklch(0.895 + 0.03 * sun, 0.095 + 0.035 * sun, h),
          full, onfull, surf: WHITE, ink: INK, sub: '#475A54', hair: 'rgba(16,36,31,0.11)',
          deep: oklch(0.465, 0.13, shade),
        }
      : {
          mist: oklch(0.232, 0.042, shade),
          pale: oklch(0.345, 0.06, shade),
          glow: oklch(0.42, 0.09, shade),
          full, onfull, surf: oklch(0.292, 0.046, shade), ink: oklch(0.975, 0.012, h), sub: oklch(0.835, 0.028, h), hair: 'rgba(255,255,255,0.15)',
          deep: oklch(0.87, 0.11, h),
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
