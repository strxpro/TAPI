/** Made by tools/mapy/tlo.mjs. © OpenStreetMap contributors, ODbL. */
export interface Tlo {
  /** The north-west corner, in tiles of zoom 14. */
  at: readonly [x: number, y: number];
  /** Pixels of the picture in one tile of zoom 14, across and down. It is seen from a side, so fewer go down. */
  tile: readonly [x: number, y: number];
  /** Pixels. */
  size: readonly [width: number, height: number];
  light: () => Promise<{ default: string }>;
  dark: () => Promise<{ default: string }>;
}
export const TLO: Readonly<Record<string, Tlo>> = {
  'it-bologna': { at: [8707.26145, 5925.30515], tile: [307.21658, 193.82125], size: [593, 348], light: () => import('./it-bologna-dzien.webp'), dark: () => import('./it-bologna-noc.webp') },
  'it-santa-teresa-gallura': { at: [8609.44235, 6127.46384], tile: [307.49324, 193.7821], size: [453, 308], light: () => import('./it-santa-teresa-gallura-dzien.webp'), dark: () => import('./it-santa-teresa-gallura-noc.webp') },
  'pl-cieszyn': { at: [9038.86106, 5573.31003], tile: [306.98998, 193.80059], size: [611, 394], light: () => import('./pl-cieszyn-dzien.webp'), dark: () => import('./pl-cieszyn-noc.webp') },
  'pl-krakow': { at: [9098.6467, 5551.47336], tile: [307.1498, 193.91282], size: [722, 539], light: () => import('./pl-krakow-dzien.webp'), dark: () => import('./pl-krakow-noc.webp') },
  'pl-pszczyna': { at: [9053.1113, 5557.22385], tile: [307.37748, 193.97337], size: [575, 346], light: () => import('./pl-pszczyna-dzien.webp'), dark: () => import('./pl-pszczyna-noc.webp') },
  'pl-skoczow': { at: [9046.29538, 5569.67307], tile: [307.0615, 194.21305], size: [705, 457], light: () => import('./pl-skoczow-dzien.webp'), dark: () => import('./pl-skoczow-noc.webp') },
};
