/**
 * The first evening with the app: the greeting, the steps to play with, the account for whoever wants it. All of it is a pack of its own
 * (guest/wejscie/start); here is only when it stands over the city. Once per phone, never when a link brought the person to a place,
 * and again when somebody asks for it in the settings (`showWelcome`).
 */
import { lazy, Suspense, useCallback } from 'react';
import type { Session } from '../api/contract';
import { boot, storage } from '../feel/bridge';
import { barwa } from '../theme';
import './welcome.css';

/** A new name for a new welcome: phones that have seen the old one see this one too. */
const KEY = 'shell.siemka';
const load = () => import('../guest/wejscie/start/Start');
/** Asked once, before the first picture. The welcome plays three seconds: enough for the pack to come. */
export function welcomeWaits(firstStart: boolean): boolean {
  const waits = firstStart && !boot.opened && storage.get(KEY) === null;
  if (waits) void load().catch(() => {});
  return waits;
}
const Start = lazy(load);
/** The paper of the greeting, so nothing changes its colour when it comes. */
const FIRST = 37;

let ask: (() => void) | null = null;
/** „Pokaż powitanie jeszcze raz”. The frame puts it over whatever is on the screen. */
export const showWelcome = (): void => ask?.();
export const onWelcomeAsked = (open: () => void): (() => void) => {
  ask = open;
  return () => { if (ask === open) ask = null; };
};

export function Welcome({ session, onEnd }: { session: Session | undefined; onEnd: () => void }) {
  const end = useCallback(() => {
    void storage.set(KEY, '1').catch(() => {});
    onEnd();
  }, [onEnd]);
  return <Suspense fallback={<div className="hello-ground" {...barwa(FIRST)} />}><Start session={session} onEnd={end} /></Suspense>;
}
