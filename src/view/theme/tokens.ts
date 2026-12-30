/**
 * Every colour of the app: paper, ink and one accent per world. A pair is [field, letters].
 * Nothing outside `theme` writes a colour by hand.
 */
import type { World } from '../shell/routes';

export type Look = 'light' | 'dark';
export type Pair = readonly [field: string, letters: string];

/** One place, one pair of colours. */
export const PLACE_TONES = ['pink', 'amber', 'indigo', 'forest', 'lemon', 'wine', 'teal', 'sky', 'lime'] as const;
export type PlaceTone = (typeof PLACE_TONES)[number];

const PLACES: Record<PlaceTone, Pair> = {
  pink: ['#EBD5DC', '#5A2438'],
  amber: ['#F1DDC0', '#56330F'],
  indigo: ['#D8DEF5', '#24337F'],
  forest: ['#CFE1D7', '#174A38'],
  lemon: ['#EFE6C6', '#4A3C0C'],
  wine: ['#E4CDD2', '#561D2E'],
  teal: ['#CDE4E0', '#134943'],
  sky: ['#D4E4F0', '#1B4260'],
  lime: ['#DFE7CA', '#38470F'],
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

/** Paper by day, night by night. Every world lies on the same paper. */
const PAPER = {
  light: { paper: '#F4F2ED', ink: '#16181C', sub: '#63666C', surf: '#FFFFFF', hair: 'rgba(22,24,28,0.10)' },
  dark: { paper: '#14161A', ink: '#EDECE8', sub: '#A3A6AC', surf: '#1D2025', hair: 'rgba(237,236,232,0.13)' },
} as const;
const ON_ACCENT = '#FBFAF7';

/** The four accents. `text` is the accent on a dark ground, `soft` the accent laid thinly over paper. */
export const ACCENTS = {
  las: { hex: '#1F5A46', text: '#57C39F', soft: 'rgba(31,90,70,0.10)', softDark: 'rgba(87,195,159,0.16)' },
  kobalt: { hex: '#2B4AC7', text: '#9CB0FF', soft: 'rgba(43,74,199,0.10)', softDark: 'rgba(143,164,255,0.16)' },
  glina: { hex: '#A34E2B', text: '#E8966E', soft: 'rgba(163,78,43,0.10)', softDark: 'rgba(232,150,110,0.16)' },
  sliwka: { hex: '#6C3F6B', text: '#CC96CB', soft: 'rgba(108,63,107,0.10)', softDark: 'rgba(204,150,203,0.16)' },
} as const;
export type Accent = keyof typeof ACCENTS;
/** A guest may choose another one in the settings. */
export const ACCENT_OF: Record<World, Accent> = { guest: 'las', biz: 'kobalt', admin: 'sliwka' };

const coloursOf = (look: Look, accent: Accent): WorldColours => {
  const { paper, ink, sub, surf } = PAPER[look];
  const { hex, text } = ACCENTS[accent];
  const soft: Pair = look === 'dark' ? [mix(paper, text, 0.16), text] : [mix(paper, hex, 0.1), hex];
  return {
    ground: [paper, ink],
    tones: {
      block: [surf, ink], active: [ink, look === 'dark' ? paper : ON_ACCENT], card: [surf, ink], number: soft,
      yes: [hex, ON_ACCENT], no: [surf, ink], open: soft, nav: [surf, sub],
    },
  };
};

export const ACTION: Pair = [ACCENTS.las.hex, ON_ACCENT];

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
  if (tone === 'biz' || tone === 'admin') return [ACCENTS[ACCENT_OF[tone]].hex, ON_ACCENT];
  return coloursOf(look, ACCENT_OF[world]).tones[tone];
}
export const groundOf = (world: World, look: Look): Pair => coloursOf(look, ACCENT_OF[world]).ground;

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

/** The names of the original design: paper, ink, sub, surf, hair, acc (fields), acct (letters), accl, soft, onacc. */
function namesCss(look: Look, accent: Accent): string {
  const { paper, ink, sub, surf, hair } = PAPER[look];
  const { hex, text, soft, softDark } = ACCENTS[accent];
  const dark = look === 'dark';
  return `--paper:${paper};--ink:${ink};--sub:${sub};--surf:${surf};--hair:${hair};--acc:${hex};--acct:${dark ? text : hex};--accl:${text};--soft:${dark ? softDark : soft};--onacc:${ON_ACCENT};--ground:${paper};`;
}

/** The whole palette as rules: `[data-world][data-theme]` for the ground, `[data-accent]` for the guest's own choice, `[data-tone]` for fields. */
export function paletteCss(): string {
  const rules: string[] = [];
  for (const look of ['light', 'dark'] as const) {
    const put = (at: string, accent: Accent) => {
      const { ground, tones } = coloursOf(look, accent);
      rules.push(`${at}{${namesCss(look, accent)}${pairCss(ground)}color-scheme:${look}}`);
      for (const tone of WORLD_TONES) rules.push(`${at} [data-tone=${tone}]{${pairCss(tones[tone])}}`);
      rules.push(`${at} [data-tone=action]{${pairCss(tones.yes)}}`);
    };
    for (const world of ['guest', 'biz', 'admin'] as const) put(`[data-world=${world}][data-theme=${look}]`, ACCENT_OF[world]);
    for (const accent of ['kobalt', 'glina', 'sliwka'] as const) put(`[data-world=guest][data-accent=${accent}][data-theme=${look}]`, accent);
    for (const tone of [...PLACE_TONES, 'biz', 'admin'] as const) {
      rules.push(`[data-theme=${look}] [data-tone=${tone}]{${pairCss(pairOf(tone, look))}}`);
    }
  }
  return rules.join('\n');
}

/* ─────────────────────────────────────────────────────── sizes, in px ── */

export const GAP = 10;
export const RADIUS = { big: 20, mid: 18, button: 16, small: 12 } as const;
export const NAV = { height: 62, ball: 62 } as const;
