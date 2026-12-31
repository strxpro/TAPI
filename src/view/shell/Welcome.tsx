/**
 * The first evening with the app: four scenes to play with, the four doors, the account. All of it is a pack of its own
 * (guest/wejscie/start); here is only when it stands over the city. Once per phone, never when a link brought the person to a place.
 */
import { lazy, Suspense, useCallback } from 'react';
import type { Session } from '../api/contract';
import { boot, storage } from '../feel/bridge';
import { barwa } from '../theme';
import './welcome.css';

const KEY = 'shell.welcome';
const load = () => import('../guest/wejscie/start/Start');
/** Asked once, before the first picture. The welcome plays three seconds: enough for the pack to come. */
export function welcomeWaits(firstStart: boolean): boolean {
  const waits = firstStart && !boot.opened && storage.get(KEY) === null;
  if (waits) void load().catch(() => {});
  return waits;
}
const Start = lazy(load);
/** The paper of the first scene, so nothing changes its colour when the scene comes. */
const FIRST = 37;

export function Welcome({ session, onEnd }: { session: Session | undefined; onEnd: () => void }) {
  const end = useCallback((how: 'tour' | 'plain') => {
    void storage.set(KEY, '1').catch(() => {});
    onEnd();
    if (how === 'tour') void import('../guest/wejscie/kroki/open').then(({ openSteps }) => openSteps(), () => {});
  }, [onEnd]);
  return <Suspense fallback={<div className="hello-ground" {...barwa(FIRST)} />}><Start session={session} onEnd={end} /></Suspense>;
}
