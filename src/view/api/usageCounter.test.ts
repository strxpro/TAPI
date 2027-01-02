import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UsageLine } from './contract';
import { memoryNotes, NOTE } from './storage';
import { UsageCounter } from './usageCounter';

const made = (fail = false) => {
  const sent: UsageLine[][] = [];
  const state = { fail };
  const notes = memoryNotes();
  const counter = new UsageCounter(notes, async (lines) => { if (state.fail) throw new Error('offline'); sent.push(lines); });
  return { sent, state, notes, counter };
};

test('the same thing twice is one line, and a parcel holds only part, act and number', async () => {
  const { counter, sent } = made();
  counter.add('map', 'open');
  counter.add('map', 'open');
  counter.add('map', 'left');
  await counter.send();
  assert.deepEqual(sent, [[{ at: 'map', act: 'open', n: 2 }, { at: 'map', act: 'left', n: 1 }]]);
  await counter.send();
  assert.equal(sent.length, 1, 'nothing new, nothing sent');
});
test('without a connection the numbers wait for the next parcel', async () => {
  const { counter, sent, state } = made(true);
  counter.add('city', 'open');
  await counter.send();
  counter.add('city', 'open');
  state.fail = false;
  await counter.send();
  assert.deepEqual(sent, [[{ at: 'city', act: 'open', n: 2 }]]);
});
test('switched off: nothing is counted, nothing goes, and what waited is forgotten; the choice stays on the phone', async () => {
  const { counter, sent, notes } = made();
  counter.add('city', 'open');
  counter.turn(false);
  counter.add('map', 'open');
  await counter.send();
  assert.deepEqual(sent, []);
  assert.equal(counter.on, false);
  assert.equal(notes.get(NOTE.usage), 'no');
  counter.turn(true);
  counter.add('map', 'open');
  await counter.send();
  assert.deepEqual(sent, [[{ at: 'map', act: 'open', n: 1 }]]);
  assert.equal(notes.get(NOTE.usage), null);
});
test('a line never says more than the server takes', async () => {
  const { counter, sent } = made();
  for (let i = 0; i < 500; i++) counter.add('talk', 'done');
  await counter.send();
  assert.equal(sent[0]?.[0]?.n, 200);
});
