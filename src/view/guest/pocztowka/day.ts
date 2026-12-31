/** What somebody has really done on one day, in order, for the card. Nothing here is guessed: no visits, no card. */
import type { DateKey, Fog, Iso, LatLng, Points, VenueRef, Visit } from '../../api/contract';
import { distanceM } from '../../map/geo';
import { dayOf } from '../../map/trail';

/** One place of the day. A second visit there on the same day is still one place. */
export interface Stop extends LatLng {
  venue: VenueRef;
  /** The first time on that day. */
  at: Iso;
  earned: Points;
  /** Found on that day: it had never been visited before. */
  fresh: boolean;
}
export interface Day {
  day: DateKey;
  /** In the order they were visited. Never empty. */
  stops: readonly Stop[];
  earned: Points;
  fresh: number;
}

/** One card is one town: what lies further from the last place than this belongs to another one, m. */
const TOWN_M = 9_000;
const DAY_MS = 86_400_000;

/**
 * The card of `day`; without it of today, in the morning still of yesterday, and of nothing older. `visits` as they come from
 * `tap.history`, `places` from `tap.fog`: only what has a place on the map can stand on the card.
 */
export function dayCard(visits: readonly Visit[], places: Fog['places'], { now, day }: { now: number; day?: DateKey | undefined }): Day | null {
  const spots = new Map(places.map((place) => [place.venueId, place]));
  const known = [...visits].filter(({ venue }) => spots.has(venue.id)).sort((a, b) => a.at.localeCompare(b.at));
  const last = known.at(-1);
  if (!last) return null;
  const wanted = day ?? dayOf(last.at);
  if (!day && wanted !== dayOf(now) && wanted !== dayOf(now - DAY_MS)) return null;
  const mine = known.filter(({ at }) => dayOf(at) === wanted);
  const end = mine.at(-1);
  if (!end) return null;
  const home = spots.get(end.venue.id)!;
  const stops = new Map<string, Stop>();
  for (const { venue, at, earned, visitNo } of mine) {
    const { lat, lng } = spots.get(venue.id)!;
    if (distanceM({ lat, lng }, home) > TOWN_M) continue;
    const before = stops.get(venue.id);
    stops.set(venue.id, before ? { ...before, earned: before.earned + earned } : { venue, at, earned, fresh: visitNo === 1, lat, lng });
  }
  const all = [...stops.values()];
  return { day: wanted, stops: all, earned: all.reduce((sum, { earned }) => sum + earned, 0), fresh: all.filter(({ fresh }) => fresh).length };
}
