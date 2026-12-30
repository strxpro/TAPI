/** Without an account the server keeps nothing about seen stories, so this phone does. */
import { useSyncExternalStore } from 'react';
import type { Id, StoryRing } from '../../api/contract';
import { storage } from '../../feel/bridge';

const KEY = 'city.seen';
const MOST = 200;
const read = (): Id[] => {
  try {
    const kept: unknown = JSON.parse(storage.get(KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
};
let seen: readonly Id[] = read();
const listeners = new Set<() => void>();

/** True when it is new here. */
export function markSeen(id: Id): boolean {
  if (seen.includes(id)) return false;
  seen = [...seen, id].slice(-MOST);
  listeners.forEach((listener) => listener());
  void storage.set(KEY, JSON.stringify(seen)).catch(() => {});
  return true;
}

export const useSeen = (): readonly Id[] =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => seen);

export const isSeen = (ring: StoryRing, known: readonly Id[]): boolean => ring.stories.every((story) => story.seen || known.includes(story.id));
