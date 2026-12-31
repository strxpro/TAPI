/** What the map knows: the pins, what is left of them after a filter, and how much of the city the guest has uncovered. */
import { useMemo } from 'react';
import { metresBetween, useQuery, useSession, useTown } from '../../api';
import type { LatLng, VenueKind, VenuePin, VenueTrait } from '../../api/contract';
import { fogCell } from '../../config/business';
import { cityOf, type TownAt } from '../../map';
import { GROUPS, type Group } from '../miasto/groups';

/** The groups of „Na co masz ochotę?”, everything at once, or what happens instead of where. */
export type Category = 'all' | 'events' | Group['id'];
export const kindsOf = (category: Category): readonly VenueKind[] => GROUPS.find(({ id }) => id === category)?.kinds ?? [];

/** Within reach of the town: a pin with a broken place must not make the map show half of Europe. */
export function inTown({ lat, lng }: LatLng, town: TownAt): boolean {
  const { south, north, west, east } = cityOf(town).bounds;
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= south && lat <= north && lng >= west && lng <= east;
}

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
  (category === 'all' || category === 'events' || kindsOf(category).includes(pin.kind)) &&
  (!kind || pin.kind === kind) && (!district || pin.district === district) &&
  (!open || pin.open) && (!offer || pin.offer) && (!kept || Boolean(pin.saved || pin.followed)) &&
  traits.every((trait) => pin.traits?.includes(trait));

/** Shut for sure. A place that has not told its hours, or whose door nobody can vouch for today, is not pale on the map. */
export const isShut = ({ open, why }: Pick<VenuePin, 'open' | 'why'>): boolean => !open && why !== 'no_hours' && why !== 'holiday';

export const closestFirst = <T extends LatLng>(all: readonly T[], from: LatLng): T[] =>
  all.map((one) => ({ one, far: metresBetween(from, one) })).sort((a, b) => a.far - b.far).map(({ one }) => one);

export function usePlaces() {
  const { town } = useTown();
  const query = useQuery('venues.pins', { town: town.id });
  const pins = useMemo(() => (query.data ?? []).filter((pin) => inTown(pin, town)), [query.data, town]);
  return { query, pins, town };
}

export interface Discovery {
  quarters: { seen: number; all: number };
  places: { seen: number; all: number };
  /** 0–1: quarters, the thing the fog is made of. */
  share: number;
}
export function useDiscovery(pins: readonly VenuePin[]): Discovery {
  const signedIn = Boolean(useSession()?.me);
  const town = useTown().town.id;
  const { data: fog, status } = useQuery('tap.fog', { town }, { enabled: signedIn });
  // The number is known even when the picture of the fog has not come.
  const counted = useQuery('map.stats', { town }, { enabled: signedIn && status === 'error' }).data?.my?.quarters;
  return useMemo(() => {
    const all = fog?.total ?? counted?.all ?? new Set(pins.map((pin) => fogCell(pin.lat, pin.lng))).size;
    const seen = Math.min(fog?.cells.length ?? counted?.seen ?? 0, all);
    // Only a sign can be touched, and a place from our list has none yet.
    const ours = pins.filter((pin) => !pin.listed);
    return { quarters: { seen, all }, places: { seen: ours.filter((pin) => pin.visited).length, all: ours.length }, share: all ? seen / all : 0 };
  }, [fog, counted, pins]);
}

/** "5,0": always with one digit, so that the pins, the list and the card say the same. */
export const stars = (value: number, locale: string): string => value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The middle of most of them: one far away does not move it. */
export function heartOf(points: readonly LatLng[]): LatLng {
  const middle = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
  return { lat: middle(points.map((at) => at.lat)), lng: middle(points.map((at) => at.lng)) };
}
