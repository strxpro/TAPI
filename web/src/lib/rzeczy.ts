import type { StaticImageData } from 'next/image';
import type { VenueKind } from '@tapi/api/contract';
import { SAMPLE_PHOTOS } from './data/samplePhotos';

/** Things cut out of photographs, the ones the app stands on its fields (src/view/assets/photos/rzecz-*). */
export const RZECZY = ['lody', 'kawa', 'burger', 'latarnia', 'ksiazki', 'mariacki', 'hortensje', 'rower', 'tort', 'kapelusz'] as const;
export type RzeczId = (typeof RZECZY)[number];
export const rzecz = (id: RzeczId): StaticImageData | null => SAMPLE_PHOTOS[`rzecz-${id}`] ?? null;

/** The six papers of the first design, in one row: whose places stand on each and which thing stands above it. */
export const DZIALY = [
  { id: 'jedzenie', hue: 'restaurant', kinds: ['restaurant'], thing: 'burger' },
  { id: 'kawa', hue: 'cafe', kinds: ['cafe'], thing: 'kawa' },
  { id: 'slodkie', hue: 'sweets', kinds: ['sweets'], thing: 'lody' },
  { id: 'wieczor', hue: 'bar', kinds: ['bar', 'club'], thing: 'latarnia' },
  { id: 'sklepy', hue: 'shop', kinds: ['shop'], thing: 'ksiazki' },
  { id: 'kultura', hue: 'culture', kinds: ['culture', 'beauty', 'stay', 'other'], thing: 'mariacki' },
] as const satisfies readonly { id: string; hue: VenueKind; kinds: readonly VenueKind[]; thing: RzeczId }[];

/** How wide a name is in TAPI Sans 900, in em: near enough to choose a size on the server. */
export const emOf = (name: string): number =>
  [...name].reduce((sum, c) => sum + (/[mwMW]/.test(c) ? 0.92 : /[iljI1.,'’ ]/.test(c) ? 0.31 : /[ftrł]/.test(c) ? 0.44 : /[A-ZŁŻŹŚĆÓ]/.test(c) ? 0.7 : 0.61), 0);
/** Em of the longest word: what decides whether a name fits its column. */
export const longest = (name: string): number => Math.max(...name.split(/\s+/).map(emOf));
