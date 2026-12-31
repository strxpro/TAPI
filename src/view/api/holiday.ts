/** Days when a sign on the door says something else than the week. Public holidays of the country, and the two evenings when everybody closes early. */
import type { CountryCode, DateKey } from './contract';

const BOTH = ['01-01', '01-06', '05-01', '08-15', '11-01', '12-24', '12-25', '12-26', '12-31'];
const FIXED: Record<CountryCode, readonly string[]> = { PL: [...BOTH, '05-03', '11-11'], IT: [...BOTH, '04-25', '06-02', '12-08'] };
/** Days after Easter Sunday: itself, its Monday, and Corpus Christi in Poland. */
const MOVING: Record<CountryCode, readonly number[]> = { PL: [0, 1, 60], IT: [0, 1] };

/** Meeus, Jones and Butcher: Easter Sunday of the Gregorian calendar. */
function easter(year: number): number {
  const [a, b, c] = [year % 19, Math.floor(year / 100), year % 100];
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** A day off by law, when most doors stay shut. New Year's Eve is not one of them, and Christmas Eve only in Poland. */
export const isDayOff = (date: DateKey, country: CountryCode): boolean =>
  isHoliday(date, country) && !date.endsWith('-12-31') && !(country === 'IT' && date.endsWith('-12-24'));

/** That, and the two evenings when everybody closes early. */
export function isHoliday(date: DateKey, country: CountryCode): boolean {
  if (FIXED[country].includes(date.slice(5))) return true;
  return MOVING[country].includes((Date.parse(`${date}T00:00:00Z`) - easter(Number(date.slice(0, 4)))) / 86_400_000);
}
