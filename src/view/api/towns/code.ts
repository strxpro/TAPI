/**
 * How `list.ts` is written down: eight thousand towns in under 60 kB. `supabase/towns/write.mjs` packs it, the phone unpacks.
 *
 *   names   the towns of a region one after another from south to north, in small letters. „^” before a word: the opposite of the
 *           rule below, a capital: a letter with a sign (`SIGNS`). That is also the text the search looks through.
 *   far     how many cells of the grid of the region (0.01°) from the previous town, two characters, all the first ones first
 *   sizes   one character: how many times √√2 more than 1000 people
 */
export interface Packed {
  /** [country and region, south, west (in cells), cells in a row, towns] */
  regions: readonly (readonly [string, number, number, number, number])[];
  names: string;
  far: string;
  sizes: string;
}
export interface PackedTowns {
  count: number;
  /** `openName` makes a name of it. */
  packed: string[];
  /** Small letters without signs, one space between words. */
  plain: string[];
  regions: string[];
  lat: Float64Array;
  lng: Float64Array;
  sizes: Uint8Array;
}

export const SIGNS = 'ąćęłńóśźżàèéìòùöüôâ';
const PLAIN = 'acelnoszzaeeiououoa';
export const LETTERS = 'ABCDEFGHIJKLMNOPQRS';
export const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** The first character of a distance starts here. An island is far from everything, so it has no upper end. */
export const HIGH = 48;
/** Small inside a name, not at its beginning: „Rio nell'Elba”, „Nowe nad Wisłą”. */
const SMALL = new Set('di in del della dei degli delle al sul sulla a e la nel de da nad pod dello con ed alla sopra sotto ai alle allo dell d sull nell dall all sui sulle lo le il'.split(' '));
export const SPLIT = /([ \-'’/.])/;

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
export const byRule = (word: string, first: boolean): string => (!first && SMALL.has(word) ? word : capital(word));
const byException = (word: string, first: boolean): string => (!first && SMALL.has(word) ? capital(word) : word.length < 6 && /^[ivx]+$/.test(word) ? word.toUpperCase() : word);

export function openName(packed: string): string {
  return packed
    .replace(/[A-S]/g, (letter) => SIGNS.charAt(LETTERS.indexOf(letter)))
    .split(SPLIT)
    .map((word, i) => (i % 2 ? word : word.startsWith('^') ? byException(word.slice(1), i === 0) : byRule(word, i === 0)))
    .join('');
}
/** Two digits are true, the rest are zeros: nobody should print it as a count. */
export function peopleOf(size: number): number {
  const about = 1000 * 2 ** (size / 4);
  const step = 10 ** (Math.floor(Math.log10(about)) - 1);
  return Math.round(about / step) * step;
}
/** Whole columns at once: a name is opened only when somebody looks at it. */
export function unpack({ regions, names, far, sizes }: Packed): PackedTowns {
  const packed = names.split('\n');
  const count = packed.length;
  const all: PackedTowns = {
    count, packed, regions: new Array<string>(count), lat: new Float64Array(count), lng: new Float64Array(count), sizes: new Uint8Array(count),
    plain: names.replace(/[A-S]/g, (letter) => PLAIN.charAt(LETTERS.indexOf(letter))).replace(/[^a-z0-9\n]+/g, ' ').replace(/^ | $/gm, '').split('\n'),
  };
  let n = 0;
  for (const [region, south, west, row, towns] of regions) {
    let at = 0;
    for (const end = n + towns; n < end; n++) {
      at += (far.charCodeAt(n) - HIGH) * 64 + DIGITS.indexOf(far.charAt(count + n));
      all.regions[n] = region;
      all.lat[n] = (south + Math.floor(at / row)) / 100;
      all.lng[n] = (west + (at % row)) / 100;
      all.sizes[n] = DIGITS.indexOf(sizes.charAt(n));
    }
  }
  return all;
}

/**
 * The biggest town of a name in a country gets it alone: "pl-opole". The next one adds the number of its region, and if that is
 * taken as well, a letter. An id is kept in the database for good: never change this rule and never sort in another way.
 */
export function idsOf({ plain, regions, sizes }: Pick<PackedTowns, 'plain' | 'regions'> & { sizes: ArrayLike<number> }, taken = new Set<string>()): string[] {
  const ids = new Array<string>(plain.length);
  const order = plain.map((_, i) => i).sort((a, b) => (sizes[b] ?? 0) - (sizes[a] ?? 0) || a - b);
  for (const i of order) {
    const region = regions[i] ?? '';
    const name = `${region.slice(0, 2).toLowerCase()}-${(plain[i] ?? '').replace(/ /g, '-')}`;
    let id = name;
    for (let n = 0; taken.has(id); n++) id = `${name}-${region.slice(2)}${n ? String.fromCharCode(96 + n) : ''}`;
    taken.add(id);
    ids[i] = id;
  }
  return ids;
}
