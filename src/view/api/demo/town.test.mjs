/** Followed venues, their news, places beside a place, the words under the search box, the map's numbers and the new filters. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { contractChecker } from '../../../../tests/backend/swiaty.mjs';
import { FOLLOW, RECOMMEND, REMIND, TRAIT } from '../../config/business.ts';
import { bench, refusal } from './testing.ts';
import { DAY, HOUR, MINUTE, instant, iso, ms, toLocal } from './time.ts';
import { remindAt } from './rules/venues.ts';

const l = (pl) => ({ pl, en: pl, it: pl });
const ZORZYK = 'v-zorzyk';
const offer = { title: l('Drugie espresso'), terms: l('Do każdego espresso.'), reward: { type: 'gift' }, photo: null, cost: 100, stock: null, perGuest: null, validFrom: null, validTo: null, window: null };
const event = (startsAt) => ({ title: l('Wieczór cichych gier'), about: l(''), kind: 'other', startsAt, endsAt: null, priceGrosze: 0, ticketUrl: null, cover: null });
const check = contractChecker();
/** Calls and holds the answer against the type in the contract. */
const say = async (b, method, args) => {
  const value = await b.api.call(method, args);
  assert.deepEqual(check(method, value), [], method);
  return value;
};
const news = async (b) => (await b.api.call('inbox.list', {})).items.filter(({ kind }) => /^(follow|discover|event_reminder)/.test(kind));

describe('followed venues', () => {
  test('are followed quietly, the bell is a separate yes, and leaving takes both away', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Basia');
    assert.deepEqual(await say(b, 'follows.set', { venueId: ZORZYK, following: true }), { following: true, notify: false });
    assert.deepEqual(await say(b, 'follows.set', { venueId: ZORZYK, following: true, notify: true }), { following: true, notify: true });
    // Left out: as it was.
    assert.deepEqual(await say(b, 'follows.set', { venueId: ZORZYK, following: true }), { following: true, notify: true });
    const card = await say(b, 'venues.get', { venueId: ZORZYK });
    assert.deepEqual([card.followed, card.my.followNotify, card.mine], [true, true, false]);
    assert.deepEqual((await say(b, 'venues.list', { followed: true })).items.map(({ id }) => id), [ZORZYK]);
    assert.deepEqual((await say(b, 'events.list', { followed: true })).items.map(({ venue }) => venue?.id), [ZORZYK]);
    assert.ok((await say(b, 'venues.pins', {})).find(({ id }) => id === ZORZYK)?.followed);
    assert.deepEqual(await say(b, 'follows.set', { venueId: ZORZYK, following: false }), { following: false, notify: false });
    assert.equal((await say(b, 'venues.get', { venueId: ZORZYK })).my.followNotify, null);
    assert.deepEqual((await say(b, 'follows.list', {})).items, []);
    await refusal(b.api.call('follows.set', { venueId: 'v-nobody', following: true }), 'not_found');
    await b.api.auth.signOut();
    await refusal(b.api.call('venues.list', { followed: true }), 'not_signed_in');
    await refusal(b.api.call('events.list', { followed: true }), 'not_signed_in');
  });

  test('the list says what is new, until somebody looks', async () => {
    const b = await bench();
    await b.enter('Ania');
    const first = await say(b, 'follows.list', { near: { lat: 50.05, lng: 19.94 } });
    assert.deepEqual(new Set(first.items.map(({ venue }) => venue.id)), new Set(['v-zarko', 'v-hortensja', 'v-siorb']));
    assert.equal(first.fresh, first.items.filter((item) => item.news?.isNew).length);
    assert.ok(first.fresh > 0 && first.items[0].news !== null && first.items[0].venue.distanceM !== null);
    const times = first.items.map((item) => item.news?.at ?? '');
    assert.deepEqual(times, [...times].sort().reverse());
    await say(b, 'follows.seen', {});
    assert.equal((await say(b, 'follows.list', {})).fresh, 0);
  });

  test('a bell brings the offer after a while, one a day from a venue, never at night', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Basia');
    await b.api.call('follows.set', { venueId: ZORZYK, following: true, notify: true });
    b.pass(MINUTE);
    await b.enter('Ania');
    await b.api.call('biz.offers.save', { venueId: ZORZYK, offer, publish: true });
    await b.enter('Basia');
    assert.deepEqual(await news(b), [], 'too early: the venue may still correct it');
    b.pass(FOLLOW.settleMinutes * MINUTE);
    const [told, ...rest] = await news(b);
    assert.deepEqual([rest.length, told.kind, told.link, told.body], [0, 'follow_offer', { to: 'venue', venueId: ZORZYK }, 'Zorzyk: Drugie espresso']);
    // An hour later an event: the venue was already heard today, and at nine the quiet hours begin.
    await b.enter('Ania');
    await b.api.call('biz.events.save', { venueId: ZORZYK, event: event(iso(b.now() + 5 * DAY)) });
    await b.enter('Basia');
    b.set('2027-03-05', '22:00');
    assert.equal((await news(b)).length, 1);
    b.set('2027-03-06', '08:00');
    assert.equal((await news(b)).length, 1);
    // A day since the last one from this venue, and the event is still news.
    b.set('2027-03-06', '20:30');
    assert.deepEqual((await news(b)).map(({ kind }) => kind), ['follow_event', 'follow_offer']);
    assert.equal((await b.api.call('inbox.prefs')).follows, true);
  });

  test('without the bell nothing comes, and what was there before the bell is no news', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.api.call('biz.offers.save', { venueId: ZORZYK, offer, publish: true });
    await b.enter('Basia');
    await b.api.call('follows.set', { venueId: ZORZYK, following: true });
    b.pass(20 * MINUTE);
    assert.deepEqual(await news(b), []);
    await b.api.call('follows.set', { venueId: ZORZYK, following: true, notify: true });
    b.pass(MINUTE);
    assert.deepEqual(await news(b), []);
  });
});

describe('what may interest somebody', () => {
  test('comes only after a yes, only to their taste, once', async () => {
    const b = await bench('2027-03-05', '12:00');
    await b.enter('Ania');
    await b.enter('Basia');
    await b.api.call('profile.update', { interests: ['cinema'] });
    await b.enter('Ania');
    const place = { name: 'Podwórko', address: 'ul. Próbna 1, Kraków', lat: 50.05, lng: 19.94 };
    await b.api.call('admin.events.save', { event: { ...event(iso(b.now() + 3 * DAY)), kind: 'film', title: l('Kino z prześcieradła'), place } });
    await b.enter('Basia');
    b.pass(HOUR);
    assert.deepEqual(await news(b), []);
    assert.equal((await say(b, 'inbox.prefs')).discover, false);
    assert.equal((await say(b, 'inbox.setPrefs', { discover: true })).discover, true);
    const [told, ...rest] = await news(b);
    assert.deepEqual([rest.length, told.kind, told.body], [0, 'discover_event', '„Kino z prześcieradła”, Podwórko, 8 mar o 12:00']);
    b.pass(2 * DAY);
    assert.equal((await news(b)).length, 1);
  });
});

describe('a saved event', () => {
  test('is recalled the day before between ten and eight in the evening', () => {
    const day = (startsAt) => toLocal(remindAt(startsAt, 'Europe/Warsaw'));
    assert.deepEqual([day(iso(instant('2027-03-10', '08:00'))).date, day(iso(instant('2027-03-10', '08:00'))).time], ['2027-03-09', REMIND.from]);
    assert.equal(day(iso(instant('2027-03-10', '18:30'))).time, '18:30');
    assert.equal(day(iso(instant('2027-03-10', '22:00'))).time, REMIND.to);
    // The night of the change of the clock: the hour on the wall counts, not 24 hours.
    assert.deepEqual([day(iso(instant('2027-03-28', '18:00'))).date, day(iso(instant('2027-03-28', '18:00'))).time], ['2027-03-27', '18:00']);
  });
  test('says when the message comes, sends it once, and can be told not to', async () => {
    const b = await bench();
    await b.enter('Ania');
    const { id, startsAt } = await b.api.call('biz.events.save', { venueId: ZORZYK, event: event(iso(b.now() + 3 * DAY)) });
    const saved = await say(b, 'saves.set', { type: 'event', id, saved: true });
    assert.equal(saved.remindAt, iso(remindAt(startsAt, 'Europe/Warsaw')));
    assert.equal((await say(b, 'events.get', { eventId: id })).remindAt, saved.remindAt);
    assert.equal((await say(b, 'saves.set', { type: 'event', id, saved: true, remind: false })).remindAt, null);
    assert.equal((await say(b, 'saves.set', { type: 'event', id, saved: true, remind: true })).remindAt, saved.remindAt);
    b.pass(ms(saved.remindAt) - b.now() + MINUTE);
    const told = (await news(b)).filter(({ kind }) => kind === 'event_reminder');
    assert.equal(told.length, 1);
    assert.match(told[0].title, /^Jutro, /);
    b.pass(HOUR);
    assert.equal((await news(b)).filter(({ kind }) => kind === 'event_reminder').length, 1);
    assert.equal((await say(b, 'saves.set', { type: 'venue', id: ZORZYK, saved: true })).remindAt, null);
  });
  test('promises nothing when it is too late', async () => {
    const b = await bench();
    await b.enter('Ania');
    const made = await b.api.call('biz.events.save', { venueId: ZORZYK, event: event(iso(b.now() + 6 * HOUR)) });
    assert.equal((await say(b, 'saves.set', { type: 'event', id: made.id, saved: true })).remindAt, null);
  });
});

describe('looking for something', () => {
  test('the new filters and orders', async () => {
    const b = await bench();
    await b.enter('Ania');
    const list = async (args) => (await say(b, 'venues.list', { limit: 50, ...args })).items;
    const all = await list({});
    assert.equal((await say(b, 'venues.list', { limit: 2 })).total, all.length);
    assert.ok((await list({ minRating: 4.5 })).every(({ rating }) => rating.average >= 4.5));
    assert.deepEqual(new Set((await list({ traits: ['vinyl', 'live_music'] })).map(({ id }) => id)), new Set(['v-trzask', 'v-lomot']));
    assert.ok((await list({ district: 'podgorze' })).every(({ district }) => district === 'Podgórze'));
    const prices = (await list({ sort: 'cheap' })).map(({ priceLevel }) => priceLevel ?? 9);
    assert.deepEqual(prices, [...prices].sort());
    const popular = (await list({ sort: 'popular' })).map((card) => card.popular);
    assert.deepEqual(popular, [...popular].sort().reverse(), 'those without enough guests come last');
    assert.ok((await list({ hasEvent: true })).length < all.length);
    assert.deepEqual((await list({})).filter(({ isNew }) => isNew).map(({ id }) => id), ['v-trzask']);
    assert.deepEqual((await list({})).filter(({ mine }) => mine).map(({ id }) => id).sort(), ['v-ulep', ZORZYK]);
    const events = await say(b, 'events.list', { district: 'Kazimierz' });
    assert.ok(events.items.length > 0 && events.items.every(({ district }) => district === 'Kazimierz') && events.total === events.items.length);
    assert.deepEqual((await say(b, 'events.list', { limit: 50 })).items.filter(({ isNew }) => isNew).map(({ id }) => id), ['e-ciasto']);
    assert.deepEqual((await refusal(b.api.call('venues.list', { minRating: 7, traits: ['gold'] }), 'invalid')).fields, { minRating: 'format', traits: 'unknown' });
  });

  test('while typing: places, events, kinds, traits and districts, each saying what it is', async () => {
    const b = await bench();
    const ask = (q) => say(b, 'search.suggest', { q });
    assert.deepEqual(await ask('k'), []);
    const [first] = await ask('kromu');
    assert.deepEqual([first.type, first.venue.id], ['venue', 'v-kromus']);
    assert.deepEqual((await ask('kaw')).map(({ type }) => type), ['kind', 'trait'].slice(0, 2));
    assert.ok((await ask('PODGÓ')).some(({ type, district }) => type === 'district' && district === 'Podgórze'));
    assert.ok((await ask('kwartet mokra')).some(({ type, id }) => type === 'event' && id === 'e-jazz'));
    assert.ok((await ask('ar')).length <= 6);
  });

  test('the numbers over the map', async () => {
    const b = await bench();
    assert.equal((await say(b, 'map.stats', {})).my, null);
    await b.enter('Ania');
    const { city, my } = await say(b, 'map.stats', {});
    const fog = await b.api.call('tap.fog');
    assert.deepEqual(my.quarters, { seen: fog.cells.length, all: fog.total });
    assert.deepEqual([my.followed, my.saved], [3, 3]);
    assert.ok(city.venues === 12 && city.openNow > 0 && city.openNow <= 12 && (city.guestsToday === null || city.guestsToday >= 10));
    assert.equal(my.visits, (await b.api.call('tap.fog')).places.reduce((sum, { visits }) => sum + visits, 0));
  });
});

describe('venues that recommend each other', () => {
  test('stand first beside the card, signed, then the nearest', async () => {
    const b = await bench();
    const beside = await say(b, 'venues.nearby', { venueId: ZORZYK });
    assert.deepEqual(beside.slice(0, 2).map(({ venue, why }) => [venue.id, why]), [['v-kromus', 'mutual'], ['v-hortensja', 'recommends']]);
    const near = beside.slice(2);
    assert.ok(near.length > 0 && beside.length <= RECOMMEND.beside && near.every(({ why, fromM }) => why === 'near' && fromM <= RECOMMEND.nearM));
    assert.deepEqual(near.map(({ fromM }) => fromM), near.map(({ fromM }) => fromM).sort((x, y) => x - y));
  });

  test('the owner picks them, orders them, and may be left out by the other one', async () => {
    const b = await bench();
    await b.enter('Ania');
    const list = await say(b, 'biz.recommend.list', { venueId: ZORZYK });
    assert.deepEqual([list.max, list.mine.map(({ venue }) => venue.id), list.theirs.map(({ venue }) => venue.id)], [RECOMMEND.max, ['v-kromus', 'v-hortensja'], ['v-kromus', 'v-wieloryb']]);
    const back = await say(b, 'biz.recommend.set', { venueId: ZORZYK, otherId: 'v-wieloryb', on: true });
    assert.ok(back.mine.at(-1).mutual && back.mine.at(-1).shown);
    assert.deepEqual((await say(b, 'biz.recommend.arrange', { venueId: ZORZYK, otherIds: ['v-wieloryb', 'v-kromus', 'v-hortensja'] })).mine.map(({ venue }) => venue.id), ['v-wieloryb', 'v-kromus', 'v-hortensja']);
    assert.deepEqual(await refusal(b.api.call('biz.recommend.arrange', { venueId: ZORZYK, otherIds: ['v-kromus'] }), 'conflict'), { reason: 'changed', id: null });
    for (const otherId of ['v-siorb', 'v-zarko']) await b.api.call('biz.recommend.set', { venueId: ZORZYK, otherId, on: true });
    assert.equal((await refusal(b.api.call('biz.recommend.set', { venueId: ZORZYK, otherId: 'v-lomot', on: true }), 'limit')).what, 'recommended');
    await refusal(b.api.call('biz.recommend.set', { venueId: ZORZYK, otherId: ZORZYK, on: true }), 'not_found');

    // „Nie pokazuj mnie tam” holds although the other one takes it back and tries again. The admin may act for any venue.
    await say(b, 'biz.recommend.refuse', { venueId: 'v-zarko', otherId: ZORZYK, refused: true });
    assert.ok(!(await say(b, 'venues.nearby', { venueId: ZORZYK })).some(({ venue, why }) => venue.id === 'v-zarko' && why !== 'near'));
    assert.deepEqual((await say(b, 'biz.recommend.list', { venueId: ZORZYK })).mine.filter(({ refused }) => refused).map(({ venue, shown }) => [venue.id, shown]), [['v-zarko', false]]);
    await b.api.call('biz.recommend.set', { venueId: ZORZYK, otherId: 'v-zarko', on: false });
    assert.equal((await refusal(b.api.call('biz.recommend.set', { venueId: ZORZYK, otherId: 'v-zarko', on: true }), 'not_allowed')).reason, 'state');
    await b.api.call('biz.recommend.refuse', { venueId: 'v-zarko', otherId: ZORZYK, refused: false });
    await b.api.call('biz.recommend.set', { venueId: ZORZYK, otherId: 'v-zarko', on: true });
    await refusal(b.api.call('biz.recommend.refuse', { venueId: 'v-lomot', otherId: ZORZYK, refused: true }), 'not_found');
  });

  test('the staff looks, only the owner changes; the recommended one hears of it once', async () => {
    const b = await bench();
    await b.enter('Ania');
    assert.equal((await refusal(b.api.call('biz.venue.update', { venueId: ZORZYK, patch: { traits: ['dogs', 'gold'] } }), 'invalid')).fields.traits, 'unknown');
    assert.equal((await refusal(b.api.call('biz.venue.update', { venueId: ZORZYK, patch: { traits: ['dogs', 'kids', 'view', 'garden', 'vinyl', 'laptops'] } }), 'invalid')).fields.traits, 'too_big');
    const venue = await say(b, 'biz.venue.update', { venueId: ZORZYK, patch: { traits: ['laptops', 'dogs', 'dogs', 'specialty_coffee'] } });
    assert.deepEqual([venue.traits, venue.followers, TRAIT.max], [['specialty_coffee', 'dogs', 'laptops'], 7, 5]);
    assert.equal((await b.api.call('venues.get', { venueId: ZORZYK })).updatedAt, iso(b.now()));
    const told = async () => (await b.api.call('inbox.list', { limit: 50 })).items.filter(({ kind }) => kind === 'biz_recommended');
    for (const on of [true, false, true]) await b.api.call('biz.recommend.set', { venueId: 'v-lomot', otherId: ZORZYK, on });
    assert.deepEqual((await told()).map(({ body }) => body), ['Łomot ma Zorzyk na swojej wizytówce, wśród polecanych.']);
    const results = await b.api.call('biz.results.get', { venueId: ZORZYK, from: '2027-03-01', to: '2027-03-05' });
    assert.deepEqual(results.followers, { now: 7, new: 2 });
  });
});

test('a coupon that was refused points at the coupon, and only at my own', async () => {
  const b = await bench();
  await b.enter('Ania');
  const report = { target: 'venue', targetId: 'v-zarko', reason: 'coupon_refused' };
  assert.equal((await refusal(b.api.call('reports.create', { ...report, claimId: 'c-herbata' }), 'invalid')).fields.claimId, 'unknown');
  assert.equal((await refusal(b.api.call('reports.create', { ...report, reason: 'other', claimId: 'c-lemoniada' }), 'invalid')).fields.claimId, 'unknown');
  await b.api.call('reports.create', { ...report, claimId: 'c-lemoniada' });
  const queue = await b.api.call('admin.queue.list', { kind: 'report', limit: 50 });
  const item = queue.items.find(({ report: one }) => one?.targetId === 'v-zarko');
  assert.deepEqual([item.report.claim.status, item.report.claim.title.en !== ''], ['used', true]);
});

test('the copy of my data has it, and an account that goes away takes it along', async () => {
  const b = await bench();
  await b.enter('Ania');
  const id = await b.enter('Basia');
  await b.api.call('follows.set', { venueId: ZORZYK, following: true, notify: true });
  const { data } = await b.api.call('account.export');
  assert.deepEqual(data.followed.map(({ venue }) => venue), ['Zorzyk']);
  assert.ok('discover' in data.profile.notifications);
  await b.api.call('account.delete', { confirm: true });
  assert.ok(!JSON.stringify([...b.storage]).includes(id));
});
