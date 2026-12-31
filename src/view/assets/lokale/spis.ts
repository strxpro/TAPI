/** Made by tools/lokale.py. Never edited by hand. Real places of these towns: `demo/seed/packs.ts` reads them when somebody looks there. */
import type { ListedPlace } from '../../api/demo/seed/listed';

export interface ListedTown {
  name: string;
  /** Slugs of its places, for links. */
  slugs: string;
  read(): Promise<{ default: { places: ListedPlace[]; files: Record<string, unknown> } }>;
}

export const LISTED = {
  'pl-cieszyn': {
    name: 'Cieszyn',
    slugs: 'pod-merkurym czeska-po-mojemu kornel-i-przyjaciele cukiernia-bajka-cieszyn herbaciarnia-laja wieza-piastowska',
    read: () => import('./cieszyn'),
  },
  'pl-krakow': {
    name: 'Kraków',
    slugs: 'cukiernia-cichowscy karma hamsa emalia-zablocie harris-piano-jazz-bar alchemia lokator mocak kino-pod-baranami',
    read: () => import('./krakow'),
  },
  'pl-pszczyna': {
    name: 'Pszczyna',
    slugs: 'brovar-16 wodna-wieza u-brzeczka-piekarska zamek-pszczyna delikatesy-ksiazece skansen-pszczyna',
    read: () => import('./pszczyna'),
  },
  'it-santa-teresa-gallura': {
    name: 'Santa Teresa Gallura',
    slugs: 'da-gianni millo terrazza-di-dante il-girasole il-baretto petite-patisserie porta-dei-venti enoteca-la-bottega isola-del-gioiello torre-longonsardo',
    read: () => import('./santa-teresa-gallura'),
  },
  'pl-skoczow': {
    name: 'Skoczów',
    slugs: 'zamkowa cukiernia-bajka kawiarnia-2-pietro english-pub kapka-wina-skoczow muzeum-morcinka teatr-elektryczny truckbar',
    read: () => import('./skoczow'),
  },
} satisfies Record<string, ListedTown>;
