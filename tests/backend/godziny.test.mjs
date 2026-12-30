/**
 * Hours, held against each other minute by minute: a bar that closes after midnight, a day off, a changed day, the
 * edge of an opening period and both changes of the clocks. The demo and the database stand at the same moments and
 * have to say the same: open or not and until when, free tables, the numbers of "Dziś", what a tap would do.
 *
 *   npm test -- backend/godziny
 *   TAPI_CLOCKS=all npm test -- backend/godziny      every 20 minutes of the days that are hard, about a minute
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { hasPostgres, startShim } from './shim.mjs';
import { APPLY, GUEST_TERMS, PIN, clock, clockedDatabase, contractChecker, dateIn, demoWorld, differences, jump, l10n, liveWorld, plain, setAhead, workDay } from './swiaty.mjs';

const DATABASE = `${process.env.TAPI_DB ?? 'tapi_godziny'}_bar`;
const START = Date.parse('2027-03-15T09:00:00Z');
const shift = (open, close) => [{ open, close }];
const WEEK = {
  1: [], 2: shift('16:00', '00:00'), 3: [{ open: '08:00', close: '11:30' }, { open: '16:00', close: '23:45' }], 4: shift('18:00', '02:00'),
  5: shift('18:00', '04:00'), 6: shift('12:00', '05:30'), 7: shift('00:00', '03:00'),
};
/** The night of the change of clocks has hours of its own, and a day that is closed although the week says otherwise. */
const EXCEPTIONS = [
  { date: '2027-03-25', ranges: [], note: l10n('Remont') },
  { date: '2027-03-28', ranges: shift('01:00', '03:30'), note: l10n('Noc zmiany czasu') },
];
const SETTINGS = { enabled: true, slotMin: 30, seats: 12, stayMin: 90, maxParty: 6, leadMin: 45, autoConfirmUpTo: 6, hours: null };

/** The bar from nothing to its first stand. Returns what the questions need. */
async function openBar(world) {
  const call = async (who, method, args) => (await world.phone(who)).call(method, args);
  for (const who of ['Ania', 'Ola', 'Bartek']) {
    await call(who, 'profile.acceptTerms', { version: GUEST_TERMS, name: who, age16: true, offersConsent: false, locale: 'pl' });
    if (who === 'Ania') await world.makeAdmin(who);
  }
  const { id: venueId } = await call('Ola', 'biz.venues.create', { name: 'Bar Do Rana', kind: 'bar', address: 'ul. Nocna 1', ...PIN });
  await call('Ola', 'biz.hours.save', { venueId, week: WEEK, exceptions: EXCEPTIONS });
  await call('Ola', 'biz.venues.submit', { venueId, termsVersion: APPLY.termsVersion, phone: APPLY.phone, message: APPLY.message });
  const { items: [{ id: itemId }] } = await call('Ania', 'admin.queue.list', { kinds: ['venue'] });
  await call('Ania', 'admin.queue.decide', { itemId, approve: true });
  await call('Ola', 'biz.plan.startTrial', { venueId });
  await call('Ola', 'biz.bookings.saveSettings', { venueId, settings: SETTINGS });
  const { stands } = await call('Ola', 'biz.stands.list', { venueId });
  return { call, venueId, code: stands[0].code };
}

/** Everything that depends on the hour. A refusal is an answer too. */
async function look({ call, venueId, code }) {
  const said = {};
  const ask = async (label, who, method, args, pick = (value) => value) => {
    said[label] = await call(who, method, args).then((value) => {
      seen.push([method, value]);
      return pick(value);
    }, ({ code: refusal, details }) => ({ refusal, details }));
  };
  await ask('venue', null, 'venues.get', { venueId });
  await ask('open now', null, 'venues.list', { openNow: true }, ({ items }) => items.length);
  for (const days of [-1, 0, 1]) await ask(`slots ${days}`, null, 'bookings.slots', { venueId, date: dateIn(days), party: 4 });
  await ask('bookings', 'Ola', 'biz.bookings.list', { venueId, date: dateIn(0) });
  await ask('today', 'Ola', 'biz.today.get', { venueId });
  await ask('results', 'Ola', 'biz.results.get', { venueId, from: workDay(-2), to: workDay() });
  await ask('tap', 'Bartek', 'tap.preview', { code });
  await ask('plan', null, 'plans.fit', { request: { date: dateIn(0), from: '18:00', to: '02:00', moods: ['party'], pace: 'normal', budgetGrosze: null, start: null, seed: 1 }, stops: [{ type: 'venue', id: venueId }] });
  return said;
}
let seen = [];

/** Moments to the minute, and written so that `plain` leaves them alone. */
const minutes = (value) => JSON.parse(JSON.stringify(value), (_, one) => (typeof one !== 'string' ? one : /^\d{4}-\d\d-\d\dT/.test(one) ? `at ${one.slice(0, 16)}` : /^(\d\d:\d\d|\d{4}-\d\d-\d\d)$/.test(one) ? `is ${one}` : one));
const local = (moment) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'short' }).format(moment);

const EDGES = ['2027-03-23T22:55', '2027-03-23T23:05', '2027-03-24T10:20', '2027-03-24T10:35', '2027-03-24T22:50', '2027-03-25T19:00', '2027-03-26T17:01', '2027-03-26T23:30',
  '2027-03-27T02:55', '2027-03-27T03:10', '2027-03-27T03:59', '2027-03-27T04:05', '2027-03-28T00:30', '2027-03-28T00:59', '2027-03-28T01:10', '2027-03-28T01:35', '2027-03-28T02:59', '2027-03-28T03:01',
  '2027-10-30T23:50', '2027-10-31T00:30', '2027-10-31T01:30', '2027-10-31T02:10', '2027-12-31T22:59', '2027-12-31T23:01'].map((moment) => Date.parse(`${moment}:00Z`));
const every20 = (from, hours) => Array.from({ length: hours * 3 }, (_, i) => Date.parse(from) + i * 20 * 60_000);
const MOMENTS = process.env.TAPI_CLOCKS === 'all' ? [...every20('2027-03-25T15:00:00Z', 80), ...every20('2027-10-29T15:00:00Z', 60)] : EDGES;

const ready = await hasPostgres();

describe('hours: the demo and the database at the same moments', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  let shim;
  let demo;
  let live;
  before(async () => {
    setAhead(START - Date.now());
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    demo = await openBar(await demoWorld({ empty: true }));
    live = await openBar(await liveWorld(shim, { probing: false }));
    // A table on the last evening before the change, at the hour that is one of two.
    for (const { call, venueId } of [demo, live]) {
      await call('Bartek', 'bookings.create', { venueId, date: '2027-03-27', time: '19:00', party: 4, name: 'Bartek' });
      await call('Ola', 'biz.bookings.create', { venueId, date: '2027-03-27', time: '23:30', party: 6, name: 'Późni' });
    }
  });
  after(async () => {
    setAhead(0);
    await shim?.close();
  });

  test('one night at the bar: taps and coupons around midnight, closing time and the first train', async () => {
    const wrong = [];
    for (const world of [demo, live]) {
      const saved = await world.call('Ola', 'biz.offers.save', { venueId: world.venueId, publish: true, offer: {
        title: l10n('Kawa na drogę'), terms: l10n(''), reward: { type: 'gift' }, cost: 50, stock: null, perGuest: 9, photo: null, validFrom: null, validTo: null,
        window: { days: [5], from: '22:00', to: '03:00' },
      } });
      world.offerId = saved.id;
    }
    // In March Warsaw is an hour ahead: the bar closes at 3:00 UTC, which is 4:00 on Saturday morning. A tap counts for an hour more, the offer is Friday's until 3:00.
    for (const [index, moment] of ['2027-03-19T16:01', '2027-03-19T17:30', '2027-03-19T20:59', '2027-03-19T21:01', '2027-03-19T23:30', '2027-03-20T01:58', '2027-03-20T02:05', '2027-03-20T02:58',
      '2027-03-20T03:50', '2027-03-20T04:05', '2027-03-20T05:30', '2027-03-20T10:30', '2027-03-20T11:05', '2027-03-20T21:01', '2027-03-21T04:20', '2027-03-21T05:35'].entries()) {
      // Half a minute past: a week later "every moment" asks on the full minute, and "up to this hour a week ago" must not hang on milliseconds.
      await jump(shim, Date.parse(`${moment}:30Z`));
      const [a, b] = await Promise.all([demo, live].map(async (world) => {
        const said = {};
        const ask = async (label, who, method, args) => (said[label] = await world.call(who, method, args).catch(({ code, details }) => ({ refusal: code, details })));
        await ask('tap', 'Bartek', 'tap.checkIn', { code: world.code });
        // Somebody who comes in at this very moment.
        const guest = `G${index}`;
        await world.call(guest, 'profile.acceptTerms', { version: GUEST_TERMS, name: guest, age16: true, offersConsent: false, locale: 'pl' });
        await ask('first tap', guest, 'tap.checkIn', { code: world.code });
        const claim = await ask('claim', 'Bartek', 'coupons.claim', { offerId: world.offerId });
        // Every second coupon is left to run out, the rest is redeemed.
        if (claim.id && moment.endsWith('0')) await ask('redeem', 'Ola', 'biz.redeem.confirm', { venueId: world.venueId, claimId: claim.id });
        await ask('points', 'Bartek', 'points.get');
        await ask('mine', 'Bartek', 'coupons.mine', {});
        await ask('today', 'Ola', 'biz.today.get', { venueId: world.venueId });
        await ask('results', 'Ola', 'biz.results.get', { venueId: world.venueId, from: workDay(-6), to: workDay() });
        if (process.env.SHOW) console.log(local(clock()), said.tap.refusal ?? `+${said.tap.earned}`, said['first tap'].refusal ?? `+${said['first tap'].earned}`, said.claim.refusal ?? said.claim.status, JSON.stringify(said.claim.details ?? ''), said.redeem?.ok ?? '-', said.points.balance, said.today.date, said.today.taps.today);
        return said;
      }));
      wrong.push(...differences(plain(minutes(a)), plain(minutes(b))).map((what) => `${local(clock())} ${what}`));
    }
    assert.deepEqual(wrong.filter((what) => !/"at \S+"/.test(what)).slice(0, 40), []);
  });

  test('every moment', async () => {
    const wrong = [];
    for (const moment of MOMENTS) {
      await jump(shim, moment);
      const [a, b] = [await look(demo), await look(live)].map((said) => plain(minutes(said)));
      wrong.push(...differences(a, b).map((what) => `${local(clock())} ${what}`));
    }
    assert.deepEqual(wrong.slice(0, 40), []);
  });

  test('every answer has the shape of the contract', () => {
    const check = contractChecker();
    assert.deepEqual([...new Set(seen.flatMap(([method, value]) => check(method, value).map((complaint) => `${method} ${complaint}`)))].slice(0, 20), []);
  });
});
