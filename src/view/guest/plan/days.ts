/**
 * A plan of many days as plain lists: stops and whole days move, come and go, and the money is counted. Nothing here asks
 * the server; after every change `plans.fit` says the new hours. The list always goes day by day, as the server wants it.
 */
import { PLANNER } from '../../config/business';
import type { Currency, DateKey, Grosze, HHmm, PlanDay, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../api/contract';

export interface Trip {
  request: PlanRequest;
  refs: readonly PlanPlaceRef[];
}

export const lengthOf = ({ days = 1 }: PlanRequest): number => days;
/** Three days are two nights. */
export const nightsOf = (request: PlanRequest): number => lengthOf(request) - 1;
export const dayOf = ({ day = 0 }: PlanPlaceRef): number => day;
export const plusDays = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Day 0 is not written down, so an old plan and a new one look the same. */
export const onDay = ({ day: _, ...ref }: PlanPlaceRef, day: number): PlanPlaceRef => (day ? { ...ref, day } : ref);
export const ofDay = (refs: readonly PlanPlaceRef[], day: number): PlanPlaceRef[] => refs.filter((ref) => dayOf(ref) === day);
export const isFull = (refs: readonly PlanPlaceRef[], day: number): boolean => ofDay(refs, day).length >= PLANNER.maxStops;
/** Where in the whole list the `nth` stop of a day stands, or would stand. What `plans.swaps` and `plans.options` call `index`. */
export function indexOf(refs: readonly PlanPlaceRef[], day: number, nth: number): number {
  const before = refs.filter((ref) => dayOf(ref) < day).length;
  return before + Math.max(0, Math.min(nth, ofDay(refs, day).length));
}
/** The same list says the same thing. For „is anything changed”. */
export const signOf = (refs: readonly PlanPlaceRef[]): string => refs.map((ref) => `${dayOf(ref)}/${ref.type}:${ref.id}`).join();

const put = <T>(list: readonly T[], at: number, one: T): T[] => [...list.slice(0, at), one, ...list.slice(at)];
const same = (a: PlanPlaceRef, b: PlanPlaceRef): boolean => a.type === b.type && a.id === b.id;

/** Adds a stop as the `nth` of a day, the last one without it. The same list comes back when the day is full or it is there already. */
export function added(refs: readonly PlanPlaceRef[], ref: PlanPlaceRef, day: number, nth = Infinity): readonly PlanPlaceRef[] {
  if (isFull(refs, day) || refs.some((one) => same(one, ref))) return refs;
  return put(refs, indexOf(refs, day, nth), onDay(ref, day));
}
/** Moves a stop to another place in its day or in another day. An event has its own hour: on another day it would be marked as closed. */
export function carried(refs: readonly PlanPlaceRef[], index: number, day: number, nth = Infinity): readonly PlanPlaceRef[] {
  const ref = refs[index];
  if (!ref || (dayOf(ref) !== day && isFull(refs, day))) return refs;
  const rest = refs.filter((_, i) => i !== index);
  return put(rest, indexOf(rest, day, nth), onDay(ref, day));
}

const reordered = (refs: readonly PlanPlaceRef[], days: number, newDay: (day: number) => number | null): PlanPlaceRef[] => {
  const lists = Array.from({ length: days }, (): PlanPlaceRef[] => []);
  for (const ref of refs) {
    const day = newDay(dayOf(ref));
    if (day !== null) lists[day]?.push(onDay(ref, day));
  }
  return lists.flat();
};
/** A whole day goes to another date; the days between make room for it. The hours of arrival and departure stay with the dates. */
export function dayCarried({ request, refs }: Trip, from: number, to: number): Trip {
  const order = Array.from({ length: lengthOf(request) }, (_, day) => day);
  const [one] = order.splice(from, 1);
  if (one === undefined || to < 0 || to > order.length) return { request, refs };
  order.splice(to, 0, one);
  return { request, refs: reordered(refs, order.length, (day) => order.indexOf(day)) };
}
/** One day less: its stops go away and the next days come a date earlier. */
export function dayDropped({ request, refs }: Trip, day: number): Trip {
  const days = lengthOf(request) - 1;
  if (days < 1 || day < 0 || day > days) return { request, refs };
  return { request: withDays(request, days), refs: reordered(refs, days, (one) => (one === day ? null : one > day ? one - 1 : one)) };
}
/** One empty day more at the end, for `plans.refill` or for adding by hand. */
export const dayAdded = ({ request, refs }: Trip): Trip =>
  lengthOf(request) >= PLANNER.maxDays ? { request, refs } : { request: withDays(request, lengthOf(request) + 1), refs };

/** Another length. One day alone has one pair of hours. */
export function withDays({ days: _, firstFrom, lastTo, ...request }: PlanRequest, days: number): PlanRequest {
  if (days <= 1) return { ...request, from: firstFrom ?? request.from, to: lastTo && lastTo > (firstFrom ?? request.from) ? lastTo : request.to };
  return { ...request, days, ...(firstFrom && { firstFrom }), ...(lastTo && { lastTo }) };
}

/** „8–10 stycznia”, „30 stycznia – 2 lutego”: `say` writes one date in the language of the phone. */
export function spanOf(date: DateKey, days: number, say: (date: DateKey) => string): string {
  const end = plusDays(date, days - 1);
  const last = say(end);
  if (days <= 1) return last;
  return date.slice(0, 7) === end.slice(0, 7) && /^\d/.test(last) ? `${Number(date.slice(8))}–${last}` : `${say(date)} – ${last}`;
}

export interface DayTab {
  day: number;
  date: DateKey;
  stops: number;
  costGrosze: Grosze;
  /** Not every price of that day is known: „co najmniej …”, or „sprawdź cenę” when the cost is 0. */
  partly: boolean;
  short: PlanDay['short'];
  full: boolean;
}
/**
 * The planner has laid its best and most of a big sum is still there: more money would lay the same. Then the screen says so,
 * because a plan that does not move under the knob looks broken. All sums for one person.
 */
export function isPlenty({ budgetGrosze, days = 1 }: PlanRequest, stops: readonly PlanStop[], shorts: readonly PlanDay['short'][], currency: Currency): boolean {
  if (budgetGrosze === null || !stops.length || shorts.includes('budget')) return false;
  const spent = stops.reduce((all, { costGrosze }) => all + (costGrosze ?? 0), 0);
  return budgetGrosze >= PLANNER.purse[currency][2] * days && spent * 2 <= budgetGrosze;
}
/** For the tabs over the timeline. `shorts` = what `plans.generate` said, because `plans.fit` no longer knows it. */
export const tabsOf = (draft: PlanDraft, shorts: Shorts = {}): DayTab[] =>
  (draft.days ?? []).map(({ day, date, stops, costGrosze, short }) => ({
    day, date, stops, costGrosze, short: short ?? shorts[day] ?? null, full: stops >= PLANNER.maxStops,
    partly: draft.stops.some((stop) => dayOf(stop.place) === day && stop.costGrosze === null),
  }));

export type Shorts = Readonly<Record<number, PlanDay['short']>>;
export const shortsOf = ({ days = [] }: PlanDraft): Shorts => Object.fromEntries(days.flatMap(({ day, short }) => (short ? [[day, short]] : [])));
/**
 * „Na tyle dni nie mamy jeszcze miejsc”: `from` = the first day that stayed empty for want of places, `empty` = how many such
 * days there are, `thin` = how many got something, but less than the pace asks for. `null` = there was enough.
 */
export function gapOf(days: readonly Pick<PlanDay, 'day' | 'stops' | 'short'>[]): { from: number | null; empty: number; thin: number } | null {
  const short = days.filter((one) => one.short === 'places');
  const empty = short.filter(({ stops }) => stops === 0);
  return short.length ? { from: empty[0]?.day ?? null, empty: empty.length, thin: short.length - empty.length } : null;
}

export interface Money {
  /** For one person, all days. `null` = no limit. */
  budgetGrosze: Grosze | null;
  spentGrosze: Grosze;
  /** Below zero = over the budget. */
  leftGrosze: Grosze | null;
  over: boolean;
  /** 0–1 for the bar. */
  part: number;
  budgetPerDayGrosze: Grosze | null;
  spentPerDayGrosze: Grosze;
  people: number;
  /** The same for everybody together. */
  groupGrosze: Grosze;
  /** Stops without a known price: say „co najmniej”. */
  unknown: number;
}
export function moneyOf({ request, costGrosze, stops }: PlanDraft): Money {
  const { budgetGrosze } = request;
  const days = lengthOf(request);
  const people = peopleOf(request);
  return {
    budgetGrosze, spentGrosze: costGrosze, leftGrosze: budgetGrosze === null ? null : budgetGrosze - costGrosze,
    over: budgetGrosze !== null && costGrosze > budgetGrosze,
    part: budgetGrosze === null ? 0 : budgetGrosze <= 0 ? Number(costGrosze > 0) : Math.min(1, costGrosze / budgetGrosze),
    budgetPerDayGrosze: budgetGrosze === null ? null : perDay(budgetGrosze, days), spentPerDayGrosze: perDay(costGrosze, days),
    people, groupGrosze: costGrosze * people, unknown: stops.filter((stop) => stop.costGrosze === null).length,
  };
}
export const peopleOf = ({ people, who }: PlanRequest): number => people ?? (who ? PLANNER.who[who].people : 1);
/** To whole złoty, so „to 133 zł na dzień” and not 133,33. */
export const perDay = (grosze: Grosze, days: number): Grosze => Math.round(grosze / Math.max(1, days) / 100) * 100;

export type PartOfDay = 'morning' | 'afternoon' | 'evening';
/** What to write over a stop: rano, po południu, wieczorem. The small hours still belong to the evening. */
export const partOf = (time: HHmm): PartOfDay =>
  time < '05:00' || time >= PLANNER.parts.evening.from ? 'evening' : time < PLANNER.parts.afternoon.from ? 'morning' : 'afternoon';
