/** The sample photographs: what is in each and where it comes from says src/view/assets/photos/README.md, the files are in sample-files.ts. */
import type { MediaRef, PhotoCut } from '../api/contract';

export interface SamplePhoto {
  color: string;
  /** The colour of the picture itself, as `tint.ts` counts it. */
  hue?: number | null;
  focal: { x: number; y: number };
  /** The thing in front of it: `ref` leads to another sample. */
  cut?: PhotoCut;
}

/** A thing on nothing: it is shown whole, over any colour. */
const CUT = { color: 'transparent', focal: { x: 0.5, y: 0.5 } };

export const SAMPLES = {
  'kawiarnia-1': { color: '#4c5b45', hue: 165, focal: { x: 0.46, y: 0.52 }, cut: { ref: 'sample/wycinek-kawa', width: 600, height: 573, pose: { pin: [0.24, 0.78, 0.74], full: [0.36, 0.68, 0.9] } } },
  'kawiarnia-2': { color: '#a37754', hue: 61, focal: { x: 0.5, y: 0.48 } },
  'piekarnia-1': { color: '#806031', hue: 89, focal: { x: 0.5, y: 0.5 }, cut: { ref: 'sample/wycinek-croissanty', width: 700, height: 497, pose: { pin: [0.5, 0.78, 1.16], full: [0.5, 0.64, 1.08] } } },
  'wieczor-1': { color: '#643d39', hue: 15, focal: { x: 0.52, y: 0.5 }, cut: { ref: 'sample/wycinek-swieca', width: 342, height: 620, pose: { pin: [0.76, 0.66, 0.5], full: [0.7, 0.56, 0.62] } } },
  'ramen-1': { color: '#995938', hue: 41, focal: { x: 0.36, y: 0.52 }, cut: { ref: 'sample/wycinek-ramen', width: 760, height: 607, at: { x: 0.0658, y: 0.1911, w: 0.9342 } } },
  'pizza-1': { color: '#5c5248', hue: null, focal: { x: 0.55, y: 0.4 }, cut: { ref: 'sample/wycinek-pizza', width: 632, height: 640, pose: { pin: [0.68, 0.8, 0.98], full: [0.55, 0.66, 1.12] } } },
  'pizza-2': { color: '#725643', hue: 47, focal: { x: 0.5, y: 0.52 } },
  'lody-1': { color: '#8ecee1', hue: 218, focal: { x: 0.5, y: 0.5 }, cut: { ref: 'sample/wycinek-lody', width: 542, height: 634, at: { x: 0.3225, y: 0.2734, w: 0.6775 } } },
  'winyle-1': { color: '#425d54', hue: 214, focal: { x: 0.45, y: 0.5 }, cut: { ref: 'sample/wycinek-plyta', width: 640, height: 639, pose: { pin: [0.78, 0.76, 0.82], full: [0.62, 0.66, 1.0] } } },
  'ksiazki-1': { color: '#867a67', hue: 89, focal: { x: 0.45, y: 0.5 } },
  'ksiazki-2': { color: '#846544', hue: 75, focal: { x: 0.45, y: 0.5 } },
  'burger-1': { color: '#e0b431', hue: 92, focal: { x: 0.44, y: 0.46 }, cut: { ref: 'sample/wycinek-burger', width: 768, height: 860, at: { x: 0.0719, y: 0.2638, w: 0.9281 } } },
  'burger-2': { color: '#aa3e2d', hue: 29, focal: { x: 0.55, y: 0.56 } },
  'ogrod-1': { color: '#706243', hue: 100, focal: { x: 0.5, y: 0.62 } },
  'ogrod-2': { color: '#494315', hue: 99, focal: { x: 0.5, y: 0.5 } },
  'scena-1': { color: '#d672c2', hue: 336, focal: { x: 0.5, y: 0.45 }, cut: { ref: 'sample/wycinek-trabka', width: 720, height: 448, pose: { pin: [0.56, 0.74, 1.2], full: [0.52, 0.62, 1.08] } } },
  'scena-2': { color: '#3d2518', hue: null, focal: { x: 0.6, y: 0.52 } },
  'wydarzenie-targ': { color: '#70593a', hue: 120, focal: { x: 0.5, y: 0.6 } },
  'wydarzenie-film': { color: '#480f0d', hue: 28, focal: { x: 0.5, y: 0.5 } },
  'oferta-lemoniada': { color: '#cba772', hue: 87, focal: { x: 0.53, y: 0.52 }, cut: { ref: 'sample/wycinek-lemoniada', width: 243, height: 520, at: { x: 0.2911, y: 0.0721, w: 0.5386 } } },
  'oferta-ciasto': { color: '#a89f95', hue: 27, focal: { x: 0.5, y: 0.55 } },
  'miasto-mariacki': { color: '#838c79', hue: 214, focal: { x: 0.45, y: 0.5 } },
  'miasto-wawel': { color: '#82827e', hue: 250, focal: { x: 0.42, y: 0.5 } },
  'miasto-wisla': { color: '#918683', hue: 248, focal: { x: 0.5, y: 0.6 } },
  'miasto-panorama': { color: '#bc6a3c', hue: 50, focal: { x: 0.55, y: 0.42 } },
  'miasto-florianska': { color: '#afb2ba', hue: 257, focal: { x: 0.5, y: 0.45 } },
  'wycinek-kawa': { ...CUT },
  'wycinek-croissanty': { ...CUT },
  'wycinek-swieca': { ...CUT },
  'wycinek-ramen': { ...CUT },
  'wycinek-pizza': { ...CUT },
  'wycinek-lody': { ...CUT },
  'wycinek-plyta': { ...CUT },
  'wycinek-burger': { ...CUT },
  'wycinek-trabka': { ...CUT },
  'wycinek-lemoniada': { ...CUT },
  'rzecz-lody': { ...CUT },
  'rzecz-kawa': { ...CUT },
  'rzecz-burger': { ...CUT },
  'rzecz-latarnia': { ...CUT },
  'rzecz-ksiazki': { ...CUT },
  'rzecz-mariacki': { ...CUT },
  'rzecz-hortensje': { ...CUT },
  'rzecz-rower': { ...CUT },
  'rzecz-tort': { ...CUT },
  'rzecz-kapelusz': { ...CUT },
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

/** `ramen-1`, `sample/ramen-1`, `asset/ramen-1`, `asset/photos/ramen-1.avif`: the same picture. */
export function sampleOf(ref: MediaRef): SamplePhoto | null {
  const id = /^(?:(?:asset|sample)\/)?(?:photos\/)?([a-z0-9-]+)(?:\.(?:webp|avif))?$/.exec(ref)?.[1];
  return id && id in SAMPLES ? SAMPLES[id as SampleId] : null;
}

const urls = new Map<SamplePhoto, string>();
/** The bytes as a blob: a data address of 40 KB in every <img> would be decoded from text each time. */
export async function sampleUrl(photo: SamplePhoto): Promise<string> {
  const known = urls.get(photo);
  if (known) return known;
  const id = (Object.keys(SAMPLES) as SampleId[]).find((one) => SAMPLES[one] === photo);
  if (!id) throw new Error('Not one of the samples');
  const { FILES } = await import('./sample-files');
  const { default: data } = await FILES[id]();
  const binary = atob(data.slice(data.indexOf(',') + 1));
  const url = URL.createObjectURL(new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))], { type: data.slice(5, data.indexOf(';')) }));
  urls.set(photo, url);
  return url;
}
