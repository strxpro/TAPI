/**
 * Films of the demo. A film is megabytes, and the notes of the phone are texts read at every start, so it lies in the
 * database of the web view instead: as bytes, because some web views forget the files they were given as a `Blob`.
 */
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
