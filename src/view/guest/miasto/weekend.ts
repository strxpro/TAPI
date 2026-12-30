import type { DateKey } from '../../api/contract';

const DAY = 86_400_000;
const key = (at: number): DateKey => new Date(at).toISOString().slice(0, 10);

/** This Saturday and Sunday; on a Sunday only what is left of it. */
export function weekendOf(today: DateKey): [DateKey, DateKey] {
  const at = Date.parse(`${today}T12:00:00Z`);
  const weekday = new Date(at).getUTCDay();
  if (weekday === 0) return [today, today];
  const saturday = at + (6 - weekday) * DAY;
  return [key(saturday), key(saturday + DAY)];
}
