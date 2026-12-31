/** The numbers of `biz.results.get` made ready for a screen, a file and a page. Nothing here is guessed. */
import type { BizResults, DateKey, Grosze, Locale, PlanId } from '../../api/contract';
import { PLANS } from '../../config/business';
import { format, tOf } from '../../i18n/core';
import { copy } from './copy';

const DAY = 86_400_000;
export const addDays = (day: DateKey, days: number): DateKey => new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/* ─────────────────────────── for how long ─── */

export const SPANS = [7, 30, 90, 365] as const;
export type Span = (typeof SPANS)[number];
/** What to choose from: a week, a month, a quarter, and a year where the plan keeps it. `locked` = say in which plan it is. */
export function spansFor(plan: PlanId): { days: Span; locked: boolean }[] {
  const most = PLANS[plan].resultsDays;
  return SPANS.filter((days) => days <= 90 || days <= most).map((days) => ({ days, locked: days > most }));
}
/** The arguments of `biz.results.get`: whole days up to and with `today` (`BizToday.date`, not the date in the phone). */
export const rangeOf = (today: DateKey, days: number): { from: DateKey; to: DateKey } => ({ from: addDays(today, 1 - days), to: today });
/** The month before the one `today` is in: this is what the report of a month is about. */
export function lastMonth(today: DateKey): { from: DateKey; to: DateKey } {
  const to = addDays(`${today.slice(0, 7)}-01`, -1);
  return { from: `${to.slice(0, 7)}-01`, to };
}

/* ─────────────────────────── now and before ─── */

export interface Change {
  /** How much more or less. Print this one, not the percent, beside an average or a share: „−0,5”, „+3 p.p.”. */
  by: number;
  /** A whole percent with a sign, `null` when there was nothing before: „nowe”, never „+∞%”. */
  percent: number | null;
  trend: 'up' | 'down' | 'same';
}
/** `null` = no earlier period to compare with, so show nothing. */
export function changeOf(now: number | null | undefined, before: number | null | undefined): Change | null {
  if (typeof now !== 'number' || typeof before !== 'number') return null;
  const trend = now > before ? 'up' : now < before ? 'down' : 'same';
  return { trend, by: Math.round((now - before) * 100) / 100, percent: trend === 'same' ? 0 : before === 0 ? null : Math.round(((now - before) / before) * 100) };
}

export type Metric = 'views' | 'taps' | 'guests' | 'newGuests' | 'returning' | 'claimed' | 'used' | 'bookings' | 'bookedGuests' | 'noShows' | 'reviews' | 'average';
export interface Figure {
  key: Metric;
  value: number | null;
  before: number | null;
  change: Change | null;
  /** More of it is good news. Do not paint a rise of no-shows green. */
  good: boolean;
}
export function figures(results: BizResults): Figure[] {
  const { before } = results;
  const row = (key: Metric, value: number | null | undefined, then: number | null | undefined, good = true): Figure[] =>
    value === undefined ? [] : [{ key, value, before: then ?? null, change: before ? changeOf(value, then) : null, good }];
  return [
    ...row('views', results.views, before?.views),
    ...row('taps', results.taps, before?.taps),
    ...row('guests', results.guests.unique, before?.guests),
    ...row('newGuests', results.guests.new, before?.newGuests),
    ...row('returning', results.guests.returning, before?.returning),
    ...row('claimed', results.coupons.claimed, before?.claimed),
    ...row('used', results.coupons.used, before?.coupons),
    ...row('bookings', results.bookings.count, before?.bookings),
    ...row('bookedGuests', results.bookings.guests, before?.bookedGuests),
    ...row('noShows', results.bookings.noShows, before?.noShows, false),
    ...row('reviews', results.reviews.count, before?.reviews),
    ...row('average', results.reviews.average, before?.average),
  ];
}
export const figure = (results: BizResults, key: Metric): Figure | undefined => figures(results).find((one) => one.key === key);

/** Of all guests of the period, how many had been here before: 0–1, `null` when there was nobody. */
export const returningShare = ({ guests }: Pick<BizResults, 'guests'>): number | null => (guests.unique ? guests.returning / guests.unique : null);

/* ─────────────────────────── from a view to a visit ─── */

export interface FunnelStep {
  key: 'views' | 'taps' | 'claimed' | 'used';
  value: number;
  before: number | null;
  /** 0–1 of the widest step: the length of the bar. */
  width: number;
  /** 0–1 of the step above. `null` where that is not a part of it: people scan without opening the card first. */
  share: number | null;
}
/** Views → scans → coupons taken → coupons used. Without counted views it starts with scans. */
export function funnel(results: BizResults): FunnelStep[] {
  const steps = figures(results).filter((one): one is Figure & { key: FunnelStep['key']; value: number } => ['views', 'taps', 'claimed', 'used'].includes(one.key) && one.value !== null);
  const most = Math.max(1, ...steps.map(({ value }) => value));
  return steps.map(({ key, value, before }, i) => {
    const above = steps[i - 1]?.value ?? 0;
    return { key, value, before, width: value / most, share: above > 0 && value <= above ? value / above : null };
  });
}

/* ─────────────────────────── money the owner assumes ─── */

export interface Estimate {
  billGrosze: Grosze;
  coupons: number;
  totalGrosze: Grosze;
}
/**
 * The owner's own average bill × coupons really used. TAPI sees no bills: always print it with `estimateWords().assumption`.
 * `null` = the owner has not said, or no coupon was used.
 */
export function estimate({ averageBillGrosze: bill, coupons }: Pick<BizResults, 'averageBillGrosze' | 'coupons'>): Estimate | null {
  return bill && coupons.used ? { billGrosze: bill, coupons: coupons.used, totalGrosze: bill * coupons.used } : null;
}
export function estimateWords({ billGrosze, coupons, totalGrosze }: Estimate, locale: Locale): { total: string; assumption: string } {
  const [t, f] = [tOf(copy, locale), format(locale)];
  return { total: t('estimate', { total: f.money(totalGrosze) }), assumption: t('assumption', { bill: f.money(billGrosze), count: coupons }) };
}

/* ─────────────────────────── bars that fit a phone ─── */

export interface Bar {
  from: DateKey;
  to: DateKey;
  taps: number;
  coupons: number;
  bookings: number;
}
/** One bar a day up to a month, one a week for a quarter, one a month for a year. Weeks and months may begin in the middle. */
export function bars(days: BizResults['days']): Bar[] {
  const keyOf = (day: DateKey): string => {
    if (days.length <= 31) return day;
    if (days.length > 100) return day.slice(0, 7);
    return addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
  };
  const made = new Map<string, Bar>();
  for (const { date, taps, coupons, bookings } of days) {
    const key = keyOf(date);
    const bar = made.get(key);
    if (bar) Object.assign(bar, { to: date, taps: bar.taps + taps, coupons: bar.coupons + coupons, bookings: bar.bookings + bookings });
    else made.set(key, { from: date, to: date, taps, coupons, bookings });
  }
  return [...made.values()];
}

/* ─────────────────────────── a file for a spreadsheet ─── */

/** A name written by somebody must not become a formula in the spreadsheet of the one who opens the file. */
const cell = (value: string | number): string => {
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
/**
 * Days and totals as CSV, ready for `shareFile`; the bridge adds `.csv` to the name. Semicolons and the mark at the front are what a
 * Polish and an Italian spreadsheet needs to open it with one tap. Numbers only, nothing about any guest.
 */
export function resultsCsv(results: BizResults, venue: string, locale: Locale): { text: string; mime: 'text/csv'; name: string } {
  const [t, f] = [tOf(copy, locale), format(locale)];
  const comma = locale === 'en' ? '.' : ',';
  const decimal = (value: number | null): string => (value === null ? '' : String(Math.round(value * 100) / 100).replace('.', comma));
  const rows: (string | number)[][] = [
    [venue],
    [t('period'), results.from, results.to],
    [],
    ['', t('now'), t('before')],
    ...figures(results).map(({ key, value, before }) => [t(key), decimal(value), decimal(before)]),
    [],
    [t('day'), t('taps'), t('used'), t('bookings')],
    ...results.days.map(({ date, taps, coupons, bookings }) => [date, taps, coupons, bookings]),
    ...(results.offers.length ? [[], [t('offers'), t('used')], ...results.offers.map(({ title, used }) => [f.pick(title), used])] : []),
  ];
  return { text: `\ufeff${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`, mime: 'text/csv', name: `${fileName(venue)}-${results.from}-${results.to}` };
}
/** Letters every phone and computer takes: „Żółta Filiżanka” → „zolta-filizanka”. */
export const fileName = (text: string): string =>
  text.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'tapi';
