/** When the bottom bar stands and when it makes room. */
import { useEffect } from 'react';
import { stackOf, type Nav } from './router';

const claims = new Map<string, number>();
const faceless = new Map<string, number>();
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
 * Only the first screen of a tab has the bar under it; everything opened from it is a full screen by itself.
 * A tab that needs the whole screen for a moment (the scanner) says so: `useFullScreen(entryKey, scanning)`.
 */
export function useFullScreen(entryKey: string, on = true): void {
  useEffect(() => {
    if (!on) return;
    claim(claims, entryKey, 1);
    return () => claim(claims, entryKey, -1);
  }, [entryKey, on]);
}

/** A tab with the bar but without the face in the corner. */
export function useNoAvatar(entryKey: string, on = true): void {
  useEffect(() => {
    if (!on) return;
    claim(faceless, entryKey, 1);
    return () => claim(faceless, entryKey, -1);
  }, [entryKey, on]);
}
export const hasAvatar = (key: string): boolean => !faceless.has(key);

export function navStands(nav: Nav, starting: boolean): boolean {
  const stack = stackOf(nav);
  return stack.length === 1 && !starting && !claims.has(stack[0]?.key ?? '');
}
