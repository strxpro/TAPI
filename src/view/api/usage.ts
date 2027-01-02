/**
 * The counters of use connected to this phone (`usageCounter.ts` says what they never know).
 *
 *   usedStep('guide1')          a step of the greeting, the guide or the account
 *   startUsage()                once, when the app is calm: from then on screens and the main things done on them
 *   useUsage()                  [on, turn] for „Pomagaj ulepszać TAPI”
 *
 * A parcel leaves when the app goes to the background, and at most once in `EVERY_MS` while nothing moves.
 */
import { useState } from 'react';
import { on, storage } from '../feel/bridge';
import { isMoving } from '../motion';
import { router } from '../shell/app';
import { screenOn, topOf, isSheet, type Nav } from '../shell/router';
import type { RouteName } from '../shell/routes';
import type { MethodName, UsageScreen, UsageStep } from './contract';
import { data } from './hooks';
import { UsageCounter } from './usageCounter';
import { chosenTown } from './towns/useTown';

const EVERY_MS = 5 * 60_000;
/** Before this a screen was only passed by, ms. */
const LOOKED_MS = 1200;

const SCREENS: Partial<Record<RouteName, UsageScreen>> = {
  'guest.city': 'city', 'guest.today': 'plan', 'guest.hours': 'city', 'guest.cards': 'city', 'guest.events': 'city', 'guest.places': 'city', 'guest.map': 'map', 'guest.venue': 'venue', 'guest.menu': 'venue', 'guest.photos': 'venue', 'guest.reviews': 'venue',
  'guest.event': 'event', 'guest.tap': 'tap', 'guest.friend': 'friends', 'guest.groups': 'friends', 'guest.ranking': 'friends', 'guest.capsules': 'friends', 'guest.capsule': 'friends',
  'guest.talk': 'talk', 'guest.room': 'talk', 'guest.crew': 'friends', 'guest.planner': 'plan', 'guest.draft': 'plan', 'guest.plan': 'plan', 'guest.plans': 'plan',
  'guest.surprise': 'surprise', 'guest.shop': 'rewards', 'guest.reward': 'rewards', 'guest.claim': 'rewards', 'guest.coupons': 'rewards', 'guest.points': 'rewards', 'guest.stories': 'stories', 'guest.bookings': 'bookings', 'guest.booking': 'bookings',
  'guest.me': 'me', 'guest.profile': 'me', 'guest.avatar': 'me', 'guest.interests': 'me', 'guest.inbox': 'me', 'guest.saved': 'me', 'guest.visits': 'me', 'guest.settings': 'settings', 'guest.account': 'settings', 'guest.notifications': 'settings', 'guest.privacy': 'settings', 'guest.feel': 'settings',
};
/** Sheets that are a place of their own. Any other one belongs to the screen under it. */
const SHEETS: Record<string, UsageScreen> = { me: 'me', search: 'search', book: 'bookings', offer: 'rewards', worlds: 'settings' };

/** The main thing one does on a screen. */
const DONE: Record<string, UsageScreen> = {
  'tap.checkIn': 'tap', 'coupons.claim': 'rewards', 'daily.open': 'surprise', 'bookings.create': 'bookings', 'saves.set': 'venue', 'follows.set': 'venue', 'reviews.save': 'venue', 'letters.send': 'venue',
  'plans.save': 'plan', 'friends.ask': 'friends', 'friends.accept': 'friends', 'friends.answer': 'friends', 'moments.add': 'friends', 'capsules.create': 'friends', 'talks.send': 'talk', 'rooms.send': 'talk',
} satisfies Partial<Record<MethodName, UsageScreen>>;

const counter = new UsageCounter({ get: storage.get, set: storage.set }, (lines) => data.engine.call('usage.add', { town: chosenTown(), lines }));
/** The team of TAPI looks at its own app all day. */
const ours = (): boolean => data.session()?.me?.isAdmin === true || router.world === 'admin';

const partOf = (nav: Nav): UsageScreen | null => {
  if (nav.world === 'admin') return null;
  const top = topOf(nav);
  const sheet = isSheet(top) ? SHEETS[top.sheet] : undefined;
  const { name } = screenOn(nav);
  return sheet ?? (nav.world === 'biz' ? 'business' : SCREENS[name] ?? 'other');
};

export const usedStep = (step: UsageStep): void => { if (!ours()) counter.add(step, 'open'); };

let started = false;
export function startUsage(): void {
  if (started) return;
  started = true;
  let here: UsageScreen | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sent = Date.now();
  const look = () => {
    const now = partOf(router.nav);
    if (now === here) return;
    here = now;
    clearTimeout(timer);
    if (!now) return;
    timer = setTimeout(() => {
      if (ours()) return;
      counter.add(now, 'open');
      if (Date.now() - sent > EVERY_MS && !isMoving() && !router.snapshot().transition) go();
    }, LOOKED_MS);
  };
  const go = () => { sent = Date.now(); void counter.send(); };
  data.onWritten = (method) => { const part = DONE[method]; if (part && !ours()) counter.add(part, 'done'); };
  router.subscribe(look);
  look();
  on('active', ({ active }) => {
    if (active) return;
    if (here && !ours()) counter.add(here, 'left');
    go();
  });
}

/** The switch in „Ustawienia”. */
export function useUsage(): [on: boolean, turn: (on: boolean) => void] {
  const [value, setValue] = useState(counter.on);
  return [value, (next) => { counter.turn(next); setValue(next); }];
}
