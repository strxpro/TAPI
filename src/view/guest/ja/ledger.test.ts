import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LedgerEntry, LedgerReason } from '../../api/contract';
import { together } from './ledger';

const entry = (id: string, reason: LedgerReason, points: number, at: string, venue: string | null = 'trzask'): LedgerEntry =>
  ({ id, reason, points, at, note: null, venue: venue && { id: venue, name: venue } }) as unknown as LedgerEntry;

test('one visit is one line with all its points', () => {
  const rows = together([
    entry('1', 'streak', 10, '2027-01-10'), entry('2', 'visit', 50, '2027-01-10'), entry('3', 'first_visit', 50, '2027-01-10'),
    entry('4', 'visit', 50, '2027-01-09'), entry('5', 'claim', -200, '2027-01-09'), entry('6', 'adjust', 5, '2027-01-08', null),
  ]);
  assert.deepEqual(rows.map(({ points, reasons }) => [points, reasons]), [
    [110, ['first', 'streak']], [50, ['visit']], [-200, ['claim']], [5, ['adjust']],
  ]);
  // The list may end in the middle of a visit: what is left is the extra for a first one, not a visit of its own.
  assert.deepEqual(together([entry('3', 'first_visit', 50, '2027-01-10')]).map(({ points, reasons }) => [points, reasons]), [[50, ['first_visit']]]);
});
