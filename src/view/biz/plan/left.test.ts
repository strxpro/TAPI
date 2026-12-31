import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leftOf, PIECES } from './left';

const at = (text: string) => Date.parse(text);
const NOW = at('2027-01-15T18:15:00Z');

test('a trial loses one piece a day', () => {
  const one = (until: string) => leftOf({ by: 'trial', until, since: null }, NOW)!;
  assert.deepEqual({ ...one('2027-02-02T11:00:00Z'), share: 0 }, { days: 18, total: 30, share: 0, pieces: 18, soon: false });
  assert.equal(one('2027-02-14T18:15:00Z').pieces, PIECES);
  assert.equal(one('2027-01-16T01:00:00Z').days, 1);
  assert.ok(one('2027-01-20T11:00:00Z').soon);
});

test('a paid period is measured from its own beginning', () => {
  const year = leftOf({ by: 'paid', until: '2028-01-01T00:00:00Z', since: '2027-01-01T00:00:00Z' }, NOW)!;
  assert.equal(year.total, 365);
  assert.ok(year.share > 0.95 && year.share < 0.97 && year.pieces === 29);
  assert.equal(leftOf({ by: 'paid', until: '2027-01-15T18:00:00Z', since: '2026-12-15T18:00:00Z' }, NOW)!.pieces, 0);
});

test('nothing runs out on BASE', () => assert.equal(leftOf({ by: 'free', until: null }, NOW), null));
