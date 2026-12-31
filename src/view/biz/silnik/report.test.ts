import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BizResults } from '../../api/contract';
import { breakLines } from './lines';
import { reportOf } from './report';

const MONTH: BizResults = {
  from: '2027-02-01', to: '2027-02-28', taps: 368, guests: { unique: 196, new: 142, returning: 54 }, coupons: { claimed: 50, used: 43 },
  bookings: { count: 0, guests: 0, noShows: 0 }, reviews: { count: 0, average: null }, days: [{ date: '2027-02-01', taps: 368, coupons: 43, bookings: 0 }],
  hours: [{ weekday: 5, hour: 9, taps: 40 }, { weekday: 6, hour: 11, taps: 30 }],
  offers: [{ id: 'a', title: { pl: 'Kawa', en: '', it: '' }, used: 3 }, { id: 'b', title: { pl: 'Sernik', en: '', it: '' }, used: 40 }, { id: 'c', title: { pl: 'Nic', en: '', it: '' }, used: 0 }],
  views: 1_688, averageBillGrosze: 3_550,
  before: { taps: 265, guests: 147, coupons: 0, bookings: 0, views: 1_212, newGuests: 103, returning: 44, claimed: 28, bookedGuests: 0, noShows: 0, reviews: 1, average: 5 },
};

test('the report of a month says what the screen says', () => {
  const report = reportOf(MONTH, { name: 'Żółta Filiżanka' }, 'pl');
  assert.deepEqual([report.month, report.file, report.big, report.peak], ['luty 2027', 'zolta-filizanka-2027-02', { value: '368', label: 'Skany', change: '+39%' }, 'Najwięcej skanów: piątek, 09:00']);
  const cell = (label: string) => report.cells.find((one) => one.label === label);
  assert.deepEqual([cell('Kupony odebrane')?.change, cell('Wraca')?.value, cell('Wraca')?.change, cell('Średnia ocena')], ['nowe', '28%', '−2\u00a0p.p.', undefined]);
  assert.deepEqual(report.offers.map(({ title }) => title), ['Sernik', 'Kawa']);
  assert.match(report.estimate?.assumption ?? '', /^Twoje założenie/);
  // The first month of a venue: no arrows, no made-up nought to compare with.
  const first = reportOf({ ...MONTH, before: null, averageBillGrosze: null }, { name: 'Nowa' }, 'en');
  assert.ok(first.cells.every(({ change }) => change === '') && first.big.change === '' && first.estimate === null);
  assert.ok(first.notes.some((note) => note.startsWith('This is the first full month')));
});

test('words break where the letters can be biggest, and a one-letter word is not left behind', () => {
  const wide = (line: string) => line.length * 50;
  const size = (rows: string[]) => Math.min(100, 70_000 / Math.max(...rows.map(wide)), 200 / rows.length);
  assert.deepEqual(breakLines('Kawa', 3, wide, size), ['Kawa']);
  assert.deepEqual(breakLines('Świeże drożdżówki do 12:00', 3, wide, size), ['Świeże drożdżówki', 'do 12:00']);
  assert.ok(breakLines('Gramy z płyt i pijemy w ogrodzie', 4, wide, size).every((row) => !/(^|\s)[ziw]$/.test(row)));
});
