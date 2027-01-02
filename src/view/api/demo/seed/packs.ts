/**
 * Sample places of other towns. A phone that stays in Kraków never reads them: a pack comes with the first question about its
 * towns, or with a link or a stand of one of its places, and from then on it is there at every start.
 */
import { LISTED } from '../../../assets/lokale/spis';
import { cleanCode, type TownId, type TownRef } from '../../contract';
import { distanceM } from '../rules/venues';
import { townById } from '../towns';
import type { Part } from './index';
import { listedSeed } from './listed';

interface Pack {
  /** Where its places stand. */
  at: TownId;
  /** Towns whose guests should see it, also as „the nearest places”. A town nobody names gets the closest pack. */
  covers(town: TownId): boolean;
  /** What a link may name: its venues and events, and the codes of its stands. The test compares it with the rows. */
  names: ReadonlySet<string>;
  read(): Promise<Part>;
}
const words = (...lists: string[]): ReadonlySet<string> => new Set(lists.flatMap((list) => list.split(' ')));

/** Real places of the towns in `assets/lokale`, a pack for each town. */
const listed = Object.fromEntries(Object.entries(LISTED).map(([id, { name, slugs, read }]) => {
  const all = slugs.split(' ');
  const pack: Pack = {
    at: id,
    covers: (asked) => asked === id,
    names: new Set([...all, ...all.map((slug) => `v-${slug}`)]),
    read: async () => {
      const [{ places, files }, { townSpots }] = [(await read()).default, await import('./spots-towns')];
      return listedSeed({ id, name: { pl: name, en: name, it: name }, country: id.slice(0, 2).toUpperCase() as TownRef['country'] }, places, files, townSpots(id));
    },
  };
  return [id, pack];
})) as Record<keyof typeof LISTED, Pack>;

export const PACKS = {
  ...listed,
  bologna: {
    at: 'it-bologna',
    covers: (town) => town === 'it-bologna',
    names: words(
      'v-bruciapelo v-lume v-sveglio v-ondina v-sbrodolo v-buonora v-fracasso v-fruscio v-segnalibro v-gomiti',
      'e-portici e-mercatino e-cuore e-sfoglia e-giuggiole e-muto e-pagina e-comando',
      'BRVCP222 KVMEE333 SVEGK444 NDNAA555 SBRDD666 BVNRA777 FRCSS888 FRSCE999 SGNBR234 GMTEE567',
    ),
    read: async () => (await import('./bologna')).bolognaSeed,
  },
} satisfies Record<string, Pack>;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as PackId[];

/** A town without places of its own looks at the closest one that has some: Hażlach at Cieszyn, not at Kraków. */
function closestTo(asked: TownId): PackId | null {
  const from = PACK_IDS.some((id) => PACKS[id].covers(asked)) ? null : townById(asked);
  if (!from) return null;
  let closest: PackId | null = null;
  let least = Infinity;
  for (const id of PACK_IDS) {
    const to = townById(PACKS[id].at);
    const far = to ? distanceM(from, to) : Infinity;
    if (far < least) [closest, least] = [id, far];
  }
  return closest;
}

/** The packs a call speaks about. */
export function packsFor(towns: readonly TownId[], args: Record<string, unknown>): PackId[] {
  const named = Object.values(args).filter((value) => typeof value === 'string');
  const near = towns.map(closestTo);
  return PACK_IDS.filter((id) => {
    const { covers, names }: Pack = PACKS[id];
    // The list of the panel asks for every real place there is, wherever it stands.
    return (args.listed === true && id in LISTED) || near.includes(id) || towns.some(covers) || named.some((value) => names.has(value) || names.has(cleanCode(value)));
  });
}
