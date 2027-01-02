/** The sum on the knob, kept on this phone. */
import type { Currency, GoesWith } from '../../api/contract';
import { PLANNER } from '../../config/business';
import { storage } from '../../feel/bridge';
import { MOST_PEOPLE, type Money } from './asked';

/* The same note as under „Plan na dziś” of the city: the knob stands where it was left, wherever it is. */
const KEY = 'city.budget';
const FIRST: Record<Currency, number> = { PLN: 120, EUR: 40 };
/** „Z kim najczęściej wychodzisz?”: with that many people the first question begins, until somebody turns the knob. */
const COMPANY: Record<GoesWith, number> = { alone: PLANNER.who.solo.people, partner: PLANNER.who.pair.people, friends: PLANNER.who.crew.people, family: PLANNER.who.crew.people, work: PLANNER.who.crew.people };
export function readMoney(currency: Currency, goesWith?: GoesWith | null): Money {
  try {
    const kept = JSON.parse(storage.get(`${KEY}.${currency}`) ?? 'null') as Partial<Money> | null;
    if (kept && (kept.sum === null || typeof kept.sum === 'number') && typeof kept.people === 'number') return { sum: kept.sum, people: Math.min(MOST_PEOPLE, Math.max(1, kept.people)), each: kept.each !== false };
  } catch { /* somebody else’s value */ }
  return { sum: FIRST[currency], people: goesWith ? COMPANY[goesWith] : 2, each: true };
}
export const keepMoney = (currency: Currency, { sum, people, each }: Money): void => void storage.set(`${KEY}.${currency}`, JSON.stringify({ sum, people, each })).catch(() => undefined);
