/**
 * Films of the demo. A film is megabytes, and the notes of the phone are texts read at every start, so it lies in the
 * database of the web view instead: as bytes, because some web views forget the files they were given as a `Blob`.
 */
import { FILM } from '../../config/business';
import type { Film, MediaClient } from '../contract';
import { fail, invalid, newId, overLimit, type Ctx } from './context';

const NAME = 'tapi-demo';
const TABLE = 'films';

const base = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open(NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(TABLE);
    open.onsuccess = () => resolve(open.result);
    open.onerror = open.onblocked = () => reject(open.error ?? new Error('films: the database is busy'));
  });

async function inTable<T>(mode: IDBTransactionMode, work: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await base();
  try {
    return await new Promise<T>((resolve, reject) => {
      const deal = db.transaction(TABLE, mode);
      const asked = work(deal.objectStore(TABLE));
      deal.oncomplete = () => resolve(asked.result);
      deal.onerror = deal.onabort = () => reject(deal.error ?? new Error('films: not written'));
    });
  } finally {
    db.close();
  }
}

const urls = new Map<string, string>();

/** Rejects when the phone has no room. */
export async function keepFilm(ref: string, file: Blob): Promise<void> {
  const bytes = await file.arrayBuffer();
  await inTable('readwrite', (table) => table.put(bytes, ref));
}
export async function filmUrl(ref: string): Promise<string | null> {
  const known = urls.get(ref);
  if (known) return known;
  const bytes = await inTable<ArrayBuffer | undefined>('readonly', (table) => table.get(ref) as IDBRequest<ArrayBuffer | undefined>);
  if (!bytes) return null;
  const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
  urls.set(ref, url);
  return url;
}
export async function dropFilm(ref: string): Promise<void> {
  const url = urls.get(ref);
  if (url) URL.revokeObjectURL(url);
  urls.delete(ref);
  await inTable('readwrite', (table) => table.delete(ref));
}

type Upload = Parameters<MediaClient['uploadFilm']>;
interface Engine {
  context(): Ctx;
  transaction<T>(work: () => T): T;
}

/** The same limits as on the server, and the same refusals. */
export async function uploadFilm({ context, transaction }: Engine, file: Upload[0], { seconds, width, height, sound }: Upload[1], { onProgress, signal }: Upload[2] = {}): Promise<Film> {
  if (!(seconds > 0 && seconds <= FILM.seconds + 0.5)) return invalid('video', seconds > 0 ? 'too_long' : 'format');
  if (file.size > FILM.bytes) return invalid('video', 'too_big');
  const { me } = context();
  if (!me) return fail('not_signed_in', {});
  const kept = context().db.by('uploads', 'personId', me.id).filter(({ video }) => video).length;
  if (kept >= FILM.perDay) return overLimit('films', FILM.perDay);
  const film: Film = { ref: `film/story/${newId(context())}.mp4`, seconds, width, height, sound };
  await keepFilm(film.ref, file).catch(() => overLimit('films', kept));
  if (signal?.aborted) {
    await dropFilm(film.ref);
    throw new DOMException('stopped', 'AbortError');
  }
  onProgress?.(1);
  const ctx = context();
  transaction(() => ctx.db.put('uploads', { id: film.ref, personId: me.id, purpose: 'story', at: ctx.at, bytes: file.size, used: false, photo: null, video: film }));
  return film;
}
