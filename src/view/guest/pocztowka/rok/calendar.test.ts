import assert from 'node:assert/strict';
import { test } from 'node:test';
import { yearOf } from './calendar';

test('nowy rok: tylko 31 grudnia i 1 stycznia, a rok jest zawsze ten, który się zaczyna', () => {
  assert.equal(yearOf(new Date(2026, 11, 30, 23, 59)), null);
  assert.equal(yearOf(new Date(2026, 11, 31, 0, 0)), 2027);
  assert.equal(yearOf(new Date(2026, 11, 31, 23, 59)), 2027);
  assert.equal(yearOf(new Date(2027, 0, 1, 0, 0)), 2027);
  assert.equal(yearOf(new Date(2027, 0, 1, 23, 59)), 2027);
  assert.equal(yearOf(new Date(2027, 0, 2, 0, 0)), null);
  assert.equal(yearOf(new Date(2027, 11, 1)), null);
});
