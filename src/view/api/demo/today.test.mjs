import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contractChecker } from '../../../../tests/backend/swiaty.mjs';
import { bench, refusal } from './testing.ts';
import { DAY, HOUR } from './time.ts';

const KRAKOW = 'pl-krakow';
const placeOf = (card) => card.venue?.id ?? card.event?.venue?.id;

test('„Dziś dla Ciebie”: najwyżej pięć kart, każda z innego powodu i z innego miejsca, a jutro inne', async () => {
  const b = await bench();
  const check = contractChecker();
  const seen = [];
  for (let day = 0; day < 14; day++) {
    for (const who of [null, 'Ola']) {
      if (who && !day) await b.enter('Ola');
      const { date, cards } = await b.api.call('today.cards', { town: KRAKOW });
      assert.deepEqual(check('today.cards', { date, cards }), []);
      assert.ok(cards.length >= 3 && cards.length <= 5, `${date}: ${cards.length}`);
      assert.equal(new Set(cards.map(({ why }) => why)).size, cards.length);
      const places = cards.map(placeOf).filter(Boolean);
      assert.equal(new Set(places).size, places.length, `${date}: ${places}`);
      const { items } = await b.api.call('events.list', { town: KRAKOW, from: date, to: date });
      for (const card of cards) {
        if (card.why !== 'friends' && card.why !== 'event') assert.equal(card.venue.alcohol, false);
        if (card.why === 'event') assert.ok(!items.some(({ id }) => id === card.event.id), 'today’s events stand at the top of the screen');
        if (card.why === 'table') {
          const { slots } = await b.api.call('bookings.slots', { venueId: card.venue.id, date: card.date, party: card.party });
          assert.notEqual(slots.find(({ time }) => time === card.time)?.state ?? 'full', 'full');
        }
      }
      seen.push(cards.map((card) => `${card.why} ${placeOf(card)}`).join(', '));
    }
    b.pass(DAY);
  }
  assert.ok(new Set(seen.filter((_, n) => n % 2)).size > 8, 'every day brings something else');
});

test('małe miasto: trzy dobre adresy różnego rodzaju i nic zmyślonego', async () => {
  const b = await bench();
  for (const town of ['pl-skoczow', 'pl-cieszyn', 'pl-pszczyna', 'it-santa-teresa-gallura']) {
    const { cards } = await b.api.call('today.cards', { town });
    assert.equal(cards.length, 3, town);
    assert.equal(new Set(cards.map(({ venue }) => venue.kind)).size, 3, town);
    for (const card of cards) assert.equal((card.venue ?? card.event)?.town?.id, town);
  }
});

test('„Idę” zapisuje wydarzenie i widzą to tylko znajomi', async () => {
  const b = await bench('2027-03-05', '14:00');
  const walk = async () => (await b.api.call('events.list', { town: KRAKOW })).items.find(({ id }) => id === 'e-spacer');
  const before = await walk();
  assert.deepEqual([before?.going, before?.goingCount, before?.friendsGoing], [false, 2, []], 'a stranger learns how many, never who');
  await b.enter('Ania');
  assert.deepEqual((await walk())?.friendsGoing?.map(({ name }) => name), ['Zosia']);
  assert.deepEqual(await b.api.call('saves.set', { type: 'event', id: 'e-spacer', saved: true, going: true }), { saved: true, remindAt: null, going: true });
  const mine = await walk();
  assert.deepEqual([mine?.going, mine?.saved, mine?.goingCount], [true, true, 3]);
  // The bell is another switch: it does not take the promise back.
  assert.equal((await b.api.call('saves.set', { type: 'event', id: 'e-spacer', saved: true, remind: false })).going, true);
  assert.equal((await b.api.call('saves.set', { type: 'event', id: 'e-spacer', saved: true, going: false })).going, false);
  assert.deepEqual([(await walk())?.saved, (await walk())?.going], [true, false]);
  await b.api.call('saves.set', { type: 'event', id: 'e-spacer', saved: true, going: true });
  await b.api.call('saves.set', { type: 'event', id: 'e-spacer', saved: false });
  assert.deepEqual([(await walk())?.saved, (await walk())?.going, (await walk())?.goingCount], [false, false, 2]);
  await refusal(b.api.call('saves.set', { type: 'event', id: 'e-nie-ma', saved: true, going: true }), 'not_found');
  b.pass(7 * HOUR);
  await refusal(b.api.call('saves.set', { type: 'event', id: 'e-spacer', saved: true, going: true }), 'expired');
});
