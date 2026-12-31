/** The sample photographs, built into the app. Licence and sources: assets/photos/README.md. */
import list from '../../../assets/photos/photos.json';
import kawiarnia1 from '../../../assets/photos/kawiarnia-1.webp';
import kawiarnia2 from '../../../assets/photos/kawiarnia-2.webp';
import piekarnia1 from '../../../assets/photos/piekarnia-1.webp';
import wieczor1 from '../../../assets/photos/wieczor-1.webp';
import ramen1 from '../../../assets/photos/ramen-1.webp';
import pizza1 from '../../../assets/photos/pizza-1.webp';
import pizza2 from '../../../assets/photos/pizza-2.webp';
import lody1 from '../../../assets/photos/lody-1.webp';
import winyle1 from '../../../assets/photos/winyle-1.webp';
import ksiazki1 from '../../../assets/photos/ksiazki-1.webp';
import ksiazki2 from '../../../assets/photos/ksiazki-2.webp';
import burger1 from '../../../assets/photos/burger-1.webp';
import burger2 from '../../../assets/photos/burger-2.webp';
import ogrod1 from '../../../assets/photos/ogrod-1.webp';
import ogrod2 from '../../../assets/photos/ogrod-2.webp';
import scena1 from '../../../assets/photos/scena-1.webp';
import scena2 from '../../../assets/photos/scena-2.webp';
import wydarzenieTarg from '../../../assets/photos/wydarzenie-targ.webp';
import wydarzenieFilm from '../../../assets/photos/wydarzenie-film.webp';
import ofertaLemoniada from '../../../assets/photos/oferta-lemoniada.webp';
import ofertaCiasto from '../../../assets/photos/oferta-ciasto.webp';
import miastoMariacki from '../../../assets/photos/miasto-mariacki.webp';
import miastoWawel from '../../../assets/photos/miasto-wawel.webp';
import miastoWisla from '../../../assets/photos/miasto-wisla.webp';
import miastoPanorama from '../../../assets/photos/miasto-panorama.webp';
import miastoFlorianska from '../../../assets/photos/miasto-florianska.webp';
import wycinekKawa from '../../../assets/photos/wycinek-kawa.webp';
import wycinekCroissanty from '../../../assets/photos/wycinek-croissanty.webp';
import wycinekSwieca from '../../../assets/photos/wycinek-swieca.webp';
import wycinekRamen from '../../../assets/photos/wycinek-ramen.webp';
import wycinekPizza from '../../../assets/photos/wycinek-pizza.webp';
import wycinekLody from '../../../assets/photos/wycinek-lody.webp';
import wycinekPlyta from '../../../assets/photos/wycinek-plyta.webp';
import wycinekBurger from '../../../assets/photos/wycinek-burger.webp';
import wycinekTrabka from '../../../assets/photos/wycinek-trabka.webp';
import wycinekLemoniada from '../../../assets/photos/wycinek-lemoniada.webp';
import rzeczLody from '../../../assets/photos/rzecz-lody.webp';
import rzeczKawa from '../../../assets/photos/rzecz-kawa.webp';
import rzeczBurger from '../../../assets/photos/rzecz-burger.webp';
import rzeczLatarnia from '../../../assets/photos/rzecz-latarnia.webp';
import rzeczKsiazki from '../../../assets/photos/rzecz-ksiazki.webp';
import rzeczMariacki from '../../../assets/photos/rzecz-mariacki.webp';
import rzeczHortensje from '../../../assets/photos/rzecz-hortensje.webp';
import rzeczRower from '../../../assets/photos/rzecz-rower.webp';
import rzeczTort from '../../../assets/photos/rzecz-tort.webp';
import rzeczKapelusz from '../../../assets/photos/rzecz-kapelusz.webp';
import type { MediaRef, Photo, PhotoCut } from '../../contract';

const FILES = {
  'kawiarnia-1': kawiarnia1,
  'kawiarnia-2': kawiarnia2,
  'piekarnia-1': piekarnia1,
  'wieczor-1': wieczor1,
  'ramen-1': ramen1,
  'pizza-1': pizza1,
  'pizza-2': pizza2,
  'lody-1': lody1,
  'winyle-1': winyle1,
  'ksiazki-1': ksiazki1,
  'ksiazki-2': ksiazki2,
  'burger-1': burger1,
  'burger-2': burger2,
  'ogrod-1': ogrod1,
  'ogrod-2': ogrod2,
  'scena-1': scena1,
  'scena-2': scena2,
  'wydarzenie-targ': wydarzenieTarg,
  'wydarzenie-film': wydarzenieFilm,
  'oferta-lemoniada': ofertaLemoniada,
  'oferta-ciasto': ofertaCiasto,
  'miasto-mariacki': miastoMariacki,
  'miasto-wawel': miastoWawel,
  'miasto-wisla': miastoWisla,
  'miasto-panorama': miastoPanorama,
  'miasto-florianska': miastoFlorianska,
  'wycinek-kawa': wycinekKawa,
  'wycinek-croissanty': wycinekCroissanty,
  'wycinek-swieca': wycinekSwieca,
  'wycinek-ramen': wycinekRamen,
  'wycinek-pizza': wycinekPizza,
  'wycinek-lody': wycinekLody,
  'wycinek-plyta': wycinekPlyta,
  'wycinek-burger': wycinekBurger,
  'wycinek-trabka': wycinekTrabka,
  'wycinek-lemoniada': wycinekLemoniada,
  'rzecz-lody': rzeczLody,
  'rzecz-kawa': rzeczKawa,
  'rzecz-burger': rzeczBurger,
  'rzecz-latarnia': rzeczLatarnia,
  'rzecz-ksiazki': rzeczKsiazki,
  'rzecz-mariacki': rzeczMariacki,
  'rzecz-hortensje': rzeczHortensje,
  'rzecz-rower': rzeczRower,
  'rzecz-tort': rzeczTort,
  'rzecz-kapelusz': rzeczKapelusz,
};
type FileId = keyof typeof FILES;
export type SampleId = Exclude<FileId, `wycinek-${string}` | `rzecz-${string}`>;

const PREFIX = 'sample/';
export function sampleUrl(ref: MediaRef): string | null {
  // The website reads this seed as well, and there a picture import is an object, not an address.
  const file: unknown = ref.startsWith(PREFIX) ? FILES[ref.slice(PREFIX.length) as FileId] : null;
  return typeof file === 'string' ? file : null;
}

type Look = Pick<Photo, 'hue'> & { cut: { id: string; w: number; h: number; at?: PhotoCut['at'] } | null };

export function samplePhoto(id: SampleId): Photo {
  const file = list.photos.find((one) => one.id === id);
  if (!file) throw new Error(`no sample photo ${id}`);
  const { cut, hue } = file as unknown as Look;
  return {
    id: `photo-${id}`, ref: PREFIX + id, width: file.w, height: file.h, color: file.dominant, focal: file.focal, hue,
    // Left out for a thing from another picture: how it stands in the window is written in `kit/samples.ts`.
    ...(cut?.at ? { cut: { ref: PREFIX + cut.id, width: cut.w, height: cut.h, at: cut.at } } : cut ? {} : { cut: null }),
  };
}
