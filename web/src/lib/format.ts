import type { HHmm, HoursException, HoursRange, Iso, L10n, Locale, OpenState, VenueDetail, Weekday } from '@tapi/api/contract';
import { fill } from './i18n';

const TAG: Record<Locale, string> = { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' };

/** 9900 → „99 zł”, 1250 → „12,50 zł”. Always in złoty, written the way the reader writes numbers. */
export function money(grosze: number, locale: Locale): string {
  const whole = grosze % 100 === 0;
  const amount = new Intl.NumberFormat(TAG[locale], { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(grosze / 100);
  return `${amount}\u00a0zł`;
}

export const dateTime = (at: Iso, locale: Locale, timeZone: string): string =>
  new Intl.DateTimeFormat(TAG[locale], { timeZone, weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(at));

export const day = (at: Iso, locale: Locale, timeZone: string): string =>
  new Intl.DateTimeFormat(TAG[locale], { timeZone, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(at));

/** A calendar day, "2026-12-30". Noon UTC is that day everywhere in Europe. */
export const calendarDay = (date: string, locale: Locale, year = false): string =>
  new Intl.DateTimeFormat(TAG[locale], { timeZone: 'UTC', day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).format(new Date(`${date}T12:00:00Z`));

const clock = (at: Iso, timeZone: string): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));
const dateKey = (at: Date, timeZone: string): string => new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);

export interface OpenCopy {
  open: string;
  openUntil: string;
  openAllDay: string;
  closed: string;
  closedOpens: string;
  closedOpensOn: string;
  noHours: string;
}
/** „Otwarte do 22:00”, „Zamknięte, otwiera jutro…” in one sentence. */
export function openLabel(state: OpenState, timeZone: string, locale: Locale, copy: OpenCopy, now = new Date()): string {
  if (state.why === 'no_hours') return copy.noHours;
  if (state.open) return state.closesAt ? fill(copy.openUntil, { time: clock(state.closesAt, timeZone) }) : copy.openAllDay;
  if (!state.opensAt) return copy.closed;
  const time = clock(state.opensAt, timeZone);
  if (dateKey(new Date(state.opensAt), timeZone) === dateKey(now, timeZone)) return fill(copy.closedOpens, { time });
  const weekday = new Intl.DateTimeFormat(TAG[locale], { timeZone, weekday: 'long' }).format(new Date(state.opensAt));
  return fill(copy.closedOpensOn, { day: weekday, time });
}

/** On a block: only what matters while walking by. */
export const openShort = (state: OpenState, timeZone: string, copy: OpenCopy): string =>
  state.why === 'no_hours' ? '' : !state.open ? copy.closed : state.closesAt ? fill(copy.openUntil, { time: clock(state.closesAt, timeZone) }) : copy.openAllDay;

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
/** 5 January 2026 is a Monday. */
export const weekdayName = (weekday: Weekday, locale: Locale, style: 'long' | 'short' = 'long'): string =>
  new Intl.DateTimeFormat(TAG[locale], { timeZone: 'UTC', weekday: style }).format(new Date(Date.UTC(2026, 0, 4 + weekday)));

export const isAllDay = ({ open, close }: HoursRange): boolean => open === close;
export const ranges = (list: readonly HoursRange[], allDay: string, closed: string): string =>
  list.length ? list.map((r) => (isAllDay(r) ? allDay : `${r.open}–${r.close}`)).join(', ') : closed;

export const todayAt = (timeZone: string, now = new Date()): Weekday => {
  const [y = 2026, m = 1, d = 1] = dateKey(now, timeZone).split('-').map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7 + 1) as Weekday;
};
export const hasHours = (venue: Pick<VenueDetail, 'week'>): boolean => WEEKDAYS.some((d) => venue.week[d].length > 0);
export const nextExceptions = (venue: VenueDetail): HoursException[] => venue.exceptions.slice(0, 6);

/** "17:00–22:00, pon–pt" for the hours in which an offer works. */
export const windowLabel = (days: readonly Weekday[], from: HHmm, to: HHmm, locale: Locale): string =>
  `${days.length === 7 ? '' : `${days.map((d) => weekdayName(d, locale, 'short')).join(', ')} `}${from}–${to}`;

/** An address as people read it: the hyphen of a postcode never ends a line. */
export const address = (text: string): string => text.replace(/\b(\d{2})-(\d{3})\b/g, '$1\u2060-\u2060$2');

export const hasText = (text: L10n): boolean => text.pl.trim() !== '';
export const count = (n: number, locale: Locale): string => new Intl.NumberFormat(TAG[locale]).format(n);

/** Polish needs three forms: 1 punkt, 2 punkty, 5 punktów. */
export const plural = (n: number, locale: Locale, forms: readonly [one: string, few: string, many: string]): string => {
  const rule = new Intl.PluralRules(TAG[locale]).select(n);
  return `${count(n, locale)} ${rule === 'one' ? forms[0] : rule === 'few' ? forms[1] : forms[2]}`;
};
