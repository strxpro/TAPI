import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHAKE_EVERY, ShakeMeter } from './shake';

type Reading = [x: number, y: number, z: number];
/** Reads a made-up movement the way the sensor does and gives back the moments and forces of the shakes. */
function shakes(ms: number, move: (t: number) => Reading, every = SHAKE_EVERY): { at: number; force: number }[] {
  const meter = new ShakeMeter();
  const all: { at: number; force: number }[] = [];
  for (let t = 0; t <= ms; t += every) {
    const [x, y, z] = move(t);
    const force = meter.read({ x, y, z }, t);
    if (force !== null) all.push({ at: t, force });
  }
  return all;
}
/** A hand that moves the phone back and forth, held upright: gravity lies on y. */
const hand = (times: number, g: number, from = 300, to = Infinity) => (t: number): Reading =>
  t < from || t > to ? [0, -1, 0] : [g * Math.sin((2 * Math.PI * times * (t - from)) / 1000), -1, 0];

test('a shaken phone says so once, soon, and harder when it is shaken harder', () => {
  for (const times of [3, 4, 5, 7]) {
    const [first, ...more] = shakes(1000, hand(times, 2));
    assert.ok(first && first.at - 300 <= 700, `${times} a second: ${first?.at}`);
    assert.equal(more.length, 0, `${times} a second`);
  }
  const [soft, hard] = [1.4, 3.4].map((g) => shakes(1200, hand(5, g))[0]?.force ?? 0);
  assert.ok(soft! > 0 && soft! < 0.4 && hard! > 0.9 && hard! <= 1, `${soft} ${hard}`);
});

test('it lies in the hand any way, also when Android reads it less often', () => {
  assert.equal(shakes(1200, (t) => [0, 2 * Math.sin(t / 32), -1 + 2 * Math.sin(t / 32)]).length, 1);
  assert.equal(shakes(1200, hand(4, 2.2), 50).length, 1);
});

test('shaken without a break it counts again only after a rest', () => {
  const at = shakes(4000, hand(5, 2)).map((one) => one.at);
  assert.ok(at.length >= 2 && at.length <= 4, String(at));
  for (let i = 1; i < at.length; i++) assert.ok(at[i]! - at[i - 1]! >= 900, String(at));
});

test('a walk, a turn in the hand, a knock and a single jerk are not a shake', () => {
  assert.equal(shakes(10_000, hand(2, 0.5)).length, 0, 'a walk');
  assert.equal(shakes(3000, (t) => [Math.sin(t / 400), -Math.cos(t / 400), 0]).length, 0, 'turned round');
  assert.equal(shakes(2000, (t) => (t > 500 && t < 620 ? [0, -1, 3 * (Math.floor(t / 32) % 2 ? 1 : -1) * (1 - (t - 500) / 120)] : [0, -1, 0])).length, 0, 'put down on a table');
  assert.equal(shakes(2000, hand(4, 2, 300, 550)).length, 0, 'once there and back');
  assert.equal(shakes(6000, (t) => (t % 1500 < 90 ? [2, -1, 0] : [0, -1, 0])).length, 0, 'a push now and then');
});
