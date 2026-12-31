/** Made by tools/lokale.py. Never edited by hand. Real places of these towns: `demo/seed/packs.ts` reads them when somebody looks there. */
import type { TownRef } from '../../api/contract';
import type { ListedPlace } from '../../api/demo/seed/listed';

export interface ListedTown {
  town: TownRef;
  /** Its own guests, and those of the towns around who have nothing nearer. */
  towns: string;
  /** Ids and slugs of its places, for links. */
  names: string;
  read(): Promise<{ default: { places: ListedPlace[]; files: Record<string, unknown> } }>;
}

export const LISTED = {
  'pl-krakow': {
    town: { id: 'pl-krakow', name: { pl: 'Kraków', en: 'Kraków', it: 'Kraków' }, country: 'PL' },
    towns: 'pl-krakow',
    names: 'v-cukiernia-cichowscy v-karma v-hamsa v-emalia-zablocie v-harris-piano-jazz-bar v-alchemia v-lokator v-mocak v-kino-pod-baranami cukiernia-cichowscy karma hamsa emalia-zablocie harris-piano-jazz-bar alchemia lokator mocak kino-pod-baranami',
    read: () => import('./krakow'),
  },
  'it-santa-teresa-gallura': {
    town: { id: 'it-santa-teresa-gallura', name: { pl: 'Santa Teresa Gallura', en: 'Santa Teresa Gallura', it: 'Santa Teresa Gallura' }, country: 'IT' },
    towns: 'it-santa-teresa-gallura it-palau it-la-maddalena it-arzachena it-olbia it-aglientu it-tempio-pausania it-trinita-d-agultu-e-vignola',
    names: 'v-da-gianni v-millo v-terrazza-di-dante v-il-girasole v-il-baretto v-petite-patisserie v-porta-dei-venti v-enoteca-la-bottega v-isola-del-gioiello v-torre-longonsardo da-gianni millo terrazza-di-dante il-girasole il-baretto petite-patisserie porta-dei-venti enoteca-la-bottega isola-del-gioiello torre-longonsardo',
    read: () => import('./santa-teresa-gallura'),
  },
  'pl-skoczow': {
    town: { id: 'pl-skoczow', name: { pl: 'Skoczów', en: 'Skoczów', it: 'Skoczów' }, country: 'PL' },
    towns: 'pl-skoczow pl-ustron pl-wisla pl-goleszow pl-debowiec pl-brenna pl-strumien pl-chybie pl-jasienica',
    names: 'v-zamkowa v-cukiernia-bajka v-kawiarnia-2-pietro v-english-pub v-kapka-wina-skoczow v-muzeum-morcinka v-teatr-elektryczny v-truckbar zamkowa cukiernia-bajka kawiarnia-2-pietro english-pub kapka-wina-skoczow muzeum-morcinka teatr-elektryczny truckbar',
    read: () => import('./skoczow'),
  },
} satisfies Record<string, ListedTown>;
