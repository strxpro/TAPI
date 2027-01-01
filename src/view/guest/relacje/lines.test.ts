import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesIn } from './lines';

test('words in a circle: all of them or none, and never cut', () => {
  assert.deepEqual(linesIn('Kto na kawę?', 7), ['Kto na', 'kawę?']);
  assert.equal(linesIn('Siedzimy do zamknięcia', 7), null);
  assert.equal(linesIn('raz dwa trzy cztery pięć sześć', 7), null);
  assert.equal(linesIn('', 7), null);
});
