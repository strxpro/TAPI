/** „Idę do…”: where the guest has said they are going. One at a time, forgotten when the app closes. */
import { useSyncExternalStore } from 'react';
import type { LatLng } from '../../api/contract';
import { router } from '../../shell/app';

export type Mode = 'walk' | 'bike' | 'car' | 'tram';
export interface Going extends LatLng {
  name: string;
  mode: Mode;
}

let now: Going | null = null;
const listeners = new Set<() => void>();
const show = (next: Going | null) => {
  now = next;
  listeners.forEach((tell) => tell());
};

/** From any screen: the map opens and shows the way there. */
export function startGoing(to: Going): void {
  show(to);
  router.open({ name: 'guest.map', params: {} });
}
export const endGoing = (): void => show(null);
export const useGoing = (): Going | null => useSyncExternalStore((tell) => (listeners.add(tell), () => void listeners.delete(tell)), () => now);
