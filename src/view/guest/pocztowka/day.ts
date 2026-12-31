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
 * The cards of `day`, one for each town, the last one first; without it of today, in the morning still of yesterday, and of nothing
 * older. `visits` as they come from `tap.history`, `places` from `tap.fog`: only what has a place on the map can stand on a card.
 */
export function dayCards(visits: readonly Visit[], places: Fog['places'], { now, day }: { now: number; day?: DateKey | undefined }): Day[] {
  const spots = new Map(places.map((place) => [place.venueId, place]));
  // A tap that earned nothing is somebody of the place trying out the stand: it was not a visit (`test` in the contract).
  const known = visits.filter(({ venue, earned }) => earned > 0 && spots.has(venue.id)).sort((a, b) => a.at.localeCompare(b.at));
  const last = known.at(-1);
  if (!last) return [];
  const wanted = day ?? dayOf(last.at);
  if (!day && wanted !== dayOf(now) && wanted !== dayOf(now - DAY_MS)) return [];
  const cards: Day[] = [];
  let left = known.filter(({ at }) => dayOf(at) === wanted);
  while (left.length) {
    const home = spots.get(left.at(-1)!.venue.id)!;
    const here = ({ venue }: Visit): boolean => distanceM(spots.get(venue.id)!, home) <= TOWN_M;
    const stops = new Map<string, Stop>();
    for (const { venue, at, earned, visitNo } of left.filter(here)) {
      const { lat, lng } = spots.get(venue.id)!;
      const before = stops.get(venue.id);
      stops.set(venue.id, before ? { ...before, earned: before.earned + earned } : { venue, at, earned, fresh: visitNo === 1, lat, lng });
    }
    const all = [...stops.values()];
    cards.push({ day: wanted, stops: all, earned: all.reduce((sum, { earned }) => sum + earned, 0), fresh: all.filter(({ fresh }) => fresh).length });
    left = left.filter((visit) => !here(visit));
  }
  return cards;
}
