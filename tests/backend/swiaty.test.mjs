/** The checker behind the parity tests has to notice a list of a fixed length that is too short or of the wrong kind. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contractChecker, demoWorld } from './swiaty.mjs';

const photoIn = (value) => {
  if (!value || typeof value !== 'object') return null;
  if ('ref' in value && 'focal' in value) return value;
  for (const one of Object.values(value)) {
    const found = photoIn(one);
    if (found) return found;
  }
  return null;
};

test('a place of a cut-out is exactly three numbers', async () => {
  const check = contractChecker();
  const world = await demoWorld();
  const list = structuredClone(await (await world.phone('Celina')).call('venues.list', {}));
  const photo = photoIn(list);
  assert.ok(photo, 'the sample venues have photographs');
  const wrong = (pin) => {
    photo.cut = { ref: photo.ref, width: 10, height: 10, pose: { pin, full: [0.5, 0.6, 1.2] } };
    return check('venues.list', list).filter((one) => one.includes('.pose'));
  };
  assert.deepEqual(wrong([0.5, 0.5, 1]), []);
  assert.equal(wrong([0.5, 0.5]).length, 1);
  assert.equal(wrong([0.5, 0.5, 1, 2]).length, 1);
  assert.equal(wrong([0.5, 'x', 1]).length, 1);
});
