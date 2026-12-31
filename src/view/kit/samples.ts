/**
 * The sample photographs (sources: src/view/assets/photos/README.md). Each file is its own module: it is
 * turned into an image only when somebody asks for it, never at the start.
 */
import type { MediaRef } from '../api/contract';
import type { Cut } from './okno/place';

export interface SamplePhoto {
  /** What is in the picture, in Polish. */
  about: string;
  color: string;
  focal: { x: number; y: number };
  /** The thing cut out of it: `ref` is the id of another sample. */
  cut?: Cut;
  load(): Promise<{ default: string }>;
}

export const SAMPLES = {
  'kawiarnia-1': { about: "Bar kawiarni speciality w porannym słońcu", color: '#080808', focal: { x: 0.45, y: 0.55 }, load: () => import('../assets/photos/kawiarnia-1.webp') },
  'kawiarnia-2': { about: "Barista nalewa mleko do cappuccino", color: '#080808', focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/kawiarnia-2.webp') },
  'piekarnia-1': { about: "Croissanty i słone wypieki w ladzie", color: '#382818', focal: { x: 0.5, y: 0.45 }, load: () => import('../assets/photos/piekarnia-1.webp') },
  'piekarnia-2': { about: "Śniadanie: tosty z jajkiem i kawa na drewnianym stole", color: '#182828', focal: { x: 0.35, y: 0.5 }, load: () => import('../assets/photos/piekarnia-2.webp') },
  'wieczor-1': { about: "Długi stół nakryty przy świecach", color: '#080808', focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/wieczor-1.webp') },
  'wieczor-2': { about: "Świeca na drewnianym stole", color: '#d8d8d8', focal: { x: 0.5, y: 0.75 }, load: () => import('../assets/photos/wieczor-2.webp') },
  'ramen-1': { about: "Miska ramenu z jajkiem i szczypiorkiem", color: '#985828', focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/ramen-1.webp') },
  'ramen-2': { about: "Ramen i dodatki na drewnianym stole", color: '#382818', focal: { x: 0.48, y: 0.5 }, load: () => import('../assets/photos/ramen-2.webp') },
  'pizza-1': { about: "Pizza neapolitańska wyjęta z pieca", color: '#080808', focal: { x: 0.5, y: 0.52 }, load: () => import('../assets/photos/pizza-1.webp') },
  'pizza-2': { about: "Pizza przy ogniu w piecu opalanym drewnem", color: '#080808', focal: { x: 0.5, y: 0.55 }, load: () => import('../assets/photos/pizza-2.webp') },
  'lody-1': { about: "Kolorowe lody w wafelku", color: '#b8b8a8', focal: { x: 0.52, y: 0.4 }, load: () => import('../assets/photos/lody-1.webp') },
  'lody-2': { about: "Gałka lodów w rożku na tle bruku", color: '#887858', focal: { x: 0.5, y: 0.38 }, load: () => import('../assets/photos/lody-2.webp') },
  'winyle-1': { about: "Ściana z płytami, gramofonami i kolumnami", color: '#281818', focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/winyle-1.webp') },
  'winyle-2': { about: "Płyta na gramofonie, zbliżenie", color: '#080808', focal: { x: 0.6, y: 0.45 }, load: () => import('../assets/photos/winyle-2.webp') },
  'ksiazki-1': { about: "Skórzana kanapa i regały w księgarni", color: '#481808', focal: { x: 0.45, y: 0.5 }, load: () => import('../assets/photos/ksiazki-1.webp') },
  'ksiazki-2': { about: "Kawa na stoliku pod ścianą książek", color: '#382818', focal: { x: 0.4, y: 0.6 }, load: () => import('../assets/photos/ksiazki-2.webp') },
  'burger-1': { about: "Cheeseburger na desce, w tle ciepłe światła", color: '#383838', focal: { x: 0.5, y: 0.62 }, load: () => import('../assets/photos/burger-1.webp') },
  'burger-2': { about: "Burger na papierze i drewnianej desce", color: '#886848', focal: { x: 0.47, y: 0.5 }, load: () => import('../assets/photos/burger-2.webp') },
  'ogrod-1': { about: "Podwórko z bluszczem, leżakami i lampkami", color: '#281808', focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/ogrod-1.webp') },
  'ogrod-2': { about: "Stoliki w ogrodzie pod girlandą światełek", color: '#181808', focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/ogrod-2.webp') },
  'scena-1': { about: "Mała scena z instrumentami przed koncertem", color: '#080808', focal: { x: 0.55, y: 0.6 }, load: () => import('../assets/photos/scena-1.webp') },
  'scena-2': { about: "Zespół jazzowy na małej scenie", color: '#180808', focal: { x: 0.55, y: 0.55 }, load: () => import('../assets/photos/scena-2.webp') },
  'ceramika-1': { about: "Pracownia ceramiczna z długim stołem", color: '#481808', focal: { x: 0.45, y: 0.5 }, load: () => import('../assets/photos/ceramika-1.webp') },
  'ceramika-2': { about: "Regały z surową ceramiką", color: '#482818', focal: { x: 0.6, y: 0.5 }, load: () => import('../assets/photos/ceramika-2.webp') },
  'wydarzenie-koncert': { about: "Publiczność i pomarańczowe światła sceny", color: '#181808', focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/wydarzenie-koncert.webp') },
  'wydarzenie-targ': { about: "Warzywa na straganie w ciepłym świetle", color: '#180808', focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/wydarzenie-targ.webp') },
  'wydarzenie-film': { about: "Czerwone fotele i ekran w sali kinowej", color: '#080808', focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/wydarzenie-film.webp') },
  'wydarzenie-warsztat': { about: "Dłonie toczące naczynie na kole garncarskim", color: '#b8b8b8', focal: { x: 0.5, y: 0.5 }, load: () => import('../assets/photos/wydarzenie-warsztat.webp') },
  'miasto-panorama': { about: "Kraków o zachodzie słońca, wieża kościoła nad dachami", color: '#f8d898', focal: { x: 0.65, y: 0.5 }, load: () => import('../assets/photos/miasto-panorama.webp') },
  'miasto-wisla': { about: "Wieczór nad Wisłą w Krakowie", color: '#181818', focal: { x: 0.5, y: 0.6 }, load: () => import('../assets/photos/miasto-wisla.webp') },
  'miasto-mariacki': { about: "Kościół Mariacki na Rynku Głównym w Krakowie", color: '#488898', focal: { x: 0.45, y: 0.5 }, load: () => import('../assets/photos/miasto-mariacki.webp') },
  'miasto-wawel': { about: "Katedra na Wawelu", color: '#486888', focal: { x: 0.5, y: 0.45 }, load: () => import('../assets/photos/miasto-wawel.webp') },
  'oferta-lemoniada': { about: "Lemoniada z cytryną i miętą", color: '#f8e8d8', focal: { x: 0.55, y: 0.5 }, load: () => import('../assets/photos/oferta-lemoniada.webp') },
  'oferta-ciasto': { about: "Kawałek ciasta na talerzyku, brzoskwiniowe tło", color: '#c88848', focal: { x: 0.52, y: 0.5 }, load: () => import('../assets/photos/oferta-ciasto.webp') },
} as const satisfies Record<string, SamplePhoto>;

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
