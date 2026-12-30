/**
 * The guest's own accent: Las, Kobalt, Glina or Śliwka. Kept on the phone, put on before the first picture.
 *
 *   const accent = useAccent();          what is worn now
 *   chooseAccent('glina');               wears it at once and remembers
 *
 * The names and colours are `ACCENTS` of `theme`. Business and admin keep their own.
 */
import { useSyncExternalStore } from 'react';
import { storage } from '../feel/bridge';
import { ACCENTS, setAccent, type Accent } from '../theme';

const KEY = 'shell.accent';
export const ACCENT_NAMES = Object.keys(ACCENTS) as Accent[];

const known = (value: string | null): Accent => ACCENT_NAMES.find((name) => name === value) ?? 'las';
let chosen: Accent = known(storage.get(KEY));
const listeners = new Set<() => void>();

export const accent = (): Accent => chosen;
export const wearAccent = (): void => setAccent(chosen);

export function chooseAccent(next: Accent): void {
  if (next === chosen) return;
  chosen = next;
  void storage.set(KEY, next === 'las' ? null : next).catch(() => {});
  setAccent(next);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useAccent = (): Accent => useSyncExternalStore(subscribe, accent);
