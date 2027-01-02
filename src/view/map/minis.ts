/** The towns that have their own map in the app. Each is a pack: opened when somebody looks at that town, then kept. */
import { cityOf } from './cities';
import { openMiniSoftly, type Mini, type MiniData } from './mini';

const PACKS: Record<string, () => Promise<{ DATA: MiniData }>> = {
  'pl-krakow': () => import('../assets/mapy/pl-krakow'),
  'pl-skoczow': () => import('../assets/mapy/pl-skoczow'),
  'pl-cieszyn': () => import('../assets/mapy/pl-cieszyn'),
  'pl-pszczyna': () => import('../assets/mapy/pl-pszczyna'),
  'it-bologna': () => import('../assets/mapy/it-bologna'),
  'it-santa-teresa-gallura': () => import('../assets/mapy/it-santa-teresa-gallura'),
};
interface Known {
  data: MiniData;
  mini: Mini;
}
/** Two: the town on the screen and the one before. An open one is a few megabytes of shapes. */
const KEPT = 2;
const open = new Map<string, Known>();
const opening = new Map<string, Promise<Known | null>>();

export const hasMini = (town: string): boolean => town in PACKS;
export const miniNow = (town: string): Known | null => open.get(town) ?? null;

/** `null`: the town has none, or the pack did not open. Then there is only the live map. */
export function miniOf(town: string): Promise<Known | null> {
  const ready = open.get(town);
  if (ready) return Promise.resolve(ready);
  const pack = PACKS[town];
  if (!pack) return Promise.resolve(null);
  let coming = opening.get(town);
  if (!coming) {
    coming = pack().then(
      async ({ DATA }) => {
        const known = { data: DATA, mini: await openMiniSoftly(DATA, cityOf({ id: town, lat: 0, lng: 0 }).center) };
        open.set(town, known);
        for (const id of open.keys()) if (open.size > KEPT && id !== town) open.delete(id);
        return known;
      },
      () => null,
    ).finally(() => opening.delete(town));
    opening.set(town, coming);
  }
  return coming;
}

/** Call it as soon as the town is known, so that the first frame already has streets in it. */
export const preloadMini = (town: string): void => void miniOf(town);
