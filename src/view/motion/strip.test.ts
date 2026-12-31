import assert from 'node:assert/strict';
import test from 'node:test';
import { shareOut } from './strip';

const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100;

test('fields fill the row exactly, whoever is chosen', () => {
  for (let at = -1; at < 5; at++) {
    const out = shareOut({ total: 355, wish: [1, 1, 1, 1, 1], least: [44, 44, 44, 44, 44], at, big: 142 });
    assert.equal(sum(out), 355);
    if (at >= 0) assert.ok(out[at]! >= 142);
    out.forEach((w) => assert.ok(w >= 44));
  }
});
test('the neighbour gives more than the far one', () => {
  const [, near, , , far] = shareOut({ total: 400, wish: [1, 1, 1, 1, 1], least: [20, 20, 20, 20, 20], at: 0, big: 160 });
  assert.ok(near! < far!);
});
test('a long word keeps its room, the chosen one takes less', () => {
  const out = shareOut({ total: 300, wish: [120, 60, 60], least: [120, 60, 60], at: 1, big: 200 });
  assert.equal(sum(out), 300);
  assert.ok(out[0]! >= 119.9 && out[2]! >= 59.9);
});
test('too little room for all: everybody gets smaller together', () => {
  assert.deepEqual(shareOut({ total: 100, wish: [1, 1], least: [150, 50], at: 0, big: 90 }), [75, 25]);
});
test('one field takes everything', () => assert.deepEqual(shareOut({ total: 320, wish: [80], least: [44], at: 0, big: 100 }), [320]));
