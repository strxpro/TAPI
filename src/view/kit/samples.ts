/**
 * The sample photographs (sources: src/view/assets/photos/README.md). Each file is its own module: it is
 * turned into an image only when somebody asks for it, never at the start.
 */
import type { MediaRef, PhotoCut } from '../api/contract';

export interface SamplePhoto {
  /** What is in the picture, in Polish. */
  about: string;
  color: string;
  /** The colour of the picture itself, as `tint.ts` counts it. */
  hue?: number | null;
  focal: { x: number; y: number };
  /** The thing in front of it: `ref` leads to another sample. */
  cut?: PhotoCut;
  load(): Promise<{ default: string }>;
}

/** A thing on nothing: it is shown whole, over any colour. */
const CUT = { about: 'Rzecz wycięta ze zdjęcia', color: 'transparent', focal: { x: 0.5, y: 0.5 } };

export const SAMPLES = {
  'kawiarnia-1': { about: 'Zielona boazeria, dwie lampy i marmurowy stolik w kawiarni', color: '#4c5b45', hue: 165, focal: { x: 0.46, y: 0.52 }, cut: { ref: 'sample/wycinek-kawa', width: 600, height: 573, pose: { pin: [0.24, 0.78, 0.74], full: [0.36, 0.68, 0.9] } }, load: () => import('../assets/photos/kawiarnia-1.webp') },
  'kawiarnia-2': { about: 'Serduszko w mleku, różowa filiżanka z góry', color: '#a37754', hue: 61, focal: { x: 0.5, y: 0.48 }, load: () => import('../assets/photos/kawiarnia-2.webp') },
  'piekarnia-1': { about: 'Bułki cynamonowe na blasze, z góry', color: '#806031', hue: 89, focal: { x: 0.5, y: 0.5 }, cut: { ref: 'sample/wycinek-croissanty', width: 700, height: 497, pose: { pin: [0.5, 0.78, 1.16], full: [0.5, 0.64, 1.08] } }, load: () => import('../assets/photos/piekarnia-1.webp') },
  'wieczor-1': { about: 'Świece i różowe hortensje na stole', color: '#643d39', hue: 15, focal: { x: 0.52, y: 0.5 }, cut: { ref: 'sample/wycinek-swieca', width: 342, height: 620, pose: { pin: [0.76, 0.66, 0.5], full: [0.7, 0.56, 0.62] } }, load: () => import('../assets/photos/wieczor-1.webp') },
  'ramen-1': { about: 'Ramen z jajkiem na pomarańczowym stole, z góry', color: '#995938', hue: 41, focal: { x: 0.36, y: 0.52 }, cut: { ref: 'sample/wycinek-ramen', width: 760, height: 607, at: { x: 0.0658, y: 0.1911, w: 0.9342 } }, load: () => import('../assets/photos/ramen-1.webp') },
  'pizza-1': { about: 'Pizzerka w czerwonej chustce podrzuca ciasto', color: '#5c5248', hue: null, focal: { x: 0.55, y: 0.4 }, cut: { ref: 'sample/wycinek-pizza', width: 632, height: 640, pose: { pin: [0.68, 0.8, 0.98], full: [0.55, 0.66, 1.12] } }, load: () => import('../assets/photos/pizza-1.webp') },
  'pizza-2': { about: 'Pizza neapolitańska wyjęta z pieca', color: '#725643', hue: 47, focal: { x: 0.5, y: 0.52 }, load: () => import('../assets/photos/pizza-2.webp') },
  'lody-1': { about: 'Lody w wafelku na tle błękitu', color: '#8ecee1', hue: 218, focal: { x: 0.5, y: 0.5 }, cut: { ref: 'sample/wycinek-lody', width: 542, height: 634, at: { x: 0.3225, y: 0.2734, w: 0.6775 } }, load: () => import('../assets/photos/lody-1.webp') },
  'winyle-1': { about: 'Skrzynki pełne płyt pod turkusową ścianą', color: '#425d54', hue: 214, focal: { x: 0.45, y: 0.5 }, cut: { ref: 'sample/wycinek-plyta', width: 640, height: 639, pose: { pin: [0.78, 0.76, 0.82], full: [0.62, 0.66, 1.0] } }, load: () => import('../assets/photos/winyle-1.webp') },
  'ksiazki-1': { about: 'Wysoka, jasna księgarnia ze złotymi lampami', color: '#867a67', hue: 89, focal: { x: 0.45, y: 0.5 }, load: () => import('../assets/photos/ksiazki-1.webp') },
  'ksiazki-2': { about: 'Miodowa kanapa i regały w księgarni', color: '#846544', hue: 75, focal: { x: 0.45, y: 0.5 }, load: () => import('../assets/photos/ksiazki-2.webp') },
  'burger-1': { about: 'Burger na talerzu niesionym na dłoni, żółte tło', color: '#e0b431', hue: 92, focal: { x: 0.44, y: 0.46 }, cut: { ref: 'sample/wycinek-burger', width: 768, height: 860, at: { x: 0.0719, y: 0.2638, w: 0.9281 } }, load: () => import('../assets/photos/burger-1.webp') },
  'burger-2': { about: 'Burger z frytkami na czerwonym tle', color: '#aa3e2d', hue: 29, focal: { x: 0.55, y: 0.56 }, load: () => import('../assets/photos/burger-2.webp') },
  'ogrod-1': { about: 'Ogród z lampkami: białe krzesła i fioletowe kwiaty', color: '#706243', hue: 100, focal: { x: 0.5, y: 0.62 }, load: () => import('../assets/photos/ogrod-1.webp') },
  'ogrod-2': { about: 'Stoliki w ogrodzie pod girlandą światełek', color: '#494315', hue: 99, focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/ogrod-2.webp') },
  'scena-1': { about: 'Mikrofon w różowych i fioletowych światłach sceny', color: '#d672c2', hue: 336, focal: { x: 0.5, y: 0.45 }, cut: { ref: 'sample/wycinek-trabka', width: 720, height: 448, pose: { pin: [0.56, 0.74, 1.2], full: [0.52, 0.62, 1.08] } }, load: () => import('../assets/photos/scena-1.webp') },
  'scena-2': { about: 'Zespół jazzowy na małej scenie', color: '#3d2518', hue: null, focal: { x: 0.6, y: 0.52 }, load: () => import('../assets/photos/scena-2.webp') },
  'wydarzenie-targ': { about: 'Warzywa i pomidorki w kilku kolorach na straganie', color: '#70593a', hue: 120, focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/wydarzenie-targ.webp') },
  'wydarzenie-film': { about: 'Rzędy czerwonych foteli w kinie', color: '#480f0d', hue: 28, focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/wydarzenie-film.webp') },
  'oferta-lemoniada': { about: 'Lemoniada z cytryną i miętą w wysokiej szklance', color: '#cba772', hue: 87, focal: { x: 0.53, y: 0.52 }, cut: { ref: 'sample/wycinek-lemoniada', width: 243, height: 520, at: { x: 0.2911, y: 0.0721, w: 0.5386 } }, load: () => import('../assets/photos/oferta-lemoniada.webp') },
  'oferta-ciasto': { about: 'Sernik z sosem truskawkowym w ostrym słońcu', color: '#a89f95', hue: 27, focal: { x: 0.5, y: 0.55 }, load: () => import('../assets/photos/oferta-ciasto.webp') },
  'miasto-mariacki': { about: 'Kościół Mariacki na Rynku Głównym w Krakowie', color: '#838c79', hue: 214, focal: { x: 0.45, y: 0.5 }, load: () => import('../assets/photos/miasto-mariacki.webp') },
  'miasto-wawel': { about: 'Katedra na Wawelu', color: '#82827e', hue: 250, focal: { x: 0.42, y: 0.5 }, load: () => import('../assets/photos/miasto-wawel.webp') },
  'miasto-wisla': { about: 'Łabędzie na Wiśle w Krakowie po zachodzie słońca', color: '#918683', hue: 248, focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/miasto-wisla.webp') },
  'miasto-panorama': { about: 'Zachód słońca i balon widokowy nad Krakowem', color: '#bc6a3c', hue: 50, focal: { x: 0.55, y: 0.42 }, load: () => import('../assets/photos/miasto-panorama.webp') },
  'miasto-florianska': { about: 'Ulica Floriańska w Krakowie rano, latarnia i wieże Mariackie', color: '#afb2ba', hue: 257, focal: { x: 0.5, y: 0.45 }, load: () => import('../assets/photos/miasto-florianska.webp') },
  'wycinek-kawa': { ...CUT, load: () => import('../assets/photos/wycinek-kawa.webp') },
  'wycinek-croissanty': { ...CUT, load: () => import('../assets/photos/wycinek-croissanty.webp') },
  'wycinek-swieca': { ...CUT, load: () => import('../assets/photos/wycinek-swieca.webp') },
  'wycinek-ramen': { ...CUT, load: () => import('../assets/photos/wycinek-ramen.webp') },
  'wycinek-pizza': { ...CUT, load: () => import('../assets/photos/wycinek-pizza.webp') },
  'wycinek-lody': { ...CUT, load: () => import('../assets/photos/wycinek-lody.webp') },
  'wycinek-plyta': { ...CUT, load: () => import('../assets/photos/wycinek-plyta.webp') },
  'wycinek-burger': { ...CUT, load: () => import('../assets/photos/wycinek-burger.webp') },
  'wycinek-trabka': { ...CUT, load: () => import('../assets/photos/wycinek-trabka.webp') },
  'wycinek-lemoniada': { ...CUT, load: () => import('../assets/photos/wycinek-lemoniada.webp') },
  'rzecz-lody': { ...CUT, about: 'Rożek z kilkoma gałkami lodów', load: () => import('../assets/photos/rzecz-lody.webp') },
  'rzecz-kawa': { ...CUT, about: 'Cappuccino w błękitnej filiżance', load: () => import('../assets/photos/rzecz-kawa.webp') },
  'rzecz-burger': { ...CUT, about: 'Wysoki burger z czterema kotletami', load: () => import('../assets/photos/rzecz-burger.webp') },
  'rzecz-latarnia': { ...CUT, about: 'Zapalona latarnia naftowa', load: () => import('../assets/photos/rzecz-latarnia.webp') },
  'rzecz-ksiazki': { ...CUT, about: 'Wieża książek na stołku', load: () => import('../assets/photos/rzecz-ksiazki.webp') },
  'rzecz-mariacki': { ...CUT, about: 'Wieże kościoła Mariackiego', load: () => import('../assets/photos/rzecz-mariacki.webp') },
  'rzecz-hortensje': { ...CUT, about: 'Bukiet hortensji', load: () => import('../assets/photos/rzecz-hortensje.webp') },
  'rzecz-rower': { ...CUT, about: 'Zielony rower miejski', load: () => import('../assets/photos/rzecz-rower.webp') },
  'rzecz-tort': { ...CUT, about: 'Kawałek tęczowego tortu', load: () => import('../assets/photos/rzecz-tort.webp') },
  'rzecz-kapelusz': { ...CUT, about: 'Słomkowy kapelusz', load: () => import('../assets/photos/rzecz-kapelusz.webp') },
} as const satisfies Record<string, SamplePhoto>;

/** One thing for every kind of place, and a few more: `<Wycinek cut={THINGS.kawa} size={96} />`. */
export const THINGS = {
  lody: { ref: 'sample/rzecz-lody', width: 347, height: 460 },
  kawa: { ref: 'sample/rzecz-kawa', width: 420, height: 299 },
  burger: { ref: 'sample/rzecz-burger', width: 362, height: 400 },
  latarnia: { ref: 'sample/rzecz-latarnia', width: 219, height: 480 },
  ksiazki: { ref: 'sample/rzecz-ksiazki', width: 248, height: 520 },
  mariacki: { ref: 'sample/rzecz-mariacki', width: 253, height: 520 },
  hortensje: { ref: 'sample/rzecz-hortensje', width: 393, height: 440 },
  rower: { ref: 'sample/rzecz-rower', width: 420, height: 259 },
  tort: { ref: 'sample/rzecz-tort', width: 440, height: 299 },
  kapelusz: { ref: 'sample/rzecz-kapelusz', width: 220, height: 174 },
} as const satisfies Record<string, PhotoCut>;
export type ThingId = keyof typeof THINGS;

export type SampleId = keyof typeof SAMPLES;

/** `ramen-1`, `sample/ramen-1`, `asset/ramen-1`, `asset/photos/ramen-1.webp`: the same picture. */
export function sampleOf(ref: MediaRef): SamplePhoto | null {
  const id = /^(?:(?:asset|sample)\/)?(?:photos\/)?([a-z0-9-]+)(?:\.webp)?$/.exec(ref)?.[1];
  return id && id in SAMPLES ? SAMPLES[id as SampleId] : null;
}

const urls = new Map<SamplePhoto, string>();
/** The bytes as a blob: a data address of 40 KB in every <img> would be decoded from text each time. */
export async function sampleUrl(photo: SamplePhoto): Promise<string> {
  const known = urls.get(photo);
  if (known) return known;
  const { default: data } = await photo.load();
  const binary = atob(data.slice(data.indexOf(',') + 1));
  const url = URL.createObjectURL(new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))], { type: 'image/webp' }));
  urls.set(photo, url);
  return url;
}
