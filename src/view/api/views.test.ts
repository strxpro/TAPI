import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memoryNotes, NOTE } from './storage';
import { ViewCounter } from './viewCounter';

test('a card is counted once a day from one phone', async () => {
  const notes = memoryNotes();
  const told: string[] = [];
  let [today, works] = ['2027-03-05', false];
  const counter = new ViewCounter(notes, async (id) => {
    if (!works) throw new Error('offline');
    told.push(id);
  }, () => today);
  await counter.count('a');
  assert.equal(notes.get(NOTE.views), null, 'what did not arrive is not marked as counted');
  works = true;
  await Promise.all([counter.count('a'), counter.count('a'), counter.count('b')]);
  await counter.count('a');
  assert.deepEqual(told, ['a', 'b']);
  today = '2027-03-06';
  await counter.count('a');
  assert.deepEqual([told, notes.get(NOTE.views)], [['a', 'b', 'a'], '{"date":"2027-03-06","ids":["a"]}']);
});
