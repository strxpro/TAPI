/** Opening hours: from „piątek 17:00–03:00” to moments in time. */
import type { DateKey, HoursException, HoursRange, OpenState, Weekday, WeekHours } from '../../contract';
import { isDayOff } from '../../holiday';
import { DAY, MINUTE, addDays, dateOf, instant, iso, minutesOf, toLocal, weekdayOf, workDayOf } from '../time';

/** A part of the year with hours of its own. „from” after „to” goes over New Year. */
export interface Season {
  /** MM-DD, both days belong to it. */
  from: string;
  to: string;
  /** `null` = it is known only that the usual week does not hold then: ask at the place. The same for a single day. `[]` = shut. */
  week: Partial<Record<Weekday, readonly HoursRange[] | null>> | null;
}

export interface Hours {
  week: WeekHours;
  exceptions: readonly HoursException[];
  closedOn: DateKey | null;
  timezone: string;
  /** Written down by us, not by the owner. It may bring `seasons`, the first that fits a day counts. */
  listing?: object | null;
}
export interface Span {
  start: number;
  end: number;
}

export const EMPTY_WEEK: WeekHours = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };

type Listed = Pick<Hours, 'listing'>;
const seasonsOf = ({ listing }: Listed): readonly Season[] => (listing as { seasons?: readonly Season[] | null } | null | undefined)?.seasons ?? [];
const seasonOn = (hours: Listed, date: DateKey): Season | undefined => {
  const day = date.slice(5);
  return seasonsOf(hours).find(({ from, to }) => (from <= to ? from <= day && day <= to : from <= day || day <= to));
};

const anyHours = (week: Season['week']): boolean => Object.values(week ?? {}).some((ranges) => Boolean(ranges?.length));
export const hasHours = (hours: Pick<Hours, 'week' | 'exceptions' | 'listing'>): boolean =>
  anyHours(hours.week) || hours.exceptions.some(({ ranges }) => ranges.length > 0) || seasonsOf(hours).some(({ week }) => anyHours(week));

/** `ranges: null` = nobody has told us about that part of the year. */
const saidOn = (hours: Hours, date: DateKey): { ranges: readonly HoursRange[] | null; exception: boolean } => {
  const exception = hours.exceptions.find((day) => day.date === date);
  if (exception) return { ranges: exception.ranges, exception: true };
  const day = weekdayOf(date) as Weekday;
  const season = seasonOn(hours, date);
  if (season) return { ranges: season.week && (season.week[day] === undefined ? [] : season.week[day]), exception: false };
  // An empty usual week beside the hours of one season is a week that nobody has told.
  return { ranges: seasonsOf(hours).length && !anyHours(hours.week) ? null : hours.week[day], exception: false };
};
const rangesOn = (hours: Hours, date: DateKey): { ranges: readonly HoursRange[]; exception: boolean } => {
  const { ranges, exception } = saidOn(hours, date);
  return { ranges: ranges ?? [], exception };
};

/** The week as a guest reads it: every weekday as it will be on its next date, so the last days of a season show the first of the next. */
export const weekAhead = (hours: Hours, today: DateKey): WeekHours =>
  !seasonsOf(hours).length ? hours.week : (Object.fromEntries(Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((date) => {
    const season = seasonOn(hours, date);
    const day = weekdayOf(date) as Weekday;
    return [day, season ? (season.week?.[day] ?? []) : hours.week[day]];
  })) as unknown as WeekHours);

/** A place from our list has told its usual week, not what hangs on its door on a public holiday. */
export const unsureOn = (hours: Hours, date: DateKey): boolean =>
  Boolean(hours.listing) && isDayOff(date, hours.timezone === 'Europe/Rome' ? 'IT' : 'PL') && !hours.exceptions.some((day) => day.date === date) && rangesOn(hours, date).ranges.length > 0;

export function spanOf(date: DateKey, range: HoursRange, zone: string): Span {
  const nextDay = minutesOf(range.close) <= minutesOf(range.open);
  return { start: instant(date, range.open, zone), end: instant(nextDay ? addDays(date, 1) : date, range.close, zone) };
}

/** Openings that begin on the given days, joined where they touch. `ignoreClosed`: as if nobody had pressed „Zamknięte dziś”. `sure`: without the days nobody has confirmed. */
export function openSpans(hours: Hours, from: DateKey, days: number, { ignoreClosed = false, sure = false } = {}): Span[] {
  const spans: Span[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (sure && unsureOn(hours, date)) continue;
    for (const range of rangesOn(hours, date).ranges) {
      const span = spanOf(date, range, hours.timezone);
      if (!ignoreClosed && hours.closedOn !== null && workDayOf(span.start, hours.timezone) === hours.closedOn) continue;
      spans.push(span);
    }
  }
  spans.sort((a, b) => a.start - b.start);
  const joined: Span[] = [];
  for (const span of spans) {
    const last = joined.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else joined.push({ ...span });
  }
  return joined;
}

export function openState(hours: Hours, now: number): OpenState {
  if (!hasHours(hours)) return { open: false, closesAt: null, opensAt: null, why: 'no_hours' };
  const today = dateOf(now, hours.timezone);
  const spans = openSpans(hours, addDays(today, -1), 9, { sure: true });
  const running = spans.find(({ start, end }) => start <= now && now < end);
  const next = spans.find(({ start }) => start > now && start <= now + 7 * DAY);
  const closedToday = hours.closedOn !== null && hours.closedOn === workDayOf(now, hours.timezone);
  const why = closedToday && !running ? 'closed_today' : rangesOn(hours, today).exception ? 'exception' : 'hours';
  if (running) return { open: true, closesAt: running.end > now + 7 * DAY ? null : iso(running.end), opensAt: null, why };
  if (saidOn(hours, today).ranges === null) return { open: false, closesAt: null, opensAt: null, why: 'no_hours' };
  if (unsureOn(hours, today)) return { open: false, closesAt: null, opensAt: null, why: 'holiday' };
  const tomorrow = addDays(today, 1);
  if (unsureOn(hours, tomorrow) && (!next || dateOf(next.start, hours.timezone) > tomorrow)) return { open: false, closesAt: null, opensAt: null, why: 'eve' };
  return { open: false, closesAt: null, opensAt: next ? iso(next.start) : null, why };
}

/** Open for the whole time between two moments. */
export function openThrough(hours: Hours, start: number, end: number): boolean {
  const spans = openSpans(hours, addDays(dateOf(start, hours.timezone), -1), 3);
  return spans.some((span) => span.start <= start && end <= span.end);
}

/** Is it open now, or was it / will it be within so many minutes? */
export function openAround(hours: Hours, now: number, marginMinutes: number): boolean {
  const margin = marginMinutes * MINUTE;
  return openSpans(hours, addDays(dateOf(now, hours.timezone), -1), 3).some(({ start, end }) => start - margin <= now && now <= end + margin);
}

/** Moments when a window „od 14:00 do 17:00, pn–pt” is on, from yesterday's to those of the next days. */
export function windowSpans(window: { days: readonly Weekday[]; from: string; to: string }, now: number, zone: string, days = 9): Span[] {
  const first = addDays(dateOf(now, zone), -1);
  return Array.from({ length: days }, (_, i) => addDays(first, i))
    .filter((date) => window.days.includes(weekdayOf(date)))
    .map((date) => spanOf(date, { open: window.from, close: window.to }, zone));
}

/** The starts of tables that fall on one calendar day. */
export function slotStarts(hours: Hours, date: DateKey, stepMin: number, lastBeforeCloseMin: number): { time: string; at: number }[] {
  const seen = new Set<string>();
  const slots: { time: string; at: number }[] = [];
  // Two days back: a place open around the clock keeps the rhythm it started with.
  for (const span of openSpans(hours, addDays(date, -2), 4)) {
    for (let at = span.start; at <= span.end - lastBeforeCloseMin * MINUTE; at += stepMin * MINUTE) {
      const { date: day, time } = toLocal(at, hours.timezone);
      if (day > date) break;
      if (day < date) continue;
            // When the clock goes back, 02:30 comes twice: only the first one can be named.
      if (seen.has(time)) continue;
      seen.add(time);
      slots.push({ time, at });
    }
  }
  return slots;
}
