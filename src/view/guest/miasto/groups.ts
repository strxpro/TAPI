/** The kinds of places as people think of them: one word, one colour and one thing for each. The floor and the list use the same ones. */
import type { VenueCard, VenueKind } from '../../api/contract';
import type { Cut } from '../../kit';
import { THINGS, type ThingId } from '../../kit/samples';

export interface Group {
  id: 'sweet' | 'coffee' | 'food' | 'night' | 'shops' | 'art' | 'beauty' | 'stay' | 'rest';
  kinds: readonly VenueKind[];
  hue: number;
  thing: Cut;
}
const group = (id: Group['id'], kinds: readonly VenueKind[], hue: number, thing: ThingId): Group => ({ id, kinds, hue, thing: THINGS[thing] });
/** The order people think in: something sweet first, a bed last. */
export const GROUPS: readonly Group[] = [
  group('sweet', ['sweets'], 354, 'lody'),
  group('coffee', ['cafe'], 91, 'kawa'),
  group('food', ['restaurant'], 38, 'burger'),
  group('night', ['bar', 'club'], 291, 'latarnia'),
  group('shops', ['shop'], 232, 'ksiazki'),
  group('art', ['culture'], 125, 'mariacki'),
  group('beauty', ['beauty'], 325, 'hortensje'),
  group('stay', ['stay'], 262, 'kapelusz'),
  group('rest', ['other'], 203, 'rower'),
];
/** What one feels like, as words on the drum. A bed, a hairdresser and the rest wait in the list. */
export const WISHES: readonly Group[] = (['sweet', 'coffee', 'food', 'night', 'art', 'shops'] as const).map((id) => GROUPS.find((one) => one.id === id)!);
export const groupsIn = (venues: readonly VenueCard[]): readonly Group[] => GROUPS.filter(({ kinds }) => venues.some(({ kind }) => kinds.includes(kind)));
/** The group that is chosen in the filters, when they name exactly one. */
export const groupOf = (kinds: readonly VenueKind[]): Group | null => GROUPS.find((one) => one.kinds.length === kinds.length && one.kinds.every((kind) => kinds.includes(kind))) ?? null;
