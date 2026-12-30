/**
 * The hours of a plan whose stops the guest has made longer or shorter. The server knows places, opening
 * hours and walks (`plans.fit`) and keeps the lengths chosen by hand (`stayMin`). Its answer is the skeleton,
 * and this file only moves minutes between the stops. The day keeps its length: what one gets, the next give.
 */
import { PLANNER } from '../../config/business';
import type { HHmm, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../api/contract';

export type Stays = Readonly<Record<string, number>>;
export interface Slot {
  key: string;
  stop: PlanStop;
  /** Minutes from midnight of the first day; after midnight it goes on past 1440. */
  from: number;
  to: number;
  /** The way here from the previous stop, in minutes. */
  walk: number;
  /** An event happens at its own time and does not give any of it away. */
  fixed: boolean;
}

/** Shorter than this is walking through. */
export const SHORTEST = 15;
export const STEP = 5;
const DAY = 1440;

export const keyOf = ({ type, id }: PlanPlaceRef): string => `${type}:${id}`;
export const refOf = ({ type, id }: PlanPlaceRef): PlanPlaceRef => ({ type, id });
/** What is saved: the place, and how long somebody wants to stay there when they chose it by hand. */
export const refsWith = (refs: readonly PlanPlaceRef[], stays: Stays): PlanPlaceRef[] =>
  refs.map((ref) => {
    const stayMin = stays[keyOf(ref)];
    return stayMin === undefined ? refOf(ref) : { ...refOf(ref), stayMin: Math.min(PLANNER.stayMax, Math.max(PLANNER.stayMin, Math.round(stayMin))) };
  });
export const staysOf = (stops: readonly { place: PlanPlaceRef }[]): Stays =>
  Object.fromEntries(stops.flatMap(({ place }) => (place.stayMin === undefined ? [] : [[keyOf(place), place.stayMin]])));
export const minutesOf = (time: HHmm): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const clockOf = (minutes: number): HHmm => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** The end of the day as the request has it. */
export const endOf = ({ from, to }: PlanRequest): number => minutesOf(to) + (minutesOf(to) <= minutesOf(from) ? DAY : 0);

/** What the server said, on one axis of minutes. */
export function slotsOf(draft: PlanDraft): Slot[] {
  let now = minutesOf(draft.request.from);
  const after = (time: HHmm): number => {
    let at = minutesOf(time);
    while (at < now) at += DAY;
    return (now = at);
  };
  return draft.stops.map((stop, i) => {
    const before = now;
    const from = after(stop.arrive);
    return { key: keyOf(stop.place), stop, from, to: after(stop.leave), walk: i ? from - before : 0, fixed: stop.place.type === 'event' };
  });
}

/** The same stops with the lengths chosen by hand. An event waits for its own hour. */
export function withStays(slots: readonly Slot[], stays: Stays): Slot[] {
  let free = slots[0]?.from ?? 0;
  return slots.map((slot, i) => {
    const from = i === 0 ? slot.from : slot.fixed ? Math.max(slot.from, free) : free + slot.walk;
    const long = slot.fixed ? slot.to - slot.from : (stays[slot.key] ?? slot.to - slot.from);
    free = from + long;
    return { ...slot, from, to: free };
  });
}

/**
 * One stop gets `wanted` minutes. The ones after it, up to the next event, share what is left in the same
 * proportions as now. The last one may take time only until the end of the day.
 */
export function stretch(slots: readonly Slot[], at: number, wanted: number, dayEnd: number): Stays {
  const slot = slots[at];
  const all: Record<string, number> = {};
  for (const one of slots) if (!one.fixed) all[one.key] = one.to - one.from;
  if (!slot || slot.fixed) return all;
  const next = slots.findIndex((one, i) => i > at && one.fixed);
  const followers = slots.slice(at + 1, next < 0 ? undefined : next);
  const now = slot.to - slot.from;
  const theirs = followers.reduce((sum, one) => sum + one.to - one.from, 0);
  const wall = next < 0 ? Math.max(dayEnd, slots.at(-1)?.to ?? dayEnd) : (slots[next]?.from ?? dayEnd) - (slots[next]?.walk ?? 0);
  const last = followers.at(-1) ?? slot;
  /** Time nobody uses yet, before the wall. Only a stop without followers takes it. */
  const spare = followers.length ? 0 : Math.max(0, wall - last.to);
  const most = now + spare + Math.max(0, theirs - followers.length * SHORTEST);
  const own = Math.round(Math.max(SHORTEST, Math.min(most, wanted)) / STEP) * STEP;
  all[slot.key] = own;
  let rest = theirs - (own - now);
  let share = theirs;
  followers.forEach((one, i) => {
    const long = one.to - one.from;
    const left = followers.length - i - 1;
    const part = left === 0 ? rest : Math.round(((rest * long) / Math.max(1, share)) / STEP) * STEP;
    all[one.key] = Math.max(SHORTEST, Math.min(part, rest - left * SHORTEST));
    rest -= all[one.key] ?? 0;
    share -= long;
  });
  return all;
}

/** `list` with one element moved. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [one] = next.splice(from, 1);
  if (one !== undefined) next.splice(to, 0, one);
  return next;
}

const nextDay = (date: string): string => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * A plan for today starts now and not when the evening did. The first arrival becomes the beginning, so
 * counting the times again after a change does not send anybody back in time.
 */
export function anchored(draft: PlanDraft): PlanRequest {
  const { request } = draft;
  const [first] = draft.stops;
  if (!first) return { ...request, start: null };
  const overnight = minutesOf(first.arrive) < minutesOf(request.from);
  return { ...request, start: null, from: first.arrive, date: overnight ? nextDay(request.date) : request.date };
}

/** The question "is it open from here to there", put as a day with one stop. */
export function askAbout(request: PlanRequest, slot: Slot, from: number): { request: PlanRequest; stops: PlanPlaceRef[] } {
  return { request: { ...request, start: null, from: clockOf(from), date: from >= DAY ? nextDay(request.date) : request.date }, stops: [refOf(slot.stop.place)] };
}
