/** „Idę do…”: where the guest has said they are going. One at a time, forgotten when the app closes. */
import { useSyncExternalStore } from 'react';
import type { Travel } from '../../../bridge/links';
import type { Id, LatLng } from '../../api/contract';
import { router } from '../../shell/app';
import type { PushOptions } from '../../shell/router';

export type Mode = Travel;
export interface Going extends LatLng {
  name: string;
  mode: Mode;
  venueId?: Id;
  /** To somebody who said „Jestem tu”. */
  person?: Id;
}

let now: Going | null = null;
const listeners = new Set<() => void>();
const show = (next: Going | null) => {
  now = next;
  listeners.forEach((tell) => tell());
};

/** From any screen: the streets open and lead there. Only on foot and by bike, the rest belongs to the maps of the phone. */
export function startGoing(to: Going, press?: PushOptions): void {
  show(to);
  router.push('guest.guide', { ...to }, press);
}
/** The same way, by other means; nothing opens. */
export const setGoing = (to: Going): void => show(to);
export const endGoing = (): void => show(null);
export const useGoing = (): Going | null => useSyncExternalStore((tell) => (listeners.add(tell), () => void listeners.delete(tell)), () => now);
