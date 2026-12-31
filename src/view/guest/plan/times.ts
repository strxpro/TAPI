/**
 * The hours of a plan whose stops the guest has made longer or shorter. The server knows places, opening
 * hours and walks (`plans.fit`) and keeps the lengths chosen by hand (`stayMin`). Its answer is the skeleton,
 * and this file only moves minutes between the stops. The day keeps its length: what one gets comes from the free time
 * after it, and when there is none, the next give it.
 */
import { PLANNER } from '../../config/business';
import type { HHmm, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../api/contract';
import { dayOf, lengthOf, onDay, plusDays } from './days';

export type Stays = Readonly<Record<string, number>>;
export interface Slot {
  key: string;
  stop: PlanStop;
  /** 0 = the first. */
  day: number;
  /** Minutes from midnight of the first day; after midnight it goes on past 1440. */
  from: number;
  to: number;
  /** The way here from the previous stop of the day, in minutes. */
  walk: number;
  /** Free time before setting off for it: a whole day is spread until the evening. */
  rest: number;
  /** An event happens at its own time and does not give any of it away. */
  fixed: boolean;
}

/** Shorter than this is walking through. */
export const SHORTEST = 15;
export const STEP = 5;
const DAY = 1440;

export const keyOf = ({ type, id }: PlanPlaceRef): string => `${type}:${id}`;
export const refOf = ({ type, id, day = 0 }: PlanPlaceRef): PlanPlaceRef => onDay({ type, id }, day);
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
/** When a day begins and ends as the request has it, on the axis of the first day. */
export function hoursOf(request: PlanRequest, day = 0): { from: number; to: number } {
  const last = lengthOf(request) - 1;
  const start = last > 0 && day === 0 ? (request.firstFrom ?? request.from) : request.from;
  const end = last > 0 && day === last ? (request.lastTo ?? request.to) : request.to;
  const night = request.to <= request.from && end <= request.to;
  return { from: day * DAY + minutesOf(start), to: (night ? day + 1 : day) * DAY + minutesOf(end) };
}
export const endOf = (request: PlanRequest, day = 0): number => hoursOf(request, day).to;

/** What the server said, on one axis of minutes. */
export function slotsOf(draft: PlanDraft): Slot[] {
  let now = 0;
  const after = (time: HHmm): number => {
    let at = Math.floor(now / DAY) * DAY + minutesOf(time);
    while (at < now) at += DAY;
    return (now = at);
  };
  return draft.stops.map((stop, i) => {
    const day = dayOf(stop.place);
    const before = draft.stops[i - 1];
    const first = !before || dayOf(before.place) !== day;
    if (first) now = hoursOf(draft.request, day).from;
    const left = now;
    const from = after(stop.arrive);
    const gap = first ? 0 : from - left;
    // The server rounds an arrival up to five minutes: that is not free time yet.
    const idle = gap - (stop.travelMin ?? gap);
    const rest = Math.max(0, idle - (idle % STEP));
    return { key: keyOf(stop.place), stop, day, from, to: after(stop.leave), walk: gap - rest, rest, fixed: stop.place.type === 'event' };
  });
}

/** The same stops with the lengths chosen by hand. An event waits for its own hour, and free time shrinks first. */
export function withStays(slots: readonly Slot[], stays: Stays): Slot[] {
  let free = 0;
  return slots.map((slot, i) => {
    const soon = free + slot.walk;
    const from = slots[i - 1]?.day !== slot.day ? slot.from : slot.fixed ? Math.max(slot.from, free) : slot.rest > 0 ? Math.max(slot.from, soon) : soon;
    const long = slot.fixed ? slot.to - slot.from : (stays[slot.key] ?? slot.to - slot.from);
    const rest = slots[i - 1]?.day !== slot.day ? 0 : Math.max(0, from - soon);
    free = from + long;
    return { ...slot, from, to: free, rest };
  });
}

/**
 * One stop gets `wanted` minutes. The ones after it, up to the next event, share what is left in the same
 * proportions as now. The last one may take time only until the end of the day. Where there is free time in between, a stop
 * grows into it and nobody gives anything.
 */
export function stretch(slots: readonly Slot[], at: number, wanted: number, dayEnd: number): Stays {
  const slot = slots[at];
  const all: Record<string, number> = {};
  for (const one of slots) if (!one.fixed) all[one.key] = one.to - one.from;
  if (!slot || slot.fixed) return all;
  const next = slots.findIndex((one, i) => i > at && (one.fixed || one.day !== slot.day));
  const followers = slots.slice(at + 1, next < 0 ? undefined : next);
  const now = slot.to - slot.from;
  const theirs = followers.reduce((sum, one) => sum + one.to - one.from, 0);
  const last = followers.at(-1) ?? slot;
  const event = slots[next]?.day === slot.day ? slots[next] : undefined;
  const wall = event ? event.from - event.walk : Math.max(dayEnd, last.to);
  const idle = followers.reduce((sum, one) => sum + one.rest, 0);
  /** Time nobody uses yet, before the wall. Stops standing one right after another keep their end. */
  const spare = followers.length && !idle ? 0 : idle + Math.max(0, wall - last.to);
  const most = now + spare + Math.max(0, theirs - followers.length * SHORTEST);
  const own = Math.round(Math.max(SHORTEST, Math.min(most, wanted)) / STEP) * STEP;
  all[slot.key] = own;
  let rest = theirs - (idle ? Math.max(0, own - now - spare) : own - now);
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

/**
 * A plan for today starts now and not when the evening did. The first arrival becomes the beginning, so
 * counting the times again after a change does not send anybody back in time.
 */
export function anchored(draft: PlanDraft): PlanRequest {
  const { request } = draft;
  const [first] = draft.stops;
  if (!first || dayOf(first.place) !== 0) return { ...request, start: null };
  const { arrive } = first;
  // On a trip only the first day starts later. One that starts after midnight keeps its hours: the other days have them too.
  if (lengthOf(request) > 1) return { ...request, start: null, ...(arrive > (request.firstFrom ?? request.from) && { firstFrom: arrive }) };
  return { ...request, start: null, from: arrive, date: arrive < request.from ? plusDays(request.date, 1) : request.date };
}

/** The question "is it open from here to there", put as a day with one stop. */
export function askAbout({ days: _, firstFrom: _f, lastTo: _t, ...request }: PlanRequest, slot: Slot, from: number): { request: PlanRequest; stops: PlanPlaceRef[] } {
  return { request: { ...request, start: null, from: clockOf(from), date: plusDays(request.date, Math.floor(from / DAY)) }, stops: [onDay(refOf(slot.stop.place), 0)] };
}
