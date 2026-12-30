import 'server-only';
import type { StaticImageData } from 'next/image';
import type { MediaRef, Photo } from '@tapi/api/contract';
import { SAMPLE_PHOTOS } from './data/samplePhotos';
import { database, siteUrl } from './env';

/** The file name without folders and extension: "asset/photos/pizza-1.webp" → "pizza-1". */
export const sampleName = (ref: MediaRef): string => ref.split('/').pop()?.replace(/\.\w+$/, '') ?? '';

/** An address `next/image` can fetch. `null` = not ours to show here (private files, files that are gone). */
export function photoSource(photo: Photo | null): string | StaticImageData | null {
  if (!photo) return null;
  if (photo.ref.startsWith('asset/')) return SAMPLE_PHOTOS[sampleName(photo.ref)] ?? null;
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
