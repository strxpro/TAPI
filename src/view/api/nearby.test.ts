import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NEARBY } from '../config/business';
import type { VenuePin } from './contract';
import { NearAlerts, countPins, districtAt, highlight, metresBetween, minutesByBike, minutesOnFoot, nearHits } from './nearby';
import { NOTE, memoryNotes } from './storage';

const HOUR = 3_600_000;
const HERE = { lat: 50.05, lng: 19.94, accuracyM: 20 };
/** About `north` metres to the north of here. */
const pin = (id: string, north: number, more: Partial<VenuePin> = {}): VenuePin => ({
  id, name: id, kind: 'cafe', lat: HERE.lat + north / 111_195, lng: HERE.lng, open: true, offer: false, sponsored: false, visited: false, district: 'Podgórze', ...more,
});
const marked = (text: string, typed: string) => highlight(text, typed).map((piece) => (piece.hit ? `[${piece.text}]` : piece.text)).join('');

describe('districts', () => {
  test('the name most venues around give', () => {
    assert.equal(districtAt(HERE, [pin('a', 100), pin('b', 200), pin('c', 50, { district: 'Zabłocie' })]), 'Podgórze');
  });
  test('no name when it would be a guess', () => {
    assert.equal(districtAt(HERE, [pin('a', 100)]), null, 'one venue');
    assert.equal(districtAt(HERE, [pin('a', 100), pin('b', 100, { district: 'Zabłocie' })]), null, 'half and half');
    assert.equal(districtAt(HERE, [pin('a', 900), pin('b', 950)]), null, 'too far');
    assert.equal(districtAt(HERE, [pin('a', 1, { district: null }), pin('b', 1, { district: null })]), null, 'nobody said');
    assert.equal(districtAt({ ...HERE, accuracyM: 500 }, [pin('a', 1), pin('b', 1)]), null, 'a rough reading');
  });
});

test('a way on foot and by bike', () => {
  assert.equal(Math.round(metresBetween(HERE, pin('a', 1_000))), 1_000);
  assert.deepEqual([minutesOnFoot(0), minutesOnFoot(300), minutesOnFoot(1_000), minutesByBike(1_000)], [1, 6, 18, 6]);
});

test('numbers for the filters', () => {
  const counts = countPins([pin('a', 0, { traits: ['laptops'], offer: true, isNew: true }), pin('b', 0, { open: false, district: 'Zabłocie', traits: ['laptops', 'vinyl'] }), pin('c', 0, { district: 'Kazimierz', followed: true }), pin('d', 0, { district: null }), pin('e', 0)]);
  assert.deepEqual(counts, {
    open: 4, offer: 1, fresh: 1, followed: 1, traits: { laptops: 2, vinyl: 1 },
    districts: [{ name: 'Podgórze', count: 2 }, { name: 'Kazimierz', count: 1 }, { name: 'Zabłocie', count: 1 }],
  });
  assert.deepEqual(countPins([]), { open: 0, offer: 0, fresh: 0, followed: 0, districts: [], traits: {} });
});

test('the typed letters stand out, with and without Polish letters', () => {
  assert.equal(marked('Żółty Słoń', 'zol'), '[Żół]ty Słoń');
  assert.equal(marked('Zolty Slon', 'żółty sło'), '[Zolty Slo]n', 'as a whole');
  assert.equal(marked('Kawa u Kawki', 'KAW'), '[Kaw]a u [Kaw]ki');
  assert.equal(marked('Zakawka u Kawki', 'kaw'), 'Zakawka u [Kaw]ki', 'the beginning of a word goes first');
  assert.equal(marked('Zakawka', 'kaw'), 'Za[kaw]ka', 'the search looks inside words too');
  assert.equal(marked('Pod Wieżą', 'wieza pod'), '[Pod] [Wieżą]', 'word by word');
  assert.equal(marked('Bar – Mleczny', 'bar mle'), '[Bar – Mle]czny');
  assert.equal(marked('Café 5+', 'cafe\u0301 5'), '[Café 5]+');
  assert.equal(marked('Bar', 'zupa'), 'Bar');
  assert.equal(marked('Bar', '%_ '), 'Bar');
  assert.equal(marked('', 'a'), '');
  assert.equal(highlight('Żółty Słoń', 'zol').map(({ text }) => text).join(''), 'Żółty Słoń');
});

describe('„Powiadom, gdy będę blisko”', () => {
  const NOW = Date.parse('2027-01-05T10:00:00Z');
  const pins = [pin('far', NEARBY.radiusM + 20), pin('b', 150), pin('a', 50), pin('shut', 10, { open: false }), pin('other', 5)];

  test('only what was asked for, close and open, the closest first', () => {
    assert.deepEqual(nearHits(HERE, { a: null, b: null, far: null, shut: null }, pins, NOW).map(({ id }) => id), ['a', 'b']);
    assert.deepEqual(nearHits({ ...HERE, accuracyM: NEARBY.accuracyM + 1 }, { a: null }, pins, NOW), []);
  });

  test('said once and not again before a day has passed', () => {
    const alerts = new NearAlerts(memoryNotes());
    alerts.open('ola');
    alerts.set('a', true);
    assert.equal(alerts.take(HERE, pins, NOW).length, 1);
    assert.equal(alerts.take(HERE, pins, NOW + 23 * HOUR).length, 0);
    assert.equal(alerts.take(HERE, pins, NOW + NEARBY.againHours * HOUR).length, 1);
  });

  test('the list survives a restart, belongs to one person and never goes past the limit', () => {
    const notes = memoryNotes();
    const alerts = new NearAlerts(notes);
    alerts.open('ola');
    for (let i = 0; i < NEARBY.max; i++) assert.ok(alerts.set(`v${i}`, true));
    assert.equal(alerts.set('one too many', true), false);
    assert.ok(alerts.set('v0', true), 'already there');
    const again = new NearAlerts(notes);
    again.open('ola');
    assert.equal(Object.keys(again.list()).length, NEARBY.max);
    again.open(null);
    assert.deepEqual([again.list(), notes.get(NOTE.near)], [{}, null]);
  });

  test('the last one off leaves nothing on the phone, a broken note is not a list', () => {
    const notes = memoryNotes();
    const alerts = new NearAlerts(notes);
    alerts.open(null);
    alerts.set('a', true);
    alerts.set('a', false);
    assert.equal(notes.get(NOTE.near), null);
    for (const broken of ['{', '1', '{"person":null,"list":[1]}', '{"person":null,"list":{"a":"x"}}', '{"person":null}']) {
      notes.set(NOTE.near, broken);
      alerts.open(null);
      assert.ok(Object.values(alerts.list()).every((at) => at === null || typeof at === 'number'), broken);
    }
  });

  test('nothing about the place where the person stands is written down', () => {
    const notes = memoryNotes();
    const alerts = new NearAlerts(notes);
    alerts.open('ola');
    alerts.set('a', true);
    alerts.take(HERE, pins, NOW);
    assert.doesNotMatch(notes.get(NOTE.near) ?? '', /50\.|19\.|lat|lng/);
  });
});
