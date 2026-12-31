/** What the planner has been told: from the words, from the knob, from the tiles. All of it becomes one `PlanRequest`. */
import type { Currency, DateKey, InterestId, Mood, Pace, PlanDraft, PlanRequest, PlanWho } from '../../api/contract';
import { PLANNER } from '../../config/business';
import { lengthOf, peopleOf, plusDays, shortsOf } from './days';
import { anchored, clockOf, minutesOf, refOf } from './times';
import type { Understood } from './understand';

/** Whole złoty or euro on the knob; after the last one there is no limit. */
export const SUMS: Record<Currency, readonly number[]> = {
  PLN: [0, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 180, 200, 250, 300, 350, 400, 500, 600, 800, 1000, 1500, 2000, 3000, 5000],
  EUR: [0, 5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 100, 120, 150, 200, 250, 300, 400, 500, 700, 1000, 1500],
};
/** Oszczędnie, wygodnie, na bogato, bez limitu. */
export const TIERS: Record<Currency, readonly (number | null)[]> = { PLN: [50, 150, 300, null], EUR: [15, 50, 100, null] };
export const stepOf = (sums: readonly number[], sum: number | null): number =>
  sum === null ? sums.length : sums.reduce((best, one, i) => (Math.abs(one - sum) < Math.abs(sums[best]! - sum) ? i : best), 0);

/** How long: a few hours, or days in a row. One scale, so one knob. */
export const LENGTHS: readonly ({ hours: number } | { days: number })[] = [
  ...[2, 3, 4, 5, 6, 8, 10].map((hours) => ({ hours })), ...PLANNER.quickDays.filter((days) => days > 1).map((days) => ({ days })), { days: PLANNER.maxDays },
];
const WHOLE = LENGTHS.findIndex((one) => 'hours' in one && one.hours === 10);
/** A trip begins and ends each day like this. */
const TRIP = { from: '10:00', to: '21:00' } as const;
const QUARTER = 15;
const DAY = 1440;
/** Later than this nobody starts today. */
const LATE = 21 * 60 + 30;
export const MOST_PEOPLE = 30;

export interface Money { sum: number | null; people: number; each: boolean }
export interface Asked extends Money {
  who: PlanWho | null;
  date: DateKey;
  /** Minutes from midnight. `null` = as soon as possible today, at six in the evening another day. */
  start: number | null;
  long: number;
  moods: readonly Mood[];
  /** `null` = the ones from the profile. */
  interests: readonly InterestId[] | null;
  pace: Pace;
}

export const whoOf = (people: number): PlanWho => (people === 1 ? 'solo' : people === 2 ? 'pair' : 'crew');
export const perPerson = ({ sum, people, each }: Money): number | null => (sum === null ? null : Math.floor((each ? sum : sum / Math.max(1, people)) * 100));
/** The same money said the other way: 60 for one is 120 for two. */
export const turned = (money: Money, each: boolean): number | null => (money.sum === null || money.each === each ? money.sum : Math.round(each ? money.sum / money.people : money.sum * money.people));

export const firstAsked = (money: Money, today: DateKey, minute: number): Asked =>
  ({ ...money, who: null, date: minute < LATE ? today : plusDays(today, 1), start: null, long: 2, moods: [], interests: null, pace: 'normal' });

const nearestHours = (hours: number) => LENGTHS.reduce((best, one, i) => ('hours' in one && Math.abs(one.hours - hours) < Math.abs((LENGTHS[best] as { hours: number }).hours - hours) ? i : best), 0);
const nearestDays = (days: number) => {
  const at = LENGTHS.findIndex((one) => 'days' in one && one.days >= days);
  return days <= 1 ? WHOLE : at < 0 ? LENGTHS.length - 1 : at;
};

/** New words move only what they speak about, and only when they say something else than a moment ago: the knob may have been turned since. */
export function heard(now: Understood, was: Understood, asked: Asked, today: DateKey, currency: Currency): Asked {
  const next = { ...asked };
  const fresh = <K extends keyof Understood>(key: K): boolean => now[key] !== undefined && now[key] !== was[key];
  // Sixty euro are not sixty złoty: the planner says so instead of guessing the rate, and forgets the number read a letter ago.
  const other = now.coin !== undefined && now.coin !== currency;
  if (other && was.coin !== now.coin) next.sum = TIERS[currency][1]!;
  if (fresh('sum') && !other) next.sum = now.sum === -1 ? TIERS[currency][0]! : now.sum!;
  if (fresh('each')) next.each = now.each!;
  if (fresh('people')) next.people = now.people!;
  if (fresh('who')) {
    next.who = now.who!;
    if (now.people === undefined) next.people = PLANNER.who[now.who!].people;
  }
  if (fresh('date')) next.date = now.date!;
  if (fresh('part')) {
    next.start = minutesOf(PLANNER.parts[now.part!].from);
    if (now.part === 'day' && !now.hours && !now.days) next.long = WHOLE;
  }
  if (now.from !== undefined && (fresh('from') || fresh('part'))) next.start = now.from;
  if (fresh('hours')) next.long = nearestHours(now.hours!);
  if (fresh('days')) next.long = nearestDays(now.days!);
  if (fresh('pace')) next.pace = now.pace!;
  if (next.date < today) next.date = today;
  const swap = <T,>(all: readonly T[], before: readonly T[], after: readonly T[]) => [...all.filter((one) => !before.includes(one) || after.includes(one)), ...after.filter((one) => !all.includes(one))];
  next.moods = swap(asked.moods, was.moods, now.moods);
  if (now.interests.length || was.interests.length) next.interests = swap(asked.interests ?? [], was.interests, now.interests);
  if (!next.interests?.length && asked.interests === null) next.interests = null;
  return next;
}

/** The hours that come out of it. A start that has already passed today is „teraz”. */
export function hoursFor({ date, start, long }: Pick<Asked, 'date' | 'start' | 'long'>, today: DateKey, minute: number): { date: DateKey; from: number; to: number; days: number; now: boolean } {
  const length = LENGTHS[long]!;
  const soon = Math.ceil((minute + 5) / QUARTER) * QUARTER;
  const wanted = start ?? (date === today ? (minute < 9 * 60 ? 10 * 60 : soon) : 18 * 60);
  const late = date === today && wanted < soon;
  if ('days' in length) {
    // Too little of today is left for a first day of a trip.
    const first = date === today && soon > minutesOf(TRIP.to) - 120 ? plusDays(date, 1) : date;
    const from = first === today ? Math.max(start ?? 0, minutesOf(TRIP.from), soon) : (start ?? minutesOf(TRIP.from));
    return { date: first, from: Math.min(from, minutesOf(TRIP.to) - 120), to: minutesOf(TRIP.to), days: length.days, now: first === today && from === soon };
  }
  const from = late ? soon : wanted;
  if (from >= DAY) return { date: plusDays(date, 1), from: from - DAY, to: (from + length.hours * 60) % DAY, days: 1, now: false };
  return { date, from, to: (from + length.hours * 60) % DAY, days: 1, now: from === soon && date === today };
}

export function requestOf(asked: Asked, today: DateKey, minute: number, seed: number, town?: string): PlanRequest {
  const { date, from, to, days } = hoursFor(asked, today, minute);
  return {
    date, from: days > 1 ? TRIP.from : clockOf(from), to: clockOf(to), ...(days > 1 && { days, ...(from !== minutesOf(TRIP.from) && { firstFrom: clockOf(from) }) }),
    who: asked.who ?? whoOf(asked.people), people: asked.people, moods: [...asked.moods], ...(asked.interests && { interests: [...asked.interests] }),
    pace: asked.pace, budgetGrosze: perPerson(asked), start: null, seed, ...(town && { town }),
  };
}

/** „Zmień” on a plan that came from somewhere else: the questions stand as it was made. */
export function askedOf(request: PlanRequest, each: boolean): Asked {
  const people = peopleOf(request);
  const days = lengthOf(request);
  const from = minutesOf(request.firstFrom ?? request.from);
  const hours = ((minutesOf(request.to) - minutesOf(request.from) + DAY - 1) % DAY + 1) / 60;
  return {
    sum: request.budgetGrosze === null ? null : Math.round((request.budgetGrosze / 100) * (each ? 1 : people)), each, people, who: request.who ?? null, date: request.date, start: from,
    long: days > 1 ? nearestDays(days) : nearestHours(hours), moods: request.moods, interests: request.interests ?? null, pace: request.pace,
  };
}

/** What the screen of a fresh plan needs to be drawn again. */
export const draftOf = (draft: PlanDraft, name: string) => ({ request: anchored(draft), stops: draft.stops.map(({ place }) => refOf(place)), name, shorts: shortsOf(draft) });

/** What was asked last, for „Zmień”: the planner opens as it was left. */
export interface Left { text: string; asked: Asked }
let left: Left | null = null;
export const leave = (next: Left | null): void => { left = next; };
export const pickUp = (): Left | null => left;
