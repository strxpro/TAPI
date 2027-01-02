/**
 * The city over a few days, on the demo and on the database: followed venues and their bells, venues that recommend each
 * other, the words under the search box, filters, the numbers of the map, the reminder of a saved event, a refused coupon.
 * The same steps at the same moments have to give the same answers, and the rules are also written down here as such.
 *
 *   npm test -- backend/miasto-zgodnosc
 *   TAPI_DIFF=1 …      also prints every step
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_miasto_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { lotOf } from '../../src/view/api/demo/rules/today.ts';
import { openAtlas } from '../../src/view/api/towns/atlas.ts';
import { COUNTRIES, TERMS, TOWN, TRAITS } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { ALWAYS, apart, clock, clockedDatabase, contractChecker, demoWorld, differences, jump, l10n, liveWorld, name, plain, setAhead } from './swiaty.mjs';

const DATABASE = databaseFor('miasto-zgodnosc');
/** A Tuesday in Warsaw, 10:00. */
const START = Date.parse('2027-01-05T09:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const inMs = (ms) => new Date(clock() + ms).toISOString();
const offer = { title: l10n('Drugie espresso'), terms: l10n('Do każdego espresso.'), reward: { type: 'gift' }, cost: 0, stock: null, perGuest: null, validFrom: null, validTo: null, window: null };
const event = (title, startsAt, more = {}) => ({ title: l10n(title), about: l10n(''), kind: 'music', startsAt, endsAt: null, priceGrosze: 0, ticketUrl: null, ...more });

async function days(world, later) {
  const steps = [];
  let chapter = '';
  let writes = 0;
  async function step(who, method, args = {}) {
    if (++writes % 50 === 0) await world.rest();
    const api = await world.phone(who);
    const entry = { chapter, who, method, args };
    steps.push(entry);
    try {
      entry.value = await api.call(method, args);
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
  const told = async (who, like) => (await ask(who, 'inbox.list', { limit: 50 })).items.filter(({ kind }) => like.test(kind)).map(({ kind }) => kind);
  const names = ({ items }) => items.map((one) => one.name ?? one.title.pl);

  let kawka = '';
  let piekarnia = '';
  let bar = '';
  let koncert = '';

  await part('trzy lokale', async () => {
    for (const who of ['Ania', 'Ola', 'Ela', 'Basia', 'Gosia']) {
      await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, offersConsent: false, locale: 'pl' });
      if (who === 'Ania') await world.makeAdmin(who);
    }
    const open = async (who, draft, patch) => {
      const { id } = await ask(who, 'biz.venues.create', { phone: '+48 600 100 200', ...draft });
      await ask(who, 'biz.hours.save', { venueId: id, week: ALWAYS, exceptions: [] });
      await ask(who, 'biz.photos.add', { venueId: id, photo: await world.photo(who, 'venue') });
      await ask(who, 'biz.venue.update', { venueId: id, patch });
      await ask(who, 'biz.venues.submit', { venueId: id, termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'To mój lokal.', document: (await world.photo(who, 'document')).ref });
      return id;
    };
    kawka = await open('Ola', { name: 'Zielona Kawka', kind: 'cafe', address: 'ul. Próbna 1, Kraków', lat: 50.0501, lng: 19.9401 }, { district: 'Podgórze', priceLevel: 2, moods: ['calm'], traits: ['laptops', 'specialty_coffee', 'laptops'] });
    piekarnia = await open('Ela', { name: 'Bułka na Rogu', kind: 'sweets', address: 'ul. Próbna 9, Kraków', lat: 50.0521, lng: 19.9421 }, { district: 'Podgórze', priceLevel: 1, traits: ['own_bakery'] });
    bar = await open('Ola', { name: 'Daleki Bar', kind: 'bar', address: 'ul. Próbna 90, Kraków', lat: 50.0801, lng: 20.0301 }, { district: 'Nowa Huta' });
    const venue = await ask('Ola', 'biz.venue.get', { venueId: kawka });
    assert.deepEqual([venue.traits, venue.followers], [['specialty_coffee', 'laptops'], 0]);
    await no('Ola', 'biz.venue.update', { venueId: kawka, patch: { traits: ['złoto'] } }, 'invalid: traits unknown');
    await no('Ola', 'biz.venue.update', { venueId: kawka, patch: { traits: null } }, 'invalid: traits format');
    await no('Ola', 'biz.venue.update', { venueId: kawka, patch: { traits: Object.keys(TRAITS).slice(0, 6) } }, 'invalid: traits too_big');
    for (const { id } of (await ask('Ania', 'admin.queue.list', { kinds: ['venue'] })).items) await ask('Ania', 'admin.queue.decide', { itemId: id, approve: true });
    await later(10 * MINUTE);
    await ask('Ola', 'biz.plan.startTrial', { venueId: kawka });
  });

  await part('szukanie i filtry', async () => {
    const list = (args, who = 'Basia') => ask(who, 'venues.list', args);
    const all = await list({});
    assert.equal(all.total, 3);
    assert.ok(all.items.every((card) => card.isNew && !card.followed && !card.mine && !card.popular));
    assert.ok((await list({}, 'Ola')).items.find(({ id }) => id === kawka).mine);
    assert.deepEqual(names(await list({ district: 'PODGORZE', sort: 'cheap' })), ['Bułka na Rogu', 'Zielona Kawka']);
    assert.deepEqual(names(await list({ sort: 'cheap' })), ['Bułka na Rogu', 'Zielona Kawka', 'Daleki Bar']);
    assert.deepEqual(names(await list({ traits: ['own_bakery', 'vinyl'] })), ['Bułka na Rogu']);
    assert.deepEqual(names(await list({ q: 'speciality' })), ['Zielona Kawka'], 'the search knows what a place is known for');
    assert.deepEqual(names(await list({ minRating: 4 })), []);
    assert.deepEqual(names(await list({ hasEvent: true })), []);
    assert.equal((await list({ sort: 'popular' })).total, 3);
    await no('Basia', 'venues.list', { traits: ['złoto'] }, 'invalid: traits unknown');
    await no('Basia', 'venues.list', { minRating: 9 }, 'invalid: minRating format');
    await no(null, 'venues.list', { followed: true }, 'not_signed_in');
    await no(null, 'events.list', { followed: true }, 'not_signed_in');
    await ask(null, 'venues.pins', {});
    for (const q of ['', 'k', 'kaw', 'KAWKA', 'bul', 'podg', 'rog', 'wypieki', 'bar', 'próbna', '%_', 'zie lona']) await ask(null, 'search.suggest', { q });
    assert.deepEqual((await ask(null, 'search.suggest', { q: 'kaw' })).map(({ type }) => type), ['kind', 'trait', 'venue']);
    const stats = await ask(null, 'map.stats', {});
    assert.deepEqual([stats.my, stats.city.venues, stats.city.guestsToday], [null, 3, null]);
    assert.deepEqual((await ask('Basia', 'map.stats', {})).my, { quarters: { seen: 0, all: 2 }, venues: 0, visits: 0, saved: 0, followed: 0, discoveryPoints: 0 });
  });

  await part('lokale polecają się nawzajem', async () => {
    const beside = async () => (await ask('Basia', 'venues.nearby', { venueId: kawka })).map(({ venue, why }) => `${venue.name}: ${why}`);
    assert.deepEqual(await beside(), ['Bułka na Rogu: near']);
    await no('Basia', 'venues.nearby', { venueId: 'nie-ma' }, 'not_found');
    await no('Basia', 'biz.recommend.list', { venueId: kawka }, 'not_allowed: role');
    await ask('Ola', 'biz.recommend.set', { venueId: kawka, otherId: bar, on: true });
    await ask('Ola', 'biz.recommend.set', { venueId: kawka, otherId: piekarnia, on: true });
    await ask('Ola', 'biz.recommend.set', { venueId: kawka, otherId: piekarnia, on: true });
    assert.deepEqual(await beside(), ['Daleki Bar: recommends', 'Bułka na Rogu: recommends']);
    await no('Ola', 'biz.recommend.set', { venueId: kawka, otherId: kawka, on: true }, 'not_found');
    await no('Ola', 'biz.recommend.set', { venueId: kawka, otherId: 'nie-ma', on: true }, 'not_found');
    const mine = await ask('Ela', 'biz.recommend.list', { venueId: piekarnia });
    assert.deepEqual([mine.mine.length, mine.theirs[0].mutual, mine.theirs[0].shown], [0, false, true]);
    assert.deepEqual(await told('Ela', /recommended/), ['biz_recommended']);
    const back = await ask('Ela', 'biz.recommend.set', { venueId: piekarnia, otherId: kawka, on: true });
    assert.ok(back.mine[0].mutual && back.theirs[0].mutual);
    await no('Ola', 'biz.recommend.arrange', { venueId: kawka, otherIds: [bar] }, 'conflict: changed');
    await no('Ola', 'biz.recommend.arrange', { venueId: kawka }, 'invalid: otherIds required');
    await ask('Ola', 'biz.recommend.arrange', { venueId: kawka, otherIds: [piekarnia, bar] });
    assert.deepEqual(await beside(), ['Bułka na Rogu: mutual', 'Daleki Bar: recommends']);
    await ask('Ela', 'biz.recommend.refuse', { venueId: piekarnia, otherId: kawka, refused: true });
    assert.deepEqual(await beside(), ['Daleki Bar: recommends', 'Bułka na Rogu: near']);
    await ask('Ola', 'biz.recommend.set', { venueId: kawka, otherId: piekarnia, on: false });
    await no('Ola', 'biz.recommend.set', { venueId: kawka, otherId: piekarnia, on: true }, 'not_allowed: state');
    assert.equal((await ask('Ela', 'biz.recommend.list', { venueId: piekarnia })).theirs[0].refused, true);
    await ask('Ela', 'biz.recommend.refuse', { venueId: piekarnia, otherId: kawka, refused: false });
    await no('Ela', 'biz.recommend.refuse', { venueId: piekarnia, otherId: bar, refused: true }, 'not_found');
    await ask('Ola', 'biz.recommend.set', { venueId: kawka, otherId: piekarnia, on: true });
    assert.deepEqual(await told('Ela', /recommended/), ['biz_recommended'], 'once, however often it is switched');
  });

  await part('dzwonek przy lokalu', async () => {
    await no(null, 'follows.list', {}, 'not_signed_in');
    await no('Basia', 'follows.set', { venueId: 'nie-ma', following: true }, 'not_found');
    await ask('Basia', 'follows.set', { venueId: kawka, following: true, notify: true });
    await ask('Gosia', 'follows.set', { venueId: kawka, following: true });
    await ask('Ola', 'follows.set', { venueId: kawka, following: true, notify: true });
    assert.equal((await ask('Basia', 'venues.get', { venueId: kawka })).my.followNotify, true);
    assert.equal((await ask('Ola', 'biz.venue.get', { venueId: kawka })).followers, 3);
    await later(MINUTE);
    await ask('Ola', 'biz.offers.save', { venueId: kawka, offer, publish: true });
    await later(2 * MINUTE);
    assert.deepEqual(await told('Basia', /follow/), [], 'the venue may still correct it');
    const fresh = await ask('Basia', 'follows.list', { near: { lat: 50.05, lng: 19.94 } });
    assert.deepEqual([fresh.fresh, fresh.items[0].news.kind, fresh.items[0].notify], [1, 'offer', true]);
    await ask('Basia', 'follows.seen', {});
    assert.equal((await ask('Basia', 'follows.list', {})).fresh, 0);
    await later(10 * MINUTE);
    assert.deepEqual(await told('Basia', /follow/), ['follow_offer']);
    assert.deepEqual(await told('Gosia', /follow/), [], 'no bell, no message');
    assert.deepEqual(await told('Ola', /follow/), [], 'the team knows its own news');
    koncert = (await ask('Ola', 'biz.events.save', { venueId: kawka, event: event('Kwartet w kuchni', inMs(4 * DAY + 8 * HOUR)) })).id;
    await later(20 * MINUTE);
    assert.deepEqual(await told('Basia', /follow/), ['follow_offer'], 'one from a venue in a day');
    await later(12 * HOUR);
    assert.deepEqual(await told('Basia', /follow/), ['follow_offer'], 'nobody is woken up');
    // Wednesday, 11:15.
    await later(12 * HOUR + 10 * MINUTE);
    assert.deepEqual(await told('Basia', /follow/), ['follow_event', 'follow_offer']);
    assert.deepEqual(names(await ask('Basia', 'venues.list', { hasEvent: true })), ['Zielona Kawka']);
    assert.deepEqual(names(await ask('Basia', 'events.list', { followed: true, district: 'podgórze' })), ['Kwartet w kuchni']);
    assert.equal((await ask('Basia', 'events.list', { district: 'Nowa Huta' })).total, 0);
    assert.deepEqual((await ask(null, 'search.suggest', { q: 'kuchni' })).map(({ type }) => type), ['event']);
    const { followers } = await ask('Ola', 'biz.results.get', { venueId: kawka, from: '2027-01-05', to: '2027-01-05' });
    assert.deepEqual(followers, { now: 3, new: 3 });
  });

  await part('z moich zainteresowań', async () => {
    await ask('Gosia', 'profile.update', { interests: ['coffee', 'live_music'] });
    const { follows, discover } = await ask('Gosia', 'inbox.prefs', {});
    assert.deepEqual([follows, discover], [true, false]);
    await later(MINUTE);
    assert.deepEqual(await told('Gosia', /discover/), []);
    assert.equal((await ask('Gosia', 'inbox.setPrefs', { discover: true })).discover, true);
    await later(MINUTE);
    // She follows the café, so the café is no news to her; the bar of last Tuesday is, and a place goes before an event.
    const about = async () => (await ask('Gosia', 'inbox.list', { limit: 50 })).items.filter(({ kind }) => /discover/.test(kind)).map(({ body }) => body);
    assert.deepEqual(await about(), ['Daleki Bar. Bar, Nowa Huta']);
    await later(HOUR);
    assert.deepEqual((await about()).length, 1, 'one a day');
  });

  await part('zapisane wydarzenie', async () => {
    const saved = await ask('Basia', 'saves.set', { type: 'event', id: koncert, saved: true });
    assert.ok(saved.remindAt);
    assert.equal((await ask('Basia', 'events.get', { eventId: koncert })).remindAt, saved.remindAt);
    assert.equal((await ask('Basia', 'saves.set', { type: 'event', id: koncert, saved: true, remind: false })).remindAt, null);
    await ask('Gosia', 'saves.set', { type: 'event', id: koncert, saved: true, remind: false });
    await ask('Basia', 'saves.set', { type: 'event', id: koncert, saved: true, remind: true });
    assert.deepEqual(await ask('Basia', 'saves.set', { type: 'venue', id: bar, saved: true }), { saved: true, remindAt: null });
    // The concert is on Saturday about 18:15: the message comes on Friday at the same hour.
    await later(Date.parse(saved.remindAt) - clock() - MINUTE);
    assert.deepEqual(await told('Basia', /reminder/), []);
    await later(2 * MINUTE);
    assert.deepEqual(await told('Basia', /reminder/), ['event_reminder']);
    assert.deepEqual(await told('Gosia', /reminder/), []);
    await later(HOUR);
    assert.deepEqual(await told('Basia', /reminder/), ['event_reminder']);
    assert.equal((await ask('Basia', 'events.get', { eventId: koncert })).remindAt, null);
    assert.deepEqual(await ask('Basia', 'saves.set', { type: 'event', id: koncert, saved: false }), { saved: false, remindAt: null, going: false });
    const { my } = await ask('Basia', 'map.stats', {});
    assert.deepEqual([my.saved, my.followed], [1, 1]);
  });

  // Friday evening: the concert is tomorrow, three places are open and new.
  await part('„Idę” i pięć kart na dziś', async () => {
    const KRAKOW = { town: 'pl-krakow' };
    const why = async (who, args = KRAKOW) => (await ask(who, 'today.cards', args)).cards.map((card) => card.why).sort();
    await no('Basia', 'today.cards', { town: 'krakow' }, 'invalid: town unknown');
    await no(null, 'today.cards', { near: { lat: 99, lng: 0 } }, 'invalid: near format');
    assert.deepEqual(await why(null), ['address', 'address', 'new'], 'the nearest event already stands at the top, and a quiet day gets a second good address');
    assert.deepEqual(await why(null, { town: 'pl-skoczow' }), []);
    await ask('Gosia', 'profile.update', { interests: ['coffee', 'live_music', 'sweets'] });
    assert.deepEqual(await why('Gosia'), ['address', 'liked', 'new'], 'whichever place is left, she likes it');
    await ask('Ola', 'biz.bookings.saveSettings', { venueId: kawka, settings: { enabled: true, slotMin: 30, seats: 4, stayMin: 90, maxParty: 3, leadMin: 0, autoConfirmUpTo: 3, hours: null } });
    const table = async () => (await ask('Basia', 'today.cards', KRAKOW)).cards.find((card) => card.why === 'table');
    assert.deepEqual([(await table()).venue.name, (await table()).party], ['Zielona Kawka', 2]);
    const { time, date } = await table();
    await ask('Gosia', 'bookings.create', { venueId: kawka, date, time, party: 3, name: 'Gosia', phone: '+48 600 100 200' });
    assert.ok((await table()).time > time, 'the next one that is still free');

    const { code } = await ask('Basia', 'friends.invite', {});
    await ask('Gosia', 'friends.accept', { code });
    const seen = async (who) => { const { going, goingCount, friendsGoing } = await ask(who, 'events.get', { eventId: koncert }); return [going, goingCount, friendsGoing.map(({ name: one }) => one.split(' ')[0])]; };
    assert.deepEqual(await ask('Gosia', 'saves.set', { type: 'event', id: koncert, saved: true, going: true }), { saved: true, remindAt: null, going: true });
    assert.equal((await ask('Gosia', 'saves.set', { type: 'event', id: koncert, saved: true })).going, true);
    await no('Gosia', 'saves.set', { type: 'event', id: koncert, saved: true, going: 'tak' }, 'invalid: going format');
    await ask('Ela', 'saves.set', { type: 'event', id: koncert, saved: true, going: true });
    assert.deepEqual([await seen('Gosia'), await seen('Basia'), await seen(null)], [[true, 2, []], [false, 2, ['Gosia']], [false, 2, []]]);
    const friend = (await ask('Basia', 'today.cards', KRAKOW)).cards.find((card) => card.why === 'friends');
    assert.deepEqual([friend.person.name.split(' ')[0], friend.others, friend.venue, friend.event.title.pl], ['Gosia', 0, null, 'Kwartet w kuchni']);
    // The café with the concert has its card already, so it gets no second one.
    assert.deepEqual(await why('Basia'), ['address', 'friends', 'new']);

    const second = (await ask('Ania', 'admin.events.save', { event: { ...event('Spacer próbny', inMs(3 * DAY), { kind: 'other' }), venueId: null, place: { name: 'Kładka', address: 'Kładka, Kraków', lat: 50.0466, lng: 19.9477 }, cover: null } })).id;
    assert.deepEqual((await ask(null, 'today.cards', KRAKOW)).cards.find((card) => card.why === 'event')?.event.title.pl, 'Spacer próbny');
    await ask('Ania', 'admin.events.cancel', { eventId: second });
    await no('Gosia', 'saves.set', { type: 'event', id: second, saved: true, going: true }, 'expired');
    assert.ok(!(await why(null)).includes('event'));
    assert.deepEqual(await ask('Gosia', 'saves.set', { type: 'event', id: koncert, saved: true, going: false }), { saved: true, remindAt: null, going: false });
    await ask('Ela', 'saves.set', { type: 'event', id: koncert, saved: false });
    assert.deepEqual(await seen('Basia'), [false, 0, []]);
    await ask('Ola', 'biz.bookings.saveSettings', { venueId: kawka, settings: { enabled: false, slotMin: 30, seats: 4, stayMin: 90, maxParty: 3, leadMin: 0, autoConfirmUpTo: 3, hours: null } });
  });

  await part('kupon, którego nie uznano', async () => {
    const { stands } = await ask('Ola', 'biz.stands.list', { venueId: kawka });
    await ask('Basia', 'tap.checkIn', { code: stands[0].code, at: { lat: 50.0501, lng: 19.9401, accuracyM: 10 } });
    const { my } = await ask('Basia', 'map.stats', {});
    assert.deepEqual([my.quarters.seen, my.venues, my.visits, my.discoveryPoints > 0], [1, 1, 1, true]);
    const [{ id }] = (await ask('Basia', 'venues.get', { venueId: kawka })).offers;
    const claim = await ask('Basia', 'coupons.claim', { offerId: id });
    const report = { target: 'venue', targetId: kawka, reason: 'coupon_refused' };
    await no('Gosia', 'reports.create', { ...report, claimId: claim.id }, 'invalid: claimId unknown');
    await no('Basia', 'reports.create', { ...report, reason: 'other', claimId: claim.id }, 'invalid: claimId unknown');
    await no('Basia', 'reports.create', { ...report, targetId: bar, claimId: claim.id }, 'invalid: claimId unknown');
    await ask('Basia', 'reports.create', { ...report, claimId: claim.id });
    await ask('Gosia', 'reports.create', { target: 'venue', targetId: bar, reason: 'wrong_photos' });
    const { items } = await ask('Ania', 'admin.queue.list', { kinds: ['report'] });
    assert.deepEqual(items.map((one) => one.report.claim?.title.pl ?? null).sort(), ['Drugie espresso', null]);
    assert.ok(!JSON.stringify(items).includes(claim.code));
  });

  await part('druga miejscowość', async () => {
    const asks = (value) => ask('Gosia', 'profile.wish', { kind: 'city', value, wanted: true });
    await ask('Gosia', 'profile.wish', { kind: 'city', value: 'Bolonia', wanted: true, town: 'it-bologna' });
    await asks('SKOCZÓW');
    await no('Gosia', 'profile.wish', { kind: 'city', value: 'Bolonia', wanted: true, town: 'it-atlantide' }, 'invalid: town unknown');
    const wished = async (town, who = 'Gosia') => (await ask(who, 'towns.get', { town })).wished;
    assert.deepEqual([await wished('it-bologna'), await wished('pl-skoczow'), await wished('pl-krakow'), await wished('pl-skoczow', null)], [true, true, false, false]);
    await no(null, 'towns.get', {}, 'invalid: town required');
    await no(null, 'towns.get', { town: 'krakow' }, 'invalid: town unknown');

    // The nearest places are said when the town has none, from its middle.
    const skoczow = await ask('Basia', 'towns.get', { town: 'pl-skoczow' });
    assert.deepEqual([skoczow.town.name.pl, skoczow.venues, skoczow.events, skoczow.nearest.length], ['Skoczów', 0, 0, 3]);
    assert.ok(skoczow.nearest[0].fromM > 80_000 && skoczow.nearest[0].fromM < 100_000);
    assert.equal((await ask(null, 'towns.get', { town: 'pl-krakow' })).nearest.length, 0);

    // A pin in the sea, in Vienna and halfway: a town, or nothing.
    for (const [lat, lng] of [[42.5, 16.5], [48.2, 16.37], [10, 10]]) {
      await no('Ela', 'biz.venues.create', { name: 'Za daleko', kind: 'bar', address: 'Nigdzie 1', phone: '+48 600 100 200', lat, lng }, 'invalid: lat unknown');
    }
    const { id: trattoria } = await ask('Ela', 'biz.venues.create', { name: 'Trattoria Prova', kind: 'restaurant', address: 'Via di Prova 1, Bologna', phone: '+39 051 000 000', lat: 44.4951, lng: 11.3431 });
    const card = await ask('Ela', 'biz.venue.get', { venueId: trattoria });
    assert.deepEqual([card.town, card.timezone, card.currency, card.logo], [{ id: 'it-bologna', name: { pl: 'Bolonia', en: 'Bologna', it: 'Bologna' }, country: 'IT' }, 'Europe/Rome', 'EUR', null]);

    const mark = await world.photo('Ela', 'logo');
    await no('Ela', 'biz.logo.set', { venueId: trattoria }, 'invalid: logo required');
    await no('Ela', 'biz.logo.set', { venueId: trattoria, logo: await world.photo('Ela', 'venue') }, 'invalid: logo.ref unknown');
    await no('Ola', 'biz.logo.set', { venueId: trattoria, logo: mark }, 'not_allowed: role');
    assert.equal((await ask('Ela', 'biz.logo.set', { venueId: trattoria, logo: mark })).logo.width, 512);
    await ask('Ela', 'biz.logo.set', { venueId: trattoria, logo: mark });

    await ask('Ela', 'biz.hours.save', { venueId: trattoria, week: ALWAYS, exceptions: [] });
    await ask('Ela', 'biz.photos.add', { venueId: trattoria, photo: await world.photo('Ela', 'venue') });
    await ask('Ela', 'biz.venues.submit', { venueId: trattoria, termsVersion: TERMS.biz, phone: '+39 051 000 000', message: 'To mój lokal.', document: (await world.photo('Ela', 'document')).ref });
    // Ten in the morning: at night such news waits.
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit' }).format(clock()));
    await later(((34 - hour) % 24) * HOUR);
    assert.deepEqual(await told('Gosia', /town_open/), []);
    for (const { id } of (await ask('Ania', 'admin.queue.list', { kinds: ['venue'] })).items) await ask('Ania', 'admin.queue.decide', { itemId: id, approve: true });
    await later(10 * MINUTE);
    assert.deepEqual(await told('Gosia', /town_open/), ['town_open']);
    assert.equal(await wished('it-bologna'), false, 'told once, the wish is done');
    assert.equal(await wished('pl-skoczow'), true);

    const fiesta = await ask('Ania', 'admin.events.save', { event: { ...event('Mercatino di prova', inMs(2 * DAY), { kind: 'market' }), venueId: null, place: { name: 'Piazza Maggiore', address: 'Piazza Maggiore, Bologna', lat: 44.4938, lng: 11.3426 }, cover: null } });
    assert.deepEqual([fiesta.town.id, fiesta.currency, fiesta.timezone], ['it-bologna', 'EUR', 'Europe/Rome']);

    const IT = { town: 'it-bologna' };
    const PL = { town: 'pl-krakow' };
    const here = async (args) => names(await ask('Basia', 'venues.list', args)).sort();
    assert.deepEqual([await here(IT), await here({ town: 'pl-skoczow' }), (await here(PL)).includes('Trattoria Prova'), (await here({})).includes('Trattoria Prova')], [['Trattoria Prova'], [], false, true]);
    for (const args of [IT, PL, {}, { town: null }]) {
      for (const method of ['venues.pins', 'venues.cards', 'events.list', 'stories.list', 'coupons.list', 'map.stats']) await ask('Basia', method, args);
      for (const q of ['prova', 'kaw', 'bol', 'mer']) await ask('Basia', 'search.suggest', { q, ...args });
      for (const period of ['month', 'all']) await ask('Basia', 'friends.ranking', { period, ...args });
      await ask('Basia', 'tap.fog', args);
    }
    assert.deepEqual((await ask('Basia', 'venues.pins', IT)).map(({ name: called, logo }) => [called, logo?.width]), [['Trattoria Prova', 512]]);
    assert.deepEqual(names(await ask('Basia', 'events.list', IT)), ['Mercatino di prova']);
    assert.equal((await ask('Basia', 'venues.surprise', IT)).name, 'Trattoria Prova');
    assert.equal(await ask('Basia', 'venues.surprise', { town: 'pl-skoczow' }), null);
    for (const method of ['venues.list', 'venues.pins', 'venues.cards', 'venues.surprise', 'events.list', 'stories.list', 'coupons.list', 'map.stats']) await no('Basia', method, { town: 'nigdzie' }, 'invalid: town unknown');
    await no('Basia', 'search.suggest', { q: 'kawa', town: 7 }, 'invalid: town unknown');
    await no('Basia', 'friends.ranking', { period: 'all', town: 'nigdzie' }, 'invalid: town unknown');
    await no('Basia', 'tap.fog', { town: 'nigdzie' }, 'invalid: town unknown');

    // The town of the account, on every phone; the older `city` goes with it.
    const moved = await ask('Basia', 'profile.update', IT);
    assert.deepEqual([moved.town.id, moved.city], ['it-bologna', null]);
    const back = await ask('Basia', 'profile.update', PL);
    assert.deepEqual([back.town.id, back.city], ['pl-krakow', 'krakow']);
    assert.deepEqual([(await ask('Basia', 'profile.update', { city: null })).town, (await ask('Basia', 'profile.update', { city: 'krakow' })).town.id], [null, 'pl-krakow']);
    await no('Basia', 'profile.update', { town: 'nigdzie' }, 'invalid: town unknown');

    // The pin moved to another town: after the yes of the admin everything follows it.
    await ask('Ela', 'biz.venue.update', { venueId: trattoria, patch: { lat: 45.4386, lng: 10.9928 } });
    assert.equal((await ask('Ela', 'biz.venue.get', { venueId: trattoria })).town.id, 'it-bologna');
    for (const { id } of (await ask('Ania', 'admin.queue.list', { kinds: ['venue_change'] })).items) await ask('Ania', 'admin.queue.decide', { itemId: id, approve: true });
    assert.equal((await ask('Ela', 'biz.venue.get', { venueId: trattoria })).town.id, 'it-verona');
    assert.equal((await ask('Ela', 'biz.logo.set', { venueId: trattoria, logo: null })).logo, null);
    await ask('Ela', 'biz.venues.remove', { venueId: trattoria, confirmName: 'Trattoria Prova' });
  });

  await part('koniec', async () => {
    const { data } = await ask('Basia', 'account.export', {});
    assert.deepEqual([data.followed.length, data.followed[0].venue, data.profile.notifications.follows], [1, 'Zielona Kawka', true]);
    assert.ok(data.profile.followsSeenAt);
    await ask('Basia', 'account.delete', { confirm: true });
    assert.equal((await ask('Ola', 'biz.venue.get', { venueId: kawka })).followers, 2);
    await ask('Ola', 'biz.venues.remove', { venueId: kawka, confirmName: 'Zielona Kawka' });
    assert.deepEqual((await ask('Gosia', 'follows.list', {})).items, []);
    assert.deepEqual((await ask('Ela', 'biz.recommend.list', { venueId: piekarnia })), { max: 5, mine: [], theirs: [] });
    await ask('Gosia', 'follows.set', { venueId: kawka, following: false });
    await no('Gosia', 'follows.set', { venueId: kawka, following: true }, 'not_found');
  });

  await part('real places from our list', async () => {
    const skoczow = { town: 'pl-skoczow' };
    const l = (pl, en = pl, it = pl) => ({ pl, en, it });
    const place = (more = {}) => ({ place: {
      key: 'zamkowa', name: 'Zamkowa', fullName: 'Restauracja Zamkowa', kind: 'restaurant', kindName: l('Restauracja i pizzeria', 'Restaurant and pizzeria', 'Ristorante e pizzeria'),
      address: 'ul. Zamkowa 5, 43-430 Skoczów', lat: 49.802, lng: 18.7893, phone: '+48 33 444 55 66', website: 'https://example.com', checkedOn: '2026-12-30',
      sources: [{ name: 'example.com', url: 'https://example.com' }, { name: 'example.com', url: 'http://example.com/menu' }], tagline: l('Pizza przy rynku'), hue: 6, traits: ['kids'],
      week: { 1: [['10:00', '22:00']], 2: [['10:00', '22:00']], 3: [['10:00', '22:00']], 4: [['10:00', '22:00']], 5: [['10:00', '23:00']], 6: [['10:00', '23:00']], 7: [] },
      menu: [{ section: l('Pizza'), items: [32, 41, 46, 47, 61, null].map((price, i) => ({ name: l(`Pizza ${i + 1}`), price, note: null, diet: i ? [] : ['vegetarian'] })) }], menuNote: l('Ceny ze strony lokalu'), ...more,
    } });
    await no('Gosia', 'admin.venues.saveListed', place(), 'not_allowed: role');
    const { venue } = await ask('Ania', 'admin.venues.saveListed', place());
    const { venue: wine } = await ask('Ania', 'admin.venues.saveListed', place({ key: 'kapka', name: 'Kapka', fullName: null, kind: 'shop', kindName: null, alcohol: true, lat: 49.79, lng: 18.80, town: 'pl-skoczow', week: null, hoursNote: l('Zapytaj w lokalu'), menu: [], traits: [] }));
    for (const more of [{ key: 'Nie taki' }, { website: 'javascript:alert(1)' }, { website: 'http://example.com' }, { sources: [{ name: 'a', url: 'javascript:alert(1)' }] }, { sources: [] }, { checkedOn: '2099-01-01' }, { menu: [{ section: l('A'), items: [{ name: l('B'), price: 'tanio' }] }] }, { months: [13] }, { town: 'pl-krakow' }, { town: 'pl-nigdzie' }, { week: 'zawsze' }]) {
      assert.equal((await step('Ania', 'admin.venues.saveListed', place(more))).error?.code, 'invalid', JSON.stringify(more));
    }
    await ask('Gosia', 'venues.get', { venueId: venue.id });
    await ask('Gosia', 'venues.get', { venueId: wine.id });
    await ask('Gosia', 'venues.menu', { venueId: venue.id });
    for (const method of ['venues.list', 'venues.pins', 'venues.cards']) await ask('Gosia', method, skoczow);
    assert.equal((await ask('Gosia', 'venues.list', { ...skoczow, q: 'restauracja zamkowa' })).items.length, 1);
    assert.deepEqual((await ask('Gosia', 'venues.cards', skoczow)).cards.map(({ name }) => name), ['Zamkowa']);
    await ask('Gosia', 'venues.nearby', { venueId: venue.id });
    const vote = { kind: 'venue', value: 'cokolwiek', wanted: true, venueId: venue.id };
    assert.equal((await ask('Gosia', 'profile.wish', vote)).filter(({ value }) => value === 'Zamkowa').length, 1);
    await no('Gosia', 'profile.wish', { ...vote, venueId: 'nie-ma' }, 'not_found');
    await ask('Gosia', 'profile.wish', { ...vote, wanted: false });
    await ask('Gosia', 'reports.create', { target: 'venue', targetId: wine.id, reason: 'take_down' });
    // The same file again: the same place with a new date, and its menu once.
    assert.equal((await ask('Ania', 'admin.venues.saveListed', place({ checkedOn: '2026-12-31' }))).venue.id, venue.id);
    assert.equal((await ask('Gosia', 'venues.menu', { venueId: venue.id })).flatMap(({ items }) => items).length, 6);
    assert.equal((await step('Ania', 'admin.venues.saveListed', place({ key: 'zamkowa-druga' }))).error?.code, 'conflict');
  });

  return { steps };
}

const MINE = /^(towns\.|today\.|venues\.(list|pins|get|nearby|cards|surprise)|search\.|map\.|follows\.|events\.|saves\.|inbox\.|biz\.(recommend\.|venue\.|results\.)|admin\.queue\.list|admin\.venues\.saveListed|profile\.wish)/;
/**
 * The admin of the demo is one from the start; the export tells its story in the words of its own tables; the live client
 * adds a key by itself; every morning the demo has sample guests again, also in an empty city.
 */
const FAIR = /Ania profile\.|account\.export |\.key: null ↔|\.document: "|\.city\.guestsToday: /;
/** What another part of the app has in the demo and not yet in the database is for its own test to notice. */
const OURS = /\.(going|goingCount|friendsGoing|cards|why|others|person|traits|updatedAt|followed|followers|mine|isNew|popular|district|rating|cover|saved|remindAt|total|claim|followNotify|follows|discover|notify|why|fromM|town|logo|currency|timezone|hue|nearest|wished|listed|sample|kindName|alcohol|listing|checkedOn|venueId)(\.\w+)*: .* ↔ undefined$/;
const matters = (what) => !FAIR.test(what) && (!what.endsWith(' ↔ undefined') || (OURS.test(what) && !/prefs \.news: /i.test(what)));
/** Pins, and equals on a list, stand in the order of their ids, and those are random. Where the order means something, the scenario says so. */
const byName = (rows) => rows.toSorted((a, b) => a.name.localeCompare(b.name));
const LISTS = { 'venues.list': 'items', 'venues.cards': 'cards' };
/** Equal places draw by their ids, which differ: which one it was is left out, the reasons and their order stay. */
const drawn = ({ venue, interest, ...card }) => ({ ...card, liked: Boolean(interest), ...(['new', 'address', 'liked'].includes(card.why) ? {} : { venue }) });
const inOrder = ({ method, value }) => plain(method === 'today.cards' ? { ...value, cards: value.cards.map(drawn) } : method === 'venues.pins' ? byName(value) : LISTS[method] ? { ...value, [LISTS[method]]: byName(value[LISTS[method]]) } : value);

test('a few days in the city: the demo and the database answer the same', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 170_000 }, async () => {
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
      const [{ errors }] = await shim.sql("select value -> 'errors' as errors from public.app_state where key = 'clock'");
      assert.deepEqual(typeof errors === 'string' ? JSON.parse(errors) : errors, {});
    });
    if (process.env.TAPI_DIFF) console.log(live.steps.map((one, i) => `${name(one, i)} ${one.error ? JSON.stringify(one.error) : 'ok'}`).join('\n'));
    assert.deepEqual(apart(demo, live), []);
    const wrong = live.steps.flatMap((one, i) => ('value' in one ? differences(inOrder(demo.steps[i]), inOrder(one)).map((what) => `${name(one, i)} ${what}`) : []));
    assert.deepEqual(wrong.filter(matters), []);
    const check = contractChecker();
    for (const run of [demo, live]) assert.deepEqual(run.steps.flatMap((one, i) => ('value' in one && MINE.test(one.method) ? check(one.method, one.value).map((complaint) => `${name(one, i)} ${complaint}`) : [])), []);
  } finally {
    setAhead(0);
    await shim?.close();
  }
});

test('the phone and the database put a pin in the same town', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on' }, async () => {
  let shim;
  try {
    shim = await startShim({ database: DATABASE });
    const atlas = openAtlas();
    const { bounds: [south, west, north, east] } = COUNTRIES.PL;
    const italy = COUNTRIES.IT.bounds;
    // The same points in every run, spread evenly.
    const points = Array.from({ length: 1500 }, (_, n) => {
      const [x, y] = [(n * 0.754877666) % 1, (n * 0.569840291) % 1];
      return n % 2 ? [south + x * (north - south), west + y * (east - west)] : [italy[0] + x * (italy[2] - italy[0]), italy[1] + y * (italy[3] - italy[1])];
    });
    const rows = await shim.sql('select t.id, private.town_view(t.id) as town from public.towns t');
    for (const { id, town } of rows) assert.deepEqual(typeof town === 'string' ? JSON.parse(town) : town, atlas.get(id));
    points.push(...rows.slice(0, 1500).map(({ id }) => [atlas.get(id).lat, atlas.get(id).lng]));
    const said = await shim.sql('select private.town_at((x ->> 0)::float8, (x ->> 1)::float8) as id from jsonb_array_elements($1::jsonb) with ordinality u(x, n) order by n', [JSON.stringify(points)]);
    const lots = ['', '2027-01-05:table', '2027-12-31:v-siorb', '2027-01-05:e0000000-0000-4000-8000-000000000002', ...rows.slice(0, 300).map(({ id }) => `2027-03-05:${id}`)];
    const drawn = await shim.sql('select private.lot(x)::text as lot from jsonb_array_elements_text($1::jsonb) with ordinality u(x, n) order by n', [JSON.stringify(lots)]);
    assert.deepEqual(drawn.map(({ lot }) => Number(lot)), lots.map(lotOf), 'the day draws the same on the phone and in the database');
    const wrong = points.flatMap(([lat, lng], n) => {
      const near = atlas.nearest({ lat, lng });
      const mine = near && near.km <= TOWN.reachKm ? near.town.id : null;
      return mine === said[n].id ? [] : [`${lat}, ${lng}: ${mine} ↔ ${said[n].id}`];
    });
    assert.deepEqual(wrong, []);
  } finally {
    await shim?.close();
  }
});
