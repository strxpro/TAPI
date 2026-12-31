/** The hours one can meet at a venue: today first, then tomorrow. Never one that has passed, never one when it is closed. */
import { venueToday } from '../../api/time';
import type { DateKey, HHmm, HoursException, WeekHours, Weekday } from '../../api/contract';

const HOURS: readonly HHmm[] = ['12:00', '14:00', '16:00', '18:00', '19:30', '21:00'];
/** People have to read it, dress and come. */
const LEAD_MIN = 40;
/** There is no point in meeting just before the door closes. */
const STAY_MIN = 60;

export interface Meeting {
  date: DateKey;
  time: HHmm;
  tomorrow: boolean;
}

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const next = (date: DateKey): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const weekday = (date: DateKey): Weekday => ((new Date(`${date}T12:00:00Z`).getUTCDay() || 7) as Weekday);

export function soon({ week, exceptions, timezone, known }: { week: WeekHours; exceptions: readonly HoursException[]; timezone: string; known: boolean }, now: number, count = 3): Meeting[] {
  const today = venueToday(now, timezone);
  const clock = minutes(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone }).format(now));
  const on = (date: DateKey, tomorrow: boolean): Meeting[] => {
    const ranges = exceptions.find((one) => one.date === date)?.ranges ?? week[weekday(date)];
    const open = (time: HHmm) => !known || ranges.some(({ open: from, close }) => {
      const [at, start] = [minutes(time), minutes(from)];
      const end = minutes(close) <= start ? minutes(close) + 1440 : minutes(close);
      return at >= start && at + STAY_MIN <= end;
    });
    return HOURS.filter((time) => (tomorrow || minutes(time) >= clock + LEAD_MIN) && open(time)).map((time) => ({ date, time, tomorrow }));
  };
  const tonight = on(today, false);
  // Of a whole free day the evening is asked about most often.
  return [...tonight.slice(Math.max(0, tonight.length - count)), ...on(next(today), true)].slice(0, count);
}
