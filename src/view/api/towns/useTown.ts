/**
 * The chosen town in React.
 *
 *   const { town, set, find, source, recent } = useTown();
 *   const cards = useQuery('venues.cards', { town: town.id });
 *   const { towns } = useTownSearch(typed);          // rows while typing; set(row) picks one
 *   if ((await find()) === 'denied') …               // the button „Użyj mojej lokalizacji”
 *
 * Any number of screens may use it: there is one choice for the whole app.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { TOWN } from '../../config/business';
import { location, on, storage } from '../../feel/bridge';
import { localeForTown, setLocale, setTimeZone, useLocale } from '../../i18n/core';
import type { Locale, Town, TownId } from '../contract';
import { data, useSession } from '../hooks';
import { NOTE } from '../storage';
import type { Atlas } from './atlas';
import { TownChoice, type TownFound, type TownState } from './choice';

/** Where the list comes from. Has to stand beside the picker: „Miejscowości: GeoNames, CC BY 4.0”, with a link. */
export const TOWNS_CREDIT = { name: 'GeoNames', license: 'CC BY 4.0', url: 'https://www.geonames.org' } as const;

const atlas = (): Promise<Atlas> => import('./atlas').then(({ openAtlas }) => openAtlas());

let made: TownChoice | null = null;
/** Made at first use, when the engine is chosen: a walk to Bologna in the demo must not move the real app. */
function choice(): TownChoice {
  if (made) return made;
  const one = new TownChoice({ get: storage.get, set: storage.set }, data.engine.mode === 'demo' ? `${NOTE.town}.demo` : NOTE.town, atlas);
  const dress = ({ town }: TownState) => {
    setTimeZone(town.timezone);
    const other = localeForTown(town.country);
    if (other?.how === 'switch') setLocale(other.locale, 'guess');
  };
  dress(one.state());
  one.subscribe(dress);
  return (made = one);
}

/** For what is not a screen: the town somebody chose, `null` while it is only our guess. */
export function chosenTown(): TownId | null {
  const { town, source } = choice().state();
  return source === 'default' ? null : town.id;
}

/** The phone is asked only when it has already been allowed: this never opens the question of the system. */
async function followQuietly(): Promise<void> {
  if (choice().state().source === 'typed') return;
  if ((await location.permission().catch(() => null)) !== 'granted') return;
  // Typed in the meantime: the hand wins.
  if (choice().state().source !== 'typed') await choice().find(() => location.get({ maxAgeMs: 10 * 60_000, timeoutMs: 10_000 }));
}
let following = false;
function follow(): void {
  if (following) return;
  following = true;
  void followQuietly();
  on('active', ({ active }) => active && void followQuietly());
}

/** What the account was last told, so that ten screens with this hook tell it once. */
let told: string | null = null;
function meetAccount(person: string, theirs: Town | null | undefined): void {
  const { town, source } = choice().state();
  if (source === 'default') {
    if (theirs) choice().adopt(theirs);
    return;
  }
  const word = `${person} ${town.id}`;
  if (told === word) return;
  told = word;
  // A town is a convenience: when this fails, the next start says it again.
  if (theirs?.id !== town.id) void data.write('profile.update', { town: town.id });
}

export interface TownInUse extends TownState {
  /** A row of the search, one of `recent`, or an id. */
  set: (town: Town | TownId) => Promise<boolean>;
  /** From the location. Asks for permission when nobody has yet: call it from a button. */
  find: () => Promise<TownFound>;
}

export function useTown(): TownInUse {
  const state = useSyncExternalStore(choice().subscribe, choice().state);
  const me = useSession()?.me;
  // Before the terms are accepted the account takes nothing, and asking would open their sheet. The town waits in the phone.
  const person = me?.termsAccepted ? me.id : undefined;
  const theirs = me?.town;
  useEffect(follow, []);
  useEffect(() => {
    if (person) meetAccount(person, theirs);
    // The choice too: a new town goes to the account.
  }, [person, theirs, state]);
  const set = useCallback((town: Town | TownId) => choice().set(town), []);
  const find = useCallback(() => choice().find(() => location.get({ maxAgeMs: 60_000, timeoutMs: 10_000 })), []);
  return { ...state, set, find };
}

/** Rows for what is typed, the best first. `towns` is `null` until the list is on the phone (a moment, once). An empty field: no rows. */
/** `on`: false until somebody really types, where a town is only one of many answers: the list is a pack of its own. */
export function useTownSearch(typed: string, limit: number = TOWN.found, on = true): { towns: Town[] | null; /** Nothing is called that: these are our guesses. */ guessed: boolean; /** Before anything is typed: where our real places are. */ ours: Town[] | null; failed: boolean; retry: () => void } {
  const [list, setList] = useState<Atlas | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    atlas().then(setList, () => setFailed(true));
  }, []);
  useEffect(() => { if (on) load(); }, [load, on]);
  const found = useMemo(() => list && list.search(typed, limit), [list, typed, limit]);
  const guesses = useMemo(() => (list && !found?.length ? list.guess(typed) : []), [list, found, typed]);
  const ours = useMemo(() => list && list.withPlaces(), [list]);
  return { towns: guesses.length ? guesses : found, guessed: guesses.length > 0, ours, failed, retry: load };
}

/** The language to offer in this town, as one button: `setLocale(offered)`. `null` = the app speaks it already. */
export function useTownLocale(): Locale | null {
  const { town } = useTown();
  // Drawn again when the language changes, then the answer is another one.
  useLocale();
  return localeForTown(town.country)?.locale ?? null;
}
