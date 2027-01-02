/**
 * The surprise of the day over ten days, on the demo and on the database: who gets what, around midnight, seven days in a
 * row, two phones of one person, a visit that counts twice, the coupons a venue puts into the scratch card.
 * People have other ids in each world, so their luck differs: both are held against the same rule, written down here once more.
 *
 *   npm test -- backend/niespodzianka-zgodnosc
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_niespodzianka_zgodnosc`, skips itself without a server.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { roll } from '../../src/view/api/demo/rules/daily.ts';
import { DAILY, POINTS, TERMS } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { ALWAYS, clock, clockedDatabase, contractChecker, dateIn, demoWorld, jump, l10n, liveWorld, setAhead } from './swiaty.mjs';

const DATABASE = databaseFor('niespodzianka-zgodnosc');
/** A Monday in Warsaw, 23:30: the second day begins after half an hour. */
const START = Date.parse('2027-02-01T22:30:00Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TOWN = 'pl-krakow';
const GUESTS = ['Basia', 'Celina', 'Darek', 'Edek', 'Gosia', 'Hela', 'Iga', 'Jurek'];
const OFFER = { title: l10n('Ciastko'), terms: l10n('Do kawy.'), reward: { type: 'gift' }, photo: null, cost: 300, stock: 7, perGuest: null, validFrom: null, validTo: null, window: null };

const small = (key) => DAILY.points[roll(`${key}|points`, DAILY.points.length)];
/** What is due, before anybody asks whether a coupon is left. */
function due(id, date, run) {
  if (run % DAILY.days === 0) return 'seventh';
  const share = roll(`${date}|${id}|what`, 100);
  return share < DAILY.offerShare ? 'offer' : share < DAILY.offerShare + DAILY.doubleShare ? 'double' : 'points';
}

async function days(world, later) {
  const check = contractChecker();
  const call = async (who, method, args = {}) => {
    const value = await (await world.phone(who)).call(method, args);
    assert.deepEqual(check(method, value), [], `${who} ${method}`);
    return value;
  };
  const no = async (who, method, args, want) => {
    const error = await (await world.phone(who)).call(method, args).then(() => null, (one) => one);
    assert.ok(isApiError(error), `${who} ${method} should have been refused`);
    assert.deepEqual([error.code, error.details.fields ?? error.details.reason], want, `${who} ${method} ${JSON.stringify(args)}`);
  };
  const open = (who, more = {}) => call(who, 'daily.open', { town: TOWN, ...more });

  for (const who of ['Ania', 'Ola', ...GUESTS]) {
    await no(who, 'daily.open', { town: TOWN }, ['not_allowed', 'terms']);
    await call(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, offersConsent: false, locale: 'pl' });
    if (who === 'Ania') await world.makeAdmin(who);
  }
  const { id: v } = await call('Ola', 'biz.venues.create', { name: 'Zorza', kind: 'cafe', address: 'ul. Próbna 1, Kraków', lat: 50.0501, lng: 19.9401 });
  await call('Ola', 'biz.hours.save', { venueId: v, week: ALWAYS, exceptions: [] });
  await call('Ola', 'biz.photos.add', { venueId: v, photo: await world.photo('Ola', 'venue') });
  await call('Ola', 'biz.venues.submit', { venueId: v, termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'To mój lokal.', document: (await world.photo('Ola', 'document')).ref });
  for (const { id } of (await call('Ania', 'admin.queue.list', { kinds: ['venue'] })).items) await call('Ania', 'admin.queue.decide', { itemId: id, approve: true });
  await later(10 * 60_000);
  await call('Ola', 'biz.plan.startTrial', { venueId: v });
  const save = (offer, publish = true) => ({ venueId: v, publish, offer: { ...OFFER, ...offer } });
  await no('Ola', 'biz.offers.save', save({ daily: 0 }), ['invalid', { daily: 'too_small' }]);
  await no('Ola', 'biz.offers.save', save({ daily: 51 }), ['invalid', { daily: 'too_big' }]);
  await no('Ola', 'biz.offers.save', save({ daily: 2.5 }), ['invalid', { daily: 'format' }]);
  for (const audience of [{ type: 'first_tap' }, { type: 'visits', from: 3 }, { type: 'crew', people: 4 }]) {
    await no('Ola', 'biz.offers.save', save({ cost: 0, daily: 2, audience }), ['invalid', { daily: 'unknown' }]);
  }
  assert.equal((await call('Ola', 'biz.offers.save', save({ cost: 0, daily: 2, audience: { type: 'every_tap' } }, false))).daily, 2);
  const plain = await call('Ola', 'biz.offers.save', save({ cost: 10 }));
  assert.deepEqual([plain.daily, plain.dailyOut], [null, { today: 0, given: 0, used: 0 }]);
  const card = await call('Ola', 'biz.offers.save', save({ daily: 2 }));
  assert.equal(card.daily, 2);
  const code = (await call('Ola', 'biz.stands.list', { venueId: v })).stands[0].code;

  await no(null, 'daily.get', { town: 'nigdzie' }, ['invalid', { town: 'unknown' }]);
  await no('Basia', 'daily.open', { town: TOWN, guest: 'tak' }, ['invalid', { guest: 'format' }]);

  /** Seven pieces, two a day: counted here by hand. */
  let left = 7;
  let given = 0;
  let used = 0;
  const run = Object.fromEntries(GUESTS.map((who) => [who, 0]));
  const seen = {};
  const tapped = {};
  const mustGet = async (who, today) => {
    const date = dateIn(0);
    const before = await call(who, 'daily.get', { town: TOWN });
    assert.deepEqual([before.date, before.prize, before.waits, before.done], [date, null, false, run[who] % DAILY.days], `${who} ${date}`);
    run[who] += 1;
    const { balance, level } = await call(who, 'points.get');
    const day = await open(who);
    const want = due(world.ids[who], date, run[who]);
    const key = `${date}|${world.ids[who]}`;
    const kind = want === 'seventh' || (want === 'offer' && (left === 0 || today.given >= 2)) ? 'points' : want;
    assert.deepEqual([day.prize.kind, day.done], [kind, ((run[who] - 1) % DAILY.days) + 1], `${who} ${date}: ${want}`);
    seen[want === kind ? want : want === 'seventh' ? 'seventh' : 'none left'] = true;
    const after = await call(who, 'points.get');
    assert.deepEqual(after.level, level, 'the surprise does not raise the level');
    if (kind === 'points') {
      assert.equal(day.prize.points, want === 'seventh' ? DAILY.seventh : small(key));
      assert.equal(after.balance, balance + day.prize.points);
    } else {
      assert.equal(after.balance, balance);
    }
    if (kind === 'offer') {
      left -= 1;
      given += 1;
      today.given += 1;
      const { claim } = day.prize;
      assert.deepEqual([claim.offerId, claim.cost, claim.keep, claim.status, Date.parse(claim.expiresAt) - Date.parse(claim.createdAt)], [card.id, 0, 'week', 'active', 7 * DAY]);
      assert.equal((await call('Ola', 'biz.redeem.preview', { venueId: v, code: claim.token })).ok, true);
      // Every second guest uses it at once, so the piece is gone for good either way.
      await call('Ola', 'biz.redeem.confirm', { venueId: v, claimId: claim.id });
      used += 1;
    }
    if (kind === 'double') {
      assert.deepEqual(day.prize, { kind: 'double', points: POINTS.visit, usedAt: null });
      // The first two days are an hour apart: too soon for a second tap in the same place.
      if (clock() - (tapped[who] ?? 0) < 20 * HOUR) return;
      tapped[who] = clock();
      const tap = await call(who, 'tap.checkIn', { code });
      assert.deepEqual(tap.parts.at(-1), { reason: 'daily', points: POINTS.visit });
      assert.equal(tap.level.earned, level.earned + tap.earned - POINTS.visit);
      const again = await call(who, 'daily.get', {});
      assert.ok(again.prize.usedAt);
    } else {
      // The second phone, and the same one again.
      assert.deepEqual(await open(who), { ...day, ...(kind === 'offer' && { prize: (await call(who, 'daily.get')).prize }) });
      assert.deepEqual(await open(who, { guest: true }), await call(who, 'daily.get', { town: TOWN }));
    }
  };

  const shown = await open(null);
  assert.deepEqual([shown.waits, shown.done, shown.prize], [true, 1, { kind: 'points', points: small(`${shown.date}|guest`) }]);
  assert.equal((await call(null, 'daily.get')).prize, null);
  // The account made the same evening gets what was shown.
  const hers = await open('Ola', { guest: true });
  assert.deepEqual([hers.prize, hers.waits], [shown.prize, false]);
  assert.deepEqual((await open('Ola')).prize, shown.prize);

  for (let n = 0; n < 10; n++) {
    const today = { given: 0 };
    for (const who of GUESTS) {
      // One of them misses the fourth day and starts again from one.
      if (who === 'Iga' && n === 3) { run[who] = 0; continue; }
      await mustGet(who, today);
    }
    const mine = (await call('Ola', 'biz.offers.list', { venueId: v })).find(({ id }) => id === card.id);
    assert.deepEqual([mine.dailyOut, mine.left], [{ today: today.given, given, used }, left]);
    // From half past eleven at night to just after midnight, then a day at a time.
    await later(n === 0 ? HOUR : DAY);
  }
  const { data } = await call('Basia', 'account.export');
  assert.equal(data.surprises.length, 10);
  return seen;
}

test('ten days of surprises: the demo and the database keep the same rule', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 170_000 }, async () => {
  setAhead(START - Date.now());
  let shim;
  try {
    const demo = await days(await demoWorld({ empty: true }), async (ms) => setAhead(clock() + ms - Date.now()));
    setAhead(START - Date.now());
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    const live = await days(await liveWorld(shim, { probing: false }), async (ms) => {
      await jump(shim, clock() + ms);
      await shim.sql('select private.tick()');
    });
    for (const [name, seen] of Object.entries({ demo, live })) assert.deepEqual(['points', 'double', 'offer', 'seventh'].filter((kind) => !seen[kind]), [], name);
    const texts = ['', 'a', 'foobar', ...Array.from({ length: 300 }, (_, n) => `2027-02-${n}|${crypto.randomUUID()}|what`)];
    const said = await shim.sql('select private.roll(x, 1000003) as n from jsonb_array_elements_text($1::jsonb) with ordinality u(x, i) order by i', [JSON.stringify(texts)]);
    assert.deepEqual(said.map(({ n }) => Number(n)), texts.map((text) => roll(text, 1_000_003)));
  } finally {
    setAhead(0);
    await shim?.close();
  }
});
