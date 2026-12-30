/** Quiet hours on the clock of the city, also on the days when the clock is moved. */
import { TIME_ZONE } from './contract.ts';

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const DAY = 1_440;

const minutes = (time: string): number => {
  const [hours = 0, mins = 0] = time.split(':').map(Number);
  return hours * 60 + mins;
};
const localMinutes = (at: Date): number => minutes(clock.format(at));

/** The next moment (now included) when the clock in the city shows `time`. */
export function nextAt(now: Date, time: string): Date {
  const target = minutes(time);
  const start = Math.ceil(now.getTime() / 60_000) * 60_000;
  const wait = (target - localMinutes(new Date(start)) + DAY) % DAY;
  const guess = new Date(start + wait * 60_000);
  // The clock was moved in between: the guess is off by exactly that much.
  let off = target - localMinutes(guess);
  if (off > DAY / 2) off -= DAY;
  if (off < -DAY / 2) off += DAY;
  return new Date(guess.getTime() + off * 60_000);
}

export function isQuiet(now: Date, from: string, to: string): boolean {
  const [at, start, end] = [localMinutes(now), minutes(from), minutes(to)];
  return start <= end ? at >= start && at < end : at >= start || at < end;
}
