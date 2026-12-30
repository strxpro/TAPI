import { useSyncExternalStore } from 'react';

const listen = (change: () => void) => {
  window.addEventListener('resize', change);
  return () => window.removeEventListener('resize', change);
};
/** A small phone: the screen keeps only what has to be answered, and lays it in rows. */
export const useShort = (): boolean => useSyncExternalStore(listen, () => window.innerHeight < 720);
