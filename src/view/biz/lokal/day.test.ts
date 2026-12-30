import assert from 'node:assert/strict';
import test from 'node:test';
import type { HoursRange } from '../../api/contract';
import { cut, frameOf, pull, rangesOf, spansOf, whole } from './day';

const r = (...pairs: string[]): HoursRange[] => pairs.map((pair) => ({ open: pair.slice(0, 5), close: pair.slice(6) }));

test('[B-LOKAL-03] sześć prawdziwych dni przeżywa zapis i odczyt', () => {
  const days = [r('09:00-17:00'), r('12:00-15:00', '18:00-23:00'), r('17:00-03:00'), r('00:00-00:00'), r(), r('08:00-14:00')];
  for (const day of days) assert.deepEqual(rangesOf(spansOf(day)), day);
  assert.equal(spansOf(r('17:00-03:00'))[0]?.to, 1620);
  assert.deepEqual(frameOf(days.map(spansOf)), { from: 0, to: 1620 });
});

test('[B-LOKAL-03] krawędź nie wchodzi na drugi przedział ani poza dobę', () => {
  const day = spansOf(r('12:00-15:00', '18:00-23:00'));
  assert.equal(pull(day, 0, 'to', 1500)[0]?.to, 1080);
  assert.equal(pull(day, 1, 'from', 100)[1]?.from, 900);
  assert.equal(pull(day, 1, 'to', 9999)[1]?.to, 720 + 1440);
  assert.equal(pull(day, 0, 'from', 725)[0]?.from, 720);
  assert.equal(pull(day, 0, 'from', 2000)[0]?.from, 885);
  assert.equal(pull(spansOf(r('22:00-04:00')), 0, 'from', 2000)[0]?.from, 1425);
  assert.deepEqual(pull(day, 0, 'both', 0)[0], { from: 0, to: 180 });
});

test('[B-LOKAL-03] przerwa dzieli dzień i daje się cofnąć', () => {
  const two = cut(spansOf(r('09:00-17:00')));
  assert.deepEqual(two && rangesOf(two), r('09:00-13:00', '14:00-17:00'));
  assert.deepEqual(two && rangesOf(whole(two)), r('09:00-17:00'));
  assert.equal(cut(spansOf(r('09:00-11:00'))), null);
});
