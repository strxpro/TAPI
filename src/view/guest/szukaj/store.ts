/** What was being looked for. It waits while the person is in a venue, and the sheet comes back with it. */
import { useSyncExternalStore } from 'react';
import type { VenueKind } from '../../api/contract';
import { router, sheets } from '../../shell/app';

export type Filter = 'open' | 'offer' | 'booking' | 'cheap' | 'middle';
export interface Wanted {
  q: string;
  kinds: readonly VenueKind[];
  filters: readonly Filter[];
}
export const NOTHING: Wanted = { q: '', kinds: [], filters: [] };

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
