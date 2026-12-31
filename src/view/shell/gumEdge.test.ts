import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edgePath, hillAt } from './gumEdge';

test('wzgórek ma pełną wysokość na środku, łagodnie schodzi do zera i jest równy po obu stronach', () => {
  assert.ok(Math.abs(hillAt(0, 17, 40, 16) - 17) < 1e-9);
  let last = 17;
  for (let x = 0; x <= 60; x += 0.5) {
    const y = hillAt(x, 17, 40, 16);
    assert.equal(y, hillAt(-x, 17, 40, 16));
    assert.ok(y <= last + 1e-9 && last - y < 0.8, `skok przy ${x}`);
    last = y;
  }
  assert.equal(last, 0);
});

test('dołek to ten sam kształt w dół, a zero nic nie rusza', () => {
  assert.equal(hillAt(7, -9, 20, 14), -hillAt(7, 9, 20, 14));
  assert.equal(hillAt(0, 0, 20, 14), 0);
});

test('krawędź bez niczego to jedna prosta od brzegu do brzegu, a wzgórek zostawia brzegi w spokoju', () => {
  assert.equal(edgePath(390, 80, []), 'M-4 84V0L0.0 0.00L390.0 0.00H394V84Z');
  const path = edgePath(390, 80, [{ x: 195, h: 17, r: 40, foot: 16 }]);
  assert.match(path, /^M-4 84V0L0\.0 0\.00L/);
  assert.match(path, /L390\.0 0\.00H394V84Z$/);
  assert.ok(Math.min(...[...path.matchAll(/L[\d.]+ (-?[\d.]+)/g)].map((m) => Number(m[1]))) < -16.9);
});
