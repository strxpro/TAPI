/** The day of the person who looks, put together from what the app knows anyway. */
import { useMemo } from 'react';
import { data, useQuery, useSession, type ApiError } from '../../api';
import type { DateKey, TownRef } from '../../api/contract';
import type { TownAt } from '../../map/cities';
import type { Trail } from '../../map/trail';
import { dayTrail } from '../../map/useTrail';
import { dayCard, type Day } from './day';

export interface CardOfDay {
  day: Day;
  town: TownRef;
  at: TownAt;
  trail: Trail;
}
export interface FoundCard {
  card: CardOfDay | null;
  status: 'loading' | 'error' | 'ready';
  error: ApiError | null;
  again(): void;
}

export function useCard(wanted?: DateKey): FoundCard {
  const me = useSession()?.me?.id;
  const on = me !== undefined;
  const history = useQuery('tap.history', { limit: 50 }, { enabled: on });
  const fog = useQuery('tap.fog', {}, { enabled: on });
  const day = useMemo(() => (history.data && fog.data ? dayCard(history.data.items, fog.data.places, { now: data.serverNow(), day: wanted }) : null), [history.data, fog.data, wanted]);
  const last = day?.stops.at(-1);
  const venue = useQuery('venues.get', { venueId: last?.venue.id ?? '' }, { enabled: last !== undefined });
  const town = venue.data?.town ?? null;
  const card = useMemo(() => {
    if (!me || !day || !last || !town) return null;
    return { day, town, at: { id: town.id, lat: last.lat, lng: last.lng }, trail: dayTrail(me, day.day) };
  }, [me, day, last, town]);
  const failed = history.error ?? fog.error ?? (day ? venue.error : null);
  return {
    card, error: failed,
    // Without a town there is nothing to write on the card, and it is not made up.
    status: failed ? 'error' : !on ? 'ready' : !history.data || !fog.data || (day && !venue.data) ? 'loading' : 'ready',
    again: () => { void history.refetch(); void fog.refetch(); void venue.refetch(); },
  };
}
