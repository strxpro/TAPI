import type { VenueRank } from '../api/contract';
import { VENUE_RANKS } from './business';

/** The badge of a venue from all its taps. The guest's own level is in `LEVELS`. */
export function venueRank(taps: number): VenueRank {
  const at = VENUE_RANKS.findIndex(({ from }) => taps < from);
  const reached = VENUE_RANKS[(at < 0 ? VENUE_RANKS.length : at) - 1];
  const next = at < 0 ? undefined : VENUE_RANKS[at];
  return { taps, key: reached?.key ?? null, next: next ? { key: next.key, from: next.from } : null };
}
