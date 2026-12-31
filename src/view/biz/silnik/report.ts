/** The report of a month on one page: the same numbers as on the screen, to keep, print or send to a partner. */
import type { BizResults, Locale, VenueRef } from '../../api/contract';
import { format, tOf } from '../../i18n/core';
import { copy } from './copy';
import { bars, changeOf, estimate, estimateWords, fileName, figures, returningShare, type Bar, type Change } from './numbers';

export interface Report {
  venue: string;
  /** „marzec 2027” */
  month: string;
  title: string;
  big: { value: string; label: string; change: string };
  bars: Bar[];
  cells: { label: string; value: string; change: string; good: boolean | null }[];
  offers: { title: string; used: number }[];
  peak: string | null;
  estimate: { total: string; assumption: string } | null;
  notes: string[];
  /** For `sharePdf`, without `.pdf`. */
  file: string;
}
const TAG: Record<Locale, string> = { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' };

/** `results` for `lastMonth(today)`. The words are ready, a screen may print them as they are. */
export function reportOf(results: BizResults, venue: Pick<VenueRef, 'name'>, locale: Locale): Report {
  const [t, f] = [tOf(copy, locale), format(locale)];
  const said = (change: Change | null): string =>
    change === null ? '' : change.percent === null ? t('fresh') : change.trend === 'same' ? '=' : `${change.percent > 0 ? '+' : '−'}${Math.abs(change.percent)}%`;
  /** An average and a share move by points; „−10%” of a rating says nothing. */
  const moved = (change: Change | null, unit = ''): string => (!change ? '' : change.trend === 'same' ? '=' : `${change.by > 0 ? '+' : '−'}${f.number(Math.abs(change.by))}${unit}`);
  const all = figures(results);
  const cells = all
    .filter(({ key, value }) => key !== 'taps' && value !== null)
    .map(({ key, value, change, good }) => ({
      label: t(key), value: f.number(value ?? 0), change: key === 'average' ? moved(change) : said(change), good: !change || change.trend === 'same' ? null : (change.trend === 'up') === good,
    }));
  const share = returningShare(results);
  const then = results.before && results.before.guests && results.before.returning !== undefined ? results.before.returning / results.before.guests : null;
  if (share !== null) {
    const change = changeOf(Math.round(share * 100), then === null ? null : Math.round(then * 100));
    cells.push({ label: t('returningShare'), value: f.percent(share), change: moved(change, '\u00a0p.p.'), good: !change || change.trend === 'same' ? null : change.trend === 'up' });
  }
  const top = results.hours.reduce<BizResults['hours'][number] | null>((best, one) => (best && best.taps >= one.taps ? best : one), null);
  const made = estimate(results);
  return {
    venue: venue.name,
    month: new Intl.DateTimeFormat(TAG[locale], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${results.from}T12:00:00Z`)),
    title: t('report'),
    big: { value: f.number(results.taps), label: t('taps'), change: said(all.find(({ key }) => key === 'taps')?.change ?? null) },
    bars: bars(results.days),
    cells,
    offers: results.offers.filter(({ used }) => used > 0).sort((a, b) => b.used - a.used).slice(0, 3).map(({ title, used }) => ({ title: f.pick(title), used })),
    peak: top ? t('peak', { day: f.weekday(top.weekday), time: f.time(`${String(top.hour).padStart(2, '0')}:00`) }) : null,
    estimate: made && estimateWords(made, locale),
    notes: [results.taps ? '' : t('empty'), results.before ? t('against') : t('youngster'), t('source')].filter(Boolean),
    file: `${fileName(venue.name)}-${results.from.slice(0, 7)}`,
  };
}
