import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshCells } from './fresh';

test('only what this person has not seen yet comes out of the fog', () => {
  const note = JSON.stringify({ me: 'ola', cells: ['a', 'b'] });
  assert.deepEqual(freshCells(note, 'ola', ['a', 'b', 'c', 'c']), ['c']);
  assert.deepEqual(freshCells(note, 'ola', ['a']), []);
  assert.deepEqual(freshCells(note, 'ala', ['a', 'c']), ['a', 'c'], 'somebody else on this phone starts from their own');
});

test('no note, a broken one or one of an older version: everything is new, once', () => {
  for (const note of [null, '', '{', '[]', '{"me":"ola"}', '{"me":"ola","cells":7}']) assert.deepEqual(freshCells(note, 'ola', ['a', 'a', 'b']), ['a', 'b']);
});
