import 'server-only';
import type { StaticImageData } from 'next/image';
import type { MediaRef, Photo } from '@tapi/api/contract';
import { SAMPLE_PHOTOS } from './data/samplePhotos';
import { database, siteUrl } from './env';

/** The name of a sample photo: "sample/pizza-1" → "pizza-1". */
export const sampleName = (ref: MediaRef): string => ref.split('/').pop()?.replace(/\.\w+$/, '') ?? '';

/** Pictures of the real places of our list (src/view/assets/lokale). They come with their town, see data/demo.ts. */
const listed = new Map<string, StaticImageData>();
export function keepListed(files: Record<string, unknown>): void {
  for (const [name, file] of Object.entries(files)) if (file && typeof file === 'object' && 'src' in file) listed.set(`listed/${name}`, file as StaticImageData);
}

/** An address `next/image` can fetch. `null` = not ours to show here (private files, files that are gone). */
export function photoSource(photo: Photo | null): string | StaticImageData | null {
  if (!photo) return null;
  if (photo.ref.startsWith('sample/')) return SAMPLE_PHOTOS[sampleName(photo.ref)] ?? null;
  if (photo.ref.startsWith('listed/')) return listed.get(photo.ref) ?? null;
  if (photo.ref.startsWith('public/') && database) return `${database.url}/storage/v1/object/${photo.ref.split('/').map(encodeURIComponent).join('/')}`;
  return null;
}

/** A full address for link previews and search engines. */
export function absolutePhoto(photo: Photo): string | null {
  const source = photoSource(photo);
  if (!source) return null;
  return typeof source === 'string' ? source : `${siteUrl}${source.src}`;
}

/** Opens the maps app of the phone, or Google Maps in a browser. Our own coordinates, nothing is read from Google. */
export const mapLink = (lat: number, lng: number): string => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
