import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanDraft, PlanStop } from '../../api/contract';
import { checkCopy } from '../../i18n/core';
import { copy } from './copy';
import { anchored, clockOf, endOf, moved, slotsOf, stretch, withStays } from './times';

const stop = (id: string, arrive: string, leave: string, type: 'venue' | 'event' = 'venue'): PlanStop => ({
  place: { type, id, name: { pl: id, en: id, it: id }, note: { pl: '', en: '', it: '' }, lat: 50, lng: 20, address: null, cover: null },
  arrive, leave, costGrosze: null, fromPreviousM: 100, why: [], warning: null,
});
const draft = (stops: PlanStop[], from = '10:00', to = '20:00'): PlanDraft => ({
  request: { date: '2026-12-31', from, to, moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1 }, stops, costGrosze: 0, walkM: 0,
});
const three = () => slotsOf(draft([stop('a', '10:00', '11:00'), stop('b', '11:10', '12:10'), stop('c', '12:20', '13:20')]));
const sum = (slots: { from: number; to: number }[]) => slots.at(-1)?.to;

test('G-PLAN: rozciągnięty przystanek zabiera czas następnym, dzień nie zmienia długości', () => {
  const slots = three();
  const next = withStays(slots, stretch(slots, 0, 90, 1200));
  assert.equal(next[0]!.to - next[0]!.from, 90);
  assert.equal(sum(next), sum(slots));
  assert.ok(next.every(({ from, to }) => to - from >= 15));
  assert.deepEqual(next.map(({ walk }) => walk), [0, 10, 10]);
});
test('G-PLAN: przystanek nie zje następnych do zera i sam nie zniknie', () => {
  const slots = three();
  for (const wanted of [-50, 0, 7, 33, 200, 5000]) {
    const next = withStays(slots, stretch(slots, 0, wanted, 1200));
    assert.ok(next.every(({ from, to }) => to - from >= 15 && (to - from) % 5 === 0), `${wanted}`);
    assert.equal(sum(next), sum(slots));
  }
});
test('G-PLAN: ostatni bierze czas tylko do końca dnia', () => {
  const slots = three();
  const next = withStays(slots, stretch(slots, 2, 5000, 14 * 60));
  assert.equal(clockOf(next[2]!.to), '14:00');
});
test('G-PLAN: wydarzenie trzyma swoją godzinę', () => {
  const slots = slotsOf(draft([stop('a', '18:00', '19:00'), stop('b', '19:10', '19:40'), stop('jazz', '20:00', '22:00', 'event')], '18:00', '23:00'));
  const next = withStays(slots, stretch(slots, 0, 85, endOf(draft([], '18:00', '23:00').request)));
  assert.equal(clockOf(next[2]!.from), '20:00');
  assert.equal(next[0]!.to - next[0]!.from, 75);
});
test('G-PLAN-02: noc przechodzi przez północ', () => {
  const slots = slotsOf(draft([stop('a', '22:30', '23:45'), stop('b', '23:55', '01:10')], '22:00', '02:00'));
  assert.deepEqual(slots.map(({ from, to }) => [from, to]), [[1350, 1425], [1435, 1510]]);
  assert.equal(anchored(draft([stop('a', '00:30', '01:10')], '22:00', '02:00')).date, '2027-01-01');
  assert.equal(anchored(draft([stop('a', '22:30', '23:10')], '22:00', '02:00')).from, '22:30');
});
test('G-PLAN-04: przestawianie', () => {
  assert.deepEqual(moved(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moved(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
});
test('G-PLAN-02: teksty mówią o AI tylko po to, żeby powiedzieć, że jej tu nie było', () => {
  assert.doesNotMatch(JSON.stringify(copy).replace(/(bez|without|senza) AI/g, ''), /\bAI\b|sztuczn/i);
  assert.deepEqual(checkCopy(copy), []);
});
