import assert from 'node:assert/strict';
import { test } from 'node:test';
import { first, stop } from './says';

test('the biggest group is named, two equal ones together, three equal ones not at all', () => {
  assert.deepEqual(first({ people: 20, groups: [{ key: 'a', people: 12 }, { key: 'b', people: 8 }, { key: 'c', people: null }] }), { keys: ['a'], share: 0.6 });
  assert.deepEqual(first({ people: 20, groups: [{ key: 'a', people: 8 }, { key: 'b', people: 8 }] }), { keys: ['a', 'b'], share: 0.4 });
  assert.equal(first({ people: 18, groups: [{ key: 'a', people: 6 }, { key: 'b', people: 6 }, { key: 'c', people: 6 }] }), null);
});
test('too few people say nothing', () => {
  assert.equal(first({ people: null, groups: [{ key: 'a', people: null }] }), null);
  assert.equal(first({ people: null, groups: [] }), null);
});
test('the step where most of them stop; a step that gains people is no stop', () => {
  assert.deepEqual(stop([{ step: 'hi', opened: 100 }, { step: 'guide1', opened: 90 }, { step: 'mail', opened: 45 }, { step: 'name', opened: 60 }]), { step: 'guide1', on: 0.5 });
  assert.equal(stop([{ step: 'hi', opened: null }, { step: 'guide1', opened: 9 }]), null);
  assert.equal(stop([]), null);
});
