import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HoursRange, WeekHours } from '../../api/contract';
import { soon } from './soon';

const week = (range: HoursRange | null): WeekHours => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, range ? [range] : []])) as unknown as WeekHours;
/** A Wednesday in Kraków. */
const at = (time: string) => Date.parse(`2027-01-13T${time}:00+01:00`);
const words = (list: ReturnType<typeof soon>) => list.map(({ time, tomorrow }) => (tomorrow ? `jutro ${time}` : time));
const place = (range: HoursRange | null, known = true) => ({ week: week(range), exceptions: [], timezone: 'Europe/Warsaw', known });

test('an evening place: the three hours of tonight', () => assert.deepEqual(words(soon(place({ open: '12:00', close: '01:00' }), at('14:00'))), ['18:00', '19:30', '21:00']));
test('a place of the day: what is left of today, then tomorrow', () => assert.deepEqual(words(soon(place({ open: '08:00', close: '17:00' }), at('14:30'))), ['16:00', 'jutro 12:00', 'jutro 14:00']));
test('late at night nothing of today is left', () => assert.deepEqual(words(soon(place({ open: '12:00', close: '23:00' }), at('22:00'))), ['jutro 12:00', 'jutro 14:00', 'jutro 16:00']));
test('nobody meets where it is closed, but a place without hours does not stand in the way', () => {
  assert.deepEqual(soon(place(null), at('14:00')), []);
  assert.deepEqual(words(soon(place(null, false), at('14:00'))), ['18:00', '19:30', '21:00']);
});
test('a day off counts', () => {
  const off = { ...place({ open: '12:00', close: '23:00' }), exceptions: [{ date: '2027-01-13', ranges: [], note: null }] };
  assert.deepEqual(words(soon(off, at('14:00'))), ['jutro 12:00', 'jutro 14:00', 'jutro 16:00']);
});
