/** What was being looked for. It waits while the person is in a venue, and the sheet comes back with it. */
import { useSyncExternalStore } from 'react';
import type { LatLng, VenueKind } from '../../api/contract';
import { storage } from '../../feel/bridge';
import { router, sheets } from '../../shell/app';

export type Sort = 'smart' | 'near' | 'rating' | 'new';
export interface Filters {
  kinds: readonly VenueKind[];
  district: string | null;
  sort: Sort;
  /** At most this many dots. */
  price: 1 | 2 | null;
  open: boolean;
  booking: boolean;
  offer: boolean;
}
export interface Wanted extends Filters {
  /** Only the search has words; the city uses the filters alone. */
  q: string;
}
export const NO_FILTERS: Filters = { kinds: [], district: null, sort: 'smart', price: null, open: false, booking: false, offer: false };
export const NOTHING: Wanted = { ...NO_FILTERS, q: '' };

/** The number on the filter button. */
export const howMany = (w: Filters): number =>
  (w.kinds.length ? 1 : 0) + [w.district, w.sort !== 'smart', w.price, w.open, w.booking, w.offer].filter(Boolean).length;

/** What the server is asked. It looks for every word separately, so a district is one more word. */
export const argsOf = (w: Wanted, near?: LatLng) => {
  const q = [w.q, w.district].filter(Boolean).join(' ');
  return {
    ...(q && { q }),
    ...(near && { near }),
    ...(w.kinds.length > 0 && { kinds: [...w.kinds] }),
    ...(w.open && { openNow: true }),
    ...(w.offer && { hasOffer: true }),
    ...(w.booking && { takesBookings: true }),
    ...(w.price && { maxPriceLevel: w.price }),
    ...(w.sort !== 'smart' && (w.sort !== 'near' || near) && { sort: w.sort }),
  };
};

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
