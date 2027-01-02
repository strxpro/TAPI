import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAILY, POINTS } from '../../config/business';
import type { Daily, DailyPrize, Id } from '../contract';
import { roll } from './rules/daily';
import { bench, refusal, type Bench } from './testing';
import { addDays } from './time';

const TOWN = 'pl-krakow';
const open = (b: Bench, more: { guest?: boolean } = {}): Promise<Daily> => b.api.call('daily.open', { town: TOWN, ...more });
const shareOf = (me: Id, date: string): number => roll(`${date}|${me}|what`, 100);
/** The first day from here on which this person is due something of a kind. */
function dayOf(me: Id, kind: DailyPrize['kind'], from: string): string {
  for (let date = from; ; date = addDays(date, 1)) {
    const share = shareOf(me, date);
    if (kind === (share < DAILY.offerShare ? 'offer' : share < DAILY.offerShare + DAILY.doubleShare ? 'double' : 'points')) return date;
  }
}

test('the roll says the same as the database', () => {
  // The same four are asked in supabase/tests/niespodzianka.sql.
  assert.deepEqual(['', 'a', '2027-01-02|guest|points', 'foobar'].map((text) => roll(text, 1_000_000)), [136_261, 2_220, 895_180, 735_720]);
});

test('what it is, is decided once: again, and on a second phone, it is the same', async () => {
  const b = await bench();
  await b.enter('Wlasciciel');
  const me = await b.enter('Nowa');
  const day = dayOf(me, 'points', '2027-03-05');
  b.set(day, '12:00');
  const before = await b.api.call('daily.get', { town: TOWN });
  assert.deepEqual([before.date, before.prize, before.waits, before.done], [day, null, false, 0]);
  const first = await open(b);
  assert.equal(first.prize?.kind, 'points');
  const { balance } = await b.api.call('points.get');
  assert.equal(balance, first.prize?.kind === 'points' ? first.prize.points : NaN);
  assert.deepEqual(await open(b), first);
  assert.deepEqual(await open(b, { guest: true }), first);
  await b.restart();
  assert.deepEqual((await b.api.call('daily.get', { town: TOWN })).prize, first.prize);
  const { balance: after, level } = await b.api.call('points.get');
  assert.deepEqual([after, level.earned], [balance, 0]);
  const { items } = await b.api.call('points.ledger', {});
  assert.deepEqual(items.map(({ reason }) => reason), ['daily']);
});

test('a new day begins at midnight, seven in a row end bigger, a day without it starts again from one', async () => {
  const b = await bench();
  await b.enter('Nowa');
  const done: number[] = [];
  let date = '2027-03-08';
  for (let n = 1; n <= 8; n++, date = addDays(date, 1)) {
    b.set(date, n % 2 ? '23:59' : '00:00');
    const day = await open(b);
    done.push(day.done);
    assert.equal(day.date, date);
    if (n === 7) assert.deepEqual(day.prize, { kind: 'points', points: DAILY.seventh });
  }
  assert.deepEqual(done, [1, 2, 3, 4, 5, 6, 7, 1]);
  b.set(addDays(date, 1), '12:00');
  assert.equal((await b.api.call('daily.get', { town: TOWN })).done, 0);
  assert.equal((await open(b)).done, 1);
});

test('without an account it waits for one until midnight, and the account gets what was shown', async () => {
  const b = await bench();
  await b.api.auth.signOut();
  const shown = await open(b);
  assert.ok(shown.waits && shown.prize?.kind === 'points' && (DAILY.points as readonly number[]).includes(shown.prize.points));
  assert.equal(shown.nextAt, '2027-03-05T23:00:00.000Z');
  assert.deepEqual((await b.api.call('daily.get', {})).prize, null);
  await b.enter('Nowa');
  const mine = await open(b, { guest: true });
  assert.deepEqual([mine.prize, mine.waits], [shown.prize, false]);
  assert.deepEqual((await open(b)).prize, shown.prize);
});

test('a day that counts twice: the next visit, once, and it does not raise the level', async () => {
  const b = await bench();
  await b.enter('Wlasciciel');
  const me = await b.enter('Nowa');
  const day = dayOf(me, 'double', '2027-03-08');
  b.set(day, '12:00');
  assert.deepEqual((await open(b)).prize, { kind: 'double', points: POINTS.visit, usedAt: null });
  const code = 'GAGAN777';
  assert.equal((await b.api.call('tap.preview', { code })).points, POINTS.visit * 2 + POINTS.firstVisit);
  const tap = await b.api.call('tap.checkIn', { code });
  assert.deepEqual(tap.parts.at(-1), { reason: 'daily', points: POINTS.visit });
  assert.deepEqual([tap.earned, tap.balance, tap.level.earned], [150, 150, 100]);
  const { prize } = await b.api.call('daily.get', { town: TOWN });
  assert.ok(prize?.kind === 'double' && prize.usedAt !== null);
  const second = await b.api.call('tap.checkIn', { code: 'SRBSRB55' });
  assert.equal(second.earned, 100);
});

test('a promise of a double visit ends at midnight', async () => {
  const b = await bench();
  await b.enter('Wlasciciel');
  const me = await b.enter('Nowa');
  const day = dayOf(me, 'double', '2027-03-08');
  b.set(day, '12:00');
  await open(b);
  b.set(addDays(day, 1), '12:00');
  assert.equal((await b.api.call('tap.checkIn', { code: 'GAGAN777' })).earned, 100);
});

/** In the whole town only the offers of the test stay in the card. */
async function emptyCard(b: Bench): Promise<void> {
  const state = JSON.parse(b.storage.get('demo.state') ?? '') as { overlay: { offers?: Record<string, unknown> } };
  const others = ['zorzyk-kawa', 'zarko-lemoniada', 'galgan-galka', 'wieloryb-herbata'].map((id) => [`o-${id}`, null] as const);
  state.overlay.offers = { ...state.overlay.offers, ...Object.fromEntries(others) };
  b.storage.set('demo.state', JSON.stringify(state));
  await b.restart();
}
const OFFER = { title: { pl: 'Kawa', en: 'Coffee', it: 'Caffè' }, terms: { pl: '', en: '', it: '' }, reward: { type: 'gift' as const }, cost: 300, stock: 3, perGuest: null, validFrom: null, validTo: null, window: null };

test('coupons of the scratch card: free, never more a day than the venue said and never past its stock', async () => {
  const b = await bench('2027-04-06', '10:00');
  await b.enter('Wlasciciel');
  const venueId = 'v-zorzyk';
  const saved = await b.api.call('biz.offers.save', { venueId, publish: true, offer: { ...OFFER, daily: 2 } });
  assert.deepEqual([saved.daily, saved.dailyOut], [2, { today: 0, given: 0, used: 0 }]);
  await emptyCard(b);
  /** Somebody new who is due a coupon on that day opens the card. */
  let people = 0;
  const due = async (date: string): Promise<Daily> => {
    for (;;) {
      const me = await b.enter(`Gosc${++people}`);
      if (shareOf(me, date) < DAILY.offerShare) return b.api.call('daily.open', { town: TOWN });
    }
  };
  const got: string[] = [];
  let last: Id | null = null;
  for (const [date, count] of [['2027-04-06', 3], ['2027-04-07', 2], ['2027-04-08', 1]] as const) {
    b.set(date, '10:00');
    for (let n = 0; n < count; n++) {
      const { prize } = await due(date);
      got.push(prize?.kind ?? '');
      if (prize?.kind !== 'offer') continue;
      last = prize.claim.id;
      assert.deepEqual([prize.claim.offerId, prize.claim.cost, prize.claim.keep, prize.claim.status], [saved.id, 0, 'week', 'active']);
      assert.equal(Date.parse(prize.claim.expiresAt), b.now() + 7 * 86_400_000);
      assert.equal((await b.api.call('points.get')).balance, 0);
      assert.equal((await b.api.call('coupons.mine', {})).items[0]?.id, prize.claim.id);
    }
  }
  assert.deepEqual(got, ['offer', 'offer', 'points', 'offer', 'points', 'points']);
  assert.ok(last);
  await b.enter('Wlasciciel');
  const after = (await b.api.call('biz.offers.list', { venueId })).find(({ id }) => id === saved.id);
  assert.deepEqual([after?.left, after?.status, after?.dailyOut], [0, 'sold_out', { today: 0, given: 3, used: 0 }]);
});

test('a coupon of the card keeps the rules of its offer: hours, validity, a paused offer stays out', async () => {
  const b = await bench('2027-04-06', '10:00');
  await b.enter('Wlasciciel');
  const venueId = 'v-zorzyk';
  const save = (more: object) => b.api.call('biz.offers.save', { venueId, publish: true, offer: { ...OFFER, daily: 5, ...more } });
  const ends = '2027-04-08T16:00:00.000Z';
  const short = await save({ validTo: ends });
  // Its hours come only after it has ended.
  await save({ validTo: ends, window: { days: [5], from: '10:00', to: '12:00' } });
  const paused = await save({});
  await b.api.call('biz.offers.setPaused', { venueId, offerId: paused.id, paused: true });
  await emptyCard(b);
  for (let n = 0, seen = 0; seen < 3; n++) {
    const me = await b.enter(`Gosc${n}`);
    if (shareOf(me, '2027-04-06') >= DAILY.offerShare) continue;
    seen += 1;
    const { prize } = await b.api.call('daily.open', {});
    assert.ok(prize?.kind === 'offer');
    assert.deepEqual([prize.claim.offerId, prize.claim.expiresAt], [short.id, ends]);
  }
});

test('only offers for points and for every tap may go into the card, between one and fifty a day', async () => {
  const b = await bench();
  await b.enter('Wlasciciel');
  const save = (more: object) => b.api.call('biz.offers.save', { venueId: 'v-zorzyk', publish: false, offer: { ...OFFER, daily: 5, ...more } });
  assert.deepEqual((await refusal(save({ cost: 0, audience: { type: 'first_tap' } }), 'invalid')).fields, { daily: 'unknown' });
  assert.deepEqual((await refusal(save({ daily: 0 }), 'invalid')).fields, { daily: 'too_small' });
  assert.deepEqual((await refusal(save({ daily: 51 }), 'invalid')).fields, { daily: 'too_big' });
  assert.equal((await save({ cost: 0, audience: { type: 'every_tap' } })).daily, 5);
  assert.equal((await save({ daily: undefined })).daily, null);
});
