/** How big the letters are: every size in the app is in rem, so the root carries it. Kept on the phone. */
import { useSyncExternalStore } from 'react';
import { storage } from '../../feel/bridge';

const KEY = 'shell.letters';
export const LETTERS = { normal: 100, big: 115, huge: 130 } as const;
export type Letters = keyof typeof LETTERS;

const saved = storage.get(KEY);
let chosen: Letters = saved === 'big' || saved === 'huge' ? saved : 'normal';
const listeners = new Set<() => void>();
const wear = () => void (document.documentElement.style.fontSize = chosen === 'normal' ? '' : `${LETTERS[chosen]}%`);
/** At the start, before the first picture. */
export const wearLetters = (): void => void (chosen !== 'normal' && wear());

export function chooseLetters(next: Letters): void {
  if (next === chosen) return;
  chosen = next;
  void storage.set(KEY, next === 'normal' ? null : next).catch(() => {});
  wear();
  // What measures words looks again.
  window.dispatchEvent(new Event('resize'));
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useLetters = (): Letters => useSyncExternalStore(subscribe, () => chosen);
