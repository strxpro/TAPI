/**
 * Sample places of other towns. A phone that stays in Kraków never reads them: a pack comes with the first question about its
 * towns, or with a link or a stand of one of its places, and from then on it is there at every start.
 */
import { LISTED } from '../../../assets/lokale/spis';
import { cleanCode, type TownId } from '../../contract';
import type { Part } from './index';
import { listedSeed } from './listed';

interface Pack {
  /** Towns whose guests should see it, also as „the nearest places”. */
  covers(town: TownId): boolean;
  /** What a link may name: its venues and events, and the codes of its stands. The test compares it with the rows. */
  names: ReadonlySet<string>;
  read(): Promise<Part>;
}
const words = (...lists: string[]): ReadonlySet<string> => new Set(lists.flatMap((list) => list.split(' ')));

/** Real places of the towns in `assets/lokale`, a pack for each town. */
const listed = Object.fromEntries(Object.entries(LISTED).map(([id, { town, towns, names, read }]) => {
  const near = words(towns);
  const pack: Pack = {
    covers: (asked) => near.has(asked),
    names: words(names),
    read: async () => {
      const { places, files } = (await read()).default;
      return listedSeed(town, places, files);
    },
  };
  return [id, pack];
})) as Record<keyof typeof LISTED, Pack>;

export const PACKS = {
  ...listed,
  bologna: {
    covers: (town) => town.startsWith('it-'),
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

/** The packs a call speaks about. */
export function packsFor(towns: readonly TownId[], args: Record<string, unknown>): PackId[] {
  const named = Object.values(args).filter((value) => typeof value === 'string');
  return PACK_IDS.filter((id) => {
    const { covers, names }: Pack = PACKS[id];
    return towns.some(covers) || named.some((value) => names.has(value) || names.has(cleanCode(value)));
  });
}
