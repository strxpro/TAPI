/** The business side: numbers from rows, who may do what, and the two journeys that start with a guest. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PLANS } from '../../../config/business';
import type { MethodName, StoryAction } from '../../contract';
import { FIRST_VENUES, seed } from '../seed';
import { bench, refusal, type Bench } from '../testing';
import { DAY, HOUR, MINUTE, addDays, dateOf, instant, iso } from '../time';

const { pro: ZORZYK, base: ULEP } = FIRST_VENUES;
const l10n = (pl: string) => ({ pl, en: pl, it: pl });

/** Puts somebody new into the team of Zorzyk. */
async function hire(b: Bench, name: string): Promise<void> {
  await b.enter('Ania');
  const { code } = await b.api.call('biz.team.invite', { venueId: ZORZYK, role: 'staff' });
  await b.enter(name);
  await b.api.call('biz.team.join', { code });
}

describe('the button under a story', () => {
  const tell = (b: Bench, action: StoryAction | null) => b.api.call('biz.stories.publish', { venueId: ZORZYK, story: { photo: null, text: l10n('Dziś'), action, hours: 6 } });

  test('what the venue chooses is what the guest gets', async () => {
    const b = await bench();
    await b.enter('Ania');
    const offer = (await b.api.call('biz.offers.list', { venueId: ZORZYK })).find(({ status }) => status === 'live')!;
    const event = (await b.api.call('biz.events.list', { venueId: ZORZYK, when: 'upcoming' })).items[0]!;
    for (const action of [null, { to: 'menu' }, { to: 'offer', id: offer.id }, { to: 'event', id: event.id }] as const) {
      const { id } = await tell(b, action);
      const [ring] = await b.api.call('stories.list', { venueId: ZORZYK });
      assert.deepEqual(ring!.stories.find((story) => story.id === id)!.action, action);
      await b.api.call('biz.stories.remove', { venueId: ZORZYK, storyId: id });
    }
  });

  test('no menu, no way to it, and the one that is out leads to the venue', async () => {
    const b = await bench();
    await b.enter('Ania');
    const { id } = await tell(b, { to: 'menu' });
    for (const { items } of await b.api.call('biz.menu.get', { venueId: ZORZYK })) for (const item of items) await b.api.call('biz.menu.removeItem', { venueId: ZORZYK, itemId: item.id });
    await refusal(tell(b, { to: 'menu' }), 'not_found');
    const [ring] = await b.api.call('stories.list', { venueId: ZORZYK });
    assert.equal(ring!.stories.find((story) => story.id === id)!.action, null);
  });
});

describe('the sample weeks', () => {
  test('are the same yesterday, whichever day it is', () => {
    const now = instant('2027-03-05', '20:15');
    const tomorrow = seed(now + DAY);
    const kept = new Map((tomorrow.taps ?? []).map((tap) => [tap.id, tap.at]));
    const old = (seed(now).taps ?? []).filter(({ id }) => id.startsWith('t-zorzyk-2027-03-04'));
    assert.ok(old.length > 3);
    // Only the slow growth differs, so nearly everybody is there again.
    assert.ok(old.filter(({ id, at }) => kept.get(id) === at).length >= old.length - 2);
  });

  test('keep the rules: open, twenty hours apart, numbered visits, coupons within stock', () => {
    for (let n = 0; n < 7; n++) {
      const now = instant(addDays('2027-03-01', n), '13:00');
      const rows = seed(now);
      const taps = (rows.taps ?? []).filter(({ venueId }) => venueId === ZORZYK);
      assert.ok(taps.length > 400 && taps.length < 1_200, String(taps.length));
      const last = new Map<string, { at: number; no: number }>();
      for (const tap of [...taps].sort((a, b) => (a.at < b.at ? -1 : 1))) {
        const at = Date.parse(tap.at);
        assert.ok(at <= now);
        const before = last.get(tap.personId ?? '');
        if (before) assert.ok(at - before.at >= 20 * HOUR && tap.visitNo === before.no + 1, tap.id);
        last.set(tap.personId ?? '', { at, no: tap.visitNo });
      }
      for (const offer of rows.offers ?? []) {
        const claims = (rows.claims ?? []).filter(({ offerId }) => offerId === offer.id);
        if (offer.stock !== null) assert.ok(claims.length < offer.stock);
        for (const claim of claims) assert.ok(claim.createdAt >= offer.createdAt && claim.createdAt <= iso(now), claim.id);
      }
    }
  });

  test('two parties wait for an answer in the future, at any hour', async () => {
    for (const time of ['00:30', '09:00', '13:00', '18:10', '23:30']) {
      const b = await bench('2027-03-05', time);
      await b.enter('Ania');
      const { hint } = await b.api.call('biz.today.get', { venueId: ZORZYK });
      assert.deepEqual(hint, { key: 'answer_bookings', count: 2 }, time);
      const waiting = [];
      for (const date of ['2027-03-04', '2027-03-05', '2027-03-06']) {
        waiting.push(...(await b.api.call('biz.bookings.list', { venueId: ZORZYK, date })).bookings.filter(({ status }) => status === 'pending'));
      }
      assert.equal(waiting.length, 2, time);
      for (const { startsAt } of waiting) assert.ok(Date.parse(startsAt) > b.now());
    }
  });
});

test('results are the sum of the stored rows', async () => {
  const b = await bench();
  await b.enter('Ania');
  const [from, to] = ['2027-02-20', '2027-03-04'];
  const results = await b.api.call('biz.results.get', { venueId: ZORZYK, from, to });
  const [start, end] = [iso(instant(from, '05:00')), iso(instant(addDays(to, 1), '05:00'))];
  const rows = seed(b.now());
  const taps = (rows.taps ?? []).filter((tap) => tap.venueId === ZORZYK && !tap.test && tap.at >= start && tap.at < end);
  const used = (rows.claims ?? []).filter((claim) => claim.venueId === ZORZYK && claim.usedAt !== null && claim.usedAt >= start && claim.usedAt < end);
  assert.ok(taps.length > 50 && used.length > 3);
  assert.equal(results.days.reduce((sum, { taps: count }) => sum + count, 0), taps.length);
  assert.equal(JSON.stringify(results).includes('NaN'), false);
  assert.equal(results.taps, taps.length);
  assert.equal(results.coupons.used, used.length);
});

test('a tap shows in today’s number at once', async () => {
  const b = await bench('2027-03-05', '12:00');
  await b.enter('Ania');
  const before = await b.api.call('biz.today.get', { venueId: ZORZYK });
  await b.enter('Bartek');
  await b.api.call('tap.checkIn', { code: 'ZRZYK222' });
  await b.enter('Ania');
  const after = await b.api.call('biz.today.get', { venueId: ZORZYK });
  assert.deepEqual([after.taps.today, after.taps.newGuests], [before.taps.today + 1, before.taps.newGuests + 1]);
  assert.equal(after.feed[0]?.kind, 'first_tap');
});

test('booking: the guest asks, the venue confirms, the guest knows', async () => {
  const b = await bench('2027-03-05', '10:00');
  await b.enter('Ania');
  await b.enter('Bartek');
  const { slots } = await b.api.call('bookings.slots', { venueId: ZORZYK, date: '2027-03-08', party: 6 });
  const slot = slots.find(({ state }) => state !== 'full');
  assert.ok(slot);
  const asked = await b.api.call('bookings.create', { venueId: ZORZYK, date: '2027-03-08', time: slot.time, party: 6, name: 'Bartek', phone: '+48 600 100 200' });
  assert.equal(asked.status, 'pending');
  await b.enter('Ania');
  const list = await b.api.call('biz.bookings.list', { venueId: ZORZYK, date: '2027-03-08' });
  assert.ok(list.bookings.some(({ id, status }) => id === asked.id && status === 'pending'));
  assert.ok((await b.api.call('inbox.list')).items.some(({ kind }) => kind.startsWith('biz_booking')));
  await b.api.call('biz.bookings.setStatus', { venueId: ZORZYK, bookingId: asked.id, status: 'confirmed' });
  await b.enter('Bartek');
  assert.equal((await b.api.call('bookings.get', { bookingId: asked.id })).status, 'confirmed');
  assert.ok((await b.api.call('inbox.list')).items.some(({ kind }) => kind === 'booking_confirmed'));
});

test('coupon: YES once, then NO, and it is in the results', async () => {
  const b = await bench('2027-03-05', '12:00');
  await b.enter('Ania');
  const mine = await b.enter('Bartek');
  await b.api.call('tap.checkIn', { code: 'ZRZYK222' });
  await b.enter('Ania');
  await b.api.call('admin.people.adjustPoints', { personId: mine, points: 500, reason: 'Na próbę' });
  await b.enter('Bartek');
  assert.ok((await b.api.call('inbox.list')).items.some(({ kind }) => kind === 'points_adjusted'));
  const claim = await b.api.call('coupons.claim', { offerId: 'o-zorzyk-kawa' });
  await hire(b, 'Celina');
  const before = await b.api.call('biz.today.get', { venueId: ZORZYK });
  const preview = await b.api.call('biz.redeem.preview', { venueId: ZORZYK, code: claim.code ?? '' });
  assert.ok(preview.ok);
  const done = await b.api.call('biz.redeem.confirm', { venueId: ZORZYK, claimId: preview.claimId });
  assert.ok(done.ok);
  assert.equal((await b.api.call('biz.redeem.preview', { venueId: ZORZYK, code: claim.code ?? '' })).ok, false);
  assert.equal((await b.api.call('biz.today.get', { venueId: ZORZYK })).coupons.used, before.coupons.used + 1);
  await b.enter('Bartek');
  assert.equal((await b.api.call('coupons.status', { claimId: claim.id })).status, 'used');
});

test('staff works at the counter, the owner decides', async () => {
  const b = await bench('2027-03-05', '12:00');
  await b.enter('Ania');
  // Ulep belongs to somebody else: Ania is staff there. As the admin she could do everything, so the refusals are Celina's.
  assert.equal((await b.api.call('biz.venues.mine')).find(({ id }) => id === ULEP)?.role, 'staff');
  await hire(b, 'Celina');
  await b.api.call('biz.today.get', { venueId: ZORZYK });
  await b.api.call('biz.bookings.list', { venueId: ZORZYK, date: '2027-03-05' });
  // Sold out is said by whoever serves it; the rest of the dish belongs to the owner.
  const dish = (await b.api.call('biz.menu.get', { venueId: ZORZYK })).flatMap(({ items }) => items)[0]!;
  const after = await b.api.call('biz.menu.setAvailable', { venueId: ZORZYK, itemId: dish.id, available: false });
  assert.deepEqual(after.flatMap(({ items }) => items)[0], { ...dish, available: false });
  await refusal(b.api.call('biz.menu.setAvailable', { venueId: ZORZYK, itemId: 'nie-ma', available: true }), 'not_found');
  await refusal(b.api.call('biz.menu.removeItem', { venueId: ZORZYK, itemId: dish.id }), 'not_allowed');
  const owners: [MethodName, object][] = [
    ['biz.hours.save', { week: {} }], ['biz.team.invite', { role: 'staff' }], ['biz.plan.get', {}], ['biz.venues.remove', { confirmName: 'Zorzyk' }], ['biz.stands.list', {}],
  ];
  for (const [method, args] of owners) assert.deepEqual(await refusal(b.api.call(method, { venueId: ZORZYK, ...args } as never), 'not_allowed'), { reason: 'role' }, method);
  await refusal(b.api.call('biz.today.get', { venueId: ULEP }), 'not_allowed');
  await b.api.auth.signOut();
  await refusal(b.api.call('biz.today.get', { venueId: ZORZYK }), 'not_signed_in');
});

test('limits of the plan, words about alcohol and a menu read from a photo', async () => {
  const b = await bench('2027-03-05', '12:00');
  await b.enter('Ania');
  const offer = (pl: string) => ({ title: l10n(pl), terms: l10n(''), reward: { type: 'gift' }, cost: 100, stock: null, perGuest: null, validFrom: null, validTo: null, window: null }) as const;
  const limit = await refusal(b.api.call('biz.offers.save', { venueId: ULEP, offer: offer('Kamyk w prezencie'), publish: true }), 'limit');
  assert.equal(limit.max, PLANS.base.activeOffers);
  await refusal(b.api.call('biz.offers.save', { venueId: ZORZYK, offer: offer('Piwo gratis'), publish: true }), 'alcohol');
  const saved = await b.api.call('biz.offers.save', { venueId: ZORZYK, offer: offer('Kamyk w prezencie'), publish: true });
  assert.ok((await b.api.call('venues.get', { venueId: ZORZYK })).offers.some(({ id }) => id === saved.id));
  assert.deepEqual(await refusal(b.api.call('biz.menu.scan', { venueId: ZORZYK, photos: ['x'] } as never), 'not_allowed'), { reason: 'off' });
});

test('on Monday at ten comes the report, once', async () => {
  const b = await bench('2027-03-05', '12:00');
  await b.enter('Ania');
  const reports = async () => (await b.api.call('inbox.list')).items.filter(({ kind }) => kind === 'biz_weekly_report').length;
  const before = await reports();
  b.set('2027-03-08', '10:05');
  await b.restart();
  const after = await reports();
  assert.ok(after > before);
  b.pass(2 * HOUR + MINUTE);
  assert.equal(await reports(), after);
  assert.equal(dateOf(b.now()), '2027-03-08');
});
