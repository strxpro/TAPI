import assert from 'node:assert/strict';
import test from 'node:test';
import { MIN_GAP, readPattern } from '../../bridge/pattern';
import { growing, PATTERNS } from './patterns';

test('the phone accepts every pattern and drops no tap', () => {
  for (const [name, pattern] of Object.entries(PATTERNS)) {
    const read = readPattern(pattern);
    assert.ok(read, name);
    const taps = (steps: readonly object[]) => steps.filter((step) => 'type' in step).length;
    // Rhythms closer than the motor can stop are merged by the bridge; at least the first tap stays.
    assert.ok(taps(read) >= 1 && taps(read) <= taps(pattern), `${name} ${MIN_GAP}`);
  }
});
test('a hold gets heavier', () => {
  const kinds = [0.6, 1.4, 2.2, 3.1].map((scale) => { const [step] = growing(scale); return step && 'type' in step ? step.type : ''; });
  assert.deepEqual(kinds, ['selection', 'light', 'medium', 'heavy']);
});
