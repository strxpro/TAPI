/** The rules a venue sets for its coupons, its numbers, orders and invoices. The database is asked the same in `tests/backend/firma-zgodnosc.test.mjs`. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { COUPON, LIMITS } from '../../../config/business';
import type { OfferInput } from '../../contract';
import { FIRST_VENUES } from '../seed';
import { bench, refusal, type Bench } from '../testing';
import { DAY, HOUR, MINUTE, addDays, dateOf, instant, iso } from '../time';

const { pro: ZORZYK, base: ULEP } = FIRST_VENUES;
const l10n = (pl: string) => ({ pl, en: pl, it: pl });
const ADDRESS = { name: 'Zorzyk', street: 'ul. Józefa 98', postCode: '31-056', city: 'Kraków', phone: '+48 000 000 198' };
const DESIGN = { color: 'black', caption: 'Stuknij' } as const;
const INVOICE = { company: 'Zorzyk sp. z o.o.', nip: 'PL 526-000-12-46', address: 'ul. Józefa 98, Kraków', email: 'faktury@example.com' };

const FREE: OfferInput = { title: l10n('Ciastko'), terms: l10n(''), reward: { type: 'gift' }, photo: null, cost: 0, stock: null, perGuest: null, validFrom: null, validTo: null, window: null };
/** Noon on a Friday: Zorzyk is open. */
const noon = () => bench('2027-03-05', '12:00');

async function offer(b: Bench, more: Partial<OfferInput>): Promise<string> {
  await b.enter('Ania');
  return (await b.api.call('biz.offers.save', { venueId: ZORZYK, offer: { ...FREE, ...more }, publish: true })).id;
}
async function standCode(b: Bench): Promise<string> {
  await b.enter('Ania');
  return (await b.api.call('biz.stands.list', { venueId: ZORZYK })).stands[0]?.code ?? '';
}
const tap = (b: Bench, code: string) => b.api.call('tap.checkIn', { code });
const my = async (b: Bench, id: string) => (await b.api.call('venues.get', { venueId: ZORZYK })).offers.find((row) => row.id === id)?.my;

describe('for whom a coupon is', () => {
  test('one coupon for one tap, when it is for every tap', async () => {
    const b = await noon();
    const code = await standCode(b);
    const id = await offer(b, { audience: { type: 'every_tap' } });
    await b.enter('Celina');
    assert.deepEqual(await my(b, id), { canClaim: false, why: 'tap', visits: 0 });
    assert.equal((await refusal(b.api.call('coupons.claim', { offerId: id }), 'not_allowed')).reason, 'needs_tap');
    await tap(b, code);
    const claim = await b.api.call('coupons.claim', { offerId: id });
    assert.equal(claim.keep, 'short');
    await b.enter('Ania');
    const seen = await b.api.call('biz.redeem.preview', { venueId: ZORZYK, code: claim.token ?? '' });
    assert.ok(seen.ok && seen.visits === 1 && seen.crew === null);
    await b.api.call('biz.redeem.confirm', { venueId: ZORZYK, claimId: claim.id });
    await b.enter('Celina');
    b.pass(MINUTE);
    assert.equal((await my(b, id))?.why, 'tap');
    b.pass(DAY);
    await tap(b, code);
    assert.deepEqual(await my(b, id), { canClaim: true, why: null, visits: 2 });
  });

  test('the first visit and the third one', async () => {
    const b = await noon();
    const code = await standCode(b);
    const first = await offer(b, { audience: { type: 'first_tap' } });
    const third = await offer(b, { audience: { type: 'visits', from: 3 } });
    await b.enter('Celina');
    assert.deepEqual([(await my(b, first))?.why, (await my(b, third))?.why], ['tap', 'visits']);
    await tap(b, code);
    assert.deepEqual([(await my(b, first))?.why, (await my(b, third))?.why], [null, 'visits']);
    assert.equal((await refusal(b.api.call('coupons.claim', { offerId: third }), 'not_allowed')).reason, 'audience');
    b.pass(DAY);
    // Yesterday was the first visit: today's tap would not be the first any more.
    assert.deepEqual([(await my(b, first))?.why, (await my(b, third))?.why], ['first_only', 'visits']);
    await tap(b, code);
    b.pass(DAY);
    assert.equal((await my(b, third))?.why, 'tap');
    await tap(b, code);
    assert.deepEqual(await my(b, third), { canClaim: true, why: null, visits: 3 });
    assert.equal((await refusal(b.api.call('coupons.claim', { offerId: first }), 'not_allowed')).reason, 'audience');
  });

  test('a crew: the staff has to say that they are here', async () => {
    const b = await noon();
    const code = await standCode(b);
    const id = await offer(b, { audience: { type: 'crew', people: 4 } });
    await b.enter('Celina');
    await tap(b, code);
    const claim = await b.api.call('coupons.claim', { offerId: id });
    assert.equal(claim.crew, 4);
    await b.enter('Ania');
    const seen = await b.api.call('biz.redeem.preview', { venueId: ZORZYK, code: claim.code ?? '' });
    assert.ok(seen.ok && seen.crew === 4);
    assert.deepEqual((await refusal(b.api.call('biz.redeem.confirm', { venueId: ZORZYK, claimId: claim.id }), 'invalid')).fields, { crewHere: 'required' });
    assert.ok((await b.api.call('biz.redeem.confirm', { venueId: ZORZYK, claimId: claim.id, crewHere: true })).ok);
    const [last] = (await b.api.call('biz.redeem.recent', { venueId: ZORZYK, limit: 1 })).items;
    assert.deepEqual([last?.id, last?.title.pl, last?.by], [claim.id, 'Ciastko', 'Ania']);
  });

  test('points or a tap, never both', async () => {
    const b = await noon();
    await b.enter('Ania');
    const save = (more: Partial<OfferInput>) => b.api.call('biz.offers.save', { venueId: ZORZYK, offer: { ...FREE, ...more }, publish: false });
    assert.deepEqual((await refusal(save({ audience: { type: 'points' } }), 'invalid')).fields, { cost: 'too_small' });
    assert.deepEqual((await refusal(save({ cost: 200, audience: { type: 'first_tap' } }), 'invalid')).fields, { cost: 'too_big' });
    assert.deepEqual((await refusal(save({ audience: { type: 'visits', from: 1 } }), 'invalid')).fields, { 'audience.from': 'too_small' });
    assert.deepEqual((await save({ cost: 200 })).audience, { type: 'points' });
    assert.deepEqual((await save({})).audience, { type: 'every_tap' });
  });
});

describe('how long a coupon lives', () => {
  test('a quarter, until closing, seven days, never past the end of the offer', async () => {
    const b = await noon();
    const code = await standCode(b);
    const short = await offer(b, {});
    const today = await offer(b, { keep: 'today' });
    const week = await offer(b, { keep: 'week' });
    const cut = await offer(b, { keep: 'week', validTo: iso(b.now() + 2 * DAY) });
    await b.enter('Celina');
    await tap(b, code);
    const at = b.now();
    const until = async (id: string) => Date.parse((await b.api.call('coupons.claim', { offerId: id })).expiresAt);
    assert.equal(await until(short), at + COUPON.minutes * MINUTE);
    // Longer ones wait beside it.
    const closing = Date.parse((await b.api.call('venues.get', { venueId: ZORZYK })).open.closesAt ?? '');
    assert.equal(await until(today), closing);
    assert.equal(await until(week), at + COUPON.weekDays * DAY);
    assert.equal(await until(cut), at + 2 * DAY);
    assert.equal((await b.api.call('coupons.mine', { status: 'active' })).items.length, 4);
  });

  test('a waiting coupon works in its hours, and the venue knows what it has given out', async () => {
    const b = await noon();
    const code = await standCode(b);
    const id = await offer(b, { keep: 'week', window: { days: [1, 2, 3, 4, 5, 6, 7], from: '15:00', to: '16:00' } });
    await b.enter('Celina');
    await tap(b, code);
    const claim = await b.api.call('coupons.claim', { offerId: id });
    await b.enter('Ania');
    const [row] = (await b.api.call('biz.offers.list', { venueId: ZORZYK })).filter((one) => one.id === id);
    assert.deepEqual(row?.out, { count: 1, lastUntil: claim.expiresAt });
    assert.equal((await b.api.call('biz.offers.setPaused', { venueId: ZORZYK, offerId: id, paused: true })).out?.count, 1);
    assert.deepEqual(await b.api.call('biz.redeem.preview', { venueId: ZORZYK, code: claim.token ?? '' }), { ok: false, why: 'not_now', at: iso(instant('2027-03-05', '15:00')) });
    b.set('2027-03-05', '15:59');
    assert.ok((await b.api.call('biz.redeem.preview', { venueId: ZORZYK, code: claim.token ?? '' })).ok);
    // The answer came a few seconds after four.
    b.pass(MINUTE + 5_000);
    assert.ok((await b.api.call('biz.redeem.confirm', { venueId: ZORZYK, claimId: claim.id })).ok);
  });
});

describe('numbers of the venue', () => {
  test('views are counted for guests only, and come back in results with everything to compare', async () => {
    const b = await noon();
    await b.enter('Ania');
    const today = dateOf(b.now());
    const range = { venueId: ZORZYK, from: today, to: today };
    const before = (await b.api.call('biz.results.get', range)).views ?? 0;
    await b.api.call('venues.viewed', { venueId: ZORZYK });
    assert.equal((await b.api.call('biz.results.get', range)).views, before);
    await b.api.auth.signOut();
    await b.api.call('venues.viewed', { venueId: ZORZYK });
    await b.enter('Celina');
    await b.api.call('venues.viewed', { venueId: ZORZYK });
    await b.enter('Ania');
    assert.equal((await b.api.call('biz.results.get', range)).views, before + 2);
    const month = await b.api.call('biz.results.get', { venueId: ZORZYK, from: addDays(today, -29), to: today });
    assert.ok(month.before && (month.before.views ?? 0) > 0 && (month.before.claimed ?? 0) >= month.before.coupons);
    assert.equal((month.before?.newGuests ?? 0) + (month.before?.returning ?? 0), month.before?.guests);
    assert.ok((month.rank?.taps ?? 0) >= month.taps && month.rank?.key !== null);
  });

  test('the average bill is the owner’s own', async () => {
    const b = await noon();
    await b.enter('Ania');
    const { code } = await b.api.call('biz.team.invite', { venueId: ZORZYK, role: 'staff' });
    assert.deepEqual((await refusal(b.api.call('biz.results.setBill', { venueId: ZORZYK, averageBillGrosze: 50 }), 'invalid')).fields, { averageBillGrosze: 'too_small' });
    await b.api.call('biz.results.setBill', { venueId: ZORZYK, averageBillGrosze: 3_500 });
    const range = { venueId: ZORZYK, from: '2027-03-01', to: '2027-03-05' };
    assert.equal((await b.api.call('biz.results.get', range)).averageBillGrosze, 3_500);
    await b.enter('Dorota');
    await b.api.call('biz.team.join', { code });
    assert.equal((await b.api.call('biz.results.get', range)).averageBillGrosze, null);
    assert.equal((await refusal(b.api.call('biz.results.setBill', { venueId: ZORZYK, averageBillGrosze: 100 }), 'not_allowed')).reason, 'role');
  });

  test('today says what was taken, and a person can switch the hints off', async () => {
    const b = await noon();
    const code = await standCode(b);
    const id = await offer(b, {});
    const start = await b.api.call('biz.today.get', { venueId: ZORZYK });
    await b.enter('Celina');
    await tap(b, code);
    await b.api.call('coupons.claim', { offerId: id });
    await b.enter('Ania');
    const now = await b.api.call('biz.today.get', { venueId: ZORZYK });
    assert.equal(now.coupons.claimed, (start.coupons.claimed ?? 0) + 1);
    assert.ok((now.points ?? 0) > (start.points ?? 0));
    assert.deepEqual(now.feed.filter(({ kind }) => kind === 'claim')[0]?.title, l10n('Ciastko'));
    assert.equal((await b.api.call('biz.notify.get', { venueId: ULEP })).hints, true);
    assert.equal((await b.api.call('biz.notify.set', { venueId: ZORZYK, hints: false })).hints, false);
    // Two parties wait for an answer in the sample: that cannot be switched off.
    assert.equal((await b.api.call('biz.today.get', { venueId: ZORZYK })).hint?.key, 'answer_bookings');
  });

  test('taps ring together, and only for whoever asked', async () => {
    const b = await noon();
    const code = await standCode(b);
    const rang = async () => (await b.api.call('inbox.list', { limit: 50 })).items.filter(({ kind }) => kind === 'biz_taps');
    await b.enter('Ania');
    assert.equal((await b.api.call('biz.notify.get', { venueId: ZORZYK })).taps, false);
    await b.api.call('biz.notify.set', { venueId: ZORZYK, taps: true });
    b.pass(LIMITS.tapsDigestMin * MINUTE);
    for (const name of ['Celina', 'Dorota']) {
      await b.enter(name);
      await tap(b, code);
      b.pass(1_000);
    }
    await b.enter('Ania');
    const first = await rang();
    assert.ok(first.length >= 1);
    b.pass(MINUTE);
    await b.enter('Edek');
    await tap(b, code);
    await b.enter('Ania');
    assert.equal((await rang()).length, first.length);
    b.pass(LIMITS.tapsDigestMin * MINUTE);
    assert.equal((await rang()).length, first.length + 1);
  });

  test('the report of the month comes on the first at ten, once', async () => {
    const b = await bench('2027-03-31', '20:00');
    await b.enter('Ania');
    const reports = async () => (await b.api.call('inbox.list', { limit: 50 })).items.filter(({ kind }) => kind === 'biz_month_report');
    const before = (await reports()).length;
    b.set('2027-04-01', '09:59');
    assert.equal((await reports()).length, before);
    b.set('2027-04-01', '10:01');
    assert.equal((await reports()).length, before + 1);
    b.pass(HOUR);
    assert.equal((await reports()).length, before + 1);
  });
});

describe('stickers, plan and invoices', () => {
  test('ten to a hundred in tens, one order at a time, at the price from the screen', async () => {
    const b = await noon();
    await b.enter('Ania');
    const order = (quantity: number, expectGrosze?: number) =>
      b.api.call('biz.stickers.order', { venueId: ZORZYK, quantity, design: DESIGN, delivery: 'courier', address: ADDRESS, ...(expectGrosze === undefined ? {} : { expectGrosze }) });
    assert.deepEqual((await refusal(order(15), 'invalid')).fields, { quantity: 'format' });
    assert.deepEqual((await refusal(order(110), 'invalid')).fields, { quantity: 'too_big' });
    assert.equal((await refusal(order(20, 100), 'conflict')).reason, 'changed');
    // Zorzyk is on a trial: a trial is not a discount.
    const row = await order(20, 5_500);
    assert.deepEqual([row.kind, row.stickers, row.itemsGrosze, row.shippingGrosze, row.discountGrosze, row.plan], ['stickers', 20, 2_500, 3_000, 0, 'base']);
    await refusal(order(20), 'limit');

    for (const status of ['accepted', 'shipped'] as const) await b.api.call('admin.stands.update', { orderId: row.id, status });
    const sent = (await b.api.call('admin.stands.list', { limit: 50 })).items.find(({ id }) => id === row.id);
    assert.ok(sent?.stickerCode && sent.codes.length === 0);
    const stand = (await b.api.call('biz.stands.list', { venueId: ZORZYK })).stands.find(({ type }) => type === 'sticker');
    assert.deepEqual([stand?.code, stand?.active], [sent.stickerCode, true]);
    assert.equal((await b.api.call('inbox.list')).items.find(({ kind }) => kind === 'biz_stand_shipped')?.title, 'Naklejki w drodze');
    await b.enter('Celina');
    await tap(b, sent.stickerCode);
    await b.enter('Ania');
    assert.equal((await b.api.call('biz.stands.list', { venueId: ZORZYK })).orders.find(({ id }) => id === row.id)?.status, 'delivered');
  });

  test('the data for an invoice are kept once, and the history holds everything asked for', async () => {
    const b = await noon();
    await b.enter('Ania');
    assert.deepEqual(await b.api.call('biz.invoices.data', { venueId: ULEP }), { invoice: null, nip: null });
    assert.deepEqual((await refusal(b.api.call('biz.invoices.saveData', { venueId: ULEP, invoice: { ...INVOICE, nip: '5260001247' } }), 'invalid')).fields, { 'invoice.nip': 'format' });
    await b.api.call('biz.plan.request', { venueId: ZORZYK, plan: 'pro', period: 'month', invoice: INVOICE });
    assert.equal((await b.api.call('biz.invoices.data', { venueId: ZORZYK })).invoice?.nip, '5260001246');
    const { items } = await b.api.call('biz.invoices.list', { venueId: ZORZYK });
    assert.deepEqual(items.map(({ what }) => what.type).sort(), ['plan', 'stand']);
    assert.ok(items.every(({ paid, status }) => !paid && status === 'open'));
    assert.equal((await b.api.call('biz.invoices.saveData', { venueId: ZORZYK, invoice: null })).invoice, null);
  });

  test('„nie przedłużaj” is for a paid plan and keeps it quiet', async () => {
    const b = await noon();
    await b.enter('Ania');
    assert.equal((await refusal(b.api.call('biz.plan.setRenewal', { venueId: ZORZYK, renew: false }), 'not_allowed')).reason, 'state');
    await b.api.call('admin.venues.setPlan', { venueId: ZORZYK, plan: 'pro', until: iso(b.now() + 6 * DAY), monthGrosze: 7_900, note: 'faktura 1' });
    assert.equal((await b.api.call('biz.plan.get', { venueId: ZORZYK })).renew, true);
    assert.equal((await b.api.call('biz.plan.setRenewal', { venueId: ZORZYK, renew: false })).renew, false);
    assert.equal((await b.api.call('admin.business.get')).renewals.find(({ venue }) => venue.id === ZORZYK)?.renew, false);
    b.pass(2 * DAY);
    const kinds = async () => (await b.api.call('inbox.list', { limit: 50 })).items.map(({ kind }) => kind);
    assert.ok(!(await kinds()).includes('biz_plan_ending'));
    b.pass(5 * DAY);
    assert.ok((await kinds()).includes('biz_plan_ended'));
  });

  test('a public e-mail, a private one and what the export says', async () => {
    const b = await noon();
    await b.enter('Ania');
    await b.api.call('biz.venue.update', { venueId: ZORZYK, patch: { email: 'zorzyk@example.com' } });
    assert.equal((await b.api.call('venues.get', { venueId: ZORZYK })).email, null);
    await b.api.call('biz.venue.update', { venueId: ZORZYK, patch: { emailPublic: true } });
    assert.equal((await b.api.call('venues.get', { venueId: ZORZYK })).email, 'zorzyk@example.com');
    assert.deepEqual((await refusal(b.api.call('biz.venue.update', { venueId: ZORZYK, patch: { email: 'zorzyk' } }), 'invalid')).fields, { email: 'format' });
    const { data } = await b.api.call('account.export');
    assert.match(JSON.stringify(data), /zorzyk@example\.com/);
  });
});
