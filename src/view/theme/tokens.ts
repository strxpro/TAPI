/**
 * Who has which colour, and the names CSS knows them by. Nothing outside `theme` writes a colour by hand.
 *
 *   <div {...barwa(venue)}>      everything inside is dressed in the colour of the venue
 *   <div {...barwa('cafe')}>     … of a kind of place, `barwa('biz')` of a world, `barwa(210)` of a hue
 *   paint(el, venue)             the same without React
 *   data-tone={toneFor(venue)}   a field: its background and the letters on it
 */
import type { VenueKind } from '../api/contract';
import type { World } from '../shell/routes';
import { COBALT_HUE, contrast, INK, light, mix, tones, WHITE, type Look, type Tones } from './colour';

export { contrast, INK, light, mix, tones, WHITE, type Look, type Tones };
export type Pair = readonly [field: string, letters: string];

/* ─────────────────────────────────────────────────────────── hues ── */

/** The guest is a raspberry, the business is the sun, the panel of TAPI is cobalt. */
export const WORLD_HUE: Record<World, number> = { guest: 5, biz: 92, admin: COBALT_HUE };

/** Every kind of place is a paper of its own. The bar and the club are both an evening. */
export const KIND_HUE: Record<VenueKind, number> = {
  restaurant: 37, cafe: 91, sweets: 355, shop: 232, bar: 293, club: 303, culture: 125, beauty: 325, stay: 262, other: 203,
};

/** What has a colour of its own. A venue fits as it is. */
export interface Coloured {
  id: string;
  kind?: VenueKind;
  /** Taken from the photograph; wins over the kind. */
  hue?: number | null;
}
export type Barwa = Coloured | VenueKind | World | number;

/** No field is mint or forest, whoever asks for it (a green wall in a photograph, a number in a screen): what lies between lime and lagoon goes to the nearer one. */
const airy = (hue: number): number => (hue <= KIND_HUE.culture || hue >= KIND_HUE.other ? hue : hue < 160 ? KIND_HUE.culture : KIND_HUE.other);
/** Its own light, or that of its kind. */
const ownOf = ({ hue, kind }: Coloured): number | undefined => (typeof hue === 'number' ? airy(whole(hue)) : kind && KIND_HUE[kind]);

const known = new Map<string, number>();
/** From now on the bare id is enough: `toneFor(id)`. For the place where answers of the API arrive. */
export function rememberHue(what: Coloured): void {
  const hue = ownOf(what);
  if (hue !== undefined) known.set(what.id, hue);
}

/** For people, rooms and plans, which have no kind: far enough from each other to be told apart, and nobody is green. */
const SPREAD = [5, 22, 37, 62, 91, 309, 203, 232, 262, 293, 325, 355] as const;
function spread(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  // Ids often differ in the last letter only: stir until every bit counts.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return SPREAD[((hash ^ (hash >>> 16)) >>> 0) % SPREAD.length] ?? WORLD_HUE.guest;
}

const whole = (hue: number) => ((Math.round(hue) % 360) + 360) % 360;
/** The hue of anything, 0–359, always the same for the same thing. An id nobody has described gets one of twelve. */
export function hueFor(what: Barwa | string): number {
  if (typeof what === 'number') return airy(whole(what));
  if (typeof what === 'string') return what in KIND_HUE ? KIND_HUE[what as VenueKind] : what in WORLD_HUE ? WORLD_HUE[what as World] : whole(known.get(what) ?? spread(what));
  return whole(ownOf(what) ?? known.get(what.id) ?? spread(what.id));
}

export type HueTone = `h${number}`;
/** For `data-tone`: a field in the colour of a place, a person, a room. */
export function toneFor(what: Barwa | string): HueTone {
  const hue = hueFor(what);
  dye(hue);
  return `h${hue}`;
}

/** Attributes for any element: all colours inside follow. It paints nothing itself. */
export function barwa(what: Barwa): { 'data-hue': number } | { 'data-world': World } {
  if (typeof what === 'string' && what in WORLD_HUE) return { 'data-world': what as World };
  const hue = hueFor(what);
  dye(hue);
  return { 'data-hue': hue };
}
export function paint(el: HTMLElement, what: Barwa): void {
  const hue = hueFor(what);
  dye(hue);
  el.dataset.hue = String(hue);
}

/* ───────────────────────────────────────── the names of the first design ── */

/** Nine fields that are asked for by name. */
const NAMED = { pink: 350, amber: 62, indigo: 275, forest: 140, lemon: 95, wine: 14, teal: 203, sky: 232, lime: 125 } as const;
export type PlaceTone = keyof typeof NAMED | HueTone;

/** What a block is for. */
export const WORLD_TONES = ['block', 'active', 'card', 'number', 'yes', 'no', 'open', 'nav'] as const;
export type WorldTone = (typeof WORLD_TONES)[number];
/** `biz`, `admin`: the door to another world, in its colour, wherever it stands. */
export type FixedTone = 'action' | 'biz' | 'admin';
/** Relative to the block it lies on: `tint` 15 %, `deep` 27 % towards the letters, `flip` the pair turned around. */
export type InnerTone = 'tint' | 'deep' | 'flip';
export type Tone = PlaceTone | WorldTone | FixedTone | InnerTone;

/** A guest may dress the app in another colour. The keys are stored on phones. */
export const ACCENT_HUE = { las: WORLD_HUE.guest, kobalt: 250, glina: 42, sliwka: 318 } as const;
export type Accent = keyof typeof ACCENT_HUE;

const accentOf = (hue: number) => {
  const { full, pale } = tones(hue);
  return { hex: full, text: full, soft: pale, softDark: tones(hue, 'dark').pale };
};
/** `hex` the paint, `text` the same as letters on a dark ground, `soft` a quiet field. */
export const ACCENTS = { las: accentOf(ACCENT_HUE.las), kobalt: accentOf(ACCENT_HUE.kobalt), glina: accentOf(ACCENT_HUE.glina), sliwka: accentOf(ACCENT_HUE.sliwka) } as const satisfies Record<Accent, unknown>;

const tonesIn = (world: World, look: Look): Tones => tones(WORLD_HUE[world], look, world === 'admin');

/** Real colour values, for what CSS cannot reach: the map, WebGL, a picture to share. */
export function pairOf(tone: PlaceTone | WorldTone | FixedTone, look: Look, world: World = 'guest'): Pair {
  const t = tonesIn(world, look);
  switch (tone) {
    case 'block': case 'card': case 'no': return [t.surf, t.ink];
    case 'nav': return [t.surf, t.sub];
    case 'active': return [t.ink, t.mist];
    case 'number': case 'open': return [t.pale, t.deep];
    case 'yes': case 'action': return [t.full, t.onfull];
    case 'biz': case 'admin': { const other = tonesIn(tone, look); return [other.full, other.onfull]; }
    default: { const { glow, ink } = tones(tone in NAMED ? NAMED[tone as keyof typeof NAMED] : Number(tone.slice(1)), look); return [glow, ink]; }
  }
}
export const groundOf = (world: World, look: Look): Pair => { const { mist, ink } = tonesIn(world, look); return [mist, ink]; };

/* ─────────────────────────────────────────────────────────── to CSS ── */

/**
 * One rule per hue holds both looks. `--l` and `--d` are the switch: in the light look `--l` is unset, so
 * `var(--l,X)` gives X, and `--d` is a space, so `var(--d,Y)` gives nothing. In the dark one the other way round.
 * An element may therefore turn dark, or change its hue, without anything being painted again from JavaScript.
 */
function dress(hue: number, cobalt = false): string {
  const [day, night] = [tones(hue, 'light', cobalt), tones(hue, 'dark', cobalt)];
  const both = (Object.keys(day) as (keyof Tones)[]).map((name) => `--${name}:${day[name] === night[name] ? day[name] : `var(--l,${day[name]})var(--d,${night[name]})`}`);
  // The same by day and by night: a field for white letters over a dark photograph, the dark and the light side of a drawing.
  both.push(`--night:${tones(hue, 'dark').mist}`, `--shade:${day.deep}`, `--sheen:${day.glow}`);
  // The panel's paint is too dark to be read on a dark field.
  both.push(cobalt ? `--accl:${tones(hue, 'dark').deep}` : '--accl:var(--full)');
  // Set again on every dressed element, or they would keep the colours of the element above.
  both.push('--paper:var(--mist)', '--ground:var(--mist)', '--acc:var(--full)', '--onacc:var(--onfull)', '--acct:var(--deep)', '--soft:var(--pale)');
  return both.join(';');
}

/** Everything that is known before the first screen: worlds, accents, what the tones mean. */
export function paletteCss(): string {
  const fields: Record<WorldTone | FixedTone, string> = {
    block: 'surf,ink', card: 'surf,ink', no: 'surf,ink', nav: 'surf,sub', active: 'ink,mist', number: 'pale,deep', open: 'pale,deep', yes: 'full,onfull', action: 'full,onfull', biz: '', admin: '',
  };
  return [
    `:root{--white:${WHITE};--black:${INK}}`,
    '[data-theme=light]{--l:initial;--d: ;color-scheme:light}',
    '[data-theme=dark]{--l: ;--d:initial;color-scheme:dark}',
    ...(Object.keys(WORLD_HUE) as World[]).map((world) => `[data-world=${world}]{${dress(WORLD_HUE[world], world === 'admin')};--f:var(--mist);--i:var(--ink)}`),
    ...(Object.keys(ACCENT_HUE) as Accent[]).filter((accent) => accent !== 'las').map((accent) => `[data-world=guest][data-accent=${accent}]{${dress(ACCENT_HUE[accent])}}`),
    ...(Object.keys(NAMED) as (keyof typeof NAMED)[]).map((name) => `[data-tone=${name}]{${dress(NAMED[name])};--f:var(--glow);--i:var(--ink)}`),
    '[data-tone^=h]{--f:var(--glow);--i:var(--ink)}',
    ...Object.entries(fields).map(([tone, pair]) => {
      const [f, i] = pair ? pair.split(',').map((name) => `var(--${name})`) : pairOf(tone as FixedTone, 'light');
      return `[data-tone=${tone}]{--f:${f};--i:${i}}`;
    }),
  ].join('\n');
}

const dyed = new Set<number>();
let sheet: CSSStyleSheet | null = null;
/** The rule of a hue is written when something of that colour is first shown. */
function dye(hue: number): void {
  if (dyed.has(hue) || typeof document === 'undefined') return;
  dyed.add(hue);
  if (!sheet) {
    const style = document.createElement('style');
    style.dataset.hues = '';
    document.head.append(style);
    sheet = style.sheet;
  }
  sheet?.insertRule(`[data-hue="${hue}"],[data-tone=h${hue}]{${dress(hue)}}`, sheet.cssRules.length);
}

/* ─────────────────────────────────────────────────────── sizes, in px ── */

export const GAP = 10;
export const RADIUS = { big: 26, mid: 22, button: 20, small: 14 } as const;
export const NAV = { height: 62, ball: 62 } as const;
