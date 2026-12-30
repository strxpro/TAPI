import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, groundOf, mix, pairOf, PLACE_TONES, toneFor, WORLD_TONES } from './tokens';

test('every pair can be read, in both themes', () => {
  for (const look of ['light', 'dark'] as const) {
    for (const tone of PLACE_TONES) {
      const pair = pairOf(tone, look);
      assert.ok(contrast(pair) >= 5.5, `${tone} ${look} ${contrast(pair)}`);
      assert.ok(contrast([mix(pair[0], pair[1], 0.15), pair[1]]) >= 4.4, `${tone} ${look} tint`);
    }
    for (const world of ['guest', 'biz', 'admin'] as const) {
      assert.ok(contrast(groundOf(world, look)) >= 7);
      for (const tone of WORLD_TONES) assert.ok(contrast(pairOf(tone, look, world)) >= 5.5, `${world} ${tone} ${look}`);
    }
  }
});

test('colours of places are stable and well spread', () => {
  assert.equal(toneFor('venue-1'), toneFor('venue-1'));
  const count = new Map<string, number>();
  for (let i = 0; i < 900; i++) count.set(toneFor(`v${i}`), (count.get(toneFor(`v${i}`)) ?? 0) + 1);
  assert.equal(count.size, PLACE_TONES.length);
  for (const [tone, n] of count) assert.ok(n > 60 && n < 145, `${tone}: ${n}`);
});
