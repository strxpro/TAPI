/**
 * Which town the app is in. Kept on the phone; the account only gets the name of the town, so another phone starts where this one
 * was. Where exactly the phone is goes into `Atlas.nearest` and nowhere else: it is not even written down here.
 */
import { TOWN } from '../../config/business';
import type { LatLng, Town, TownId } from '../contract';
import { readNote, type Notes } from '../storage';
import type { Atlas } from './atlas';
import { FIRST_TOWN } from './first';

/** `gps`: found from the location. `typed`: picked by hand, so nothing changes it alone. `default`: nobody has chosen yet. */
export type TownSource = 'gps' | 'typed' | 'default';
export interface TownState {
  town: Town;
  source: TownSource;
  /** The last ones, without this one, the newest first. */
  recent: Town[];
}
export type TownFound =
  | 'ok'
  /** No permission for the location: say where to change it, and leave the name to type. */
  | 'denied'
  /** Location is switched off for the whole phone. */
  | 'disabled'
  /** The phone did not say where it is, or the list did not load: try again. */
  | 'failed'
  /** Farther than `TOWN.reachKm` from every town of ours. The town stays as it was. */
  | 'abroad';
/** `location.get` of the bridge. */
export type Reading = ({ status: 'ok' } & LatLng) | { status: 'denied' | 'off' | 'timeout' };

const isTown = (value: unknown): value is Town => {
  const { id, name, country, region, lat, lng, timezone, people } = (value ?? {}) as Record<string, unknown>;
  const words = (text: unknown) => typeof (text as Town['name'] | null)?.pl === 'string';
  return typeof id === 'string' && words(name) && words(region) && (country === 'PL' || country === 'IT') && typeof lat === 'number' && typeof lng === 'number' && typeof timezone === 'string' && typeof people === 'number';
};

export class TownChoice {
  #state: TownState = { town: FIRST_TOWN, source: 'default', recent: [] };
  readonly #listeners = new Set<(state: TownState, before: TownState) => void>();

  constructor(private readonly notes: Notes, private readonly key: string, private readonly atlas: () => Promise<Atlas>) {
    const saved = readNote(notes, key) as Partial<TownState> | null;
    if (!saved || !isTown(saved.town) || (saved.source !== 'gps' && saved.source !== 'typed')) return;
    this.#state = { town: saved.town, source: saved.source, recent: Array.isArray(saved.recent) ? saved.recent.filter(isTown).slice(0, TOWN.recent) : [] };
  }

  state = (): TownState => this.#state;
  subscribe = (listener: (state: TownState, before: TownState) => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  /** Picked by hand. An id that is not in the list changes nothing: `false`. */
  async set(choice: Town | TownId): Promise<boolean> {
    const town = typeof choice === 'string' ? await this.atlas().then((atlas) => atlas.get(choice), () => null) : choice;
    if (!town) return false;
    this.#keep(town, 'typed');
    return true;
  }

  async find(read: () => Promise<Reading>): Promise<TownFound> {
    const [reading, atlas] = await Promise.all([read().catch((): Reading => ({ status: 'timeout' })), this.atlas().catch(() => null)]);
    if (reading.status === 'denied') return 'denied';
    if (reading.status === 'off') return 'disabled';
    const near = reading.status === 'ok' ? atlas?.nearest(reading) : null;
    if (!near) return 'failed';
    if (near.km > TOWN.reachKm) return 'abroad';
    this.#keep(near.town, 'gps');
    return 'ok';
  }

  /** The town of the account, on a phone where nobody has chosen yet. */
  adopt(town: Town): void {
    if (this.#state.source === 'default') this.#keep(town, 'typed');
  }

  #keep(town: Town, source: Exclude<TownSource, 'default'>): void {
    const before = this.#state;
    if (before.town.id === town.id && before.source === source) return;
    const left = before.source === 'default' || before.town.id === town.id ? before.recent : [before.town, ...before.recent];
    const recent = left.filter(({ id }, i) => id !== town.id && left.findIndex((other) => other.id === id) === i).slice(0, TOWN.recent);
    this.#state = { town, source, recent };
    void this.notes.set(this.key, JSON.stringify(this.#state));
    this.#listeners.forEach((listener) => listener(this.#state, before));
  }
}
