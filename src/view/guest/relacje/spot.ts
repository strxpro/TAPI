/** Where a place stands, for whoever knows only its name: from the pins of the town, which the map asks for anyway. */
import { useQuery, useTown } from '../../api';
import type { VenueRef } from '../../api/contract';
import { sheets } from '../../shell/app';
import type { Spot } from './Show';

export function useSpot(venue: Pick<VenueRef, 'id' | 'name'> | null | undefined): Spot | null {
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }, { pollMs: false });
  const near = venue && pins.data?.find(({ id }) => id === venue.id);
  // A story of a friend may come from another town.
  const card = useQuery('venues.get', { venueId: venue?.id ?? '' }, { pollMs: false, enabled: Boolean(venue) && pins.status !== 'loading' && !near }).data;
  const at = near ?? card;
  return venue && at ? { lat: at.lat, lng: at.lng, name: venue.name } : null;
}
/** „Jak tam dotrzesz?” over the map with the fallen pin. Resolves when it is shut. */
export const askWay = (spot: Spot): Promise<unknown> => sheets.ask('way', { ...spot, distanceM: null });
