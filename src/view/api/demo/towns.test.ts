import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bench, refusal } from './testing';
import { seedPart } from './seed';
import { PACKS } from './seed/packs';
import { VENUES } from './seed/venues';

const BOLOGNA = 'it-bologna';
const packs = (storage: Map<string, string>): string[] => (JSON.parse(storage.get('demo.state') ?? '{}') as { packs?: string[] }).packs ?? [];
const all = { limit: 50 } as const;

describe('the places of another town', () => {
  test('a phone in Kraków does not read them, one that goes there finds everything in euro and Italian', async () => {
    const b = await bench();
    const { items } = await b.api.call('venues.list', all);
    assert.ok(items.length <= VENUES.length && items.every(({ town }) => town?.id === 'pl-krakow'));
    assert.deepEqual(packs(b.storage), []);

    const now = await b.api.call('towns.get', { town: BOLOGNA });
    assert.deepEqual([now.town.name.pl, now.venues, now.events > 0, now.nearest.length], ['Bolonia', 10, true, 0]);
    const there = await b.api.call('venues.list', { ...all, town: BOLOGNA });
    assert.equal(there.items.length, 10);
    assert.ok(there.items.every(({ town }) => town?.id === BOLOGNA && town.country === 'IT'));
    assert.equal((await b.api.call('venues.pins', { town: BOLOGNA })).length, 10);
    const events = await b.api.call('events.list', { ...all, town: BOLOGNA });
    // The walk of today is over.
    assert.equal(events.items.length, 7);
    assert.ok((await b.api.call('stories.list', { town: BOLOGNA })).length > 2);

    const draft = await b.api.call('plans.generate', {
      town: BOLOGNA, date: '2027-03-06', from: '10:00', to: '20:00', people: 2, moods: [], pace: 'normal', budgetGrosze: 6_000, start: null, seed: 7,
    });
    assert.equal(draft.currency, 'EUR');
    assert.ok(draft.stops.length > 2);
    for (const { place: { lat, lng, name } } of draft.stops) assert.ok(Math.abs(lat - 44.49) < 0.1 && Math.abs(lng - 11.34) < 0.1, name.pl);
    // Kraków is as it was.
    assert.equal((await b.api.call('venues.list', { ...all, town: 'pl-krakow' })).items.length, items.length);
  });

  test('a link opens at once, and what was saved there is there after a restart', async () => {
    const b = await bench();
    await b.enter('Ania');
    const venue = await b.api.call('venues.get', { venueId: 'v-fruscio' });
    assert.equal(venue.town?.id, BOLOGNA);
    await b.api.call('saves.set', { type: 'venue', id: 'v-fruscio', saved: true } as never);
    assert.deepEqual(packs(b.storage), ['bologna']);
    await b.restart();
    assert.equal((await b.api.call('venues.get', { venueId: 'v-fruscio' })).saved, true);
    b.set('2027-03-08', '11:00');
    assert.equal((await b.api.call('venues.get', { venueId: 'v-fruscio' })).open.open, true);
    await b.api.demo.reset();
    assert.deepEqual(packs(b.storage), []);
    assert.ok((await b.api.call('venues.list', all)).items.every(({ town }) => town?.id === 'pl-krakow'));
  });

  test('a small town without places shows the nearest ones and keeps the wish to be told', async () => {
    const b = await bench();
    await b.enter('Ania');
    const modena = await b.api.call('towns.get', { town: 'it-modena' });
    assert.deepEqual([modena.venues, modena.wished, modena.nearest[0]?.venue.town?.id], [0, false, BOLOGNA]);
    assert.ok((modena.nearest[0]?.fromM ?? 0) > 30_000);
    await b.api.call('profile.wish', { kind: 'city', value: 'Modena', wanted: true, town: 'it-modena' });
    assert.equal((await b.api.call('towns.get', { town: 'it-modena' })).wished, true);
    await refusal(b.api.call('towns.get', { town: 'it-nowhere' }), 'invalid');
  });

  test('a pack knows the links and the stands that lead to it, and nothing else brings it', async () => {
    const b = await bench();
    for (const { names, read } of Object.values(PACKS)) {
      const { venues = [], events = [], stands = [] } = seedPart(await read(), b.now(), '2027-03-05');
      assert.deepEqual([...names].sort(), [...venues.map(({ id }) => id), ...events.map(({ id }) => id), ...stands.map(({ code }) => code)].sort());
    }
    await refusal(b.api.call('venues.get', { venueId: 'v-nobody' }), 'not_found');
    assert.deepEqual(packs(b.storage), []);
    assert.equal((await b.api.call('tap.preview', { code: 'frsc-e999' })).venue.id, 'v-fruscio');
    assert.deepEqual(packs(b.storage), ['bologna']);
  });

  test('two questions at the same time read them once', async () => {
    const b = await bench();
    const [one, two, three] = await Promise.all([
      b.api.call('venues.get', { venueId: 'v-lume' }), b.api.call('venues.list', { ...all, town: BOLOGNA }), b.api.call('venues.get', { venueId: 'v-gomiti' }),
    ]);
    assert.deepEqual([one.id, two.items.length, three.id], ['v-lume', 10, 'v-gomiti']);
  });
});
