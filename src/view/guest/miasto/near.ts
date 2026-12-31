/**
 * „Blisko”: where the person is, only after they touched the word. The place is kept in memory, never written
 * down. Refused once, it comes back by itself when the permission is given in the settings of the phone.
 */
import { useSyncExternalStore } from 'react';
import type { LatLng } from '../../api/contract';
import { location, on } from '../../feel/bridge';

export type NearState =
  | { status: 'off' }
  | { status: 'asking' }
  | { status: 'on'; at: LatLng }
  | { status: 'denied' | 'disabled' | 'failed' };

let state: NearState = { status: 'off' };
const listeners = new Set<() => void>();
const set = (next: NearState): void => {
  state = next;
  listeners.forEach((listener) => listener());
};

/** Rounded to about ten metres, so that standing still does not ask the server again. */
const round = (value: number): number => Math.round(value * 1e4) / 1e4;

let asking: Promise<NearState> | null = null;
export function findMe(): Promise<NearState> {
  asking ??= (async () => {
    const before = state;
    if (before.status !== 'on') set({ status: 'asking' });
    try {
      const found = await location.get({ maxAgeMs: 60_000, timeoutMs: 10_000 });
      if (found.status === 'ok') set({ status: 'on', at: { lat: round(found.lat), lng: round(found.lng) } });
      else if (found.status === 'denied') set({ status: 'denied' });
      else if (found.status === 'off') set({ status: 'disabled' });
      else set(before.status === 'on' ? before : { status: 'failed' });
    } catch {
      set(before.status === 'on' ? before : { status: 'failed' });
    }
    return state;
  })().finally(() => {
    asking = null;
  });
  return asking;
}
export const forgetMe = (): void => {
  quiet = null;
  set({ status: 'off' });
};

/** For the map alone, when the phone has allowed it long ago: nothing on this screen changes by it. */
let quiet: LatLng | null = null;
export async function lookAround(): Promise<LatLng | null> {
  try {
    if ((await location.permission()) !== 'granted') return null;
    const found = await location.get({ maxAgeMs: 120_000, timeoutMs: 6_000 });
    if (found.status === 'ok') quiet = { lat: found.lat, lng: found.lng };
  } catch {
    // Then the map asks for itself.
  }
  return whereNow();
}
export const whereNow = (): LatLng | null => quiet ?? (state.status === 'on' ? state.at : null);

on('active', ({ active }) => {
  if (!active || (state.status !== 'denied' && state.status !== 'disabled')) return;
  // Only when it is allowed now: coming back must never open the question of the system.
  void location.permission().then((permission) => {
    if (permission === 'granted') void findMe();
  }, () => {});
});

export const useNear = (): NearState =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => state);
