import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exactInstant, instant, iso, MINUTE, toLocal } from './time';

test('every quarter of a year with two changes of the clock is read as the system reads it', () => {
  const zone = 'Europe/Warsaw';
  const system = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  for (let at = Date.UTC(2026, 9, 20); at < Date.UTC(2027, 3, 5); at += 15 * MINUTE) {
    const { date, time } = toLocal(at, zone);
    assert.equal(`${date} ${time}`, system.format(at));
    const back = exactInstant(date, time, zone);
    // An hour that comes twice means the first one.
    assert.ok(back === at || back === at - 60 * MINUTE, iso(at));
  }
});

test('zones far from Greenwich and the hour that does not exist', () => {
  assert.equal(iso(instant('2027-01-05', '08:00', 'Pacific/Auckland')), '2027-01-04T19:00:00.000Z');
  assert.equal(iso(instant('2027-01-05', '08:00', 'America/New_York')), '2027-01-05T13:00:00.000Z');
  assert.equal(exactInstant('2027-03-28', '02:30', 'Europe/Warsaw'), null);
});
