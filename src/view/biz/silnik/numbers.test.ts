import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { BizResults } from '../../api/contract';
import { addDays, bars, changeOf, estimate, estimateWords, figure, fileName, funnel, lastMonth, rangeOf, resultsCsv, returningShare, spansFor } from './numbers';

const day = (date: string, taps: number) => ({ date, taps, coupons: 1, bookings: 0 });
const RESULTS: BizResults = {
  from: '2027-03-01', to: '2027-03-02', taps: 40, guests: { unique: 32, new: 24, returning: 8 }, coupons: { claimed: 10, used: 8 },
  bookings: { count: 3, guests: 7, noShows: 1 }, reviews: { count: 2, average: 4.5 }, days: [day('2027-03-01', 15), day('2027-03-02', 25)], hours: [],
  offers: [{ id: 'a', title: { pl: '=2+2; "kawa"', en: '', it: '' }, used: 8 }], views: 200, averageBillGrosze: 3_550,
  before: { taps: 50, guests: 32, coupons: 0, bookings: 3, views: 100, newGuests: 30, returning: 2, claimed: 4, bookedGuests: 7, noShows: 0, reviews: 2, average: null },
};

describe('numbers of the panel', () => {
  test('a change is a percent only when there was something before', () => {
    assert.deepEqual(changeOf(40, 50), { trend: 'down', by: -10, percent: -20 });
    assert.deepEqual(changeOf(8, 0), { trend: 'up', by: 8, percent: null });
    assert.deepEqual(changeOf(0, 0), { trend: 'same', by: 0, percent: 0 });
    assert.equal(changeOf(8, null), null);
    assert.deepEqual([figure(RESULTS, 'taps')?.change?.percent, figure(RESULTS, 'views')?.change?.percent, figure(RESULTS, 'noShows')?.good], [-20, 100, false]);
    assert.ok([figure({ ...RESULTS, before: null }, 'taps')].every((one) => one?.change === null && one.before === null));
  });

  test('the funnel narrows, and says no percent where a step is wider than the one above', () => {
    assert.deepEqual(funnel(RESULTS).map(({ key, width, share }) => [key, width, share]), [['views', 1, null], ['taps', 0.2, 0.2], ['claimed', 0.05, 0.25], ['used', 0.04, 0.8]]);
    assert.equal(funnel({ ...RESULTS, views: 10 })[1]?.share, null);
    assert.equal(funnel({ ...RESULTS, views: undefined })[0]?.key, 'taps');
    assert.ok(funnel({ ...RESULTS, views: 0, taps: 0, coupons: { claimed: 0, used: 0 } }).every(({ width, share }) => width === 0 && share === null));
  });

  test('returns and the estimate come only from what is known', () => {
    assert.equal(returningShare(RESULTS), 0.25);
    assert.equal(returningShare({ guests: { unique: 0, new: 0, returning: 0 } }), null);
    const made = estimate(RESULTS);
    assert.deepEqual(made, { billGrosze: 3_550, coupons: 8, totalGrosze: 28_400 });
    assert.match(estimateWords(made ?? { billGrosze: 0, coupons: 0, totalGrosze: 0 }, 'pl').assumption, /^Twoje założenie: średni rachunek 35,50.zł/);
    assert.equal(estimate({ ...RESULTS, averageBillGrosze: null }), null);
    assert.equal(estimate({ ...RESULTS, coupons: { claimed: 3, used: 0 } }), null);
  });

  test('spans, ranges and bars', () => {
    assert.deepEqual(spansFor('base').map(({ days, locked }) => `${days}${locked ? ' locked' : ''}`), ['7', '30 locked', '90 locked']);
    assert.deepEqual(spansFor('vip').map(({ days }) => days), [7, 30, 90, 365]);
    assert.deepEqual(rangeOf('2027-03-05', 7), { from: '2027-02-27', to: '2027-03-05' });
    assert.deepEqual(lastMonth('2027-03-01'), { from: '2027-02-01', to: '2027-02-28' });
    assert.deepEqual(lastMonth('2027-01-15'), { from: '2026-12-01', to: '2026-12-31' });
    const days = Array.from({ length: 90 }, (_, i) => day(addDays('2027-01-01', i), 1));
    const weeks = bars(days);
    assert.equal(weeks.reduce((sum, { taps }) => sum + taps, 0), 90);
    // The first week begins on a Friday, every next one on a Monday.
    assert.deepEqual([weeks.length, weeks[0]?.to, weeks[1]?.from], [14, '2027-01-03', '2027-01-04']);
    assert.equal(bars(days.slice(0, 30)).length, 30);
  });

  test('the file opens in a spreadsheet and carries no formula', () => {
    const { text, name } = resultsCsv(RESULTS, 'Żółta Filiżanka', 'pl');
    const rows = text.split('\r\n');
    assert.equal(name, 'zolta-filizanka-2027-03-01-2027-03-02');
    assert.ok(text.startsWith('\ufeffŻółta Filiżanka'));
    assert.ok(rows.includes('Skany;40;50') && rows.includes('Średnia ocena;4,5;') && rows.includes('2027-03-02;25;1;0'));
    assert.ok(rows.includes('"\'=2+2; ""kawa""";8'));
    assert.ok(resultsCsv(RESULTS, 'x', 'en').text.includes('Average rating;4.5;'));
    assert.equal(fileName('!!!'), 'tapi');
  });
});
