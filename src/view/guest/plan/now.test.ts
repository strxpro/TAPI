import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanDraft, PlanRequest, PlanStop } from '../../api/contract';
import { bench } from '../../api/demo/testing';
import { carried, dayAdded, dayCarried, dayDropped, dayOf, signOf, tabsOf, type Trip } from './days';
import { goingText, goneIn, minuteOf, nowOf, restFrom, wayBetween } from './now';
import { anchored, clockOf, endOf, hoursOf, keyOf, refOf, refsWith, slotsOf, staysOf, stretch, withStays } from './times';

const stop = (id: string, arrive: string, leave: string, travelMin: number | null = 10, day = 0): PlanStop => ({
  place: { type: 'venue', id, ...(day && { day }), name: { pl: id, en: id, it: id }, note: { pl: '', en: '', it: '' }, lat: 50.06, lng: 19.94, address: null, cover: null },
  arrive, leave, costGrosze: null, fromPreviousM: travelMin === null ? null : 500, ...(travelMin !== null && { by: 'walk' as const, travelMin }), why: [], warning: null,
});
const wish: PlanRequest = { date: '2026-12-30', from: '10:00', to: '20:00', moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1 };
const spread: PlanDraft = { request: wish, stops: [stop('a', '10:00', '11:00', null), stop('b', '13:00', '14:00', 12), stop('c', '16:00', '17:00')], costGrosze: 0, walkM: 0 };
const trip: PlanDraft = { ...spread, request: { ...wish, days: 2, firstFrom: '19:00', to: '01:00', lastTo: '15:00' }, stops: [stop('a', '19:00', '21:00', null), stop('b', '23:30', '00:45'), stop('c', '10:00', '11:00', null, 1)] };
const h = (time: string, day = 0) => day * 1440 + Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

test('czas wolny: droga to tylko droga, reszta to przerwa', () => {
  const slots = slotsOf(spread);
  assert.deepEqual(slots.map(({ walk, rest }) => [walk, rest]), [[0, 0], [15, 105], [10, 110]]);
  assert.deepEqual(withStays(slots, {}).map(({ from }) => clockOf(from)), ['10:00', '13:00', '16:00']);
});
test('czas wolny: dłuższy pobyt zjada najpierw przerwę, potem dopiero następnych', () => {
  const slots = slotsOf(spread);
  const some = withStays(slots, stretch(slots, 0, 120, endOf(wish)));
  assert.deepEqual(some.map(({ from, to }) => [clockOf(from), clockOf(to)]), [['10:00', '12:00'], ['13:00', '14:00'], ['16:00', '17:00']]);
  assert.equal(some[1]!.rest, 45);
  const more = withStays(slots, stretch(slots, 0, 240, endOf(wish)));
  assert.deepEqual(more.map(({ from, to }) => [clockOf(from), clockOf(to)]), [['10:00', '14:00'], ['14:15', '15:15'], ['16:00', '17:00']]);
  const most = withStays(slots, stretch(slots, 0, 5000, endOf(wish)));
  assert.equal(clockOf(most.at(-1)!.to), '20:00');
  assert.ok(most.every(({ from, to }) => to - from >= 15));
  // A shorter stay does not pull the next ones closer: the day stays spread.
  assert.equal(clockOf(withStays(slots, stretch(slots, 0, 30, endOf(wish)))[1]!.from), '13:00');
});
test('dwa dni: każdy ma swoje godziny, palec w jednym nie rusza drugiego', () => {
  const slots = slotsOf(trip);
  assert.deepEqual(slots.map(({ day, from, walk }) => [day, from, walk]), [[0, h('19:00'), 0], [0, h('23:30'), 10], [1, h('10:00', 1), 0]]);
  assert.deepEqual([hoursOf(trip.request, 0), hoursOf(trip.request, 1)], [{ from: h('19:00'), to: h('01:00', 1) }, { from: h('10:00', 1), to: h('15:00', 1) }]);
  const next = withStays(slots, stretch(slots, 1, 5000, endOf(trip.request, 0)));
  assert.deepEqual([next[1]!.to, next[2]!.from], [h('01:00', 1), h('10:00', 1)]);
  assert.deepEqual(refsWith(trip.stops.map(({ place }) => refOf(place)), staysOf(trip.stops)).map(({ day }) => day), [undefined, undefined, 1]);
  const late = anchored({ ...trip, stops: [stop('a', '20:10', '21:00', null), ...trip.stops.slice(1)] });
  assert.deepEqual([late.firstFrom, late.from, late.days], ['20:10', '10:00', 2]);
  assert.equal(anchored({ ...trip, stops: [stop('a', '00:10', '00:50', null)] }).firstFrom, '19:00');
  assert.deepEqual(hoursOf({ ...trip.request, lastTo: '00:30' }, 1).to, h('00:30', 2));
});

test('idziemy teraz: co trwa, co dalej i kiedy wyjść', () => {
  const slots = slotsOf(spread);
  const see = (time: string, gone: string[] = [], day = 0) => {
    const { state, current, next, leaveIn } = nowOf(wish, slots, h(time, day), new Set(gone));
    return [state, current?.stop.place.id, next?.stop.place.id, leaveIn];
  };
  assert.deepEqual(see('09:00'), ['early', undefined, 'a', 60]);
  assert.deepEqual(see('10:30'), ['here', 'a', 'b', 138]);
  assert.deepEqual(see('10:30', ['venue:a']), ['free', undefined, 'b', 138]);
  assert.deepEqual(see('12:55'), ['go', undefined, 'b', -7]);
  assert.deepEqual(see('16:30'), ['here', 'c', undefined, null]);
  assert.deepEqual(see('17:00'), ['done', undefined, undefined, null]);
  assert.deepEqual(see('12:00', [], 1), ['not_today', undefined, undefined, null]);
  assert.deepEqual(see('12:00', [], -1), ['not_today', undefined, undefined, null]);
  const near = nowOf(wish, slots, h('12:00'), new Set(), { lat: 50.06, lng: 19.95 });
  assert.deepEqual([near.way?.fromHere, near.way?.by, near.leaveIn], [true, 'walk', 60 - near.way!.min]);
  assert.equal(wayBetween({ lat: 50.06, lng: 19.94 }, { lat: 50.0, lng: 20.0 }).by, 'ride');
});
test('idziemy teraz: po północy to jeszcze ten sam wieczór', () => {
  const slots = slotsOf(trip);
  const late = nowOf(trip.request, slots, h('00:30', 1));
  assert.deepEqual([late.state, late.day, late.current?.stop.place.id], ['here', 0, 'b']);
  const morning = nowOf(trip.request, slots, h('08:00', 1));
  assert.deepEqual([morning.state, morning.day, morning.next?.stop.place.id], ['early', 1, 'c']);
  assert.equal(minuteOf(trip.request, '2026-12-30T23:30:00Z'), h('00:30', 1));
  assert.equal(minuteOf(trip.request, '2026-12-29T22:30:00Z'), -30);
});
test('idziemy teraz: reszta dnia od tej chwili, także w innym dniu', () => {
  const slots = slotsOf(spread);
  const rest = restFrom(wish, slots, 0, h('13:32'), new Set(['venue:a']), 4)!;
  assert.deepEqual([rest.request.date, rest.request.from, rest.request.to], ['2026-12-30', '13:40', '20:00']);
  assert.deepEqual(rest.stops, [{ type: 'venue', id: 'b', stayMin: 60 }, { type: 'venue', id: 'c', stayMin: 60 }]);
  // Two days later in the evening the day no longer fits before 20:00, so it ends when the last stop does.
  const later = restFrom(wish, slots, 0, h('18:58', 2))!;
  assert.deepEqual([later.request.date, later.request.from, later.request.to], ['2027-01-01', '19:00', '22:25']);
  const second = restFrom({ ...trip.request, budgetGrosze: 20_000 }, slotsOf(trip), 1, h('10:00', 1))!;
  assert.deepEqual([second.request.days, second.request.from, second.request.to, second.request.budgetGrosze, second.stops], [undefined, '10:00', '15:00', 10_000, [{ type: 'venue', id: 'c', stayMin: 60 }]]);
  assert.equal(restFrom(wish, slots, 0, h('12:00'), new Set(slots.map(({ key }) => key))), null);
});
test('idziemy teraz: ptaszki leżą tylko w telefonie i tylko na dziś', () => {
  const text = goingText('p', '2026-12-30', new Set(['venue:a']));
  assert.deepEqual([...goneIn(text, 'p', '2026-12-30')], ['venue:a']);
  for (const [note, plan, date] of [[text, 'x', '2026-12-30'], [text, 'p', '2026-12-31'], ['{', 'p', '2026-12-30'], [null, 'p', '2026-12-30'], ['{"planId":"p","date":"2026-12-30","gone":7}', 'p', '2026-12-30']] as const) assert.equal(goneIn(note, plan, date).size, 0);
  assert.equal(goingText('p', '2026-12-30', new Set()), null);
});

test('prawdziwy plan z pokazu: godziny na osi zgadzają się z serwerem, a każda zmiana dni daje listę, którą serwer przyjmuje', async () => {
  const demo = await bench('2027-03-05', '09:00');
  for (const ask of [{ to: '20:00' }, { to: '14:00' }, { to: '01:00', days: 4, firstFrom: '16:00', lastTo: '13:00' }, { from: '18:00', to: '02:00', days: 3, lastTo: '01:00' }]) {
    const request: PlanRequest = { ...wish, date: '2027-03-06', moods: ['culture', 'party'], ...ask };
    const draft = await demo.api.call('plans.generate', request);
    const slots = slotsOf(draft);
    assert.ok(slots.length >= 3);
    slots.forEach((slot, i) => {
      const { stop: { arrive, leave, travelMin }, from, to, walk, rest } = slot;
      assert.deepEqual([clockOf(from), clockOf(to)], [arrive, leave]);
      const before = slots[i - 1];
      if (before?.day !== slot.day) return assert.deepEqual([walk, rest], [0, 0]);
      assert.equal(from - before.to, walk + rest);
      assert.ok(walk >= (travelMin ?? 0) && walk < (travelMin ?? 0) + 5 && rest % 5 === 0);
    });
    assert.deepEqual(withStays(slots, {}).map(({ from, to, rest }) => [from, to, rest]), slots.map(({ from, to, rest }) => [from, to, rest]));
    const rest = restFrom(request, slots, 0, slots[0]!.to + 7, new Set([slots[0]!.key]));
    // Whoever is late goes on at once, but a concert starts when it starts.
    if (rest) assert.equal((await demo.api.call('plans.fit', rest)).stops[0]?.arrive, slots[1]!.fixed ? slots[1]!.stop.arrive : rest.request.from);
  }
  const request: PlanRequest = { ...wish, date: '2027-03-06', days: 4, moods: ['culture'] };
  const refs = (await demo.api.call('plans.generate', request)).stops.map(({ place }) => refOf(place));
  const trip: Trip = { request, refs };
  const changes: Trip[] = [dayCarried(trip, 3, 0), dayDropped(trip, 1), dayAdded(trip), { request, refs: carried(refs, 0, 3, 1) }, { request, refs: carried(refs, refs.length - 1, 0) }];
  for (const next of changes) {
    const fit = await demo.api.call('plans.fit', { request: next.request, stops: [...next.refs] });
    assert.equal(signOf(fit.stops.map(({ place }) => place)), signOf(next.refs));
    assert.equal(tabsOf(fit).length, next.request.days);
    assert.ok(fit.stops.every((one) => dayOf(one.place) < (next.request.days ?? 1)));
  }
  const more = dayAdded(trip);
  const filled = await demo.api.call('plans.refill', { request: more.request, stops: [...more.refs], day: 4 });
  assert.ok(filled.stops.some(({ place }) => dayOf(place) === 4) || filled.days?.[4]?.short === 'places');
});
