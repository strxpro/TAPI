import assert from 'node:assert/strict';
import { test } from 'node:test';
import { angleOf, clockOf, FROM, minuteAt, skyAt, spansOf, stateAt, TO } from './sky';

test('noc po północy należy do wieczoru, w którym się zaczęła', () => {
  const night = spansOf([{ open: '18:00', close: '02:00' }]);
  assert.deepEqual(night, [{ start: 1080, end: 1560 }]);
  assert.deepEqual(stateAt(night, 25 * 60), { open: true, until: 1560 });
  assert.deepEqual(stateAt(night, 26 * 60), { open: false, from: null });
  assert.deepEqual(stateAt(night, 12 * 60), { open: false, from: 1080 });
});
test('przerwa w środku dnia mówi, kiedy znów otwierają, a kolejność zakresów nic nie zmienia', () => {
  const spans = spansOf([{ open: '17:00', close: '22:00' }, { open: '12:00', close: '15:00' }]);
  assert.deepEqual(stateAt(spans, 16 * 60), { open: false, from: 1020 });
  assert.deepEqual(stateAt(spans, 14 * 60), { open: true, until: 900 });
});
test('cała doba nie ma końca, także na brzegach łuku', () => {
  const spans = spansOf([{ open: '00:00', close: '00:00' }]);
  for (const at of [FROM, 12 * 60, TO - 1]) assert.deepEqual(stateAt(spans, at), { open: true, until: null });
});
test('dzień bez godzin jest zamknięty', () => assert.deepEqual(stateAt(spansOf([]), 720), { open: false, from: null }));
test('godzina i kąt to jedno, a zegar po północy zaczyna od zera', () => {
  for (const minute of [FROM, 720, 1335, TO]) assert.equal(Math.round(minuteAt(angleOf(minute))), minute);
  assert.equal(clockOf(1530), '01:30');
  assert.equal(clockOf(1440), '00:00');
});
test('w południe jest dzień, o północy noc, a przed nią zmierzch', () => {
  assert.deepEqual(skyAt(720), { night: 0, glow: 0 });
  assert.equal(skyAt(1440).night, 1);
  assert.ok(skyAt(18.5 * 60).glow > 0.9);
});
