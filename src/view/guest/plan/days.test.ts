import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../api/contract';
import { PLANNER } from '../../config/business';
import { added, carried, dayAdded, dayCarried, dayDropped, gapOf, indexOf, isPlenty, moneyOf, nightsOf, ofDay, partOf, perDay, shortsOf, signOf, tabsOf, withDays } from './days';

const wish = (change: Partial<PlanRequest> = {}): PlanRequest => ({ date: '2026-12-30', days: 3, from: '10:00', to: '20:00', moods: [], pace: 'normal', budgetGrosze: 60_000, start: null, seed: 1, ...change });
const at = (id: string, day = 0): PlanPlaceRef => (day ? { type: 'venue', id, day } : { type: 'venue', id });
const refs = [at('a'), at('b'), at('c', 1), at('d', 2), at('e', 2)];
const ids = (list: readonly PlanPlaceRef[]) => list.map(({ id, day = 0 }) => `${id}${day}`).join(' ');
const full = Array.from({ length: PLANNER.maxStops }, (_, i) => at(`f${i}`, 1));

test('dni planu: przystanek przechodzi w dniu i do innego dnia, lista zostaje ułożona dniami', () => {
  assert.equal(indexOf(refs, 1, 0), 2);
  assert.equal(indexOf(refs, 2, 9), 5);
  assert.equal(ids(carried(refs, 0, 0, 1)), 'b0 a0 c1 d2 e2');
  assert.equal(ids(carried(refs, 0, 2, 1)), 'b0 c1 d2 a2 e2');
  assert.equal(ids(carried(refs, 4, 0, 0)), 'e0 a0 b0 c1 d2');
  assert.equal(ids(carried(refs, 2, 0)), 'a0 b0 c0 d2 e2');
  assert.equal(carried(refs, 9, 0), refs);
  assert.equal(ids(added(refs, at('x'), 1, 0)), 'a0 b0 x1 c1 d2 e2');
  assert.equal(ids(added(refs, at('x'), 1)), 'a0 b0 c1 x1 d2 e2');
  assert.equal(added(refs, at('a', 2), 1), refs, 'the same place twice');
});
test('dni planu: w pełnym dniu nie ma już miejsca', () => {
  const list = [at('a'), ...full];
  assert.equal(added(list, at('x'), 1), list);
  assert.equal(carried(list, 0, 1), list);
  assert.notEqual(signOf(carried(list, 1, 1, 4)), signOf(list), 'inside a full day one can still move');
});
test('dni planu: cały dzień w inne miejsce, dzień mniej, dzień więcej', () => {
  const trip = { request: wish(), refs };
  assert.equal(ids(dayCarried(trip, 2, 0).refs), 'd0 e0 a1 b1 c2');
  assert.equal(ids(dayCarried(trip, 0, 1).refs), 'c0 a1 b1 d2 e2');
  assert.equal(dayCarried(trip, 0, 3).refs, refs);
  assert.deepEqual([dayDropped(trip, 1).request.days, ids(dayDropped(trip, 1).refs)], [2, 'a0 b0 d1 e1']);
  assert.equal(dayDropped({ request: wish({ days: 1 }), refs }, 0).refs, refs);
  assert.equal(dayAdded(trip).request.days, 4);
  assert.equal(dayAdded({ request: wish({ days: PLANNER.maxDays }), refs }).request.days, PLANNER.maxDays);
  assert.equal(nightsOf(wish()), 2);
  assert.equal(nightsOf(withDays(wish(), 1)), 0);
});
test('dni planu: z wyjazdu zostaje jeden dzień z godziną przyjazdu', () => {
  const one = withDays(wish({ firstFrom: '15:00', lastTo: '13:00' }), 1);
  assert.deepEqual([one.days, one.from, one.to, 'firstFrom' in one, 'lastTo' in one], [undefined, '15:00', '20:00', false, false]);
  assert.equal(withDays(wish({ firstFrom: '15:00' }), 2).firstFrom, '15:00');
});

const draft = (change: Partial<PlanRequest> = {}): PlanDraft => {
  const stops = refs.map((ref, i) => ({
    place: { ...ref, name: { pl: ref.id, en: '', it: '' }, note: { pl: '', en: '', it: '' }, lat: 50, lng: 20, address: null, cover: null },
    arrive: '10:00', leave: '11:00', costGrosze: i === 3 ? null : 5_000, fromPreviousM: null, why: [], warning: null,
  }));
  const day = (n: number, count: number, short: 'places' | null) => ({ day: n, date: '2026-12-30', from: '10:00', to: '20:00', stops: count, costGrosze: count * 5_000, walkM: 0, short });
  return { request: wish(change), stops, costGrosze: 20_000, walkM: 0, days: [day(0, 2, null), day(1, 1, 'places'), day(2, 0, 'places')] };
};
test('dni planu: zakładki i uczciwe „na tyle dni nie mamy jeszcze miejsc”', () => {
  const tabs = tabsOf(draft());
  assert.deepEqual(tabs.map(({ costGrosze, partly, full: whole }) => [costGrosze, partly, whole]), [[10_000, false, false], [5_000, false, false], [0, true, false]]);
  assert.deepEqual(gapOf(tabs), { from: 2, empty: 1, thin: 1 });
  assert.equal(gapOf([{ day: 0, stops: 4, short: null }]), null);
  // „Dopasuj” (plans.fit) does not say why a day is thin; what `generate` said stays.
  const fit = { ...draft(), days: draft().days!.map((one) => ({ ...one, short: null })) };
  assert.deepEqual(tabsOf(fit, shortsOf(draft())).map(({ short }) => short), [null, 'places', 'places']);
  assert.deepEqual(tabsOf({ ...fit, days: undefined }), []);
});
test('dni planu: pieniądze na dzień i dla wszystkich, pasek i ponad budżet', () => {
  assert.deepEqual(moneyOf(draft({ people: 4 })), {
    budgetGrosze: 60_000, spentGrosze: 20_000, leftGrosze: 40_000, over: false, part: 1 / 3, budgetPerDayGrosze: 20_000, spentPerDayGrosze: 6_700, people: 4, groupGrosze: 80_000, unknown: 1,
  });
  assert.deepEqual([moneyOf(draft({ budgetGrosze: 15_000 })).over, moneyOf(draft({ budgetGrosze: 15_000 })).part], [true, 1]);
  assert.deepEqual([moneyOf(draft({ budgetGrosze: 0 })).over, moneyOf(draft({ budgetGrosze: 0 })).part], [true, 1]);
  const none = moneyOf(draft({ budgetGrosze: null, who: 'pair' }));
  assert.deepEqual([none.leftGrosze, none.budgetPerDayGrosze, none.over, none.part, none.people], [null, null, false, 0, 2]);
  assert.equal(perDay(40_000, 3), 13_300);
});
test('dni planu: pora dnia', () => {
  assert.deepEqual(['04:59', '05:00', '12:59', '13:00', '17:59', '18:00', '00:30'].map(partOf), ['evening', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
  assert.equal(ofDay(refs, 2).length, 2);
});

test('kwota: „nic lepszego tu nie mamy” tylko przy dużej, z której większość zostaje', () => {
  const [, , rich] = PLANNER.purse.PLN;
  const stops = (...costs: (number | null)[]) => costs.map((costGrosze) => ({ costGrosze }) as PlanStop);
  const day = wish({ days: 1, budgetGrosze: rich });
  assert.equal(isPlenty(day, stops(2_500, null, 5_000), [null], 'PLN'), true);
  assert.equal(isPlenty(day, stops(2_500, 5_000), ['places'], 'PLN'), true, 'a town with few places is the reason to say it');
  assert.equal(isPlenty(day, stops(2_500, 5_000), ['budget'], 'PLN'), false, 'more money would help');
  assert.equal(isPlenty(day, stops(10_000, 10_000), [null], 'PLN'), false, 'most of it is spent');
  assert.equal(isPlenty({ ...day, budgetGrosze: rich - 1 }, stops(0), [null], 'PLN'), false);
  assert.equal(isPlenty({ ...day, budgetGrosze: null }, stops(0), [null], 'PLN'), false);
  assert.equal(isPlenty(day, [], [null], 'PLN'), false, 'an empty table is not the best we have');
  assert.equal(isPlenty({ ...day, days: 3 }, stops(0), [null], 'PLN'), false, 'the sum is for all the days');
  assert.equal(isPlenty({ ...day, budgetGrosze: PLANNER.purse.EUR[2] }, stops(0), [null], 'EUR'), true);
});
