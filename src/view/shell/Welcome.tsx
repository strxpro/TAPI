/**
 * The first evening with the app: the greeting, the steps to play with, the account for whoever wants it. All of it is a pack of its own
 * (guest/wejscie/start); here is only when it stands over the city. Once per phone, never when a link brought the person to a place,
 * and again when somebody asks for it in the settings (`showWelcome`).
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { Session } from '../api/contract';
import { boot, storage } from '../feel/bridge';
import { barwa } from '../theme';
import './welcome.css';

/** A new name for a new welcome: phones that have seen the old one see this one too. */
const KEY = 'shell.siemka';
const load = () => import('../guest/wejscie/start/Start');
/** The greeting was behind already when the app was opened. */
let before = false;
/** Asked once, before the first picture. The welcome plays three seconds: enough for the pack to come. */
export function welcomeWaits(firstStart: boolean): boolean {
  before = storage.get(KEY) !== null;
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

/** The first steps on the real screens: which are behind, `over` when they were walked or skipped, nothing before the first welcome. */
const STEPS = 'shell.kroki';
const OVER = 'over';
/** The greeting is behind, and so is the first walk: finished, or left for another day. */
export const greeted = (): boolean => before || (storage.get(KEY) !== null && (storage.get(STEPS) ?? OVER) === OVER);
const Kroki = lazy(() => import('../guest/wejscie/kroki/Kroki'));
let begin: (() => void) | null = null;
export function showSteps(): void {
  void storage.set(STEPS, '').catch(() => {});
  begin?.();
}
export function FirstSteps({ shown }: { shown: boolean }) {
  // The number of this walk; none when there is nothing to show.
  const [walk, setWalk] = useState(() => (storage.get(STEPS) ?? OVER) === OVER ? 0 : 1);
  useEffect(() => {
    begin = () => setWalk((n) => n + 1);
    return () => { begin = null; };
  }, []);
  const save = useCallback((done: string) => void storage.set(STEPS, done).catch(() => {}), []);
  const end = useCallback(() => {
    save(OVER);
    setWalk(0);
  }, [save]);
  return walk ? <Suspense fallback={null}><Kroki key={walk} shown={shown} saved={storage.get(STEPS) ?? ''} onSave={save} onEnd={end} /></Suspense> : null;
}

export function Welcome({ session, onEnd }: { session: Session | undefined; onEnd: () => void }) {
  const end = useCallback(() => {
    void storage.set(KEY, '1').catch(() => {});
    if (storage.get(STEPS) === null) showSteps();
    onEnd();
  }, [onEnd]);
  return <Suspense fallback={<div className="hello-ground" {...barwa(FIRST)} />}><Start session={session} onEnd={end} /></Suspense>;
}
