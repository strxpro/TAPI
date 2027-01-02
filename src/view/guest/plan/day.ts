/** What the day is laid for: how much and for how many. Kept on the phone, so the button in „Odkrywaj” already says the sum. */
import type { Currency } from '../../api/contract';
import { PLANNER } from '../../config/business';
import { storage } from '../../feel/bridge';

/** What can be set, in whole złoty or euro; after the last one there is no limit. The planner lays for exactly these. */
export const SUMS = { PLN: PLANNER.rungs.PLN.map((grosze) => grosze / 100), EUR: PLANNER.rungs.EUR.map((cents) => cents / 100) } satisfies Record<Currency, readonly number[]>;
const FIRST: Record<Currency, number> = { PLN: 120, EUR: 40 };
const KEY = 'city.budget';
const MOST = 12;

export interface Day { sum: number | null; people: number; each: boolean }
export function readDay(currency: Currency): Day {
  try {
    const kept = JSON.parse(storage.get(`${KEY}.${currency}`) ?? 'null') as Partial<Day> | null;
    if (kept && (kept.sum === null || typeof kept.sum === 'number') && typeof kept.people === 'number') return { sum: kept.sum, people: Math.min(MOST, Math.max(1, kept.people)), each: kept.each !== false };
  } catch { /* somebody else’s value */ }
  return { sum: FIRST[currency], people: 2, each: true };
}
export const keepDay = (currency: Currency, day: Day): void => void storage.set(`${KEY}.${currency}`, JSON.stringify(day)).catch(() => undefined);
export const nearest = (sums: readonly number[], sum: number): number => sums.reduce((best, one, i) => (Math.abs(one - sum) < Math.abs((sums[best] ?? 0) - sum) ? i : best), 0);
