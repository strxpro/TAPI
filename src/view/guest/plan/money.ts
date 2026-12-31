/** The sum on the knob, kept on this phone. */
import type { Currency } from '../../api/contract';
import { storage } from '../../feel/bridge';
import { MOST_PEOPLE, type Money } from './asked';

/* The same note as under „Plan na dziś” of the city: the knob stands where it was left, wherever it is. */
const KEY = 'city.budget';
const FIRST: Record<Currency, number> = { PLN: 120, EUR: 40 };
export function readMoney(currency: Currency): Money {
  try {
    const kept = JSON.parse(storage.get(`${KEY}.${currency}`) ?? 'null') as Partial<Money> | null;
    if (kept && (kept.sum === null || typeof kept.sum === 'number') && typeof kept.people === 'number') return { sum: kept.sum, people: Math.min(MOST_PEOPLE, Math.max(1, kept.people)), each: kept.each !== false };
  } catch { /* somebody else’s value */ }
  return { sum: FIRST[currency], people: 2, each: true };
}
export const keepMoney = (currency: Currency, { sum, people, each }: Money): void => void storage.set(`${KEY}.${currency}`, JSON.stringify({ sum, people, each })).catch(() => undefined);
