import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { CODE_ALPHABET, METHODS, isApiError, type L10n, type MethodName } from '../contract';
import { COUPON, findAlcohol } from '../../config/business';
import { BUILDING } from './building';
import { bench, refusal } from './testing';
import { faults } from './faults';
import { unwritten } from './registry';
import { FIRST_PERSON, FIRST_VENUES, seed, type Part } from './seed';
import { PACKS } from './seed/packs';
import { VENUES } from './seed/venues';
import { DAY, HOUR, MINUTE, addDays, instant, iso } from './time';
import { openSpans, openState, slotStarts, EMPTY_WEEK } from './rules/hours';
import { TABLES } from './schema';

const code = (key: string): string => VENUES.find((venue) => venue.key === key)?.code ?? '';
const photo = async (api: Awaited<ReturnType<typeof bench>>['api']) => api.media.upload(new Blob(['x'], { type: 'image/jpeg' }), 'room');
afterEach(() => faults.clear());

test('every method of the contract has a handler, except those written down as under construction', () => {
  assert.deepEqual(unwritten().sort(), [...BUILDING].sort());
});

test('a method under construction says so in words, also to a stranger who first has to sign in', async () => {
  const [method] = BUILDING;
  if (!method) return;
  const b = await bench();
  assert.deepEqual(await refusal(b.api.call('talks.openPair', { personId: 'p-ola' }), 'not_signed_in'), {});
  await b.enter('Ania');
  assert.deepEqual(await refusal(b.api.call(method, {} as never), 'not_allowed'), { reason: 'off' });
});

describe('sample data', () => {
  const days = Array.from({ length: 14 }, (_, n) => instant(addDays('2026-12-28', n), n % 2 ? '00:30' : '13:00'));
  const packs = (): Promise<Part[]> => Promise.all(Object.values(PACKS).map(({ read }) => read()));

  test('fits together on every day of the week, also with the places of other towns', async () => {
    const more = await packs();
    for (const now of days) {
      const rows = seed(now, more);
      for (const table of TABLES) {
        const list = (rows[table] ?? []).map(({ id }) => id);
        assert.equal(new Set(list).size, list.length, `${table}: two rows with one id`);
      }
      const stands = (rows.stands ?? []).map(({ code: one }) => one);
      assert.equal(new Set(stands).size, stands.length, 'two stands with one code');
      const ids = (table: keyof typeof rows) => new Set((rows[table] ?? []).map(({ id }) => id));
      const [venues, people, offers, events] = [ids('venues'), ids('people').add(FIRST_PERSON), ids('offers'), ids('events')];
      for (const table of TABLES) {
        for (const row of (rows[table] ?? []) as { id: string; demo?: true; venueId?: string | null; personId?: string | null }[]) {
          assert.equal(row.demo, true, `${table}/${row.id} is not marked`);
          if (row.venueId) assert.ok(venues.has(row.venueId), `${table}/${row.id} → ${row.venueId}`);
          if (row.personId && table !== 'taps' && table !== 'claims') assert.ok(people.has(row.personId), `${table}/${row.id} → ${row.personId}`);
        }
      }
      for (const { action } of rows.stories ?? []) if (action) assert.ok((action.to === 'offer' ? offers : events).has(action.id), action.id);
      for (const story of rows.stories ?? []) assert.ok(story.publishedAt <= iso(now) && story.expiresAt > iso(now));
      for (const review of rows.reviews ?? []) {
        assert.ok((rows.taps ?? []).some((tap) => tap.personId === review.personId && tap.venueId === review.venueId && tap.at < review.at), `${review.id} without a visit`);
      }
      for (const event of rows.events ?? []) assert.ok(event.startsAt < iso(now + 11 * DAY));
    }
  });

  test('has every language, prices, usable codes and no alcohol', async () => {
    const texts: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'string') texts.push(value);
      if (typeof value !== 'object' || value === null) return;
      if ('pl' in value && 'en' in value && 'it' in value) {
        const { pl, en, it } = value as L10n;
        assert.ok(Boolean(pl) === Boolean(en) && Boolean(pl) === Boolean(it), `${path}: ${pl}`);
      }
      // A town without a name of its own in a language has it only in `pl`.
      for (const [key, inner] of Object.entries(value)) if (key !== 'town') walk(inner, `${path}.${key}`);
    };
    const rows = seed(days[0] ?? 0, await packs());
    // A shop with wine may be found, never praised: a real place keeps its name and what it sells.
    const shops = new Set((rows.venues ?? []).flatMap(({ id, alcohol }) => (alcohol ? [id] : [])));
    const drinks = (rows.menus ?? []).flatMap(({ sections }) => sections.flatMap(({ items }) => items.filter(({ alcohol }) => alcohol).map(({ id }) => id)));
    const menus = (rows.menus ?? []).filter(({ id }) => !shops.has(id)).map((menu) => ({ ...menu, sections: menu.sections.map((one) => ({ ...one, items: one.items.filter(({ id }) => !drinks.includes(id)) })) }));
    walk({ venues: rows.venues?.filter(({ id }) => !shops.has(id)), menus, offers: rows.offers, events: rows.events, stories: rows.stories, spots: rows.spots }, '');
    assert.deepEqual(texts.flatMap(findAlcohol), []);
    for (const { code: one } of rows.stands ?? []) assert.ok(one.length === 8 && [...one].every((letter) => CODE_ALPHABET.includes(letter)), one);
    for (const { sections } of rows.menus ?? []) for (const { items } of sections) for (const { priceGrosze } of items) assert.ok(priceGrosze === null || (Number.isInteger(priceGrosze) && priceGrosze > 0));
    // In one town. Two towns may share them: nobody sees both at once.
    const pictures = (rows.venues ?? []).filter(({ publicSince, town, listing }) => publicSince !== null && !town && !listing).map(({ photos }) => photos);
    // Galleries share the few pictures we have; the face of a place is its own.
    const covers = pictures.flatMap(([cover]) => cover?.id ?? []);
    assert.equal(new Set(covers).size, covers.length, 'no cover twice');
    for (const photos of pictures) assert.equal(new Set(photos.map(({ id }) => id)).size, photos.length, 'no picture twice in one gallery');
    // One of them shows how a place looks without a photo, and two without a thing in front of the window.
    assert.deepEqual([pictures.filter((photos) => !photos.length).length, pictures.filter(([cover]) => cover && !cover.cut).length], [1, 2]);
  });

  test('gives the first person the same points on every day', async () => {
    const balances = new Set<string>();
    for (let n = 0; n < 7; n++) {
      const b = await bench(addDays('2027-03-01', n), '12:00');
      await b.enter('Ania');
      const { balance, level, streak, places } = await b.api.call('points.get');
      balances.add(JSON.stringify([balance, level, streak.weeks, places]));
    }
    assert.equal(balances.size, 1, [...balances].join(' '));
  });
});

describe('the engine', () => {
  test('lets everybody look and asks for an account later', async () => {
    const { api } = await bench();
    assert.equal((await api.call('venues.list')).items.length, 12);
    assert.equal((await api.call('session.get')).me, null);
    await refusal(api.call('points.get'), 'not_signed_in');
    const { shownCode } = await api.auth.sendCode('Ania@Example.com ', 'it');
    assert.deepEqual(await refusal(api.auth.verifyCode('ania@example.com', shownCode === '000000' ? '111111' : '000000'), 'invalid'), { fields: { code: 'unknown' } });
    await api.auth.verifyCode('ania@example.com', shownCode ?? '');
    assert.deepEqual(await refusal(api.call('points.get'), 'not_allowed'), { reason: 'terms' });
    assert.equal((await api.call('session.get')).me?.locale, 'it');
  });

  test('the first person runs venues and is the admin, the second is a guest', async () => {
    const b = await bench();
    assert.equal(await b.enter('Ania'), FIRST_PERSON);
    const first = await b.api.call('session.get');
    assert.ok(first.me?.isAdmin && first.hasVenues && first.unread > 0);
    assert.deepEqual((await b.api.call('biz.venues.mine')).map(({ id }) => id).sort(), Object.values(FIRST_VENUES).sort());
    await b.enter('Bartek');
    const second = await b.api.call('session.get');
    assert.ok(second.me && !second.me.isAdmin && !second.hasVenues);
    assert.equal((await b.api.call('points.get')).balance, 0);
    assert.deepEqual(await refusal(b.api.call('biz.today.get', { venueId: FIRST_VENUES.pro }), 'not_allowed'), { reason: 'role' });
    assert.deepEqual(await refusal(b.api.call('admin.flags.list'), 'not_allowed'), { reason: 'role' });
  });

  test('remembers everything after a restart and forgets it after a reset', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.api.call('tap.checkIn', { code: code('knotek') });
    const { balance } = await b.api.call('points.get');
    await b.restart();
    assert.equal((await b.api.call('points.get')).balance, balance);
    b.pass(3 * DAY);
    assert.equal((await b.api.call('points.get')).balance, balance);
    await b.api.demo.reset();
    assert.equal((await b.api.call('session.get')).me, null);
    assert.equal(b.storage.size, 0);
  });

  test('a repeated key gives the first answer and does nothing twice', async () => {
    const b = await bench();
    await b.enter('Ania');
    const args = { name: 'Czwartek', startsAt: iso(b.now() + 2 * DAY) };
    const one = await b.api.call('rooms.create', args, { onceKey: 'k1' });
    const two = await b.api.call('rooms.create', args, { onceKey: 'k1' });
    assert.equal(one.id, two.id);
    assert.equal((await b.api.call('rooms.mine')).filter(({ name }) => name === 'Czwartek').length, 1);
  });

  test('a method can be made slow or broken', async () => {
    const { api } = await bench();
    faults.set('venues.list', { code: 'offline', times: 1 });
    await refusal(api.call('venues.list'), 'offline');
    assert.equal((await api.call('venues.list')).items.length, 12);
    faults.set('venues.pins', { delayMs: 40 });
    const before = performance.now();
    await api.call('venues.pins');
    assert.ok(performance.now() - before >= 35);
  });

  test('offers stands to tap, the working ones first', async () => {
    const b = await bench('2027-03-01', '03:30');
    await b.enter('Ania');
    const [first] = await b.api.demo.stands();
    assert.equal(first?.venue.name, 'Siorb');
    assert.equal((await b.api.call('tap.checkIn', { code: first?.code ?? '' })).earned > 0, true);
  });

  test('a stay chosen by hand moves the rest of the day and is saved and shared', async () => {
    const { api, enter } = await bench();
    await enter('Ania');
    const request = { date: '2027-03-06', from: '10:00', to: '20:00', moods: [], pace: 'slow' as const, budgetGrosze: null, start: null, seed: 1 };
    const stops = [{ type: 'venue' as const, id: 'v-zarko' }, { type: 'venue' as const, id: 'v-siorb' }];
    const usual = await api.call('plans.fit', { request, stops });
    const [first, second] = stops as [(typeof stops)[0], (typeof stops)[0]];
    const long = [{ ...first, stayMin: 160 }, second];
    const fitted = await api.call('plans.fit', { request, stops: long });
    assert.equal(fitted.stops[0]?.place.stayMin, 160);
    assert.equal(fitted.stops[0]?.leave, '12:40');
    assert.ok((fitted.stops[1]?.arrive ?? '') > (usual.stops[1]?.arrive ?? ''));
    assert.equal(usual.stops[0] && 'stayMin' in usual.stops[0].place, false);
    const saved = await api.call('plans.save', { name: 'Długi obiad', request, stops: long });
    const { shareCode } = await api.call('plans.share', { planId: saved.id, on: true });
    assert.ok(shareCode);
    assert.deepEqual((await api.call('plans.get', { shareCode })).draft.stops, saved.draft.stops);
    assert.equal(saved.draft.stops[0]?.leave, '12:40');
    for (const stayMin of [5, 721, 30.5]) assert.deepEqual(await refusal(api.call('plans.fit', { request, stops: [{ ...first, stayMin }] }), 'invalid'), { fields: { stops: 'format' } });
  });

  test('guest reads answer without a mistake for the first person', async () => {
    const b = await bench();
    await b.enter('Ania');
    const { api } = b;
    const { id: collectionId } = await api.call('collections.save', { name: 'Na potem' });
    const own = await api.call('moments.add', { theme: 'sky', text: 'Testuję nową kawę.' });
    const args: Partial<Record<MethodName, object>> = {
      'venues.nearby': { venueId: 'v-zorzyk' }, 'search.suggest': { q: 'kaw' }, 'towns.get': { town: 'pl-krakow' },
      'friends.page': { personId: 'p-ola' }, 'moments.at': { venueId: 'v-hortensja' }, 'letters.get': { venueId: 'v-siorb' }, 'moments.seenBy': { momentId: own.id }, 'capsules.get': { capsuleId: 'cp-ola' },
      'collections.get': { collectionId }, 'talks.search': { talkId: 't-ola', text: 'pizza' }, 'talks.around': { talkId: 't-ola', messageId: 't-ola-4' }, 'talks.photos': { talkId: 't-ola' },
      'venues.get': { slug: 'lomot' }, 'venues.menu': { venueId: 'v-siorb' }, 'events.get': { eventId: 'e-jazz' }, 'tap.preview': { code: code('siorb') },
      'coupons.status': { claimId: 'c-lemoniada' }, 'bookings.slots': { venueId: 'v-knotek', date: '2027-03-06', party: 2 }, 'bookings.mine': { when: 'upcoming' },
      'bookings.get': { bookingId: 'b-kolacja' }, 'plans.get': { planId: 'pl-sobota' }, 'friends.ranking': { period: 'all' }, 'rooms.get': { roomId: 'r-piatek' },
      'rooms.messages': { roomId: 'r-piatek' }, 'rooms.photos': { roomId: 'r-spacer' }, 'reviews.list': { venueId: 'v-siorb' }, 'invites.preview': { kind: 'room', code: 'PATEK234' },
      'biz.venues.search': { q: 'siorb' }, 'talks.get': { talkId: 't-ekipa' }, 'talks.messages': { talkId: 't-ola' }, 'talks.sync': { talkId: 'r-piatek' }, 'talks.preview': { code: 'ZAWSZE23' },
      'plans.generate': { date: '2027-03-06', from: '10:00', to: '20:00', moods: ['calm'], pace: 'normal', budgetGrosze: null, start: null, seed: 1 },
      'plans.swaps': { request: { date: '2027-03-06', from: '10:00', to: '20:00', moods: [], pace: 'slow', budgetGrosze: null, start: null, seed: 1 }, stops: [{ type: 'venue', id: 'v-zarko' }], index: 0 },
      'plans.fit': { request: { date: '2027-03-06', from: '10:00', to: '20:00', moods: [], pace: 'slow', budgetGrosze: null, start: null, seed: 1 }, stops: [{ type: 'venue', id: 'v-zarko' }] },
      'plans.refill': { request: { date: '2027-03-06', from: '10:00', to: '20:00', moods: [], pace: 'slow', budgetGrosze: null, start: null, seed: 1 }, stops: [{ type: 'venue', id: 'v-zarko' }], day: 0 },
      'plans.options': { request: { date: '2027-03-06', from: '10:00', to: '20:00', moods: [], pace: 'slow', budgetGrosze: null, start: null, seed: 1 }, stops: [{ type: 'venue', id: 'v-zarko' }], day: 0 },
    };
    for (const method of Object.keys(METHODS) as MethodName[]) {
      if (METHODS[method].kind !== 'read' || METHODS[method].auth === 'biz' || METHODS[method].auth === 'admin' || BUILDING.has(method)) continue;
      await assert.doesNotReject(api.call(method, (args[method] ?? {}) as never), method);
    }
    const plan = await api.call('plans.get', { planId: 'pl-sobota' });
    assert.deepEqual(plan.draft.stops.map(({ warning }) => warning), [null, null, null, null]);
    assert.ok((await api.call('plans.generate', args['plans.generate'] as never)).stops.length >= 3);
    assert.ok((await api.call('bookings.mine', { when: 'past' })).items.length === 2);
    assert.equal((await api.call('rooms.mine')).length, 2);
    await assert.doesNotReject(api.media.url('sample/ramen-1'));
  });
});

test('the owner’s reads answer in both sample venues', async () => {
  const b = await bench();
  await b.enter('Ania');
  const args: Partial<Record<MethodName, object>> = {
    'biz.results.get': { from: '2027-03-01', to: '2027-03-05' }, 'biz.bookings.list': { date: '2027-03-05' }, 'biz.bookings.days': { from: '2027-03-01', to: '2027-03-07' }, 'biz.redeem.preview': { code: 'ZZZZZZ' }, 'biz.events.list': { when: 'upcoming' },
  };
  for (const venueId of Object.values(FIRST_VENUES)) {
    for (const method of Object.keys(METHODS) as MethodName[]) {
      if (METHODS[method].kind !== 'read' || METHODS[method].auth !== 'biz') continue;
      await assert.doesNotReject(b.api.call(method, { venueId, ...args[method] } as never), method);
    }
  }
});

test('the admin’s reads answer', async () => {
  const b = await bench();
  await b.enter('Ania');
  const args: Partial<Record<MethodName, object>> = {
    'admin.venues.get': { venueId: 'v-siorb' }, 'admin.people.get': { personId: 'p-ola' }, 'admin.people.list': { q: 'ola' }, 'admin.events.list': { when: 'upcoming' },
  };
  for (const method of Object.keys(METHODS) as MethodName[]) {
    if (METHODS[method].kind !== 'read' || METHODS[method].auth !== 'admin') continue;
    await b.api.call(method, (args[method] ?? {}) as never).catch((error: unknown) => {
      if (!isApiError(error, 'invalid')) throw new Error(method, { cause: error });
    });
  }
});

describe('taps', () => {
  test('once per venue in twenty hours, the same tap sent again changes nothing', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Bartek');
    const first = await b.api.call('tap.checkIn', { code: code('siorb') });
    assert.deepEqual([first.earned, first.balance, first.visitNo, first.repeated], [100, 100, 1, false]);
    b.pass(MINUTE);
    const again = await b.api.call('tap.checkIn', { code: code('siorb') });
    assert.deepEqual([again.repeated, again.balance], [true, 100]);
    b.pass(HOUR);
    assert.deepEqual(await refusal(b.api.call('tap.checkIn', { code: code('siorb') }), 'too_soon'), { nextAt: iso(Date.parse(first.at) + 20 * HOUR) });
    b.pass(19 * HOUR);
    assert.equal((await b.api.call('tap.checkIn', { code: code('siorb') })).visitNo, 2);
  });

  test('eight places in twenty hours, far away and closed are refused', async () => {
    const b = await bench('2027-03-05', '14:30');
    await b.enter('Ania');
    await b.enter('Bartek');
    assert.deepEqual(await refusal(b.api.call('tap.checkIn', { code: code('siorb'), at: { lat: 50.1, lng: 19.9, accuracyM: 5_000 } }), 'not_allowed'), { reason: 'too_far' });
    await refusal(b.api.call('tap.checkIn', { code: code('lomot') }), 'closed');
    for (const key of ['zorzyk', 'kromus', 'siorb', 'zarko', 'galgan', 'trzask', 'wieloryb', 'mlask']) {
      await b.api.call('tap.checkIn', { code: code(key) });
      b.pass(5 * MINUTE);
    }
    assert.equal((await refusal(b.api.call('tap.checkIn', { code: code('hortensja') }), 'limit')).what, 'taps');
  });

  test('the team tries its own stand without points, wrong codes are counted', async () => {
    const b = await bench();
    await b.enter('Ania');
    const own = await b.api.call('tap.checkIn', { code: code('zorzyk') });
    assert.deepEqual([own.test, own.earned], [true, 0]);
    for (let n = 0; n < 10; n++) await refusal(b.api.call('tap.checkIn', { code: 'ZZZZZZZZ' }), 'not_found');
    assert.equal((await refusal(b.api.call('tap.checkIn', { code: code('siorb') }), 'limit')).what, 'code_attempts');
    b.pass(HOUR + MINUTE);
    assert.ok((await b.api.call('tap.checkIn', { code: code('siorb') })).earned > 0);
  });
});

describe('coupons', () => {
  test('takes the points, gives them back when nobody used it', async () => {
    const b = await bench();
    await b.enter('Ania');
    const before = (await b.api.call('points.get')).balance;
    const claim = await b.api.call('coupons.claim', { offerId: 'o-hortensja-lemoniada' });
    assert.deepEqual([claim.status, claim.code?.length], ['active', 6]);
    assert.equal((await b.api.call('points.get')).balance, before - 250);
    assert.equal((await b.api.call('coupons.claim', { offerId: 'o-hortensja-lemoniada' })).id, claim.id);
    assert.deepEqual(await refusal(b.api.call('coupons.claim', { offerId: 'o-siorb-shoyu' }), 'conflict'), { reason: 'already_open', id: claim.id });
    b.pass(COUPON.minutes * MINUTE - 1_000);
    assert.equal((await b.api.call('coupons.status', { claimId: claim.id })).status, 'active');
    b.pass(1_000);
    const over = await b.api.call('coupons.status', { claimId: claim.id });
    assert.deepEqual([over.status, over.refunded, over.code], ['expired', true, null]);
    assert.equal((await b.api.call('points.get')).balance, before);
    assert.equal((await b.api.call('inbox.list')).items[0]?.kind, 'claim_refunded');
  });

  test('refuses without points, outside the hours and somebody else’s coupon', async () => {
    const b = await bench();
    await b.enter('Ania');
    const claim = await b.api.call('coupons.claim', { offerId: 'o-siorb-shoyu' });
    await b.enter('Bartek');
    await refusal(b.api.call('coupons.status', { claimId: claim.id }), 'not_found');
    assert.deepEqual(await refusal(b.api.call('coupons.claim', { offerId: 'o-siorb-shoyu' }), 'no_points'), { need: 250, have: 0 });
    await refusal(b.api.call('coupons.claim', { offerId: 'o-kromus-croissant' }), 'closed');
    await b.api.call('tap.checkIn', { code: code('siorb') });
    assert.equal((await b.api.call('coupons.claim', { offerId: 'o-siorb-jajko' })).status, 'active');
  });
});

describe('bookings', () => {
  const at = { venueId: 'v-wieloryb', date: '2027-03-06', time: '14:00', name: 'Bartek' };

  test('never more guests than seats, also when one party is shorter than another', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Bartek');
    await b.api.call('bookings.create', { ...at, party: 4 });
    assert.equal((await refusal(b.api.call('bookings.create', { ...at, time: '15:00', party: 2 }), 'conflict')).reason, 'already_open');
    await b.enter('Celina');
    const { status } = await b.api.call('bookings.create', { ...at, time: '15:00', party: 5 });
    assert.equal(status, 'pending');
    await b.enter('Darek');
    assert.deepEqual(await refusal(b.api.call('bookings.create', { ...at, time: '14:30', party: 2 }), 'full'), { left: 1 });
    const state = async (time: string, party: number) => (await b.api.call('bookings.slots', { venueId: at.venueId, date: at.date, party })).slots.find((slot) => slot.time === time)?.state;
    assert.deepEqual([await state('14:30', 2), await state('14:30', 1), await state('17:00', 2)], ['full', 'few', 'free']);
    b.pass(25 * HOUR);
    await b.enter('Celina');
    assert.equal((await b.api.call('bookings.mine', { when: 'past' })).items[0]?.status, 'expired');
  });

  test('not on a closed day, not too late, cancelled by the guest frees the seats', async () => {
    const b = await bench();
    await b.enter('Ania');
    assert.deepEqual((await b.api.call('bookings.slots', { venueId: 'v-knotek', date: '2027-03-08', party: 2 })).slots, []);
    await refusal(b.api.call('bookings.create', { ...at, venueId: 'v-knotek', date: '2027-03-08', time: '18:00', party: 2 }), 'closed');
    const booking = await b.api.call('bookings.create', { ...at, party: 4 });
    const gone = await b.api.call('bookings.cancel', { bookingId: booking.id });
    assert.deepEqual([gone.status, gone.cancelledBy, gone.canCancel], ['cancelled', 'guest', false]);
  });
});

describe('hours', () => {
  const place = (week: object) => ({ week: { ...EMPTY_WEEK, ...week }, exceptions: [], closedOn: null, timezone: 'Europe/Warsaw' });

  test('last night is still open after midnight', async () => {
    const b = await bench('2027-03-06', '03:30');
    const club = await b.api.call('venues.get', { slug: 'lomot' });
    assert.deepEqual([club.open.open, club.open.closesAt], [true, iso(instant('2027-03-06', '04:00'))]);
    b.set('2027-03-06', '04:00');
    const later = await b.api.call('venues.get', { slug: 'lomot' });
    assert.deepEqual([later.open.open, later.open.opensAt], [false, iso(instant('2027-03-06', '19:00'))]);
  });

  test('the night when the clock changes is shorter or longer', () => {
    const club = place({ 6: [{ open: '20:00', close: '04:00' }] });
    const length = (date: string) => openSpans(club, date, 1).map(({ start, end }) => (end - start) / HOUR);
    assert.deepEqual(length('2027-03-20'), [8]);
    assert.deepEqual(length('2027-03-27'), [7]);
    assert.deepEqual(length('2027-10-30'), [9]);
    const spring = slotStarts(club, '2027-03-28', 30, 60).map(({ time }) => time);
    assert.deepEqual(spring, ['00:00', '00:30', '01:00', '01:30', '03:00']);
    const autumn = slotStarts(club, '2027-10-31', 30, 60).map(({ time }) => time);
    assert.deepEqual(autumn, ['00:00', '00:30', '01:00', '01:30', '02:00', '02:30', '03:00']);
  });

  test('around the clock never closes and never says when', () => {
    const always = place(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, [{ open: '00:00', close: '00:00' }]])));
    assert.deepEqual(openState(always, instant('2027-03-28', '02:30')), { open: true, closesAt: null, opensAt: null, why: 'hours' });
  });
});

describe('friends and rooms', () => {
  test('photos stay locked until ten the next day, also for their author', async () => {
    const b = await bench();
    await b.enter('Ania');
    const room = await b.api.call('rooms.create', { name: 'Dziś', startsAt: iso(b.now() + HOUR) });
    const file = await photo(b.api);
    const added = await b.api.call('rooms.addPhoto', { roomId: room.id, photo: file });
    assert.deepEqual([added.photo, added.mine], [null, true]);
    await refusal(b.api.media.url(file.ref), 'not_found');
    const invite = await b.api.call('invites.preview', { kind: 'room', code: room.code ?? '' });
    assert.equal(invite.kind, 'room');
    await b.enter('Bartek');
    await refusal(b.api.call('rooms.photos', { roomId: room.id }), 'not_found');
    await b.api.call('rooms.join', { code: room.code ?? '' });
    assert.equal((await b.api.call('rooms.photos', { roomId: room.id }))[0]?.photo, null);
    b.set('2027-03-06', '09:59');
    assert.equal((await b.api.call('rooms.photos', { roomId: room.id }))[0]?.photo, null);
    b.set('2027-03-06', '10:00');
    const open = (await b.api.call('rooms.photos', { roomId: room.id }))[0];
    assert.equal(open?.photo?.ref, file.ref);
    assert.match(await b.api.media.url(file.ref), /^data:image/);
    assert.equal((await b.api.call('inbox.list')).items[0]?.kind, 'room_photos');
    await b.enter('Celina');
    await refusal(b.api.media.url(file.ref), 'not_found');
  });

  test('friends see where I was only when I say so, strangers see one word of my name', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Bartek');
    await b.api.call('tap.checkIn', { code: code('siorb') });
    const { code: invite } = await b.api.call('friends.invite', {});
    await b.api.call('profile.update', { name: 'Bartek Tajny' });
    await b.api.call('reviews.save', { venueId: 'v-siorb', stars: 5, text: 'Bulion jak u babci, tylko z imbirem.' });
    await b.enter('Celina');
    const friend = await b.api.call('friends.accept', { code: invite });
    assert.ok(!JSON.stringify(friend).includes('v-siorb'));
    const mine = (await b.api.call('reviews.list', { venueId: 'v-siorb' })).items;
    assert.ok(mine.some(({ author }) => author === 'Bartek') && !JSON.stringify(mine).includes('Tajny'));
    assert.ok(mine.some(({ author }) => author.endsWith('(pokaz)')));
    await refusal(b.api.call('reviews.save', { venueId: 'v-siorb', stars: 5, text: 'Nie byłam, ale polecam.' }), 'not_allowed');
    await b.api.call('profile.update', { privacy: { inFriendsRanking: false } });
    await b.enter('Bartek');
    await b.api.call('profile.update', { privacy: { friendsSeeVisits: true } });
    assert.ok(!JSON.stringify(await b.api.call('friends.ranking', { period: 'all' })).includes('Celina'));
    await b.enter('Celina');
    assert.ok(JSON.stringify(await b.api.call('friends.list')).includes('v-siorb'));
  });

  test('a deleted account leaves nothing behind', async () => {
    const b = await bench();
    await b.enter('Ania');
    const id = await b.enter('Bartek');
    await b.api.call('tap.checkIn', { code: code('siorb') });
    await b.api.call('reviews.save', { venueId: 'v-siorb', stars: 4, text: 'Dobre miejsce na noc.' });
    assert.deepEqual(await b.api.call('account.delete', { confirm: true }), { status: 'deleted' });
    assert.equal((await b.api.call('session.get')).me, null);
    await refusal(b.api.call('points.get'), 'not_signed_in');
    const state = b.storage.get('demo.state') ?? '';
    assert.ok(!state.includes('bartek@') && !state.includes('Bartek') && !state.includes(id));
  });
});
