import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hourOf, seat, SKY, stepOf } from './crowd';

const of = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (all: readonly ({ id: string } | null)[]) => all.map((one) => one?.id ?? '-').join('');

test('lokal trzyma swoje miejsce na wzgórzu, dopóki jest otwarty, a nowy siada na wolnym', () => {
  const first = seat([], of('a', 'b', 'c', 'd', 'e'), 3);
  assert.equal(ids(first), 'abc');
  assert.equal(ids(seat(first, of('a', 'c', 'd', 'e'), 3)), 'adc');
  assert.equal(ids(seat(first, of('b'), 3)), '-b-');
  assert.equal(ids(seat(first, [], 3)), '---');
  // The first two stand in front: whoever is behind comes forward.
  assert.equal(ids(seat(seat([], of('a', 'b', 'c', 'd'), 4, 2), of('b', 'd'), 4, 2)), 'db--');
});

test('koło staje na pełnych połówkach zegara, a na początku stoi na teraz', () => {
  const now = 19 + 4 / 60;
  assert.equal(hourOf(0, now), now);
  assert.equal(hourOf(1, now), 19.5);
  for (let step = 0; step <= 24; step++) assert.equal(stepOf(hourOf(step, now), now, 24), step);
  assert.equal(stepOf(18, now, 24), 0);
  assert.equal(stepOf(99, now, 24), 24);
  for (let step = 0; step <= 24; step++) assert.equal(stepOf(hourOf(step, 19.45), 19.45, 24), step === 1 ? 0 : step);
});

test('niebo nie ma dziur', () => {
  assert.equal(SKY[0].from, 0);
  assert.equal(SKY.at(-1)!.to, 24);
  SKY.forEach((field, i) => i && assert.equal(field.from, SKY[i - 1]!.to));
});
