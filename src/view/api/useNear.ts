/**
 * „Powiadom, gdy będę blisko”, connected to the phone. It works while the app is open and nowhere else: the screen has to say so.
 * In the background a phone only watches places for a built app (docs/KONTRAKT.md, „Blisko”).
 */
import { useCallback, useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { NEARBY } from '../config/business';
import { location, on, storage } from '../feel/bridge';
import type { Id, VenuePin } from './contract';
import { data, useQuery, useSession } from './hooks';
import { NearAlerts } from './nearby';
import { NOTE } from './storage';

let made: NearAlerts | null = null;
/** Made at first use, when the engine is chosen: a look at the demo must not wipe the real list. */
const alerts = (): NearAlerts => (made ??= new NearAlerts({ get: storage.get, set: storage.set }, data.engine.mode === 'demo' ? `${NOTE.near}.demo` : NOTE.near));
/** Known only after the session was read; until then nobody's list is shown and nothing is added. */
let whose: Id | null | undefined;

const useAlerts = () => {
  const session = useSession();
  const person = session === undefined ? undefined : (session.me?.id ?? null);
  useEffect(() => {
    if (person === undefined || person === whose) return;
    whose = person;
    alerts().open(person);
  }, [person]);
  return useSyncExternalStore(alerts().subscribe, alerts().list);
};

export type NearSwitch =
  | 'on'
  | 'off'
  /** `NEARBY.max` venues already. */
  | 'full'
  /** No permission for the location: say where to change it. */
  | 'denied'
  /** Location is switched off for the whole phone. */
  | 'disabled'
  /** The phone did not say where it is: try again. */
  | 'failed';

/** The switch of one venue. Switching on asks the phone for its location at once: a promise that cannot be kept is not made. */
export function useNearAlert(venueId: Id): { on: boolean; set: (next: boolean) => Promise<NearSwitch> } {
  const list = useAlerts();
  const set = useCallback(async (next: boolean): Promise<NearSwitch> => {
    if (!next) {
      alerts().set(venueId, false);
      return 'off';
    }
    const found = await location.get({ maxAgeMs: 60_000, timeoutMs: 10_000 }).catch(() => ({ status: 'timeout' }) as const);
    if (found.status === 'denied') return 'denied';
    if (found.status === 'off') return 'disabled';
    if (found.status !== 'ok' || whose === undefined) return 'failed';
    return alerts().set(venueId, true) ? 'on' : 'full';
  }, [venueId]);
  return { on: venueId in list, set };
}

/**
 * Mounted once, above the screens of the guest. Asks the phone where it is every few minutes and when the app comes back, only
 * when there is something to wait for and the location is allowed already: it never opens the question of the system.
 */
export function useNearWatch(onNear: (venues: VenuePin[]) => void): void {
  const waiting = Object.keys(useAlerts()).length > 0;
  const { data: pins } = useQuery('venues.pins', {}, { enabled: waiting, pollMs: 10 * 60_000 });
  const look = useEffectEvent(async () => {
    if (!pins || (await location.permission().catch(() => null)) !== 'granted') return;
    const found = await location.get({ maxAgeMs: 30_000, timeoutMs: 10_000 }).catch(() => null);
    if (found?.status !== 'ok') return;
    const hits = alerts().take(found, pins, Date.now());
    if (hits.length) onNear(hits);
  });
  const ready = waiting && pins !== undefined;
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => void look(), NEARBY.everyMin * 60_000);
      void look();
    };
    start();
    const stop = on('active', ({ active }) => (active ? start() : clearInterval(timer)));
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [ready]);
}
