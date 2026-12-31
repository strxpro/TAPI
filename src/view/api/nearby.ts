/**
 * What the phone works out by itself, without a question to the server: which kept venue is close, what district this is, how
 * far it is on foot, which letters of a name were typed. Where the person stands goes into these functions and nowhere else.
 */
import { NEARBY, PLANNER } from '../config/business';
import type { Id, LatLng, VenuePin, VenueTrait } from './contract';
import { NOTE, readNote, type Notes } from './storage';

/** What the phone says about where it is. */
export type Here = LatLng & { accuracyM: number };

export function metresBetween(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** From a straight line, the way the planner counts it. Say „około”: it is not a route. */
export const minutesOnFoot = (metres: number): number => Math.max(1, Math.ceil((metres * PLANNER.streetFactor) / PLANNER.walkMPerMin - 1e-9));
export const minutesByBike = (metres: number): number => Math.max(1, Math.ceil((metres * PLANNER.streetFactor) / NEARBY.bikeMPerMin - 1e-9));

/**
 * The district most of the venues around stand in. `null` when the reading is too rough, when there are too few of them, or
 * when no district has more than half: better no name than the wrong one.
 */
export function districtAt(at: Here, pins: readonly Pick<VenuePin, 'lat' | 'lng' | 'district'>[]): string | null {
  if (at.accuracyM > NEARBY.accuracyM) return null;
  const around = pins.flatMap((pin) => (pin.district && metresBetween(at, pin) <= NEARBY.districtM ? [pin.district] : []));
  if (around.length < NEARBY.districtVenues) return null;
  const votes = new Map<string, number>();
  for (const district of around) votes.set(district, (votes.get(district) ?? 0) + 1);
  return [...votes].find(([, count]) => count * 2 > around.length)?.[0] ?? null;
}

export interface PinCounts {
  open: number;
  offer: number;
  fresh: number;
  followed: number;
  /** Most venues first, then by name. */
  districts: { name: string; count: number }[];
  traits: Partial<Record<VenueTrait, number>>;
}
/** Numbers for the filters: a district or a trait nobody has is not worth a button. */
export function countPins(pins: readonly VenuePin[]): PinCounts {
  const districts = new Map<string, number>();
  const counts: PinCounts = { open: 0, offer: 0, fresh: 0, followed: 0, districts: [], traits: {} };
  for (const pin of pins) {
    if (pin.open) counts.open++;
    if (pin.offer) counts.offer++;
    if (pin.isNew) counts.fresh++;
    if (pin.followed) counts.followed++;
    if (pin.district) districts.set(pin.district, (districts.get(pin.district) ?? 0) + 1);
    for (const trait of pin.traits ?? []) counts.traits[trait] = (counts.traits[trait] ?? 0) + 1;
  }
  counts.districts = [...districts].map(([name, count]) => ({ name, count })).toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pl'));
  return counts;
}

/* ─── the letters that were typed ─── */

const fold = (letter: string): string => letter.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '');

/**
 * The text in pieces, `hit` = typed in the search box: „żół” finds „Zolty”. What was typed is looked for as a whole, at the
 * beginning of a word before the middle of one, the way the suggestions are found; when it is not there as a whole, word by word.
 */
export function highlight(text: string, typed: string): { text: string; hit: boolean }[] {
  const letters = [...text.normalize('NFC')];
  // Every letter becomes at most one place in `plain`; what is no letter and no digit is a space, as in the search.
  const plain = letters.map((letter) => fold(letter).replace(/[^\p{L}\p{N}]+/gu, ' ') || ' ');
  const hit = letters.map(() => false);
  const words = [...typed.normalize('NFC')].map(fold).join('').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const find = (phrase: string, inside: boolean): boolean => {
    let found = false;
    for (let at = 0; at < letters.length; at++) {
      if (plain[at] === ' ' || (at > 0 && plain[at - 1] !== ' ') === !inside) continue;
      let end = at;
      let read = '';
      while (end < letters.length && read.length < phrase.length) {
        // Two signs in a row, „ – ”, are one space.
        if (!(plain[end] === ' ' && read.endsWith(' '))) read += plain[end];
        end++;
      }
      if (!read.startsWith(phrase)) continue;
      hit.fill(true, at, end);
      found = true;
      if (inside) break;
    }
    return found;
  };
  if (words.length && !find(words.join(' '), false) && !find(words.join(' '), true)) for (const word of words) if (!find(word, false)) find(word, true);
  const pieces: { text: string; hit: boolean }[] = [];
  letters.forEach((letter, i) => {
    const last = pieces.at(-1);
    if (last && last.hit === hit[i]) last.text += letter;
    else pieces.push({ text: letter, hit: hit[i] === true });
  });
  return pieces;
}

/* ─── „Powiadom, gdy będę blisko” ─── */

/** Venue → when it was last said, `null` = not yet. */
export type NearList = Readonly<Record<Id, number | null>>;

/** Kept venues that are close and open now, the closest first. One that was said not long ago stays quiet. */
export function nearHits(at: Here, list: NearList, pins: readonly VenuePin[], now: number): VenuePin[] {
  if (at.accuracyM > NEARBY.accuracyM) return [];
  return pins
    .filter((pin) => pin.open && pin.id in list && now - (list[pin.id] ?? -Infinity) >= NEARBY.againHours * 3_600_000)
    .map((pin) => ({ pin, metres: metresBetween(at, pin) }))
    .filter(({ metres }) => metres <= NEARBY.radiusM)
    .toSorted((a, b) => a.metres - b.metres)
    .map(({ pin }) => pin);
}

/**
 * Which venues to wait for. Lies on the phone only, belongs to one person and is gone when somebody else comes in or this one
 * signs out: the list of places I want to be told about says a lot about me.
 */
export class NearAlerts {
  #person: Id | null = null;
  #list: NearList = {};
  #listeners = new Set<() => void>();

  constructor(private readonly notes: Notes, private readonly key: string = NOTE.near) {}

  /** Has to be called with who is signed in before the list is used, and again when that changes. */
  open(person: Id | null): void {
    const file = readNote(this.notes, this.key) as { person?: unknown; list?: unknown } | null;
    this.#person = person;
    if (file && file.person === person && typeof file.list === 'object' && file.list !== null) {
      this.#show(Object.fromEntries(Object.entries(file.list).filter((row): row is [Id, number | null] => row[1] === null || typeof row[1] === 'number').slice(0, NEARBY.max)));
    } else {
      if (file) void this.notes.set(this.key, null);
      this.#show({});
    }
  }

  list = (): NearList => this.#list;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  /** `false` = the list is full, nothing was added. */
  set(venueId: Id, on: boolean): boolean {
    if (on === venueId in this.#list) return true;
    if (!on) this.#keep(Object.fromEntries(Object.entries(this.#list).filter(([id]) => id !== venueId)));
    else if (Object.keys(this.#list).length >= NEARBY.max) return false;
    else this.#keep({ ...this.#list, [venueId]: null });
    return true;
  }

  /** What to say now. Said once: the same call a minute later answers nothing. */
  take(at: Here, pins: readonly VenuePin[], now: number): VenuePin[] {
    const hits = nearHits(at, this.#list, pins, now);
    if (hits.length) this.#keep({ ...this.#list, ...Object.fromEntries(hits.map(({ id }) => [id, now])) });
    return hits;
  }

  #keep(list: NearList): void {
    void this.notes.set(this.key, Object.keys(list).length ? JSON.stringify({ person: this.#person, list }) : null);
    this.#show(list);
  }

  #show(list: NearList): void {
    this.#list = list;
    this.#listeners.forEach((listener) => listener());
  }
}
