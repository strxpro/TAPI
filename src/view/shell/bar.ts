/** When the bottom bar makes room: never by itself, only for a screen that asks. */
import { useEffect } from 'react';
import { screenOn, type Nav } from './router';

const claims = new Map<string, number>();
const faceless = new Map<string, number>();
const crowded = new Map<string, number>();
const listeners = new Set<() => void>();
let version = 0;

export const subscribeNav = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const navVersion = (): number => version;

function claim(which: Map<string, number>, key: string, by: 1 | -1): void {
  const count = (which.get(key) ?? 0) + by;
  if (count > 0) which.set(key, count);
  else which.delete(key);
  version += 1;
  listeners.forEach((listener) => listener());
}

/**
 * The bar stands on every screen, over sheets and over the panel. Somebody who needs the whole glass for a moment
 * (the scanner) says so: `useFullScreen(entryKey, scanning)`. The keyboard covers it by itself.
 */
export function useFullScreen(entryKey: string, on = true): void {
  useEffect(() => {
    if (!on) return;
    claim(claims, entryKey, 1);
    return () => claim(claims, entryKey, -1);
  }, [entryKey, on]);
}

/** A tab without search and the face in the corner: only while it covers the whole glass, like the scanner. */
export function useNoAvatar(entryKey: string, on = true): void {
  useEffect(() => {
    if (!on) return;
    claim(faceless, entryKey, 1);
    return () => claim(faceless, entryKey, -1);
  }, [entryKey, on]);
}
export const hasAvatar = (key: string): boolean => !faceless.has(key);

/** A tab that is full of faces: mine in the corner would be one more. The search stays. */
export function useNoFace(entryKey: string): void {
  useEffect(() => {
    claim(crowded, entryKey, 1);
    return () => claim(crowded, entryKey, -1);
  }, [entryKey]);
}
export const hasFace = (key: string): boolean => hasAvatar(key) && !crowded.has(key);

export const isFull = (key: string): boolean => claims.has(key);

export const navStands = (nav: Nav, starting: boolean): boolean => !starting && !claims.has(screenOn(nav).key);
