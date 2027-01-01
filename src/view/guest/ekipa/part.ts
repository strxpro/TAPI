/** The two places of „Znajomi”. Which one is open is remembered as long as the app runs. */
import { useSyncExternalStore } from 'react';

export type Part = 'people' | 'talks';
/** The tab is one room in one light, whichever part is open. */
export const HUE = 293;
/** What a kind of thing is painted with, wherever it shows: an evening is blue, a capsule pink, the ranking and a crew gold. */
export const KIND = { evening: 232, capsule: 355, crew: 92, ranking: 92 } as const;

let part: Part = 'people';
const ears = new Set<() => void>();
export function choosePart(next: Part): void {
  part = next;
  for (const ear of ears) ear();
}
export const usePart = (): Part => useSyncExternalStore((ear) => { ears.add(ear); return () => void ears.delete(ear); }, () => part);
