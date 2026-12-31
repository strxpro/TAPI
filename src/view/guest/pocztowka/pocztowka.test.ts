import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fog, VenueRef, Visit } from '../../api/contract';
import { fit } from '../../kit/okno/fit';
import { PLATE_M } from '../../map/ice';
import { dayOf } from '../../map/trail';
import { branches, crackBetween, platesNear, rimOf } from './crack';
import { dayCards } from './day';
import { BIG, letterOf, MORE } from './letter';
import { LEAST, MOST, planOf, spread, tagOf } from './plan';

const KRAKOW = { id: 'pl-krakow', lat: 50.06, lng: 19.94 };
const venue = (id: string, name = id): VenueRef => ({ id, slug: id, name, kind: 'cafe', cover: null });
let count = 0;
const visit = (id: string, at: string, earned = 10, visitNo = 2): Visit => ({ id: `v${count++}`, at, venue: venue(id), earned, visitNo });
const place = (venueId: string, lat: number, lng: number): Fog['places'][number] => ({ venueId, lat, lng, visits: 1, lastAt: '2026-12-30T10:00:00Z' });
const PLACES = [place('kawa', 50.0614, 19.9372), place('lody', 50.0555, 19.9402), place('burger', 50.0512, 19.9449), place('daleko', 49.8012, 18.7885)];
/** Roughly the letters of the app. */
const measure = (text: string) => text.length * 0.56;
const now = Date.parse('2026-12-30T20:00:00Z');
const dayCard = (...all: Parameters<typeof dayCards>) => dayCards(...all)[0] ?? null;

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

test('dzień: każde miasto ma swoją kartkę, ostatnie pierwszą, i nic nie ginie', () => {
  const cards = dayCards([visit('lody', '2026-12-30T18:00:00Z', 30), visit('daleko', '2026-12-30T12:00:00Z', 20), visit('kawa', '2026-12-30T08:00:00Z', 10)], PLACES, { now });
  assert.deepEqual(cards.map(({ stops }) => stops.map(({ venue: { id } }) => id)), [['kawa', 'lody'], ['daleko']]);
  assert.deepEqual(cards.map(({ earned }) => earned), [40, 20]);
});

test('dzień: próba stojaka przez obsługę nie jest wizytą', () => {
  // Such a tap has no points; a visit always has some.
  assert.deepEqual(dayCards([visit('burger', '2026-12-30T19:00:00Z', 0)], PLACES, { now }), []);
  const [day, ...more] = dayCards([visit('burger', '2026-12-30T19:00:00Z', 0), visit('kawa', '2026-12-29T09:00:00Z', 10)], PLACES, { now });
  assert.deepEqual([day!.day, day!.stops.map(({ venue: { id } }) => id), more.length], ['2026-12-29', ['kawa'], 0]);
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

interface Named { name: string; lat: number; lng: number }
const planned = (stops: readonly Named[], w = 350, h = w * 1.4, town = 'Kraków') =>
  planOf({
    w, h, town: KRAKOW, stops, measure, title: (width, room) => fit(town, width, room, measure),
    corner: { count: String(stops.length), notes: stops.length > 2 ? ['miejsca', '2 nowe'] : ['miejsce'] }, rest: (left) => `i jeszcze ${left}`,
  });
const STOPS = PLACES.slice(0, 3).map(({ lat, lng }, i) => ({ lat, lng, name: ['Kromuś', 'Podwórko u Ciotki Hortensji', 'Mlask'][i]! }));
const crowd = Array.from({ length: 9 }, (_, i) => ({ lat: 50.0614 + i * 0.00004, lng: 19.9372, name: `Miejsce numer ${i}` }));

interface Box { x: number; y: number; w: number; h: number }
/** By more than half a pixel. */
const meet = (a: Box, b: Box): boolean => Math.min(a.x + a.w - b.x, b.x + b.w - a.x, a.y + a.h - b.y, b.y + b.h - a.y) > 0.5;
const around = ({ x, y, w, h }: Box): Box => ({ x: x - w / 2, y: y - h / 2, w, h });
/** What nobody may stand on: the number with the words under it and the round price, which turns. */
const corners = ({ count: { x, y, font, small, notes }, points, h }: ReturnType<typeof planned>, places: number): Box[] => [
  { x, y: y - font * 0.74, w: Math.max(measure(String(places)) * font, ...notes.map(() => measure('miejsca') * small)), h: h - y + font * 0.74 },
  { x: points.x - points.d / 2, y: points.y - points.d / 2, w: points.d, h: points.d },
];

test('układ: żadna rzecz ani nazwa nie leży na liczbie, na pieczęci ani na innej nazwie, od 1 do 8 miejsc i przy długich nazwach', () => {
  const names = ['Karma', 'Księgarnia pod Zaczytanym Wielorybem', 'Podwórko u Ciotki Hortensji', 'Kino Pod Baranami', 'Harris Piano Jazz Bar', 'Cukiernia Cichowscy', 'Restauracja i Pizzeria Pod Trzema Rybkami nad Wisłą', 'Najprawdziwszykonstantynopolitańczykowianeczka'];
  // Always the same days, some of them in one street and some all over the town.
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const town of ['Kraków', 'Santa Teresa Gallura']) for (const w of [262, 287, 350]) for (let places = 1; places <= 8; places++) for (const wide of [0.0002, 0.02]) {
    const stops = Array.from({ length: places }, (_, i): Named => ({ lat: 50.06 + (next() - 0.5) * wide, lng: 19.94 + (next() - 0.5) * wide * 1.5, name: names[(i + places) % names.length]! }));
    const plan = planned(stops, w, w * 1.4, town);
    const what = `${town} ${w} px, ${places} miejsc, ${wide}`;
    const hard = corners(plan, places);
    assert.ok(plan.things.length >= Math.min(places, 2), `${what}: tylko ${plan.things.length}`);
    // Whatever is not there is said to be missing.
    assert.equal(plan.rest?.text ?? null, places === plan.things.length ? null : `i jeszcze ${places - plan.things.length}`, what);
    if (plan.rest) for (const corner of hard) assert.ok(!meet(around(plan.rest), corner), `${what}: „i jeszcze” na rogu`);
    const tags = plan.things.map(({ tag }) => around(tag));
    plan.things.forEach(({ x, y, size, tag, index }, i) => {
      const whose = `${what}: ${stops[index]!.name}`;
      assert.equal(tag.lines.join('').replace(/\s/g, ''), stops[index]!.name.replace(/\s/g, ''), whose);
      assert.ok(tag.font >= LEAST, `${whose}: litery ${tag.font}`);
      for (const line of tag.lines) assert.ok(measure(line) * tag.font <= tag.w - tag.sign, `${whose}: nie mieści się w pasku`);
      assert.ok(tags[i]!.x >= 0 && tags[i]!.x + tag.w <= w && tags[i]!.y + tag.h <= w * 1.4, `${whose}: poza kartką`);
      assert.ok(y - size / 2 > plan.name.y + (plan.name.lines.length - 0.5) * plan.name.size * 0.94, `${whose}: na nazwie miasta`);
      for (const corner of hard) {
        assert.ok(!meet(tags[i]!, corner), `${whose}: nazwa na rogu`);
        assert.ok(!meet(around({ x, y, w: size * 0.76, h: size * 0.8 }), corner), `${whose}: rzecz na rogu`);
      }
      if (plan.rest) assert.ok(!meet(tags[i]!, around(plan.rest)), `${whose}: nazwa na „i jeszcze”`);
      tags.forEach((other, j) => assert.ok(i === j || !meet(tags[i]!, other), `${whose}: nazwa na nazwie`));
    });
  }
});

test('układ: rzeczy stoją tam, gdzie są miejsca, a każde następne ma pęknięcie', () => {
  for (const stops of [STOPS.slice(0, 1), STOPS.slice(0, 2), STOPS, crowd]) {
    const plan = planned(stops);
    assert.ok(plan.things.length <= MOST);
    assert.equal(plan.cracks.length, stops.length - 1);
    assert.equal(plan.holes.length, stops.length);
    for (const { foot } of plan.things) assert.ok(foot.x > plan.pin.x && foot.x < plan.pin.x + plan.pin.w && foot.y > plan.pin.y && foot.y < plan.pin.y + plan.pin.h * 0.8, 'miejsce poza oknem');
  }
  // The first and the last place of the day are always there.
  const many = planned(crowd).things.map(({ index }) => index);
  assert.deepEqual([Math.min(...many), Math.max(...many)], [0, crowd.length - 1]);
});

test('tył: dzień mieści się pod zdaniem, a gdy miejsc jest za dużo, widać całe wiersze i guzik', () => {
  const of = (stops: number, text: string, w = 290) => {
    const [pad, stamp] = [w * 0.058, w * 0.29];
    const room = w * 1.4 - 1.5 * pad;
    return { ...letterOf({ room, mark: stamp * 1.95, width: w - 2 * pad - stamp - 14, stops, text, measure }), room, mark: stamp * 1.95 };
  };
  const long = 'Najpierw croissant, potem książki pod wielorybem, na koniec lody w mrozie i spacer nad Wisłą. Jutro ty też, jasne?';
  for (const w of [262, 290, 350]) for (let stops = 1; stops <= 8; stops++) for (const text of ['Napisz jedno zdanie…', long]) {
    const { write, font, row, hour, room, mark } = of(stops, text, w);
    assert.ok(write >= mark - 0.01 && font >= 16 && row >= font * 1.4 && hour >= 39.9);
    const left = room - write;
    if (hour * stops > left + 0.01) assert.ok(Math.abs((left - MORE) / hour - Math.round((left - MORE) / hour)) < 0.01, `${stops}: ucięty wiersz`);
  }
  assert.ok(of(1, 'Krótko').font > of(1, long).font);
  assert.ok(of(1, 'Krótko').hour >= BIG && of(3, 'Krótko', 350).hour >= BIG);
});

test('układ: długa nazwa miasta ma dwie linie, okno nadal jest pinezką', () => {
  const plan = planned(STOPS, 300, 420, 'Santa Teresa Gallura');
  assert.equal(plan.name.lines.length, 2);
  assert.ok(plan.pin.h / plan.pin.w >= 1 && plan.pin.w > 180);
  assert.ok(tagOf('Podwórko u Ciotki Hortensji przy starym młynie', 14, 150, measure).w <= 150.5);
  assert.deepEqual(tagOf('Ulep', 14, 150, measure).lines, ['Ulep']);
});

test('układ: rzeczy z daleka zostają na swoich miejscach', () => {
  const zone = { x: 0, y: 0, w: 1000, h: 1000 };
  const [a, b] = spread([{ foot: { x: 200, y: 300 }, w: 60, size: 100, tag: 20 }, { foot: { x: 700, y: 800 }, w: 60, size: 100, tag: 20 }], zone);
  assert.deepEqual([a!.x, b!.x].map(Math.round), [200, 700]);
});
