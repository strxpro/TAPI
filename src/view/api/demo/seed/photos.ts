/** The sample photographs, built into the app. Licence and sources: assets/photos/README.md. */
import list from '../../../assets/photos/photos.json';
import kawiarnia1 from '../../../assets/photos/kawiarnia-1.webp';
import kawiarnia2 from '../../../assets/photos/kawiarnia-2.webp';
import piekarnia1 from '../../../assets/photos/piekarnia-1.webp';
import piekarnia2 from '../../../assets/photos/piekarnia-2.webp';
import wieczor1 from '../../../assets/photos/wieczor-1.webp';
import wieczor2 from '../../../assets/photos/wieczor-2.webp';
import ramen1 from '../../../assets/photos/ramen-1.webp';
import ramen2 from '../../../assets/photos/ramen-2.webp';
import pizza1 from '../../../assets/photos/pizza-1.webp';
import pizza2 from '../../../assets/photos/pizza-2.webp';
import lody1 from '../../../assets/photos/lody-1.webp';
import lody2 from '../../../assets/photos/lody-2.webp';
import winyle1 from '../../../assets/photos/winyle-1.webp';
import winyle2 from '../../../assets/photos/winyle-2.webp';
import ksiazki1 from '../../../assets/photos/ksiazki-1.webp';
import ksiazki2 from '../../../assets/photos/ksiazki-2.webp';
import burger1 from '../../../assets/photos/burger-1.webp';
import burger2 from '../../../assets/photos/burger-2.webp';
import ogrod1 from '../../../assets/photos/ogrod-1.webp';
import ogrod2 from '../../../assets/photos/ogrod-2.webp';
import scena1 from '../../../assets/photos/scena-1.webp';
import scena2 from '../../../assets/photos/scena-2.webp';
import ceramika1 from '../../../assets/photos/ceramika-1.webp';
import ceramika2 from '../../../assets/photos/ceramika-2.webp';
import wydarzenieKoncert from '../../../assets/photos/wydarzenie-koncert.webp';
import wydarzenieTarg from '../../../assets/photos/wydarzenie-targ.webp';
import wydarzenieFilm from '../../../assets/photos/wydarzenie-film.webp';
import wydarzenieWarsztat from '../../../assets/photos/wydarzenie-warsztat.webp';
import miastoPanorama from '../../../assets/photos/miasto-panorama.webp';
import miastoWisla from '../../../assets/photos/miasto-wisla.webp';
import miastoMariacki from '../../../assets/photos/miasto-mariacki.webp';
import miastoWawel from '../../../assets/photos/miasto-wawel.webp';
import ofertaLemoniada from '../../../assets/photos/oferta-lemoniada.webp';
import ofertaCiasto from '../../../assets/photos/oferta-ciasto.webp';
import type { MediaRef, Photo } from '../../contract';

const FILES = {
  'kawiarnia-1': kawiarnia1,
  'kawiarnia-2': kawiarnia2,
  'piekarnia-1': piekarnia1,
  'piekarnia-2': piekarnia2,
  'wieczor-1': wieczor1,
  'wieczor-2': wieczor2,
  'ramen-1': ramen1,
  'ramen-2': ramen2,
  'pizza-1': pizza1,
  'pizza-2': pizza2,
  'lody-1': lody1,
  'lody-2': lody2,
  'winyle-1': winyle1,
  'winyle-2': winyle2,
  'ksiazki-1': ksiazki1,
  'ksiazki-2': ksiazki2,
  'burger-1': burger1,
  'burger-2': burger2,
  'ogrod-1': ogrod1,
  'ogrod-2': ogrod2,
  'scena-1': scena1,
  'scena-2': scena2,
  'ceramika-1': ceramika1,
  'ceramika-2': ceramika2,
  'wydarzenie-koncert': wydarzenieKoncert,
  'wydarzenie-targ': wydarzenieTarg,
  'wydarzenie-film': wydarzenieFilm,
  'wydarzenie-warsztat': wydarzenieWarsztat,
  'miasto-panorama': miastoPanorama,
  'miasto-wisla': miastoWisla,
  'miasto-mariacki': miastoMariacki,
  'miasto-wawel': miastoWawel,
  'oferta-lemoniada': ofertaLemoniada,
  'oferta-ciasto': ofertaCiasto,
};
export type SampleId = keyof typeof FILES;

const PREFIX = 'sample/';
export function sampleUrl(ref: MediaRef): string | null {
  // The website reads this seed as well, and there a picture import is an object, not an address.
  const file: unknown = ref.startsWith(PREFIX) ? FILES[ref.slice(PREFIX.length) as SampleId] : null;
  return typeof file === 'string' ? file : null;
}

export function samplePhoto(id: SampleId): Photo {
  const file = list.find((one) => one.id === id);
  if (!file) throw new Error(`no sample photo ${id}`);
  return { id: `photo-${id}`, ref: PREFIX + id, width: file.w, height: file.h, color: file.dominant, focal: file.focal };
}
