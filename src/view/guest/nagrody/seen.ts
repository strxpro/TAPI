import { useEffect, useState } from 'react';

/** The balance somebody has already looked at in this visit. Only in memory: signing out must leave nothing behind. */
const looked = new Map<string, number>();

/** A tap has just told the balance from before it; a later look at the points starts from there. */
export const noteBefore = (personId: string, balance: number): void => {
  if (!looked.has(personId)) looked.set(personId, balance);
};
/** Where the number starts from: nothing happened = it is simply there. */
export const lookedAt = (personId: string): number | undefined => looked.get(personId);

/**
 * The value as this screen has shown it: a screen under another one or in another tab waits with its news until
 * somebody comes back. Otherwise the number runs, and the hand feels it land, where nobody can see it.
 */
export function useShown(value: number, active: boolean): number {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (active) setShown(value);
  }, [value, active]);
  return shown;
}
export const useLooked = (personId: string | undefined, shown: number): void => {
  useEffect(() => {
    if (personId) looked.set(personId, shown);
  }, [personId, shown]);
};
