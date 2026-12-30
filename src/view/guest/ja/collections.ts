import { useEffect, useMemo, useState } from 'react';
import type { Id } from '../../api/contract';
import { storage } from '../../feel/bridge';

/** Lists of saved places live on this phone only: the server has nowhere to keep them. */
export const COLLECTIONS = 'ja.collections.';
export const COLLECTION_NAME = 40;

export interface Collection {
  id: string;
  name: string;
  venues: Id[];
}

const isCollection = (one: unknown): one is Collection => {
  const it = one as Collection | null;
  return typeof it?.id === 'string' && typeof it.name === 'string' && Array.isArray(it.venues) && it.venues.every((id) => typeof id === 'string');
};
const read = (key: string): Collection[] => {
  try {
    const kept: unknown = JSON.parse(storage.get(key) ?? '[]');
    return Array.isArray(kept) ? kept.filter(isCollection) : [];
  } catch {
    return [];
  }
};

const listeners = new Set<() => void>();

export function useCollections(personId: Id) {
  const key = COLLECTIONS + personId;
  const [, again] = useState(0);
  useEffect(() => {
    const look = () => again((n) => n + 1);
    listeners.add(look);
    return () => void listeners.delete(look);
  }, []);
  const text = storage.get(key);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the text is what `read` looks at
  const all = useMemo(() => read(key), [key, text]);
  const write = (next: Collection[]) => {
    void storage.set(key, next.length ? JSON.stringify(next) : null).catch(() => {});
    for (const tell of listeners) tell();
  };
  return {
    all,
    add(name: string): string {
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      write([...read(key), { id, name, venues: [] }]);
      return id;
    },
    remove: (id: string) => write(read(key).filter((one) => one.id !== id)),
    restore: (one: Collection, at: number) => write(read(key).toSpliced(at, 0, one)),
    put: (id: string, venueId: Id, inside: boolean) =>
      write(read(key).map((one) => (one.id !== id ? one : { ...one, venues: inside ? [...one.venues.filter((v) => v !== venueId), venueId] : one.venues.filter((v) => v !== venueId) }))),
  };
}
