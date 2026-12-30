/**
 * Every colour of the app. A pair is [field, letters]; in the dark theme the darker one of the two is
 * always the field, so the contrast stays the same. Nothing outside `theme` writes a colour by hand.
 */
import type { World } from '../shell/routes';

export type Look = 'light' | 'dark';
export type Pair = readonly [field: string, letters: string];

/** One place, one pair of colours. */
export const PLACE_TONES = ['pink', 'amber', 'indigo', 'forest', 'lemon', 'wine', 'teal', 'sky', 'lime'] as const;
export type PlaceTone = (typeof PLACE_TONES)[number];

const PLACES: Record<PlaceTone, Pair> = {
  pink: ['#FF9CCB', '#4A0A22'],
  amber: ['#FFB21A', '#3D1800'],
  indigo: ['#2C36F0', '#FFD9EC'],
  forest: ['#00573C', '#B4F5A0'],
  lemon: ['#F7DF3E', '#362B00'],
  wine: ['#5E0B26', '#FFB3C6'],
  teal: ['#1FCDB8', '#002E2A'],
  sky: ['#7CC4FF', '#0E1A86'],
  lime: ['#B7DC45', '#1A3000'],
};

/** What a block is for. Each world has its own colours for the same meaning. */
export const WORLD_TONES = ['block', 'active', 'card', 'number', 'yes', 'no', 'open', 'nav'] as const;
export type WorldTone = (typeof WORLD_TONES)[number];

/**
 * action   vermilion: only the middle action and what it leaves behind
 * biz, admin   the door to another world, in its colour, wherever it stands
 */
export type FixedTone = 'action' | 'biz' | 'admin';
/** Relative to the block it lies on: `tint` 15 %, `deep` 27 % towards the letters, `flip` the pair turned around. */
export type InnerTone = 'tint' | 'deep' | 'flip';
export type Tone = PlaceTone | WorldTone | FixedTone | InnerTone;

interface WorldColours {
  ground: Pair;
  tones: Record<WorldTone, Pair>;
}

const WORLDS: Record<World, Record<Look, WorldColours>> = {
  guest: {
    light: {
      ground: ['#FFFFFF', '#111214'],
      tones: {
        block: ['#E6E9ED', '#111214'], active: ['#111214', '#FFFFFF'], card: ['#E6E9ED', '#111214'], number: ['#111214', '#FFFFFF'],
        yes: ['#111214', '#FFFFFF'], no: ['#E6E9ED', '#111214'], open: ['#FFC21A', '#2E1C00'], nav: ['#E6E9ED', '#17181A'],
      },
    },
    dark: {
      ground: ['#0C0D0F', '#F4F5F7'],
      tones: {
        block: ['#24262B', '#F4F5F7'], active: ['#F4F5F7', '#111214'], card: ['#24262B', '#F4F5F7'], number: ['#F4F5F7', '#111214'],
        yes: ['#F4F5F7', '#111214'], no: ['#24262B', '#F4F5F7'], open: ['#FFC21A', '#2E1C00'], nav: ['#24262B', '#E9EBEE'],
      },
    },
  },
  biz: {
    light: {
      ground: ['#4FE394', '#00382A'],
      tones: {
        block: ['#2BC277', '#002A1E'], active: ['#00382A', '#D5FFE6'], card: ['#FFFFFF', '#00382A'], number: ['#00382A', '#6BF5A8'],
        yes: ['#006B47', '#C9FFDF'], no: ['#2BC277', '#002A1E'], open: ['#FFC21A', '#2E1C00'], nav: ['#2BC277', '#002A1E'],
      },
    },
    dark: {
      ground: ['#00231A', '#D5FFE6'],
      tones: {
        block: ['#00402D', '#9BE8BC'], active: ['#7DF5AE', '#00301F'], card: ['#0B5C42', '#EFFFF5'], number: ['#00402D', '#7DF5AE'],
        yes: ['#7DF5AE', '#00301F'], no: ['#00402D', '#9BE8BC'], open: ['#FFC21A', '#2E1C00'], nav: ['#003526', '#9BE8BC'],
      },
    },
  },
  admin: {
    light: {
      ground: ['#B49BFF', '#210C4F'],
      tones: {
        block: ['#9C7EF7', '#1C0B45'], active: ['#210C4F', '#F0EAFF'], card: ['#FFFFFF', '#210C4F'], number: ['#210C4F', '#D8CBFF'],
        yes: ['#00B56C', '#00251A'], no: ['#210C4F', '#D8CBFF'], open: ['#FFD84A', '#2E1C00'], nav: ['#9C7EF7', '#1C0B45'],
      },
    },
    dark: {
      ground: ['#170A33', '#EDE6FF'],
      tones: {
        block: ['#2B1560', '#D8CBFF'], active: ['#F0EAFF', '#210C4F'], card: ['#C6B2FF', '#1C0B45'], number: ['#2B1560', '#D8CBFF'],
        yes: ['#1ED88A', '#00301F'], no: ['#05020D', '#C6B2FF'], open: ['#FFD84A', '#2E1C00'], nav: ['#2B1560', '#D8CBFF'],
      },
    },
  },
};

export const ACTION: Pair = ['#FF4A1F', '#2B0600'];

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const luminance = (hex: string) =>
  channels(hex).reduce((sum, value, i) => {
    const c = value / 255;
    return sum + ([0.2126, 0.7152, 0.0722][i] ?? 0) * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);

export function contrast([a, b]: Pair): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** `a` moved towards `b`, 0–1. */
export function mix(a: string, b: string, part: number): string {
  const to = channels(b);
  return `#${channels(a).map((from, i) => Math.round(from + ((to[i] ?? from) - from) * part).toString(16).padStart(2, '0')).join('')}`;
}

const isPlace = (tone: Tone): tone is PlaceTone => tone in PLACES;

/** Real colour values, for what CSS cannot reach: the map, WebGL, a picture to share. */
export function pairOf(tone: PlaceTone | WorldTone | FixedTone, look: Look, world: World = 'guest'): Pair {
  if (isPlace(tone)) {
    const pair = PLACES[tone];
    return look === 'dark' && luminance(pair[0]) > luminance(pair[1]) ? [pair[1], pair[0]] : pair;
  }
  if (tone === 'action') return ACTION;
  if (tone === 'biz' || tone === 'admin') return WORLDS[tone][look].ground;
  return WORLDS[world][look].tones[tone];
}
export const groundOf = (world: World, look: Look): Pair => WORLDS[world][look].ground;

/** The colours of a place: always the same for the same id, on every phone. */
export function toneFor(venueId: string): PlaceTone {
  let hash = 0x811c9dc5;
  for (let i = 0; i < venueId.length; i++) hash = Math.imul(hash ^ venueId.charCodeAt(i), 0x01000193);
  // Ids often differ in the last letter only: stir until every bit counts.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return PLACE_TONES[((hash ^ (hash >>> 16)) >>> 0) % PLACE_TONES.length] ?? 'pink';
}

/* ─────────────────────────────────────────────────────────── to CSS ── */

const pairCss = ([field, letters]: Pair) => `--f:${field};--i:${letters};`;

/** The whole palette as rules: `[data-world][data-theme]` for the ground, `[data-tone]` for blocks. */
export function paletteCss(): string {
  const rules: string[] = [];
  for (const look of ['light', 'dark'] as const) {
    for (const world of ['guest', 'biz', 'admin'] as const) {
      const at = `[data-world=${world}][data-theme=${look}]`;
      const { ground, tones } = WORLDS[world][look];
      rules.push(`${at}{--ground:${ground[0]};--ink:${ground[1]};${pairCss(ground)}color-scheme:${look}}`);
      for (const tone of WORLD_TONES) rules.push(`${at} [data-tone=${tone}]{${pairCss(tones[tone])}}`);
    }
    for (const tone of [...PLACE_TONES, 'biz', 'admin'] as const) {
      rules.push(`[data-theme=${look}] [data-tone=${tone}]{${pairCss(pairOf(tone, look))}}`);
    }
  }
  rules.push(`[data-tone=action]{${pairCss(ACTION)}}`);
  return rules.join('\n');
}

/* ─────────────────────────────────────────────────────── sizes, in px ── */

export const GAP = 6;
export const RADIUS = { big: 44, mid: 40, button: 32, small: 18 } as const;
export const NAV = { height: 58, ball: 96 } as const;
