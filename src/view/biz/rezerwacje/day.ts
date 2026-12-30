/** Days of a venue: they start at five in the morning, not at midnight. */
import type { DateKey, Weekday } from '../../api/contract';
import { data, venueToday } from '../../api';
import { DAY_STARTS } from '../../config/business';

const DAY = 86_400_000;
export const addDays = (date: DateKey, by: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + by * DAY).toISOString().slice(0, 10);
/** At one in the morning the venue still lives yesterday. */
export const workday = (): DateKey => venueToday(data.serverNow() - Number(DAY_STARTS.slice(0, 2)) * 3_600_000);
export const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const weekdayOf = (date: DateKey): Weekday => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7 + 1) as Weekday;
