import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { lay, LINE, stopNear } from './letters';

const half = (): number => 0.5;
const room = { width: 350, height: 300, most: 96, least: 20 };

describe('letters of a typed text', () => {
  test('a short one is as big as it may be, on one line', () => {
    const laid = lay('Ola', room, half);
    assert.equal(laid.size, 96);
    assert.equal(new Set(laid.letters.map(({ y }) => y)).size, 1);
    assert.equal(laid.stops.length, 4);
  });
  test('an address breaks before "@" and stays in the room', () => {
    const laid = lay('ola.kowalska@poczta.pl', room, half, true);
    const at = laid.letters.findIndex(({ sign }) => sign === '@');
    assert.equal(laid.letters[at]!.x, 0);
    assert.ok(laid.letters[at]!.y > 0);
    for (const { x } of laid.letters) assert.ok(x + laid.size / 2 <= room.width + 0.5);
  });
  test('a dot in an address is no reason for a new line', () => {
    const laid = lay('ola.k@poczta.pl', room, half, true);
    assert.deepEqual(laid.letters.filter(({ x }) => x === 0).map(({ sign }) => sign), ['o', '@']);
  });
  test('a long name without a space is cut into even lines, never past the edge', () => {
    const laid = lay('Wolfeschlegelsteinhausenbergerdorff', room, half);
    assert.ok(laid.size >= 30);
    for (const { x } of laid.letters) assert.ok(x + laid.size / 2 <= room.width + 0.5);
    assert.ok(laid.height <= room.height + 1);
  });
  test('a finger finds the gap it touched', () => {
    const laid = lay('Ola Nowak', room, half);
    assert.equal(stopNear(laid, 0, 5), 0);
    assert.equal(stopNear(laid, 9999, laid.height), 9);
    assert.equal(LINE > 1, true);
  });
});
