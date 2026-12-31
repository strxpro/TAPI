/** Where a place stands, for whoever knows only its name, and where the window of a story goes back to. */
import { useQuery, useTown } from '../../api';
import type { VenueRef } from '../../api/contract';
import { router, sheets } from '../../shell/app';
import { stackOf } from '../../shell/router';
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

/**
 * Somebody has gone on to another place: the window closes into the pin of that one, never into a picture of somebody else. The row
 * under it rolls there first, out of sight.
 */
export function closesInto(entryKey: string, id: string): void {
  const stack = stackOf(router.nav);
  const at = stack.findIndex(({ key }) => key === entryKey);
  const [mine, below] = [stack[at], stack[at - 1]];
  const pin = below && document.querySelector<HTMLElement>(`.layer[data-key="${below.key}"] [data-morph="${CSS.escape(id)}"]`);
  if (mine?.motion.kind !== 'morph' || !pin) return;
  const row = pin.closest<HTMLElement>('ul');
  if (row && row.scrollWidth > row.clientWidth) row.scrollLeft += pin.getBoundingClientRect().left - row.getBoundingClientRect().left - row.clientWidth / 2 + pin.offsetWidth / 2;
  mine.motion = { ...mine.motion, id };
}
