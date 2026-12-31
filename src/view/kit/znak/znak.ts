/** What stands on the plate of a place, without React: for a component, a pin on the map, a picture to be shared. */
import type { Photo, VenueKind } from '../../api/contract';
import { contrast, INK, WHITE } from '../../theme/colour';
import { hueFor, tones } from '../../theme/tokens';
import { pinPath } from '../okno/shape';

/** A `VenueRef`, a `ContactCard` or as much of one as there is. */
export interface OfPlace {
  id?: string;
  name: string;
  kind?: VenueKind | undefined;
  hue?: number | null | undefined;
  logo?: Photo | null | undefined;
}

/** Corner of the plate in parts of its side. People are round, places are square with soft corners. */
export const ZNAK_CORNER = 0.28;

export interface Sign {
  /** The colour of the corners. */
  plate: string;
  /** What is inside `<svg viewBox="0 0 96 96">`. */
  inside: string;
  /** Goes to `style` of the plate or of anything around it. */
  paints: Record<`--${string}`, string>;
}

let drawn: ReadonlyMap<string, Sign> | null = null;
let asked: Promise<void> | null = null;
export const registerSigns = (signs: Record<string, Sign>): void => {
  drawn = new Map(Object.entries(signs));
};
const sampleKey = (ref: string | undefined): string | null => /^sample\/logo-([a-z0-9-]+)$/.exec(ref ?? '')?.[1] ?? null;
/** The drawn logo of a sample place. `undefined`: it is one, and its drawing has not been loaded yet. `null`: it is not one. */
export function sampleSign(logo: Photo | null | undefined): Sign | null | undefined {
  const key = sampleKey(logo?.ref);
  return key === null ? null : drawn ? (drawn.get(key) ?? null) : undefined;
}
/** The drawings are a part of the demo; without it they are fetched when somebody asks for one. */
export const loadSigns = (): Promise<void> => (asked ??= import('./loga').then(() => undefined));

/**
 * What lies under a logo sent by a venue. Most logos have no ground of their own, and `color` is then the colour of the
 * letters themselves: they go on white, and pale ones on ink. A logo with a ground covers the plate anyway.
 */
export const plateFor = (color: string): string => (contrast([color, WHITE]) < 1.7 ? INK : WHITE);

/** The first letter or figure of the name; quotes, dots and dashes are skipped. */
export const letterOf = (name: string): string => (/[\p{L}\p{N}]/u.exec(name)?.[0] ?? '?').toLocaleUpperCase('pl');

/** A place without a logo: the first letter of its name on the pin of TAPI, in the colour of the place, on the same plate. */
export function letterSign({ id = '', name, kind, hue }: OfPlace): Sign {
  const { deep, full, onfull } = tones(hueFor({ id: id || name, ...(kind && { kind }), hue: hue ?? null }), 'light');
  const letter = letterOf(name);
  // "Ż" and "Ó" are taller: smaller letters, a little lower, so that nothing leaves the pin.
  const marked = /[\u0300-\u0307\u030a]/.test(letter.normalize('NFD'));
  const text = `<text x="48" y="${marked ? 67 : 65.5}" fill="${onfull}" text-anchor="middle" font-family="var(--font-head)" font-weight="900" font-size="${marked ? 46 : 54}">${letter}</text>`;
  return { plate: deep, inside: `<path fill="${deep}" d="M0 0h96v96H0z"/><path fill="${full}" d="${pinPath(74, 77.4, 11, 9.5)}"/>${text}`, paints: {} };
}
