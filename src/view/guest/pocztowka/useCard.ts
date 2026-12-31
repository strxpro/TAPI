/** The day of the person who looks, put together from what the app knows anyway. */
import { useMemo } from 'react';
import { data, useQuery, useSession, type ApiError } from '../../api';
import type { DateKey, Id, TownRef } from '../../api/contract';
import type { TownAt } from '../../map/cities';
import type { Trail } from '../../map/trail';
import { dayTrail } from '../../map/useTrail';
import { dayCards, type Day } from './day';

export interface CardOfDay {
  /** Whose day it is. */
  me: Id;
  day: Day;
  town: TownRef;
  at: TownAt;
  trail: Trail;
}
export interface FoundCard {
  card: CardOfDay | null;
  /** One for each town of the day, the last one first. */
  days: readonly Day[];
  status: 'loading' | 'error' | 'ready';
  error: ApiError | null;
  again(): void;
}

const NONE: readonly Day[] = [];
/** `which` of the towns of that day. */
export function useCard(wanted?: DateKey, which = 0): FoundCard {
  const me = useSession()?.me?.id;
  const on = me !== undefined;
  const history = useQuery('tap.history', { limit: 50 }, { enabled: on });
  const fog = useQuery('tap.fog', {}, { enabled: on });
  const days = useMemo(() => (history.data && fog.data ? dayCards(history.data.items, fog.data.places, { now: data.serverNow(), day: wanted }) : NONE), [history.data, fog.data, wanted]);
  const day = days[which] ?? days[0];
  const last = day?.stops.at(-1);
  const venue = useQuery('venues.get', { venueId: last?.venue.id ?? '' }, { enabled: last !== undefined });
  const town = venue.data?.town ?? null;
  const card = useMemo(() => {
    if (!me || !day || !last || !town) return null;
    return { me, day, town, at: { id: town.id, lat: last.lat, lng: last.lng }, trail: dayTrail(me, day.day) };
  }, [me, day, last, town]);
  const failed = history.error ?? fog.error ?? (day ? venue.error : null);
  return {
    card, days, error: failed,
    // Without a town there is nothing to write on the card, and it is not made up.
    status: failed ? 'error' : !on ? 'ready' : !history.data || !fog.data || (day && !venue.data) ? 'loading' : 'ready',
    again: () => { void history.refetch(); void fog.refetch(); void venue.refetch(); },
  };
}
