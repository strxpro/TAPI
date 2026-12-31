import assert from 'node:assert/strict';
import test from 'node:test';
import { isHoliday } from './holiday';

test('holidays: the fixed ones, those that move with Easter, and an ordinary day', () => {
  for (const day of ['2026-12-31', '2027-01-01', '2027-03-28', '2027-03-29', '2027-05-27', '2027-11-11', '2028-04-16', '2028-04-17']) assert.ok(isHoliday(day, 'PL'), day);
  for (const day of ['2027-01-06', '2027-03-29', '2027-04-25', '2027-06-02', '2027-12-08']) assert.ok(isHoliday(day, 'IT'), day);
  for (const day of ['2027-01-02', '2027-04-25', '2027-06-02', '2027-12-08', '2027-03-27']) assert.ok(!isHoliday(day, 'PL'), day);
  assert.ok(!isHoliday('2027-05-27', 'IT') && !isHoliday('2027-11-11', 'IT'));
});
