import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Claim, Offer, VenueKind } from '../../api/contract';
import { finds, kindsIn, kindsOf, shelfOf, windowOf, within } from './shelf';

const offer = (id: string, kind: VenueKind, cost: number, more: Partial<Omit<Offer, 'title'>> & { name?: string; title?: string } = {}): Offer => {
  const { name = id, title = id, ...rest } = more;
  return {
    id, venue: { id: `v-${id}`, slug: id, name, kind, cover: null }, title: { pl: title, en: `${title} en`, it: `${title} it` }, terms: { pl: '', en: '', it: '' },
    reward: { type: 'gift' }, photo: null, cost, validTo: null, window: null, left: null, my: { canClaim: true, why: null }, ...rest,
  };
};
const all = [
  offer('espresso', 'cafe', 120, { name: 'Zorza', title: 'Podwójne espresso' }),
  offer('lody', 'sweets', 80, { name: 'Gałgan', title: 'Gałka lodów' }),
  offer('pizza', 'restaurant', 400, { reward: { type: 'percent', percent: 20 }, title: 'Pizza taniej', my: { canClaim: false, why: 'points' } }),
  offer('koncert', 'culture', 300, { left: 0, my: { canClaim: false, why: 'sold_out' } }),
  offer('wizyta', 'bar', 0, { my: { canClaim: false, why: 'tap' } }),
];
const nothing = { question: '', kind: null, mine: false };

test('kinds: only those that are here, a discount in two', () => {
  assert.deepEqual(kindsIn(all), ['coffee', 'sweet', 'food', 'evening', 'culture', 'off']);
  assert.deepEqual(kindsOf(all[2]!), ['food', 'off']);
  assert.deepEqual(kindsIn([]), []);
});
test('„Stać Cię” is about points: not sold out, not for a visit, also when another coupon is open', () => {
  assert.deepEqual(all.filter((one) => within(one, 300)).map(({ id }) => id), ['espresso', 'lody']);
  assert.ok(within(offer('x', 'cafe', 100, { my: { canClaim: false, why: 'other_active' } }), 100));
  assert.ok(!within(offer('x', 'cafe', 100, { my: { canClaim: false, why: 'first_only' } }), 100));
});
test('the glass finds a reward and a place, without Polish letters and in any order', () => {
  for (const question of ['podwojne', 'ESPRESSO pod', 'zorza', ' zorza espresso ', '']) assert.ok(finds(all[0]!, question), question);
  for (const question of ['presso', 'zorza lody']) assert.ok(!finds(all[0]!, question), question);
  assert.ok(finds(all[1]!, 'galka galgan'));
});
test('the shelf: mine, affordable, nearest, gone', () => {
  const held = [{ offerId: 'pizza' } as Claim];
  assert.deepEqual(shelfOf(all, held, 200, nothing).map(({ id }) => id), ['pizza', 'lody', 'espresso', 'wizyta', 'koncert']);
  assert.deepEqual(shelfOf(all, [], 100, { ...nothing, mine: true }).map(({ id }) => id), ['lody']);
  assert.deepEqual(shelfOf(all, [], 100, { ...nothing, kind: 'off' }).map(({ id }) => id), ['pizza']);
  assert.deepEqual(shelfOf(all, [], 100, { ...nothing, question: 'nic takiego' }), []);
});
test('the window: the same for a day, something else on other days, never what cannot be had', () => {
  const shows = () => true;
  const week = Array.from({ length: 14 }, (_, i) => windowOf(all, 300, `2027-01-${String(i + 1).padStart(2, '0')}`, shows)?.id);
  assert.equal(windowOf(all, 300, '2027-01-02', shows)?.id, week[1]);
  assert.deepEqual([...new Set(week)].sort(), ['espresso', 'lody']);
  assert.ok(['espresso', 'lody', 'pizza'].includes(windowOf(all, 0, '2027-01-02', shows)?.id ?? ''));
  assert.equal(windowOf(all, 300, '2027-01-02', () => false), null);
});
