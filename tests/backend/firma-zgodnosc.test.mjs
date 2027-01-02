/**
 * What a venue does with its panel over six weeks, on the demo and on the database: for whom a coupon is and how long it
 * waits, stickers and their bill, a paid plan that is not to be renewed, invoices, views, bells and the report of a month.
 * The same steps at the same moments have to give the same answers, and the rules are also written down here as such.
 *
 *   npm test -- backend/firma-zgodnosc
 *   TAPI_DIFF=1 …      also prints every step
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_firma_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { COUPON, LIMITS, TERMS } from '../../src/view/config/business.ts';
import { STICKER_QUANTITIES, orderBill } from '../../src/view/config/orders.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { ALWAYS, PROBE, apart, clock, clockedDatabase, contractChecker, demoWorld, differences, inDays, jump, l10n, liveWorld, name, plain, setAhead, workDay } from './swiaty.mjs';

const DATABASE = databaseFor('firma-zgodnosc');
/** A Friday in Warsaw, noon. */
const START = Date.parse('2027-03-05T11:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const FREE = { title: l10n('Ciastko'), terms: l10n('Do kawy.'), reward: { type: 'gift' }, photo: null, cost: 0, stock: null, perGuest: null, validFrom: null, validTo: null, window: null };
const DESIGN = { color: 'black', caption: 'Stuknij' };
const ADDRESS = { name: 'Zorza', street: 'ul. Próbna 1', postCode: '30-001', city: 'Kraków', phone: '+48 600 100 200' };
const INVOICE = { company: 'Zorza sp. z o.o.', nip: 'PL 526-000-12-46', address: 'ul. Próbna 1, Kraków', email: 'Faktury@Example.com' };
/** What came with these rules: each is also called with every argument spoiled in turn. */
const NEW = new Set([
  'venues.viewed', 'biz.results.setBill', 'biz.redeem.recent', 'biz.redeem.confirm', 'biz.stickers.order', 'biz.stands.order', 'biz.offers.save', 'biz.venue.update',
  'biz.plan.setRenewal', 'biz.invoices.list', 'biz.invoices.data', 'biz.invoices.saveData', 'biz.notify.set',
]);

async function weeks(world, later) {
  const steps = [];
  let chapter = '';
  let writes = 0;
  async function step(who, method, args = {}) {
    if (++writes % 40 === 0) await world.rest();
    const api = await world.phone(who);
    const entry = { chapter, who, method, args };
    steps.push(entry);
    try {
      entry.value = await api.call(method, args);
      if (NEW.has(method)) await world.probe?.(who, method, args);
    } catch (error) {
      if (!isApiError(error)) throw error;
      entry.error = { code: error.code, details: error.details };
    }
    return entry;
  }
  const ask = async (who, method, args) => {
    const { value, error } = await step(who, method, args);
    assert.ok(!error, `${chapter}: ${who} ${method} was refused: ${JSON.stringify(error)}`);
    return value;
  };
  /** `why` = the code, or `code: reason`. */
  const no = async (who, method, args, why) => {
    const { error } = await step(who, method, args);
    const { reason, what, fields } = error?.details ?? {};
    const said = [error?.code, reason ?? what ?? (fields && Object.entries(fields).map(([field, wrong]) => `${field} ${wrong}`).join(', '))].filter(Boolean).join(': ');
    assert.equal(said, why, `${chapter}: ${who} ${method} ${JSON.stringify(args)?.slice(0, 160)}`);
  };
  const part = async (title, work) => {
    chapter = title;
    await world.rest();
    await work();
  };
  const told = async (who, kind) => (await ask(who, 'inbox.list', { limit: 50 })).items.filter((one) => one.kind === kind);

  let v = '';
  let code = '';
  const save = (offer, more = {}) => ask('Ola', 'biz.offers.save', { venueId: v, offer: { ...FREE, ...offer }, publish: true, ...more });
  const my = async (who, id) => (await ask(who, 'coupons.list', { venueId: v })).items.find((one) => one.id === id)?.my;
  const tap = (who) => ask(who, 'tap.checkIn', { code });
  const take = (who, offerId) => ask(who, 'coupons.claim', { offerId });

  await part('nowy lokal', async () => {
    for (const who of ['Ania', 'Ola', 'Darek', 'Basia', 'Celina', 'Edek']) {
      await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, offersConsent: false, locale: 'pl' });
      if (who === 'Ania') await world.makeAdmin(who);
    }
    ({ id: v } = await ask('Ola', 'biz.venues.create', { name: 'Zorza', kind: 'cafe', address: 'ul. Próbna 1, Kraków', lat: 50.0501, lng: 19.9401 }));
    await ask('Ola', 'biz.hours.save', { venueId: v, week: ALWAYS, exceptions: [] });
    await ask('Ola', 'biz.photos.add', { venueId: v, photo: await world.photo('Ola', 'venue') });
    const apply = { venueId: v, termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'To mój lokal.' };
    await no('Ola', 'biz.venues.submit', { ...apply, nip: '5260001247' }, 'invalid: nip format');
    await no('Ola', 'biz.venues.submit', { ...apply, proofBy: 'gołąb' }, 'invalid: proofBy unknown');
    await ask('Ola', 'biz.venues.submit', { ...apply, nip: '526 000 12 46', proofBy: 'phone' });
    const [item] = (await ask('Ania', 'admin.queue.list', { kinds: ['venue'] })).items;
    assert.deepEqual([item.contact.nip, item.contact.proofBy], ['5260001246', 'phone']);
    await ask('Ania', 'admin.queue.decide', { itemId: item.id, approve: true });
    const { code: invite } = await ask('Ola', 'biz.team.invite', { venueId: v, role: 'staff' });
    await ask('Darek', 'biz.team.join', { code: invite });
    await later(10 * MINUTE);
    // More than one offer at a time; a trial is not a discount on stands and stickers.
    await ask('Ola', 'biz.plan.startTrial', { venueId: v });
  });

  await part('e-mail lokalu', async () => {
    await no('Ola', 'biz.venue.update', { venueId: v, patch: { email: 'zorza' } }, 'invalid: email format');
    await no('Ola', 'biz.venue.update', { venueId: v, patch: { emailPublic: 'tak' } }, 'invalid: emailPublic format');
    assert.equal((await ask('Ola', 'biz.venue.update', { venueId: v, patch: { email: ' Zorza@Example.com ' } })).email, 'zorza@example.com');
    assert.equal((await ask('Basia', 'venues.get', { venueId: v })).email, null);
    await ask('Ola', 'biz.venue.update', { venueId: v, patch: { emailPublic: true } });
    assert.equal((await ask('Basia', 'venues.get', { venueId: v })).email, 'zorza@example.com');
    await ask('Darek', 'biz.venue.get', { venueId: v });
  });

  await part('stojak na start', async () => {
    const order = { venueId: v, quantity: 1, design: DESIGN, delivery: 'courier', address: ADDRESS };
    const { totalGrosze: total } = orderBill({ kind: 'stand', quantity: 1, delivery: 'courier', plan: 'base', paid: false });
    await no('Ola', 'biz.stands.order', { ...order, expectGrosze: total - 1 }, 'conflict: changed');
    const row = await ask('Ola', 'biz.stands.order', { ...order, expectGrosze: total });
    assert.deepEqual([row.kind, row.stickers, row.discountGrosze, row.plan, row.itemsGrosze + row.shippingGrosze], ['stand', 10, 0, 'base', total]);
    await no('Ola', 'biz.stands.order', order, 'limit: requests');
    await ask('Ania', 'admin.stands.update', { orderId: row.id, status: 'accepted', paid: true });
    const sent = await ask('Ania', 'admin.stands.update', { orderId: row.id, status: 'shipped', tracking: 'PL1' });
    assert.ok(sent.stickerCode && sent.codes.length === 1);
    const { stands } = await ask('Ola', 'biz.stands.list', { venueId: v });
    assert.deepEqual(stands.map(({ type, active }) => `${type} ${active}`), ['qr true', 'stand true', 'sticker true']);
    code = sent.codes[0];
  });

  let first = '';
  let third = '';
  await part('dla kogo kupon', async () => {
    const bad = (offer, why) => no('Ola', 'biz.offers.save', { venueId: v, offer: { ...FREE, ...offer }, publish: false }, why);
    await bad({ audience: { type: 'points' } }, 'invalid: cost too_small');
    await bad({ audience: { type: 'first_tap' }, cost: 200 }, 'invalid: cost too_big');
    await bad({ audience: { type: 'visits', from: 1 } }, 'invalid: audience.from too_small');
    await bad({ audience: { type: 'visits', from: 21 } }, 'invalid: audience.from too_big');
    await bad({ audience: { type: 'visits' } }, 'invalid: audience.from required');
    await bad({ audience: { type: 'crew', people: 1.5 } }, 'invalid: audience.people format');
    await bad({ audience: { type: 'wszyscy' } }, 'invalid: audience.type unknown');
    await bad({ audience: 'wszyscy' }, 'invalid: audience.type required');
    await bad({ keep: 'rok' }, 'invalid: keep unknown');
    first = (await save({ title: l10n('Na dzień dobry'), audience: { type: 'first_tap' } })).id;
    third = (await save({ title: l10n('Trzecia wizyta'), audience: { type: 'visits', from: 3 } })).id;
    assert.deepEqual([await my('Basia', first), await my('Basia', third)], [{ canClaim: false, why: 'tap', visits: 0 }, { canClaim: false, why: 'visits', visits: 0 }]);
    await no('Basia', 'coupons.claim', { offerId: first }, 'not_allowed: needs_tap');
    await tap('Basia');
    assert.deepEqual([await my('Basia', first), await my('Basia', third)], [{ canClaim: true, why: null, visits: 1 }, { canClaim: false, why: 'visits', visits: 1 }]);
    await no('Basia', 'coupons.claim', { offerId: third }, 'not_allowed: audience');
    const { token, id } = await take('Basia', first);
    const seen = await ask('Darek', 'biz.redeem.preview', { venueId: v, code: token });
    assert.deepEqual([seen.ok, seen.visits, seen.crew], [true, 1, null]);
    await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: id });
    await later(DAY);
    await tap('Basia');
    assert.deepEqual(await my('Basia', first), { canClaim: false, why: 'first_only', visits: 2 });
    await no('Basia', 'coupons.claim', { offerId: first }, 'not_allowed: audience');
    await later(DAY);
    assert.deepEqual(await my('Basia', third), { canClaim: false, why: 'tap', visits: 2 });
    await tap('Basia');
    const again = await take('Basia', third);
    assert.equal((await ask('Darek', 'biz.redeem.preview', { venueId: v, code: again.code })).visits, 3);
    await ask('Basia', 'coupons.cancel', { claimId: again.id });
  });

  await part('ekipa', async () => {
    const crew = await save({ title: l10n('Dzbanek dla ekipy'), audience: { type: 'crew', people: 4 } });
    await tap('Celina');
    const claim = await take('Celina', crew.id);
    assert.equal(claim.crew, 4);
    assert.equal((await ask('Darek', 'biz.redeem.preview', { venueId: v, code: claim.token })).crew, 4);
    await no('Darek', 'biz.redeem.confirm', { venueId: v, claimId: claim.id }, 'invalid: crewHere required');
    await no('Darek', 'biz.redeem.confirm', { venueId: v, claimId: claim.id, crewHere: false }, 'invalid: crewHere required');
    assert.ok((await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: claim.id, crewHere: true })).ok);
    const recent = await ask('Darek', 'biz.redeem.recent', { venueId: v, limit: 1 });
    assert.deepEqual([recent.items[0].id, recent.items[0].by], [claim.id, 'Darek']);
    await ask('Ola', 'biz.redeem.recent', { venueId: v, cursor: recent.cursor });
    await no('Celina', 'biz.redeem.recent', { venueId: v }, 'not_allowed: role');
    await ask('Ola', 'biz.offers.remove', { venueId: v, offerId: crew.id });
  });

  await part('jak długo ważny', async () => {
    // Sunday noon; the kitchen shuts at 22:00, so „do końca dnia” does as well.
    await ask('Ola', 'biz.hours.save', { venueId: v, week: { ...ALWAYS, 7: [{ open: '10:00', close: '22:00' }] }, exceptions: [] });
    const short = await save({ title: l10n('Kwadrans') });
    const today = await save({ title: l10n('Do końca dnia'), keep: 'today' });
    const window = { days: [1, 2, 3, 4, 5, 6, 7], from: '15:00', to: '16:00' };
    const week = await save({ title: l10n('Tydzień'), keep: 'week', window });
    const cut = await save({ title: l10n('Tydzień, ale krócej'), keep: 'week', validTo: inDays(2) });
    assert.deepEqual([short.keep, today.keep, week.keep, week.out], ['short', 'today', 'week', null]);
    await tap('Edek');
    const at = clock();
    const lasts = async (offer) => Math.round((Date.parse((await take('Edek', offer.id)).expiresAt) - at) / MINUTE);
    assert.deepEqual([await lasts(short), await lasts(today), await lasts(week), await lasts(cut)], [COUPON.minutes, (Date.parse('2027-03-07T21:00:00Z') - at) / MINUTE, COUPON.weekDays * 24 * 60, 2 * 24 * 60].map(Math.round));
    await take('Edek', short.id);
    const { items } = await ask('Edek', 'coupons.mine', { status: 'active' });
    assert.equal(items.length, 4);
    const waiting = items.find(({ offerId }) => offerId === week.id);
    assert.deepEqual(waiting.window, window);
    assert.equal((await ask('Ola', 'biz.offers.setPaused', { venueId: v, offerId: week.id, paused: true })).out.count, 1);
    assert.equal((await ask('Darek', 'biz.redeem.preview', { venueId: v, code: waiting.token })).why, 'not_now');
    assert.equal((await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: waiting.id })).why, 'not_now');
    await later(3 * HOUR);
    assert.ok((await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: waiting.id })).ok);
    assert.equal((await ask('Edek', 'coupons.status', { claimId: items.find(({ offerId }) => offerId === short.id).id })).status, 'expired');
    await later(8 * HOUR);
    assert.equal((await ask('Edek', 'coupons.mine', { status: 'active' })).items.length, 1);
    await ask('Ola', 'biz.offers.list', { venueId: v });
    await ask('Ola', 'biz.hours.save', { venueId: v, week: ALWAYS, exceptions: [] });
  });

  await part('liczby', async () => {
    await no('Ola', 'venues.viewed', { venueId: 'nie-ma' }, 'not_found');
    for (const who of [null, 'Basia', 'Ola', 'Darek']) await ask(who, 'venues.viewed', { venueId: v });
    const range = { venueId: v, from: workDay(-6), to: workDay() };
    const results = await ask('Ola', 'biz.results.get', range);
    assert.deepEqual([results.views, results.averageBillGrosze, results.rank.key], [2, null, 'bronze']);
    await no('Ola', 'biz.results.setBill', { venueId: v, averageBillGrosze: 50 }, 'invalid: averageBillGrosze too_small');
    await no('Ola', 'biz.results.setBill', { venueId: v }, 'invalid: averageBillGrosze required');
    await no('Darek', 'biz.results.setBill', { venueId: v, averageBillGrosze: 3_500 }, 'not_allowed: role');
    await ask('Ola', 'biz.results.setBill', { venueId: v, averageBillGrosze: 3_500 });
    assert.equal((await ask('Ola', 'biz.results.get', range)).averageBillGrosze, 3_500);
    assert.equal((await ask('Darek', 'biz.results.get', range)).averageBillGrosze, null);
    await ask('Ola', 'biz.results.setBill', { venueId: v, averageBillGrosze: null });
    await ask('Ola', 'biz.today.get', { venueId: v });
  });

  await part('powiadomienia o stuknięciach', async () => {
    assert.deepEqual(await ask('Darek', 'biz.notify.get', { venueId: v }), { bookings: true, reviews: true, weeklyReport: true, taps: false, hints: true, orders: true });
    await ask('Darek', 'biz.notify.set', { venueId: v, taps: true, hints: false });
    await no('Darek', 'biz.notify.set', { venueId: v, taps: 'tak' }, 'invalid: taps format');
    await later(DAY);
    await tap('Basia');
    await later(MINUTE);
    const rang = (await told('Darek', 'biz_taps')).length;
    for (const who of ['Celina', 'Edek']) await tap(who);
    await later(MINUTE);
    assert.equal((await told('Darek', 'biz_taps')).length, rang);
    await later(LIMITS.tapsDigestMin * MINUTE);
    assert.equal((await told('Darek', 'biz_taps')).length, rang + 1);
    assert.equal((await told('Ola', 'biz_taps')).length, 0);
    assert.equal((await ask('Darek', 'biz.today.get', { venueId: v })).hint, null);
    await ask('Darek', 'biz.notify.set', { venueId: v, taps: false, hints: true });
  });

  await part('naklejki', async () => {
    const order = (quantity, more = {}) => ({ venueId: v, quantity, design: DESIGN, delivery: 'courier', address: ADDRESS, ...more });
    await no('Ola', 'biz.stickers.order', order(15), 'invalid: quantity format');
    await no('Ola', 'biz.stickers.order', order(110), 'invalid: quantity too_big');
    await no('Ola', 'biz.stickers.order', order(20, { expectGrosze: 100 }), 'conflict: changed');
    await no('Darek', 'biz.stickers.order', order(20), 'not_allowed: role');
    for (const [plan, quantity] of [['base', 20], ['pro', 30], ['vip', 40]]) {
      if (plan !== 'base') {
        await ask('Ania', 'admin.venues.setPlan', { venueId: v, plan, until: inDays(6), monthGrosze: 7_900, note: 'faktura 1' });
        const { items } = await ask('Ania', 'admin.venues.list', { ending: true });
        assert.ok(items.some((row) => row.id === v && row.plan === plan && row.planUntil && row.planRenew));
        assert.ok(Date.parse((await ask('Ola', 'biz.plan.get', { venueId: v })).since) <= clock());
      }
      const bill = orderBill({ kind: 'stickers', quantity, delivery: 'courier', plan, paid: plan !== 'base' });
      const row = await ask('Ola', 'biz.stickers.order', order(quantity, { expectGrosze: bill.totalGrosze }));
      assert.deepEqual([row.kind, row.stickers, row.itemsGrosze, row.shippingGrosze, row.discountGrosze, row.plan], ['stickers', quantity, bill.itemsGrosze, bill.shippingGrosze, bill.discountGrosze, bill.plan]);
      await no('Ola', 'biz.stickers.order', order(quantity), 'limit: requests');
      if (plan === 'pro') await ask('Ola', 'biz.stands.cancelOrder', { venueId: v, orderId: row.id });
      else for (const status of ['accepted', 'shipped']) await ask('Ania', 'admin.stands.update', { orderId: row.id, status });
      await later(MINUTE);
    }
    const stand = orderBill({ kind: 'stand', quantity: 3, delivery: 'handover', plan: 'vip', paid: true });
    const row = await ask('Ola', 'biz.stands.order', { venueId: v, quantity: 3, design: DESIGN, delivery: 'handover', address: ADDRESS, expectGrosze: stand.totalGrosze });
    assert.deepEqual([row.itemsGrosze, row.shippingGrosze, row.discountGrosze, row.plan], [stand.itemsGrosze, stand.shippingGrosze, stand.discountGrosze, 'vip']);
    await ask('Ola', 'biz.stands.cancelOrder', { venueId: v, orderId: row.id });
    await ask('Ola', 'biz.stands.list', { venueId: v });
  });

  await part('faktury i odnowienie', async () => {
    assert.deepEqual(await ask('Ola', 'biz.invoices.data', { venueId: v }), { invoice: null, nip: '5260001246' });
    await no('Ola', 'biz.invoices.saveData', { venueId: v, invoice: { ...INVOICE, nip: '5260001247' } }, 'invalid: invoice.nip format');
    await no('Ola', 'biz.invoices.saveData', { venueId: v, invoice: { ...INVOICE, email: 'faktury' } }, 'invalid: invoice.email format');
    await no('Darek', 'biz.invoices.data', { venueId: v }, 'not_allowed: role');
    await no('Darek', 'biz.invoices.saveData', { venueId: v, invoice: null }, 'not_allowed: role');
    assert.deepEqual((await ask('Ola', 'biz.invoices.saveData', { venueId: v, invoice: INVOICE })).invoice, { ...INVOICE, nip: '5260001246', email: 'faktury@example.com' });
    const { request } = await ask('Ola', 'biz.plan.request', { venueId: v, plan: 'vip', period: 'month', invoice: INVOICE });
    const { items } = await ask('Ola', 'biz.invoices.list', { venueId: v });
    assert.deepEqual(items.map(({ what }) => what.type), ['plan', 'stand', 'stickers', 'stickers', 'stickers', 'stand']);
    const page = await ask('Ola', 'biz.invoices.list', { venueId: v, limit: 2 });
    await ask('Ola', 'biz.invoices.list', { venueId: v, limit: 10, cursor: page.cursor });
    await ask('Ola', 'biz.plan.cancelRequest', { venueId: v, requestId: request.id });
    await no('Darek', 'biz.plan.setRenewal', { venueId: v, renew: false }, 'not_allowed: role');
    await no('Ola', 'biz.plan.setRenewal', { venueId: v }, 'invalid: renew required');
    assert.equal((await ask('Ola', 'biz.plan.setRenewal', { venueId: v, renew: false })).renew, false);
    assert.equal((await ask('Ania', 'admin.business.get', {})).renewals[0].renew, false);
    await later(3 * DAY);
    assert.equal((await told('Ola', 'biz_plan_ending')).length, 0);
    await later(4 * DAY);
    assert.equal((await told('Ola', 'biz_plan_ended')).length, 1);
    assert.equal((await ask('Ola', 'biz.plan.get', { venueId: v })).renew, true);
    await no('Ola', 'biz.plan.setRenewal', { venueId: v, renew: false }, 'not_allowed: state');
    await ask('Ola', 'biz.invoices.saveData', { venueId: v, invoice: null });
  });

  await part('raport miesiąca', async () => {
    await ask('Ania', 'admin.venues.setPlan', { venueId: v, plan: 'pro', until: inDays(60), monthGrosze: 7_900, note: 'faktura 2' });
    assert.ok(!(await ask('Ania', 'admin.venues.list', { ending: true })).items.some(({ id }) => id === v));
    await later(Date.parse('2027-04-01T07:59:00Z') - clock());
    assert.equal((await told('Ola', 'biz_month_report')).length, 0);
    await later(2 * MINUTE);
    const [report] = await told('Ola', 'biz_month_report');
    assert.ok(report);
    assert.equal((await told('Darek', 'biz_month_report')).length, 1);
    await later(HOUR);
    assert.equal((await told('Ola', 'biz_month_report')).length, 1);
    await ask('Ola', 'biz.results.get', { venueId: v, from: '2027-03-01', to: '2027-03-31' });
  });

  await part('koniec', async () => {
    await ask('Ola', 'biz.venue.update', { venueId: v, patch: { emailPublic: false } });
    await ask('Ola', 'biz.results.setBill', { venueId: v, averageBillGrosze: 4_200 });
    const { data } = await ask('Ola', 'account.export', {});
    assert.match(JSON.stringify(data), /zorza@example\.com/);
    assert.match(JSON.stringify(data), /4200/);
    assert.ok(!JSON.stringify((await ask('Darek', 'account.export', {})).data).includes('zorza@example.com'));
    await ask('Edek', 'account.delete', { confirm: true });
    await ask('Darek', 'biz.redeem.recent', { venueId: v });
    await ask('Ola', 'biz.venues.remove', { venueId: v, confirmName: 'Zorza' });
    await no('Ola', 'biz.invoices.list', { venueId: v }, 'not_allowed: role');
  });

  return { steps };
}

const MINE = /^(venues\.(viewed|get)|coupons\.|inbox\.list|biz\.|admin\.(stands|business|queue)\.)/;
/** The admin of the demo is one from the start and its city has a history; the export speaks in the words of its own tables; codes are drawn. */
const FAIR = /Ania (profile|session)\.|account\.export |\.key: null ↔|\.document: "|admin\.business\.get \.(?!renewals)|\.(codes\[\d+\]|stickerCode): /;
/** What another part of the app has in the demo and not yet in the database is for its own test to notice. */
const OURS = /\.(audience|keep|out|crew|visits|window|claimed|points|title|views|averageBillGrosze|rank|kind|stickers|discountGrosze|plan|renew|taps|hints|orders|nip|proofBy|email|emailPublic|by)(\.\w+)*: .* ↔ undefined$/;
const matters = (what) => !FAIR.test(what) && (!what.endsWith(' ↔ undefined') || OURS.test(what));
/** Two messages of the same minute come in the order of their ids, and those are random. */
const inOrder = ({ method, value }) => plain(method === 'inbox.list' ? value.items.toSorted((a, b) => (a.kind + a.title).localeCompare(b.kind + b.title)) : value);

test('six weeks of a venue: the demo and the database answer the same', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 170_000 }, async () => {
  setAhead(START - Date.now());
  let shim;
  try {
    const demo = await weeks(await demoWorld({ empty: true }), async (ms) => setAhead(clock() + ms - Date.now()));
    setAhead(START - Date.now());
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    await shim.sql(PROBE);
    const world = await liveWorld(shim);
    const live = await weeks(world, async (ms) => {
      await jump(shim, clock() + ms);
      await shim.sql('select private.tick()');
      const [{ errors }] = await shim.sql("select value -> 'errors' as errors from public.app_state where key = 'clock'");
      assert.deepEqual(typeof errors === 'string' ? JSON.parse(errors) : errors, {});
    });
    if (process.env.TAPI_DIFF) console.log(live.steps.map((one, i) => `${name(one, i)} ${one.error ? JSON.stringify(one.error) : 'ok'}`).join('\n'));
    for (const plan of ['base', 'pro', 'vip']) for (const paid of [true, false]) for (const delivery of ['courier', 'handover']) for (const [kind, quantity] of [['stand', 1], ['stand', 3], ...STICKER_QUANTITIES.map((n) => ['stickers', n])]) {
      const { itemsGrosze: items, shippingGrosze: shipping, discountGrosze: discount, plan: counted } = orderBill({ kind, quantity, delivery, plan, paid });
      const [{ bill }] = await shim.sql('select private.order_bill($1, $2::integer, $3, $4, $5::boolean)::text as bill', [kind, String(quantity), delivery, plan, String(paid)]);
      assert.deepEqual(JSON.parse(bill), { items, shipping, discount, plan: counted }, `${kind} ${quantity} ${delivery} ${plan} ${paid}`);
    }
    assert.deepEqual(world.crashes.slice(0, 30), []);
    assert.equal(world.tried.length, NEW.size);
    assert.ok(world.tried.every(({ refused }) => refused > 10), JSON.stringify(world.tried));
    assert.deepEqual(apart(demo, live), []);
    const wrong = live.steps.flatMap((one, i) => ('value' in one && MINE.test(one.method) ? differences(inOrder(demo.steps[i]), inOrder(one)).map((what) => `${name(one, i)} ${what}`) : []));
    assert.deepEqual(wrong.filter(matters), []);
    const check = contractChecker();
    for (const run of [demo, live]) assert.deepEqual(run.steps.flatMap((one, i) => ('value' in one && MINE.test(one.method) ? check(one.method, one.value).map((complaint) => `${name(one, i)} ${complaint}`) : [])), []);
  } finally {
    setAhead(0);
    await shim?.close();
  }
});
