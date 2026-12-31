/** What the map knows: the pins, what is left of them after a filter, and how much of the city the guest has uncovered. */
import { useMemo } from 'react';
import { metresBetween, useQuery, useSession } from '../../api';
import type { LatLng, VenueKind, VenuePin, VenueTrait } from '../../api/contract';
import { CITY, fogCell } from '../../config/business';

export type Category = 'all' | 'food' | 'coffee' | 'night' | 'events' | 'other';
export const CATEGORIES: readonly Category[] = ['all', 'food', 'coffee', 'night', 'events', 'other'];
export const KINDS: Record<Exclude<Category, 'all' | 'events'>, readonly VenueKind[]> = {
  food: ['restaurant'],
  coffee: ['cafe', 'sweets'],
  night: ['bar', 'club'],
  other: ['culture', 'shop', 'beauty', 'stay', 'other'],
};
/** Whose colour the dot on the chip has. */
export const CATEGORY_KIND: Record<Exclude<Category, 'all'>, VenueKind> = { food: 'restaurant', coffee: 'cafe', night: 'bar', events: 'culture', other: 'shop' };

const [SOUTH, WEST, NORTH, EAST] = CITY.bounds;
export const inCity = ({ lat, lng }: LatLng): boolean => Number.isFinite(lat) && Number.isFinite(lng) && lat >= SOUTH && lat <= NORTH && lng >= WEST && lng <= EAST;

export interface Filter {
  category: Category;
  /** One kind, asked for in the search. */
  kind: VenueKind | null;
  district: string | null;
  traits: readonly VenueTrait[];
  open: boolean;
  offer: boolean;
  kept: boolean;
}
export const NO_FILTER: Filter = { category: 'all', kind: null, district: null, traits: [], open: false, offer: false, kept: false };
/** Everything besides the category: the number on the filter button. */
export const extrasOf = (filter: Filter): number => Number(filter.open) + Number(filter.offer) + Number(filter.kept) + filter.traits.length + Number(filter.kind !== null) + Number(filter.district !== null);
export const isPlain = (filter: Filter): boolean => filter.category === 'all' && !extrasOf(filter);

export const passes = (pin: VenuePin, { category, kind, district, traits, open, offer, kept }: Filter): boolean =>
  (category === 'all' || category === 'events' || KINDS[category].includes(pin.kind)) &&
  (!kind || pin.kind === kind) && (!district || pin.district === district) &&
  (!open || pin.open) && (!offer || pin.offer) && (!kept || Boolean(pin.saved || pin.followed)) &&
  traits.every((trait) => pin.traits?.includes(trait));

export const closestFirst = <T extends LatLng>(all: readonly T[], from: LatLng): T[] =>
  all.map((one) => ({ one, far: metresBetween(from, one) })).sort((a, b) => a.far - b.far).map(({ one }) => one);

export function usePlaces() {
  const query = useQuery('venues.pins');
  const pins = useMemo(() => (query.data ?? []).filter(inCity), [query.data]);
  return { query, pins };
}

export interface Discovery {
  quarters: { seen: number; all: number };
  places: { seen: number; all: number };
  /** 0–1: quarters, the thing the fog is made of. */
  share: number;
}
export function useDiscovery(pins: readonly VenuePin[]): Discovery {
  const signedIn = Boolean(useSession()?.me);
  const { data: fog, status } = useQuery('tap.fog', {}, { enabled: signedIn });
  // The number is known even when the picture of the fog has not come.
  const counted = useQuery('map.stats', {}, { enabled: signedIn && status === 'error' }).data?.my?.quarters;
  return useMemo(() => {
    const all = fog?.total ?? counted?.all ?? new Set(pins.map((pin) => fogCell(pin.lat, pin.lng))).size;
    const seen = Math.min(fog?.cells.length ?? counted?.seen ?? 0, all);
    return { quarters: { seen, all }, places: { seen: pins.filter((pin) => pin.visited).length, all: pins.length }, share: all ? seen / all : 0 };
  }, [fog, counted, pins]);
}

/** "5,0": always with one digit, so that the pins, the list and the card say the same. */
export const stars = (value: number, locale: string): string => value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The middle of most of them: one far away does not move it. */
export function heartOf(points: readonly LatLng[]): LatLng {
  const middle = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
  return { lat: middle(points.map((at) => at.lat)), lng: middle(points.map((at) => at.lng)) };
}
