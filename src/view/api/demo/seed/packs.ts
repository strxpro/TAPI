/**
 * Sample places of other towns. A phone that stays in Kraków never reads them: a pack comes with the first question about its
 * towns, or with a link to one of its places, and from then on it is there at every start.
 */
import type { TownId } from '../../contract';
import type { Part } from './index';

interface Pack {
  /** Towns whose guests should see it, also as „the nearest places”. */
  covers(town: TownId): boolean;
  read(): Promise<Part>;
}
export const PACKS = {
  bologna: { covers: (town) => town.startsWith('it-'), read: async () => (await import('./bologna')).bolognaSeed },
} satisfies Record<string, Pack>;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as PackId[];
