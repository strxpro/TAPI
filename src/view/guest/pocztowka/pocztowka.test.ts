import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fog, VenueRef, Visit } from '../../api/contract';
import { fit } from '../../kit/okno/fit';
import { PLATE_M } from '../../map/ice';
import { dayOf } from '../../map/trail';
import { branches, crackBetween, platesNear, rimOf } from './crack';
import { dayCard } from './day';
import { MOST, planOf, spread, tagOf } from './plan';

const KRAKOW = { id: 'pl-krakow', lat: 50.06, lng: 19.94 };
const venue = (id: string, name = id): VenueRef => ({ id, slug: id, name, kind: 'cafe', cover: null });
let count = 0;
const visit = (id: string, at: string, earned = 10, visitNo = 2): Visit => ({ id: `v${count++}`, at, venue: venue(id), earned, visitNo });
const place = (venueId: string, lat: number, lng: number): Fog['places'][number] => ({ venueId, lat, lng, visits: 1, lastAt: '2026-12-30T10:00:00Z' });
const PLACES = [place('kawa', 50.0614, 19.9372), place('lody', 50.0555, 19.9402), place('burger', 50.0512, 19.9449), place('daleko', 49.8012, 18.7885)];
/** Roughly the letters of the app. */
const measure = (text: string) => text.length * 0.56;
const now = Date.parse('2026-12-30T20:00:00Z');

test('dzień: bez wizyt nie ma kartki, a przedwczorajsza już się nie pokazuje', () => {
  assert.equal(dayCard([], PLACES, { now }), null);
  assert.equal(dayCard([visit('kawa', '2026-12-28T09:00:00Z')], PLACES, { now }), null);
  assert.equal(dayCard([visit('nieznane', '2026-12-30T09:00:00Z')], PLACES, { now }), null);
  // Somebody who asks for that very day gets it.
  assert.equal(dayCard([visit('kawa', '2026-12-28T09:00:00Z')], PLACES, { now, day: '2026-12-28' })?.stops.length, 1);
  assert.equal(dayCard([visit('kawa', '2026-12-28T09:00:00Z')], PLACES, { now, day: '2026-12-27' }), null);
});

test('dzień: miejsca w kolejności, druga wizyta to nadal jedno miejsce, punkty się sumują', () => {
  const day = dayCard([visit('lody', '2026-12-30T14:20:00Z', 40, 1), visit('kawa', '2026-12-30T17:00:00Z', 5), visit('kawa', '2026-12-30T07:35:00Z', 10), visit('burger', '2026-12-29T18:00:00Z', 90)], PLACES, { now })!;
  assert.deepEqual(day.stops.map(({ venue: { id } }) => id), ['kawa', 'lody']);
  assert.equal(day.earned, 55);
  assert.equal(day.stops[0]!.earned, 15);
  assert.equal(day.fresh, 1);
  assert.equal(day.day, '2026-12-30');
});

test('dzień: noc należy do wieczoru, w którym się zaczęła, a kartka jest o jednym mieście', () => {
  assert.equal(dayOf('2026-12-31T01:30:00Z'), '2026-12-30');
  assert.equal(dayOf('2026-12-31T03:30:00Z'), '2026-12-31');
  const night = dayCard([visit('burger', '2026-12-30T23:40:00Z'), visit('lody', '2026-12-30T19:00:00Z')], PLACES, { now: Date.parse('2026-12-31T09:00:00Z') })!;
  assert.equal(night.stops.length, 2);
  assert.equal(night.day, '2026-12-30');
  const trip = dayCard([visit('kawa', '2026-12-30T19:00:00Z'), visit('daleko', '2026-12-30T09:00:00Z')], PLACES, { now })!;
  assert.deepEqual(trip.stops.map(({ venue: { id } }) => id), ['kawa']);
});

test('pęknięcie: idzie po krawędziach tafli, od miejsca do miejsca, bez wielkich objazdów', () => {
  const [a, b] = [{ x: -310, y: 120 }, { x: 420, y: -260 }];
  const way = crackBetween(a, b);
  assert.deepEqual([way[0], way.at(-1)], [a, b]);
  assert.ok(way.length > 8);
  const long = way.slice(1).reduce((sum, at, i) => sum + Math.hypot(at.x - way[i]!.x, at.y - way[i]!.y), 0);
  assert.ok(long < Math.hypot(b.x - a.x, b.y - a.y) * 1.7, `${long}`);
  // Every corner on the way belongs to a plate that lies there.
  const corners = [...platesNear(way, PLATE_M)].flatMap(rimOf);
  for (const at of way.slice(1, -1)) assert.ok(corners.some(({ x, y }) => Math.hypot(x - at.x, y - at.y) < 0.5));
  assert.deepEqual(crackBetween(a, { x: a.x + 20, y: a.y }).length, 2);
  assert.ok(branches(way).length > 0);
  assert.equal(platesNear([a], 1).size, 1);
});

const planned = (stops: readonly { name: string; lat: number; lng: number }[], w = 350, h = 490, town = 'Kraków') =>
  planOf({ w, h, town: KRAKOW, stops, measure, title: (width, room) => fit(town, width, room, measure) });
const STOPS = PLACES.slice(0, 3).map(({ lat, lng }, i) => ({ lat, lng, name: ['Kromuś', 'Podwórko u Ciotki Hortensji', 'Mlask'][i]! }));
const crowd = Array.from({ length: 9 }, (_, i) => ({ lat: 50.0614 + i * 0.00004, lng: 19.9372, name: `Miejsce numer ${i}` }));

test('układ: rzeczy nie wychodzą z kartki, nie leżą na sobie i nie wchodzą na rogi z liczbami', () => {
  for (const stops of [STOPS.slice(0, 1), STOPS.slice(0, 2), STOPS, crowd]) {
    for (const [w, h] of [[350, 490], [260, 364], [1080, 1920]] as const) {
      const plan = planned(stops, w, h);
      assert.equal(plan.things.length, Math.min(MOST, stops.length));
      assert.equal(plan.cracks.length, stops.length - 1);
      for (const { x, y, size, tag, foot } of plan.things) {
        assert.ok(foot.x > plan.pin.x && foot.x < plan.pin.x + plan.pin.w && foot.y > plan.pin.y && foot.y < plan.pin.y + plan.pin.h * 0.8, 'miejsce poza oknem');
        assert.ok(x - tag.w / 2 >= -1 && x + tag.w / 2 <= w + 1, `${tag.text} ${x} ${tag.w}`);
        assert.ok(y - size / 2 > plan.name.y, 'rzecz leży na nazwie miasta');
        assert.ok(tag.y + tag.h / 2 < plan.pin.y + plan.pin.h - w * 0.12, 'podpis wchodzi na rogi');
      }
      for (const a of plan.things) for (const b of plan.things) if (a.index < b.index) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.size * 0.6, `${a.tag.text} na ${b.tag.text}`);
    }
  }
});

test('układ: długa nazwa miasta ma dwie linie, okno nadal jest pinezką', () => {
  const plan = planned(STOPS, 300, 420, 'Santa Teresa Gallura');
  assert.equal(plan.name.lines.length, 2);
  assert.ok(plan.pin.h / plan.pin.w >= 1 && plan.pin.w > 180);
  assert.ok(tagOf('Podwórko u Ciotki Hortensji przy starym młynie', 14, 150, measure).w <= 150.5);
  assert.equal(tagOf('Ulep', 14, 150, measure).text, 'Ulep');
});

test('układ: rzeczy z daleka zostają na swoich miejscach', () => {
  const zone = { x: 0, y: 0, w: 1000, h: 1000 };
  const [a, b] = spread([{ foot: { x: 200, y: 300 }, w: 60, size: 100, tag: 20 }, { foot: { x: 700, y: 800 }, w: 60, size: 100, tag: 20 }], zone);
  assert.deepEqual([a!.x, b!.x].map(Math.round), [200, 700]);
});
