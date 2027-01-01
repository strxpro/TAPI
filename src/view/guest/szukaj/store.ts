/** What was being looked for. It waits while the person is in a venue, and the sheet comes back with it. */
import { useEffect, useSyncExternalStore } from 'react';
import { data } from '../../api';
import type { Iso, LatLng, Mood, VenueKind, VenueTrait } from '../../api/contract';
import { storage } from '../../feel/bridge';
import { router, sheets } from '../../shell/app';
import type { Entry } from '../../shell/router';
import { metresOf } from '../mapa/minutes';

export type Sort = 'smart' | 'near' | 'rating' | 'new' | 'cheap' | 'popular';
export const SORTS = ['smart', 'near', 'rating', 'popular', 'cheap', 'new'] as const satisfies readonly Sort[];
/** Minutes on foot, as on the ring of the map. `CLOSE`: the tile „Blisko”. */
export const WALKS = [5, 10, 20, 30] as const;
export const CLOSE = 10;
export const RATINGS = [4, 4.5, 4.8] as const;

export interface Filters {
  kinds: readonly VenueKind[];
  district: string | null;
  sort: Sort;
  /** At most this many dots. */
  price: 1 | 2 | 3 | null;
  /** At least this average. Places without a review drop out. */
  rating: number | null;
  /** Any of them. */
  moods: readonly Mood[];
  traits: readonly VenueTrait[];
  open: boolean;
  booking: boolean;
  offer: boolean;
  /** Only those with something still to come. */
  event: boolean;
  /** Only those the person follows. Asks for an account before it is switched on. */
  followed: boolean;
  /** Minutes on foot. Counts only when we know where the person is. */
  within: number | null;
}
export interface Wanted extends Filters {
  /** Only the search has words; the city uses the filters alone. */
  q: string;
  /** Only what is open at this hour of today. The server knows only „now”, so the view picks them out (`openAt`). */
  at: Iso | null;
}
export const NO_FILTERS: Filters = {
  kinds: [], district: null, sort: 'smart', price: null, rating: null, moods: [], traits: [], open: false, booking: false, offer: false, event: false, followed: false, within: null,
};
export const NOTHING: Wanted = { ...NO_FILTERS, q: '', at: null };

/** The number on the filter button. The hour is not in it: the list of places keeps its own. */
export const howMany = (w: Filters): number =>
  [w.kinds.length, w.district, w.sort !== 'smart', w.price, w.rating, w.moods.length, w.traits.length, w.open, w.booking, w.offer, w.event, w.followed, w.within].filter(Boolean).length;

export const argsOf = (w: Wanted, near?: LatLng) => ({
  ...(w.q && { q: w.q }),
  ...(near && { near }),
  ...(near && w.within !== null && { withinM: Math.round(metresOf(w.within)) }),
  ...(w.district && { district: w.district }),
  ...(w.kinds.length > 0 && { kinds: [...w.kinds] }),
  ...(w.moods.length > 0 && { moods: [...w.moods] }),
  ...(w.traits.length > 0 && { traits: [...w.traits] }),
  ...(w.open && { openNow: true }),
  ...(w.offer && { hasOffer: true }),
  ...(w.booking && { takesBookings: true }),
  ...(w.event && { hasEvent: true }),
  // Signed out in the meantime: the rest of the filters still answers.
  ...(w.followed && data.session()?.me && { followed: true }),
  ...(w.price && { maxPriceLevel: w.price }),
  ...(w.rating && { minRating: w.rating }),
  ...(w.sort !== 'smart' && (w.sort !== 'near' || near) && { sort: w.sort }),
});

let wanted: Wanted = NOTHING;
const listeners = new Set<() => void>();
export function want(change: Partial<Wanted>): void {
  wanted = { ...wanted, ...change };
  listeners.forEach((listener) => listener());
}
export const wantedNow = (): Wanted => wanted;
export const useWanted = (): Wanted =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => wanted);

/** The list of places, when it is what lies under the sheet. It keeps the hour in its address. */
export const listUnder = (): Entry | null => (router.screen.name === 'guest.places' ? router.screen : null);
const hourOf = (list: Entry): Iso | null => ('at' in list.params && typeof list.params.at === 'string' ? list.params.at : null);
/** Takes the hour over from the list. */
export function useHourOf(list: Entry | null): void {
  useEffect(() => {
    if (list) want({ at: hourOf(list) });
  }, [list]);
}

let waiting: (() => void) | null = null;
/** Call just before a result opens: one step back leads to the results again, not to the screen under them. */
export function comeBack(): void {
  waiting?.();
  const home = router.screen.key;
  const tab = router.tab;
  let left = false;
  const stop = router.subscribe(() => {
    if (router.tab !== tab) return waiting?.();
    if (router.screen.key !== home) left = true;
    else if (left && !router.snapshot().transition) {
      waiting?.();
      if (!router.nav.sheets.length) queueMicrotask(() => sheets.open('search', {}));
    }
  });
  waiting = () => {
    stop();
    waiting = null;
  };
}

/* ── what was looked for lately, on this phone only ── */
const KEY = 'city.recent';
const MOST = 5;
const read = (): readonly string[] => {
  try {
    const kept: unknown = JSON.parse(storage.get(KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string').slice(0, MOST) : [];
  } catch {
    return [];
  }
};
let recent: readonly string[] | null = null;
const put = (next: readonly string[]): void => {
  recent = next;
  listeners.forEach((listener) => listener());
  void storage.set(KEY, JSON.stringify(next)).catch(() => {});
};
const recentNow = (): readonly string[] => (recent ??= read());
export function rememberSearch(q: string): void {
  const word = q.trim();
  if (word.length > 1) put([word, ...recentNow().filter((one) => one.toLowerCase() !== word.toLowerCase())].slice(0, MOST));
}
export const forgetSearches = (): void => put([]);
export const useRecent = (): readonly string[] =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, recentNow);
