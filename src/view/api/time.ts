/**
 * A venue speaks in its own day and hour ("30 grudnia, 19:00"), the server in UTC. The phone may be in yet
 * another zone, so never build such a moment with `new Date(y, m, d, h)`. Showing moments: `format()` in i18n/core.
 */
import { CITY } from '../config/business';
import type { DateKey, HHmm, Iso } from './contract';
import { exactInstant, instant, iso, ms, toLocal } from './demo/time';

export interface VenueTime {
  date: DateKey;
  time: HHmm;
}

/**
 * The moment when the clock on the wall of the venue shows this day and hour. An hour the clock skips in
 * March moves by an hour, an hour that comes twice in October means the first one: the same as in the database.
 */
export const toUtc = (date: DateKey, time: HHmm, zone: string = CITY.timezone): Iso => iso(instant(date, time, zone));

export function toVenueTime(at: Iso | number, zone: string = CITY.timezone): VenueTime {
  const { date, time } = toLocal(typeof at === 'number' ? at : ms(at), zone);
  return { date, time };
}

/** The date at the venue. `now`: `data.serverNow()`, a phone can be set wrong. */
export const venueToday = (now: number, zone: string = CITY.timezone): DateKey => toLocal(now, zone).date;

/** False for the hour skipped in March: do not offer it. */
export const isRealTime = (date: DateKey, time: HHmm, zone: string = CITY.timezone): boolean => exactInstant(date, time, zone) !== null;
