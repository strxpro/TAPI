/** What the map knows about the places: the pins, and beside each the card with its rating and district. */
import { useEffect, useMemo } from 'react';
import { usePages, useQuery, useSession } from '../../api';
import type { LatLng, VenueCard, VenueKind, VenuePin } from '../../api/contract';
import { CITY, fogCell } from '../../config/business';
import { argsOf, NOTHING } from '../szukaj/store';

export type Category = 'all' | 'food' | 'coffee' | 'night' | 'events' | 'other';
export const KINDS: Record<Exclude<Category, 'all' | 'events'>, readonly VenueKind[]> = {
  food: ['restaurant'],
  coffee: ['cafe', 'sweets'],
  night: ['bar', 'club'],
  other: ['culture', 'shop', 'beauty', 'stay', 'other'],
};
const [SOUTH, WEST, NORTH, EAST] = CITY.bounds;
export const inCity = ({ lat, lng }: LatLng): boolean => Number.isFinite(lat) && Number.isFinite(lng) && lat >= SOUTH && lat <= NORTH && lng >= WEST && lng <= EAST;

export function usePlaces() {
  const query = useQuery('venues.pins');
  // The same page the city asks for, so it is usually here already.
  const list = usePages('venues.list', argsOf(NOTHING), { keepPrevious: true });
  const { hasMore, loadMore, refreshing } = list;
  useEffect(() => {
    if (hasMore && !refreshing && list.status === 'ready') void loadMore();
  }, [hasMore, refreshing, list.status, loadMore]);
  const pins = useMemo(() => (query.data ?? []).filter(inCity), [query.data]);
  const items = list.data?.items;
  const cards = useMemo(() => new Map<string, VenueCard>(items?.map((card) => [card.id, card])), [items]);
  return { query, pins, cards };
}

export interface Discovery {
  quarters: { seen: number; all: number };
  places: { seen: number; all: number };
  /** 0–1: quarters, the thing the fog is made of. */
  share: number;
}
export function useDiscovery(pins: readonly VenuePin[]): Discovery {
  const signedIn = Boolean(useSession()?.me);
  const fog = useQuery('tap.fog', {}, { enabled: signedIn }).data;
  return useMemo(() => {
    const all = fog?.total ?? new Set(pins.map((pin) => fogCell(pin.lat, pin.lng))).size;
    const seen = Math.min(fog?.cells.length ?? 0, all);
    return { quarters: { seen, all }, places: { seen: pins.filter((pin) => pin.visited).length, all: pins.length }, share: all ? seen / all : 0 };
  }, [fog, pins]);
}
