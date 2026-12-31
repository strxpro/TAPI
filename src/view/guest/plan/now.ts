/**
 * „Idziemy teraz”: the plan beside the clock on the wall. Where the guest stands goes into `nowOf` and nowhere else, and what
 * has already been ticked off lies only on this phone.
 */
import { CITY, PLANNER } from '../../config/business';
import type { DateKey, Id, Iso, LatLng, PlanPlaceRef, PlanRequest } from '../../api/contract';
import { metresBetween, minutesOnFoot } from '../../api/nearby';
import { toVenueTime } from '../../api/time';
import { lengthOf, onDay, perDay, plusDays, withDays } from './days';
import { clockOf, hoursOf, minutesOf, refOf, STEP, type Slot } from './times';

const DAY = 1440;

/** A moment on the axis of the plan: minutes from midnight of its first day. Below zero = the plan is still ahead. */
export function minuteOf(request: PlanRequest, at: Iso | number, zone: string = CITY.timezone): number {
  const { date, time } = toVenueTime(at, zone);
  return Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${request.date}T12:00:00Z`)) / 86_400_000) * DAY + minutesOf(time);
}
/** Which day of the plan it is. After midnight it is still the evening before, as long as that evening lasts. `null` = not today. */
export function dayAt(request: PlanRequest, slots: readonly Slot[], minute: number): number | null {
  const day = Math.floor(minute / DAY);
  if (day > 0 && slots.some((slot) => slot.day === day - 1 && slot.to > minute)) return day - 1;
  return day >= 0 && day < lengthOf(request) ? day : null;
}

export interface Now {
  /**
   * `not_today` the plan is for other days · `early` the first stop is still ahead · `here` the time of a stop · `free` nothing
   * now and no hurry · `go` time to set off · `done` nothing more today.
   */
  state: 'not_today' | 'early' | 'here' | 'free' | 'go' | 'done';
  day: number | null;
  current: Slot | null;
  next: Slot | null;
  /** The way to the next stop, about: counted from the distance. `fromHere` = from where the guest stands, otherwise from the stop before. */
  way: { metres: number | null; min: number; by: 'walk' | 'ride'; fromHere: boolean } | null;
  /** Minutes until one has to set off for the next stop. Below zero = that many too late already. */
  leaveIn: number | null;
}

/** The way as the planner counts it: farther than anybody walks is a ride. */
export function wayBetween(from: LatLng, to: LatLng): { metres: number; min: number; by: 'walk' | 'ride' } {
  const metres = Math.round(metresBetween(from, to));
  if (metres <= PLANNER.maxHopM) return { metres, min: metres < 30 ? 0 : minutesOnFoot(metres), by: 'walk' };
  return { metres, min: PLANNER.ride.waitMin + Math.ceil((metres * PLANNER.streetFactor) / PLANNER.ride.mPerMin - 1e-9), by: 'ride' };
}

/** `gone`: keys of the stops ticked off or left out today. A stop whose time has passed is behind us without a tick too. */
export function nowOf(request: PlanRequest, slots: readonly Slot[], minute: number, gone: ReadonlySet<string> = new Set(), here: LatLng | null = null): Now {
  const day = dayAt(request, slots, minute);
  if (day === null) return { state: 'not_today', day, current: null, next: null, way: null, leaveIn: null };
  const today = slots.filter((slot) => slot.day === day);
  const ahead = today.filter((slot) => !gone.has(slot.key) && slot.to > minute);
  const current = ahead[0] && ahead[0].from <= minute ? ahead[0] : null;
  const next = ahead[current ? 1 : 0] ?? null;
  if (!next) return { state: current ? 'here' : 'done', day, current, next, way: null, leaveIn: null };
  const { stop } = next;
  const first = today[0] === next;
  const way = here ? { ...wayBetween(here, stop.place), fromHere: true }
    : first ? null
      : { metres: stop.fromPreviousM, min: stop.travelMin ?? next.walk, by: stop.by ?? 'walk', fromHere: false };
  const leaveIn = next.from - (way?.min ?? 0) - minute;
  return { state: current ? 'here' : leaveIn <= 0 ? 'go' : first ? 'early' : 'free', day, current, next, way, leaveIn };
}

/**
 * The rest of a day counted anew from this moment, for `plans.fit`: „przesuń na teraz” when it is late, and „idziemy dziś” for
 * a day planned for another date. Without the ticked stops, with the lengths chosen by hand. The end stays, unless the rest no
 * longer fits before it: then it moves as far as needed. `null` = nothing is left.
 */
export function restFrom(request: PlanRequest, slots: readonly Slot[], day: number, minute: number, gone: ReadonlySet<string> = new Set(), wayMin = 0): { request: PlanRequest; stops: PlanPlaceRef[] } | null {
  const left = slots.filter((slot) => slot.day === day && !gone.has(slot.key));
  if (!left.length) return null;
  const from = Math.ceil((minute + wayMin) / STEP) * STEP;
  const planned = hoursOf(request, day).to + (Math.floor(minute / DAY) - day) * DAY;
  const needed = from + left.reduce((sum, slot, i) => sum + (i ? Math.ceil(slot.walk / STEP) * STEP : 0) + slot.to - slot.from, 0);
  const to = Math.min(Math.max(planned, needed), from + DAY - STEP);
  return {
    request: { ...withDays(request, 1), date: plusDays(request.date, Math.floor(from / DAY)), from: clockOf(from), to: clockOf(to), start: null, budgetGrosze: request.budgetGrosze === null ? null : perDay(request.budgetGrosze, lengthOf(request)) },
    stops: left.map((slot) => ({ ...onDay(refOf(slot.stop.place), 0), ...(!slot.fixed && { stayMin: slot.to - slot.from }) })),
  };
}

/** The key of the note on this phone. One plan at a time, one day: the next write takes the place of the last. */
export const GOING = 'tapi.plan.going';
export const goingText = (planId: Id, date: DateKey, gone: ReadonlySet<string>): string | null => (gone.size ? JSON.stringify({ planId, date, gone: [...gone] }) : null);
/** What was ticked off in this plan today. Another plan, another day or a broken note = nothing. */
export function goneIn(text: string | null, planId: Id, date: DateKey): Set<string> {
  try {
    const note = JSON.parse(text ?? 'null') as { planId?: unknown; date?: unknown; gone?: unknown } | null;
    if (note?.planId !== planId || note.date !== date || !Array.isArray(note.gone)) return new Set();
    return new Set(note.gone.filter((key): key is string => typeof key === 'string'));
  } catch {
    return new Set();
  }
}
