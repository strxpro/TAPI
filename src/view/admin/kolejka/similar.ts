/** Venues that are on the map already and look like this one: the same word in the name, or the same door. */
import type { BizVenue, VenuePin } from '../../api/contract';
import { VENUE_KINDS } from '../../config/business';
import { distanceM } from '../../map/geo';

export interface Similar {
  pin: VenuePin;
  metres: number;
}
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase();
const common = new Set(['krakow', 'pod', 'caffe', 'lokal', ...Object.values(VENUE_KINDS).flatMap((name) => Object.values(name).flatMap((word) => plain(word).split(/\s+/)))]);
const wordsOf = (name: string): string[] => plain(name).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3 && !common.has(word));

/** The same name counts within a walk, another name only at the same door. */
export function similarTo(venue: Pick<BizVenue, 'id' | 'name' | 'lat' | 'lng'>, pins: readonly VenuePin[]): Similar[] {
  const words = new Set(wordsOf(venue.name));
  return pins
    .filter((pin) => pin.id !== venue.id)
    .map((pin) => ({ pin, metres: distanceM(venue, pin) }))
    .filter(({ pin, metres }) => metres < 25 || (metres < 1_500 && wordsOf(pin.name).some((word) => words.has(word))))
    .sort((a, b) => a.metres - b.metres);
}
