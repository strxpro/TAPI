/** Which photographs from the net (`config/foto.ts`) can be shown now. Without a connection a screen shows what it has, not empty frames. */
import { useCallback, useSyncExternalStore } from 'react';
import { isFoto } from '../config/foto';

/** `true` = it was on the screen, a number = when it did not come. */
const known = new Map<string, true | number>();
const AGAIN_MS = 60_000;
const watching = new Set<() => void>();
let turn = 0;
const tell = () => {
  turn += 1;
  for (const one of [...watching]) one();
};
const back = () => {
  for (const [ref, last] of known) if (last !== true) known.delete(ref);
  tell();
};

export function noteFoto(ref: string | null, came: boolean): void {
  if (!ref || !isFoto(ref)) return;
  known.set(ref, came || Date.now());
  if (!came) tell();
}
function reach(ref: string): boolean {
  const last = known.get(ref);
  return !isFoto(ref) || last === true || (navigator.onLine !== false && (last === undefined || Date.now() - last > AGAIN_MS));
}
function watch(changed: () => void): () => void {
  if (!watching.size) {
    window.addEventListener('online', back);
    window.addEventListener('offline', tell);
  }
  watching.add(changed);
  return () => {
    watching.delete(changed);
    if (watching.size) return;
    window.removeEventListener('online', back);
    window.removeEventListener('offline', tell);
  };
}

/** Says of a photograph whether it can be shown. The answer is a new function when it may have changed. */
export function useReach(): (photo: { ref: string } | null | undefined) => boolean {
  const now = useSyncExternalStore(watch, () => turn);
  return useCallback((photo) => now >= 0 && Boolean(photo && reach(photo.ref)), [now]);
}
