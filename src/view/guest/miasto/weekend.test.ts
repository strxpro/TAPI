import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weekendOf } from './weekend';

test('weekend: the nearest Saturday and Sunday, also over a change of the month and in summer time', () => {
  assert.deepEqual(weekendOf('2027-01-05'), ['2027-01-09', '2027-01-10']);
  assert.deepEqual(weekendOf('2027-01-09'), ['2027-01-09', '2027-01-10']);
  assert.deepEqual(weekendOf('2027-01-10'), ['2027-01-10', '2027-01-10']);
  assert.deepEqual(weekendOf('2027-01-11'), ['2027-01-16', '2027-01-17']);
  assert.deepEqual(weekendOf('2026-12-30'), ['2027-01-02', '2027-01-03']);
  assert.deepEqual(weekendOf('2027-03-26'), ['2027-03-27', '2027-03-28']);
});
