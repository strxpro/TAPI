import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dotsAround, dotsFor } from './dots';

test('kropki mówią prawdę: zero to zero, komplet to komplet, a „prawie” nie udaje kompletu', () => {
  assert.equal(dotsFor(0, 24), 0);
  assert.equal(dotsFor(0.001, 24), 1);
  assert.equal(dotsFor(0.5, 24), 12);
  assert.equal(dotsFor(0.999, 24), 23);
  assert.equal(dotsFor(1, 24), 24);
  assert.equal(dotsFor(1.4, 24), 24);
});

test('kropki stoją równo dookoła pinezki, od jej czubka w lewo, i zawsze poza nią', () => {
  const dots = dotsAround(200, 16, 28);
  assert.equal(dots.length, 28);
  const [tip, next] = [dots[0]!, dots[1]!];
  assert.ok(Math.abs(tip.x - 100) < 0.5 && tip.y > 209);
  assert.ok(next.x < tip.x);
  const steps = dots.map((dot, i) => { const to = dots[(i + 1) % dots.length]!; return Math.hypot(to.x - dot.x, to.y - dot.y); });
  assert.ok(Math.max(...steps) - Math.min(...steps) < 3, `odstępy od ${Math.min(...steps)} do ${Math.max(...steps)}`);
  assert.ok(Math.min(...dots.map((dot) => dot.y)) < -15 && Math.max(...dots.map((dot) => dot.x)) > 215);
});
