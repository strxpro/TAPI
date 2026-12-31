import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Me } from '../../api/contract';
import { bend, CELLS, RADIUS, settle, wrap } from './kula';
import { lacking, nickFrom } from './braki';

const none = { name: '', surname: '' };
const me = (more: Partial<Me> = {}): Me => ({ id: 'p', name: '', avatar: null, interests: [], termsAccepted: false, ...more }) as Me;

describe('which steps', () => {
  test('a new person hears everything, in this order', () => {
    assert.deepEqual(lacking(me(), none, false), ['name', 'surname', 'year', 'likes', 'town', 'heard', 'face', 'ticks', 'hello']);
  });
  test('after Google only what is missing', () => {
    assert.deepEqual(lacking(me(), { name: 'Ola', surname: 'Nowak' }, true), ['year', 'likes', 'heard', 'face', 'ticks', 'hello']);
  });
  test('somebody known only says hello', () => {
    const known = me({ name: 'Ola', surname: 'Nowak', birthYear: 1990, interests: ['coffee'], town: { id: 'pl-krakow' } as unknown as Me['town'] & object, heardFrom: 'friend', avatar: 'x' as Me['avatar'], handle: 'ola.n', termsAccepted: true });
    assert.deepEqual(lacking(known, none, false), ['hello']);
  });
});

describe('a nick', () => {
  test('from any alphabet we can write', () => {
    assert.equal(nickFrom('Łucja Żaneta', 0, 'a'), 'lucjazaneta');
    assert.equal(nickFrom('Zoë', 0, 'a'), 'zoe');
    assert.equal(nickFrom('Ив', 0, 'a'), '');
    assert.equal(nickFrom('Bo', 0, 'a'), '');
    assert.ok(nickFrom('Bartłomiejowskiemuuuuuu', 1, 'a').length <= 20);
  });
  test('the next idea is another one', () => {
    const ideas = [0, 1, 2, 3].map((turn) => nickFrom('Ola', turn, 'person-1'));
    assert.equal(new Set(ideas).size, 4);
    assert.match(ideas[1]!, /^ola\.\d\d$/);
  });
});

describe('the ball of balls', () => {
  test('nineteen, the first in front, neighbours one apart', () => {
    assert.equal(CELLS.length, 19);
    assert.ok(Math.hypot(CELLS[0]!.x, CELLS[0]!.y) < 1e-9);
    for (const at of CELLS.slice(1, 7)) assert.ok(Math.abs(Math.hypot(at.x, at.y) - 1) < 1e-9);
  });
  test('turned any way, all are there once and the edge is never crossed', () => {
    for (let i = 0; i < 400; i++) {
      const [x, y] = [Math.sin(i * 1.7) * i * 0.3, Math.cos(i * 2.3) * i * 0.2];
      const spots = CELLS.map((at) => wrap(at.x + x, at.y + y));
      spots.forEach((a, n) => spots.slice(n + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.999)));
      for (const spot of spots) assert.ok(Math.hypot(spot.x, spot.y) < 2.52);
    }
  });
  test('a ball that changes sides is too small to be seen', () => {
    for (let d = 0; d < 6; d += 0.01) {
      const [a, b] = [bend(wrap(d, 0.4)), bend(wrap(d + 0.01, 0.4))];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 0.3) assert.ok(a.scale < 0.13 && b.scale < 0.13, `${d}: ${a.scale} ${b.scale}`);
    }
  });
  test('the middle stays as big as it is, the edge is the ball', () => {
    assert.equal(bend({ x: 0, y: 0 }).scale, 1);
    assert.ok(bend({ x: 9, y: 0 }).scale === 0 && Math.abs(bend({ x: 9, y: 0 }).x - RADIUS) < 1e-9);
  });
  test('it always stops with one of them in front', () => {
    for (let i = 0; i < 60; i++) {
      const at = settle(i * 0.37 - 7, 5 - i * 0.21);
      const front = CELLS[at.index]!;
      const spot = wrap(front.x + at.x, front.y + at.y);
      assert.ok(Math.hypot(spot.x, spot.y) < 1e-6);
      assert.ok(Math.hypot(at.x - (i * 0.37 - 7), at.y - (5 - i * 0.21)) <= 0.578);
    }
  });
});
