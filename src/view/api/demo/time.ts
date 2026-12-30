/** Calendar arithmetic in the time zone of a venue. Every moment is a number of milliseconds, UTC. */
import type { DateKey, HHmm, Iso, Weekday } from '../contract';
import { CITY, DAY_STARTS } from '../../config/business';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const iso = (ms: number): Iso => new Date(ms).toISOString();
export const ms = (at: Iso): number => Date.parse(at);

const pad = (n: number): string => String(n).padStart(2, '0');

const formatters = new Map<string, Intl.DateTimeFormat>();
const offsets = new Map<string, Map<number, number>>();

/**
 * Local time minus UTC. Asking Intl is slow and the demo asks thousands of times when it starts. A day that
 * begins and ends with the same offset has it all day long; only the two nights a year are read by the quarter.
 */
function offsetAt(at: number, zone: string): number {
  const day = Math.floor(at / DAY) * DAY;
  const offset = readOffset(day, zone);
  return offset === readOffset(day + DAY, zone) ? offset : readOffset(Math.floor(at / (15 * MINUTE)) * 15 * MINUTE, zone);
}

function readOffset(start: number, zone: string): number {
  let ofZone = offsets.get(zone);
  if (!ofZone) offsets.set(zone, (ofZone = new Map()));
  const known = ofZone.get(start);
  if (known !== undefined) return known;
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    });
    formatters.set(zone, formatter);
  }
  const part: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const { type, value } of formatter.formatToParts(start)) part[type] = Number(value);
  const local = Date.UTC(part.year ?? 0, (part.month ?? 1) - 1, part.day ?? 1, part.hour ?? 0, part.minute ?? 0);
  const offset = local - start;
  if (ofZone.size > 20_000) ofZone.clear();
  ofZone.set(start, offset);
  return offset;
}

export interface LocalTime {
  date: DateKey;
  time: HHmm;
  hour: number;
}

export function toLocal(at: number, zone: string = CITY.timezone): LocalTime {
  const text = new Date(at + offsetAt(at, zone)).toISOString();
  return { date: text.slice(0, 10), time: text.slice(11, 16), hour: Number(text.slice(11, 13)) };
}
export const dateOf = (at: number, zone?: string): DateKey => toLocal(at, zone).date;

const dayNumber = (date: DateKey): number => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY);
export const addDays = (date: DateKey, days: number): DateKey => new Date((dayNumber(date) + days) * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: DateKey, to: DateKey): number => dayNumber(to) - dayNumber(from);
/** 1970-01-01 was a Thursday. */
export const weekdayOf = (date: DateKey): Weekday => ((((dayNumber(date) + 3) % 7) + 7) % 7) + 1 as Weekday;
export const mondayOf = (date: DateKey): DateKey => addDays(date, 1 - weekdayOf(date));
export const minutesOf = (time: HHmm): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeOf = (minutes: number): HHmm => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

/** `null` when the clock skips that time on that day. A time that comes twice means the first one. */
export function exactInstant(date: DateKey, time: HHmm, zone: string = CITY.timezone): number | null {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const before = offsetAt(wall - 12 * HOUR, zone);
  const after = offsetAt(wall + 12 * HOUR, zone);
  // No change of the clock anywhere near: almost every time that is asked about.
  if (before === after && Math.abs(before) < 12 * HOUR) return wall - before;
  const found = [before, after]
    .map((offset) => ({ at: wall - offset, offset }))
    .filter(({ at, offset }) => offsetAt(at, zone) === offset)
    .map(({ at }) => at);
  return found.length ? Math.min(...found) : null;
}
/** The same, but a skipped time moves by the skipped hour, as PostgreSQL does it. */
export const instant = (date: DateKey, time: HHmm, zone: string = CITY.timezone): number =>
  exactInstant(date, time, zone) ?? Date.parse(`${date}T${time}:00Z`) - offsetAt(Date.parse(`${date}T${time}:00Z`) - 12 * HOUR, zone);

/** The day at work: until `DAY_STARTS` it is still yesterday. */
export const workDayOf = (at: number, zone?: string): DateKey => {
  const { date, time } = toLocal(at, zone);
  return time < DAY_STARTS ? addDays(date, -1) : date;
};

export const isDate = (value: unknown): value is DateKey =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
export const isTime = (value: unknown): value is HHmm => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const isIso = (value: unknown): value is Iso =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(value) && !Number.isNaN(Date.parse(value));
