/**
 * The list of towns, opened on the phone: searching while somebody types and the nearest one from where the phone is. It is a pack
 * of its own (`import('./atlas')`), read by the first person who changes the town. Nothing here asks the network, so where the
 * phone is stays in the phone.
 */
import { COUNTRIES, TOWN } from '../../config/business';
import type { CountryCode, LatLng, Locale, Town, TownId } from '../contract';
import { idsOf, openName, peopleOf, unpack, type PackedTowns } from './code';
import { LIST } from './list';
import { OWN_NAMES, REGIONS, WITH_PLACES } from './names';

const RAD = Math.PI / 180;
const kmBetween = (lat: number, lng: number, toLat: number, toLng: number): number => {
  const h = Math.sin(((toLat - lat) * RAD) / 2) ** 2 + Math.cos(lat * RAD) * Math.cos(toLat * RAD) * Math.sin(((toLng - lng) * RAD) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Letters of any European language as a keyboard without them writes: „Łódź” → "lodz", "L’Aquila" → "l aquila". */
export const bareName = (text: string): string =>
  text.slice(0, 80).toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Fewer letters than this are too few to tell a slip of the finger from another town. */
const SLIP_FROM = 4;
/** Longer than any name of ours: somebody pasted a page. */
const SLIP_TO = 32;
/** Rows when nothing is called that. */
const GUESSED = 3;
/**
 * How many slips (a wrong, missing, extra or swapped letter) lie between what was typed and a name: `whole` to all of it, `start` to
 * the beginning of it, for somebody who is still typing. Stops when both are over `most`.
 */
function slips(typed: string, name: string, most: number): { whole: number; start: number } {
  const wide = typed.length + most;
  const long = Math.min(name.length, wide + 1);
  let before: number[] = [];
  let last = Array.from({ length: typed.length + 1 }, (_, i) => i);
  let start = typed.length;
  for (let n = 1; n <= long; n++) {
    const now = [n];
    let least = n;
    for (let i = 1; i <= typed.length; i++) {
      const same = typed[i - 1] === name[n - 1];
      let cost = Math.min(last[i]! + 1, now[i - 1]! + 1, last[i - 1]! + (same ? 0 : 1));
      if (i > 1 && n > 1 && typed[i - 1] === name[n - 2] && typed[i - 2] === name[n - 1]) cost = Math.min(cost, before[i - 2]! + 1);
      now.push(cost);
      if (cost < least) least = cost;
    }
    start = Math.min(start, now[typed.length]!);
    before = last;
    last = now;
    if (least > most) return { whole: most + 1, start };
  }
  return { whole: long < name.length ? most + 1 : last[typed.length]!, start };
}

export class Atlas {
  readonly #towns: PackedTowns;
  readonly #ids: string[];
  readonly #at = new Map<TownId, number>();
  /** What the search compares, the biggest town first: every name of a town as spaced words and as one word. */
  #rows: { n: number; names: { spaced: string; joined: string }[] }[] | null = null;

  constructor() {
    this.#towns = unpack(LIST);
    this.#ids = idsOf(this.#towns);
    this.#ids.forEach((id, n) => this.#at.set(id, n));
  }

  get(id: unknown): Town | null {
    const n = typeof id === 'string' ? this.#at.get(id) : undefined;
    return n === undefined ? null : this.#open(n);
  }

  /** Where our real places are. */
  withPlaces(): Town[] {
    return WITH_PLACES.flatMap((id) => this.get(id) ?? []);
  }

  #open(n: number): Town {
    const { packed, regions, lat, lng, sizes } = this.#towns;
    const id = this.#ids[n] ?? '';
    const region = regions[n] ?? '';
    const country = region.slice(0, 2) as CountryCode;
    return {
      id, name: OWN_NAMES[id] ?? { pl: openName(packed[n] ?? ''), en: '', it: '' }, country, region: REGIONS[region] ?? { pl: '', en: '', it: '' },
      lat: lat[n] ?? 0, lng: lng[n] ?? 0, timezone: COUNTRIES[country].timezone, people: peopleOf(sizes[n] ?? 0),
    };
  }

  /**
   * The town of a point, and how far its middle is. A big town reaches farther than a small one (`TOWN.pullKm`), so in Nowa Huta it is
   * Kraków, but in the middle of Wieliczka it is Wieliczka. The same rule in the database: `private.town_at`.
   */
  nearest({ lat, lng }: LatLng): { town: Town; km: number } | null {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const towns = this.#towns;
    let best = -1;
    let least = Infinity;
    let found = 0;
    for (let n = 0; n < towns.count; n++) {
      const toLat = towns.lat[n] ?? 0;
      const pull = TOWN.pullKm * Math.sqrt(1000 * 2 ** ((towns.sizes[n] ?? 0) / 4));
      // One degree of latitude is 111 km everywhere: most of the list goes away without a sine.
      if (Math.abs(toLat - lat) * 111 - pull >= least) continue;
      const km = kmBetween(lat, lng, toLat, towns.lng[n] ?? 0);
      if (km - pull < least) {
        least = km - pull;
        best = n;
        found = km;
      }
    }
    return best < 0 ? null : { town: this.#open(best), km: found };
  }

  /**
   * While typing, from one letter on: names that are exactly this, then those that begin with it, then those with a later word that
   * does; in each a town with our places first, then the biggest. Any of our three languages finds a town („Rzym”, "Rome", "Roma"), with or without the signs.
   */
  search(typed: string, limit: number = TOWN.found): Town[] {
    const q = bareName(typed);
    if (!q) return [];
    const joined = q.replace(/ /g, '');
    const exact: number[] = [];
    const starts: number[] = [];
    const inside: number[] = [];
    for (const { n, names } of (this.#rows ??= this.#searchable())) {
      if (names.some((name) => name.joined === joined)) exact.push(n);
      else if (starts.length < limit && names.some((name) => name.joined.startsWith(joined))) starts.push(n);
      else if (inside.length < limit && names.some((name) => name.spaced.includes(` ${q}`))) inside.push(n);
    }
    return this.#oursFirst([...exact, ...starts, ...inside]).slice(0, limit).map((n) => this.#open(n));
  }

  /** „Santa Teresa” is a town in Abruzzo to the letter, but our places are in Santa Teresa Gallura. */
  #oursFirst(found: readonly number[]): number[] {
    const ours = (n: number) => WITH_PLACES.includes(this.#ids[n] ?? '');
    return [...found.filter(ours), ...found.filter((n) => !ours(n))];
  }

  /** For a name `search` does not know: towns one slip away („Pszcyna”, „skoczuw”), two in a long name, the closest first, then the biggest. */
  guess(typed: string, limit = GUESSED): Town[] {
    const joined = bareName(typed).replace(/ /g, '');
    if (joined.length < SLIP_FROM || joined.length > SLIP_TO) return [];
    const most = joined.length < 7 ? 1 : 2;
    const close: { n: number; far: number }[] = [];
    for (const { n, names } of (this.#rows ??= this.#searchable())) {
      let far = Infinity;
      for (const name of names) {
        const { whole, start } = slips(joined, name.joined, most);
        // The whole name before the beginning of a longer one with as many slips.
        far = Math.min(far, whole <= most ? whole * 2 : Infinity, start <= most ? start * 2 + 1 : Infinity);
      }
      if (far < Infinity) close.push({ n, far });
    }
    return close.sort((a, b) => a.far - b.far).slice(0, limit).map(({ n }) => this.#open(n));
  }

  #searchable(): { n: number; names: { spaced: string; joined: string }[] }[] {
    const { plain, sizes } = this.#towns;
    const ours = (n: number) => Number(WITH_PLACES.includes(this.#ids[n] ?? ''));
    const both = (spaced: string) => ({ spaced, joined: spaced.replace(/ /g, '') });
    return plain
      .map((name, n) => {
        const own = OWN_NAMES[this.#ids[n] ?? ''];
        return { n, names: own ? [...new Set(Object.values(own).map(bareName))].map(both) : [both(name)] };
      })
      .sort((a, b) => ours(b.n) - ours(a.n) || (sizes[b.n] ?? 0) - (sizes[a.n] ?? 0) || a.n - b.n);
  }
}

let atlas: Atlas | null = null;
export const openAtlas = (): Atlas => (atlas ??= new Atlas());

/** „Kraków”, "Cracovia": for a sentence. In lists show the region as well, there are nine places called San Giorgio. */
export const townName = (town: Pick<Town, 'name'>, locale: Locale): string => town.name[locale].trim() || town.name.pl;
