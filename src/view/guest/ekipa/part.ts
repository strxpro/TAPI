/** The four places of „Znajomi”. Which one is open is remembered, and other screens may choose it before they lead here. */
import { useSyncExternalStore } from 'react';
import { router } from '../../shell/app';

export type Part = 'people' | 'talks' | 'groups' | 'capsules';
/** Each place has its own light. */
export const PART_HUE: Record<Part, number> = { people: 293, talks: 232, groups: 92, capsules: 355 };

let part: Part = 'people';
const ears = new Set<() => void>();
export function choosePart(next: Part): void {
  part = next;
  for (const ear of ears) ear();
}
export const usePart = (): Part => useSyncExternalStore((ear) => { ears.add(ear); return () => void ears.delete(ear); }, () => part);
/** To one place of the tab from anywhere in the app. */
export function openPart(next: Part): void {
  choosePart(next);
  router.select('guest.crew');
}
