import { useSyncExternalStore } from 'react';

const listen = (change: () => void) => {
  window.addEventListener('resize', change);
  return () => window.removeEventListener('resize', change);
};
/** Letters made bigger in the system take the same room as a smaller phone would. */
const letters = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
/** A small phone: the screen keeps only what has to be answered, and lays it in rows. */
export const useShort = (): boolean => useSyncExternalStore(listen, () => window.innerHeight / letters() < 720);
/** No room for a weekday and a month in one line beside a button. */
export const useNarrow = (): boolean => useSyncExternalStore(listen, () => window.innerWidth / letters() < 350);
/** How much bigger the letters are than usual: a block with a fixed height grows with its words. */
export const useLetters = (): number => useSyncExternalStore(listen, letters);
