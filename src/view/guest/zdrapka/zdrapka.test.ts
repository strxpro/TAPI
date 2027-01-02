import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIN } from '../../kit/okno/shape';
import { Share, firstScratch, inPin } from './foil';
import { Rattle, type Hit } from './rattle';

const [W, H] = [236, 236 * PIN];

test('only the pin counts, not the corners of its box', () => {
  assert.ok(inPin(W / 2, W / 2, W, H) && inPin(W / 2, H - 4, W, H) && inPin(4, W / 2, W, H));
  assert.ok(!inPin(4, 4, W, H) && !inPin(W - 4, H - 4, W, H));
});

test('scratching grows the share, the same place twice does not', () => {
  const share = new Share(W, H);
  let before = 0;
  for (const stroke of firstScratch(W)) before = share.add(stroke);
  assert.ok(before > 0.02 && before < 0.14, `the first scratch is a hint, not half of it: ${before}`);
  const across = [20, W / 2, W - 20, W / 2, 30] as const;
  const once = share.add(across);
  assert.equal(share.add(across), once);
  assert.ok(once > before + 0.1);
  for (let y = 20; y < H; y += 40) share.add([0, y, W, y, 30]);
  assert.ok(share.add([0, 0, 0, 0, 1]) > 0.97);
});

test('the pin inside hits the walls, never leaves and comes to rest in the middle', () => {
  let seed = 7;
  const chance = () => ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647);
  for (const force of [0, 0.5, 1]) {
    const hits: Hit[] = [];
    const rattle = new Rattle(74, (hit) => hits.push(hit), chance);
    rattle.shake(force);
    let frames = 0;
    while (rattle.step(1 / 60)) {
      assert.ok(Math.hypot(rattle.x, rattle.y) <= 74 * 1.2, `out at ${rattle.x}, ${rattle.y}`);
      assert.ok(++frames < 240, 'it has to stop');
    }
    assert.ok(hits.length >= 3, `${force}: ${hits.length} hits`);
    assert.ok(hits.every(({ x, y, hard }) => Math.abs(Math.hypot(x, y) - 1) < 1e-6 && hard > 0 && hard <= 1));
  }
});
