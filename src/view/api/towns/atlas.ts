/**
 * The list of towns, opened on the phone: searching while somebody types and the nearest one from where the phone is. It is a pack
 * of its own (`import('./atlas')`), read by the first person who changes the town. Nothing here asks the network, so where the
 * phone is stays in the phone.
 */
import { COUNTRIES, TOWN } from '../../config/business';
import type { CountryCode, LatLng, Locale, Town, TownId } from '../contract';
import { idsOf, openName, peopleOf, unpack, type PackedTowns } from './code';
import { LIST } from './list';
import { OWN_NAMES, REGIONS } from './names';

const RAD = Math.PI / 180;
const kmBetween = (lat: number, lng: number, toLat: number, toLng: number): number => {
  const h = Math.sin(((toLat - lat) * RAD) / 2) ** 2 + Math.cos(lat * RAD) * Math.cos(toLat * RAD) * Math.sin(((toLng - lng) * RAD) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Letters of any European language as a keyboard without them writes: „Łódź” → "lodz", "L’Aquila" → "l aquila". */
export const bareName = (text: string): string =>
  text.slice(0, 80).toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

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
   * does; the biggest first in each. Any of our three languages finds a town („Rzym”, "Rome", "Roma"), with or without the signs.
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
    return [...exact, ...starts, ...inside].slice(0, limit).map((n) => this.#open(n));
  }

  #searchable(): { n: number; names: { spaced: string; joined: string }[] }[] {
    const { plain, sizes } = this.#towns;
    const both = (spaced: string) => ({ spaced, joined: spaced.replace(/ /g, '') });
    return plain
      .map((name, n) => {
        const own = OWN_NAMES[this.#ids[n] ?? ''];
        return { n, names: own ? [...new Set(Object.values(own).map(bareName))].map(both) : [both(name)] };
      })
      .sort((a, b) => (sizes[b.n] ?? 0) - (sizes[a.n] ?? 0) || a.n - b.n);
  }
}

let atlas: Atlas | null = null;
export const openAtlas = (): Atlas => (atlas ??= new Atlas());

/** „Kraków”, "Cracovia": for a sentence. In lists show the region as well, there are nine places called San Giorgio. */
export const townName = (town: Pick<Town, 'name'>, locale: Locale): string => town.name[locale].trim() || town.name.pl;
