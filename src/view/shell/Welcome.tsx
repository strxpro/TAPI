/**
 * The first evening with the app: the greeting, the steps to play with, the account for whoever wants it. All of it is a pack of its own
 * (guest/wejscie/start); here is only when it stands over the city. Once per phone, never when a link brought the person to a place,
 * and again when somebody asks for it in the settings (`showWelcome`).
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { Session } from '../api/contract';
import { boot, storage } from '../feel/bridge';
import type { Box } from '../kit';
import { deafFor } from '../kit/swallow';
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

/** What comes right after a new account that was made elsewhere: it opens out of `from`, and `onCovered` says that nothing behind it can be seen. */
export interface After { from: Box | null; onCovered(): void }
let ask: ((after?: After) => void) | null = null;
/** „Pokaż powitanie jeszcze raz”. The frame puts it over whatever is on the screen. */
export const showWelcome = (): void => ask?.();
export const showAfter = (after: After): void => ask?.(after);
export const onWelcomeAsked = (open: (after?: After) => void): (() => void) => {
  ask = open;
  return () => { if (ask === open) ask = null; };
};

/** The greeting is behind. */
export const greeted = (): boolean => before || storage.get(KEY) !== null;

export function Welcome({ session, after, onEnd }: { session: Session | undefined; after: After | undefined; onEnd: () => void }) {
  const end = useCallback(() => {
    void storage.set(KEY, '1').catch(() => {});
    // „Dalej” stood where the menu stands now.
    deafFor(500, '.nav');
    onEnd();
  }, [onEnd]);
  return <Suspense fallback={after ? null : <div className="hello-ground" {...barwa(FIRST)} />}><Start session={session} after={after} onEnd={end} /></Suspense>;
}
