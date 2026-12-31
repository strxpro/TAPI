/**
 * What happens to phones in real life, on the real migrations: a session that ends in the middle, two phones with one
 * account, many people after the last thing, somebody blocked, somebody let go, an account that disappears.
 *
 *   npm test -- backend/telefon
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { hasPostgres, startShim } from './shim.mjs';
import { ALWAYS, APPLY, DAY, GUEST_TERMS, PIN, address, clock, clockedDatabase, dateIn, jump, l10n, liveWorld, setAhead } from './swiaty.mjs';

const DATABASE = `${process.env.TAPI_DB ?? 'tapi_telefon'}_telefon`;
const OFFER = { title: l10n('Ciastko do kawy'), terms: l10n(''), reward: { type: 'gift' }, cost: 50, stock: null, perGuest: 1, validFrom: null, validTo: null, window: null, photo: null };
const SETTINGS = { enabled: true, slotMin: 30, seats: 8, stayMin: 90, maxParty: 8, leadMin: 0, autoConfirmUpTo: 8, hours: null };
const GUESTS = ['Jan', 'Ewa', 'Iga', 'Leo', 'Maja', 'Olek'];

const ready = await hasPostgres();

describe('phones in real life', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  let shim;
  let world;
  let venueId;
  let code;
  const call = async (who, method, args, options) => (await world.phone(who)).call(method, args, options).catch((error) => {
    error.message = `${who} ${method}: ${error.message} ${JSON.stringify(error.details)}`;
    throw error;
  });
  const refused = async (promise) => promise.then((value) => assert.fail(`worked: ${JSON.stringify(value).slice(0, 200)}`), (error) => { if (!error.code) throw error; return { code: error.code, ...error.details }; });
  /** Everybody at once: who made it, who was told no. */
  const race = async (calls) => {
    const all = await Promise.allSettled(calls);
    return { won: all.filter(({ status }) => status === 'fulfilled').map(({ value }) => value), lost: all.filter(({ status }) => status === 'rejected').map(({ reason }) => ({ code: reason.code, ...reason.details })) };
  };
  const join = async (who) => {
    await call(who, 'profile.acceptTerms', { version: GUEST_TERMS, name: who, age16: true, offersConsent: false, locale: 'pl' });
    return who;
  };
  const balance = async (who) => (await call(who, 'points.get')).balance;
  const give = (who, points) => call('Ania', 'admin.people.adjustPoints', { personId: world.ids[who], points, reason: 'Na próbę' });
  const offer = async (more) => (await call('Ola', 'biz.offers.save', { venueId, offer: { ...OFFER, ...more }, publish: true })).id;
  const approve = async (kind) => {
    const { items } = await call('Ania', 'admin.queue.list', { kinds: [kind] });
    return call('Ania', 'admin.queue.decide', { itemId: items[0].id, approve: true });
  };
  const openVenue = async (owner, name) => {
    const { id } = await call(owner, 'biz.venues.create', { name, kind: 'cafe', address: 'ul. Długa 1', ...PIN });
    await call(owner, 'biz.hours.save', { venueId: id, week: ALWAYS, exceptions: [] });
    await call(owner, 'biz.venues.submit', { venueId: id, ...APPLY });
    await approve('venue');
    return id;
  };

  before(async () => {
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE, resendSeconds: 0 });
    world = await liveWorld(shim, { probing: false });
    await join('Ania');
    await world.makeAdmin('Ania');
    await join('Ola');
    for (const who of GUESTS) await join(who);
    venueId = await openVenue('Ola', 'Kawiarnia Pod Dębem');
    await call('Ola', 'biz.plan.startTrial', { venueId });
    await call('Ola', 'biz.bookings.saveSettings', { venueId, settings: SETTINGS });
    ({ code } = (await call('Ola', 'biz.stands.list', { venueId })).stands[0]);
  });
  after(async () => {
    setAhead(0);
    await shim?.close();
  });

  test('the session ends in the middle: the phone knows it, and the same tap after signing in counts once', async () => {
    const onceKey = crypto.randomUUID();
    const phone = await world.newPhone('Jan');
    // The tap is written, the answer is lost, and before the repeat somebody signs this phone out from another one.
    shim.fail({ match: 'api_tap_check_in', drop: 'after', times: 9 });
    await refused(phone.call('tap.checkIn', { code }, { onceKey }));
    shim.heal();
    const points = await shim.sql('select count(*)::int as n from public.taps where user_id = $1', [world.ids.Jan]);
    assert.equal(points[0].n, '1');
    // This phone, not the other one Jan has. Its access token is still good for the gateway: the database knows that the session is gone.
    await shim.sql('delete from auth.sessions where id = (select id from auth.sessions where user_id = $1 order by created_at desc limit 1)', [world.ids.Jan]);
    assert.equal((await refused(phone.call('points.get'))).code, 'not_signed_in');
    assert.equal(phone.auth.person(), null);
    const again = await world.newPhone('Jan');
    const result = await again.call('tap.checkIn', { code }, { onceKey });
    assert.ok(result.earned > 0);
    assert.equal((await again.call('points.get')).balance, result.earned);
    assert.equal((await again.call('tap.history', {})).items.length, 1);
  });

  test('two phones of one person: one tap, one coupon, the same numbers on both', async () => {
    const phones = [await world.newPhone('Ewa'), await world.newPhone('Ewa')];
    const taps = await race(phones.map((one) => one.call('tap.checkIn', { code })));
    assert.equal(taps.lost.length, 0);
    assert.equal(new Set(taps.won.map(({ id }) => id)).size, 1, 'both phones celebrate the same visit');
    assert.equal(await balance('Ewa'), taps.won[0].earned);
    await give('Ewa', 500);
    const start = await balance('Ewa');
    const offers = [await offer(), await offer({ title: l10n('Kawa') })];
    const claims = await race(phones.map((one, i) => one.call('coupons.claim', { offerId: offers[i] })));
    assert.equal(claims.won.length, 1);
    assert.deepEqual(claims.lost, [{ code: 'conflict', reason: 'already_open', id: claims.won[0].id }]);
    assert.deepEqual(await Promise.all(phones.map(async (one) => (await one.call('points.get')).balance)), [start - 50, start - 50]);
    // The same offer on both at once is the same coupon.
    await phones[0].call('coupons.cancel', { claimId: claims.won[0].id });
    const same = await race(phones.map((one) => one.call('coupons.claim', { offerId: offers[0] })));
    assert.equal(new Set(same.won.map(({ id }) => id)).size, 1);
    assert.equal(same.lost.length, 0);
    assert.equal(await balance('Ewa'), start - 50);
    // Two waiters confirm it at once: used once.
    const { id } = same.won[0];
    const bar = [await world.newPhone('Ola'), await world.newPhone('Ola')];
    const checks = await race(bar.map((one) => one.call('biz.redeem.confirm', { venueId, claimId: id })));
    assert.deepEqual(checks.lost, []);
    assert.equal((await shim.sql("select count(*)::int as n from public.claims where id = $1 and status = 'used'", [id]))[0].n, '1');
    assert.ok(checks.won.some(({ ok }) => ok));
    // Signing out on one leaves the other alone.
    await phones[0].auth.signOut();
    assert.equal((await refused(phones[0].call('points.get'))).code, 'not_signed_in');
    assert.equal(await phones[1].call('points.get').then((points) => points.balance), start - 50);
  });

  test('six people and one last piece: one gets it, the others keep their points', async () => {
    for (const who of GUESTS) await give(who, 100);
    const start = await Promise.all(GUESTS.map(balance));
    const last = await offer({ title: l10n('Ostatni kawałek'), stock: 1 });
    const { won, lost } = await race(GUESTS.map((who) => call(who, 'coupons.claim', { offerId: last })));
    assert.equal(won.length, 1);
    assert.deepEqual([...new Set(lost.map((one) => one.code))], ['full']);
    const spent = (await Promise.all(GUESTS.map(balance))).map((now, i) => start[i] - now);
    assert.deepEqual(spent.sort((a, b) => a - b), [0, 0, 0, 0, 0, 50]);
  });

  test('my phones: the other ones are signed out from here, at once and with their notifications', async () => {
    const [here, lost, old] = [await world.newPhone('Iga'), await world.newPhone('Iga'), await world.newPhone('Iga')];
    for (const [i, one] of [here, lost, old].entries()) await one.call('push.register', { token: `ExponentPushToken[iga-${i}]`, platform: 'ios', locale: 'pl' });
    const devices = await here.call('account.devices');
    assert.equal(devices.filter(({ current }) => current).length, 1);
    const [mine] = devices.filter(({ current }) => current);
    assert.deepEqual(await refused(here.call('account.signOutDevice', { deviceId: mine.id })), { code: 'not_found' }, 'this phone signs itself out on its own');
    const [{ id: lostId }] = await shim.sql("select session_id as id from public.push_tokens where token = 'ExponentPushToken[iga-1]'");
    await here.call('account.signOutDevice', { deviceId: lostId });
    assert.deepEqual(await refused(here.call('account.signOutDevice', { deviceId: lostId })), { code: 'not_found' });
    // The access token has not run out yet. It opens nothing any more, and there is no new one.
    assert.equal((await refused(lost.call('points.get'))).code, 'not_signed_in');
    assert.equal(lost.auth.person(), null);
    assert.ok((await old.call('points.get')).balance >= 0);
    const { signedOut } = await here.call('account.signOutOthers');
    assert.equal(signedOut, devices.length - 2);
    assert.equal((await refused(old.call('inbox.list', {}))).code, 'not_signed_in');
    assert.deepEqual((await here.call('account.devices')).map(({ id }) => id), [mine.id]);
    const left = await shim.sql("select token from public.push_tokens where token like 'ExponentPushToken[iga-%'");
    assert.deepEqual(left.map(({ token }) => token), ['ExponentPushToken[iga-0]']);
    // Nobody else's phones can be named here.
    const [{ id: foreign }] = await shim.sql('select id from auth.sessions where user_id = $1 limit 1', [world.ids.Ewa]);
    assert.deepEqual(await refused(here.call('account.signOutDevice', { deviceId: foreign })), { code: 'not_found' });
    world.keep('Iga', here);
  });

  test('another address: nothing changes before the code from it, and it is one account all the time', async () => {
    const phone = await world.newPhone('Leo');
    const before = (await phone.call('session.get')).me;
    const fresh = 'leo.nowy@zgodnosc.test';
    assert.equal((await refused(phone.auth.changeEmail(address('Ewa'), 'pl'))).code, 'conflict');
    await phone.auth.changeEmail(fresh, 'pl');
    assert.equal((await phone.call('session.get')).me.email, before.email);
    const code = shim.codes.get(fresh);
    assert.equal((await refused(phone.auth.confirmEmail(fresh, code === '000000' ? '111111' : '000000'))).code, 'invalid');
    assert.deepEqual(await phone.auth.confirmEmail(fresh, code), { email: fresh });
    const { me } = await phone.call('session.get');
    assert.deepEqual([me.id, me.email], [before.id, fresh]);
    // The code opened a second session. This phone must not show up twice.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const twice = (await phone.call('account.devices')).filter(({ current }) => current);
    assert.equal(twice.length, 1);
    await phone.auth.changeEmail(address('Leo'), 'pl');
    await phone.auth.confirmEmail(address('Leo'), shim.codes.get(address('Leo')));
    world.keep('Leo', phone);
  });

  test('eight seats, six tables of four at the same hour: two bookings', async () => {
    const asked = { venueId, date: dateIn(3), time: '19:00', party: 4, name: 'Gość' };
    const { won, lost } = await race(GUESTS.map((who) => call(who, 'bookings.create', asked)));
    assert.equal(won.length, 2);
    assert.deepEqual([...new Set(lost.map((one) => one.code))], ['full']);
    // One leaves, and exactly one of the two who hurry takes the place.
    const owners = await shim.sql('select p.name, b.id from public.bookings b join public.profiles p on p.id = b.user_id where b.id = any ($1::uuid[])', [`{${won.map(({ id }) => id).join(',')}}`]);
    await call(owners[0].name, 'bookings.cancel', { bookingId: owners[0].id });
    const free = GUESTS.filter((who) => !owners.some(({ name }) => name === who)).slice(0, 2);
    const second = await race(free.map((who) => call(who, 'bookings.create', asked)));
    assert.equal(second.won.length, 1);
  });

  test('blocked: told why, tables given back, nothing works but reading and leaving; unblocked: back to normal', async () => {
    const mine = await call('Maja', 'bookings.create', { venueId, date: dateIn(5), time: '12:00', party: 2, name: 'Maja' });
    const phone = await world.phone('Maja');
    await call('Ania', 'admin.people.block', { personId: world.ids.Maja, reason: 'spam', text: 'Reklamy w pokojach' });
    assert.deepEqual(await refused(phone.call('tap.checkIn', { code })), { code: 'not_allowed', reason: 'blocked' });
    assert.deepEqual(await refused(phone.call('bookings.create', { venueId, date: dateIn(6), time: '12:00', party: 2, name: 'Maja' })), { code: 'not_allowed', reason: 'blocked' });
    const { me } = await phone.call('session.get');
    assert.equal(me.blocked?.reason, 'spam');
    const [{ status }] = await shim.sql('select status from public.bookings where id = $1', [mine.id]);
    assert.equal(status, 'cancelled');
    assert.ok((await phone.call('account.export')).data);
    await call('Ania', 'admin.people.unblock', { personId: world.ids.Maja });
    assert.equal((await phone.call('session.get')).me.blocked, null);
    await phone.call('tap.checkIn', { code });
  });

  test('let go from the team: the open panel closes at once, the rest of the account stays', async () => {
    const { code: ticket } = await call('Ola', 'biz.team.invite', { venueId, role: 'staff' });
    const phones = [await world.newPhone('Leo'), await world.newPhone('Leo')];
    const joined = await race(phones.map((one) => one.call('biz.team.join', { code: ticket })));
    assert.ok(joined.won.length >= 1);
    const { members } = await call('Ola', 'biz.team.list', { venueId });
    const his = members.filter(({ person }) => person.id === world.ids.Leo);
    assert.equal(his.length, 1);
    await phones[1].call('biz.today.get', { venueId });
    await call('Ola', 'biz.team.remove', { venueId, memberId: his[0].id });
    for (const [method, args] of [['biz.today.get', {}], ['biz.redeem.preview', { code: 'ABC234' }], ['biz.bookings.list', { date: dateIn(3) }], ['biz.hours.setToday', { closed: true }]]) {
      assert.deepEqual(await refused(phones[1].call(method, { venueId, ...args })), { code: 'not_allowed', reason: 'role' }, method);
    }
    assert.deepEqual(await phones[1].call('biz.venues.mine'), []);
    assert.equal((await refused(phones[0].call('biz.team.join', { code: ticket }))).code, 'expired');
    assert.ok(await phones[1].call('points.get'));
  });

  test('a crowded evening: everybody does everything at once, no server error, and the books balance', async () => {
    const crowd = Array.from({ length: 12 }, (_, i) => `Tlum${i}`);
    for (const who of crowd) {
      await join(who);
      await give(who, 200);
    }
    const offers = [await offer({ title: l10n('Rogal'), stock: 5, perGuest: 2 }), await offer({ title: l10n('Herbata'), stock: 5, perGuest: 3, cost: 60 })];
    const evening = { venueId, date: dateIn(8), party: 3, name: 'Gość' };
    const bar = [await world.newPhone('Ola'), await world.newPhone('Ola')];
    const seen = [];
    const dare = (promise) => promise.catch((error) => {
      seen.push(error.code ?? String(error));
      return null;
    });
    // Everybody walks the same evening in a different order, the bar and the admin work in the middle of it.
    const guest = async (who, n) => {
      const api = await world.phone(who);
      const steps = [
        () => dare(api.call('tap.checkIn', { code })),
        async () => {
          const claim = await dare(api.call('coupons.claim', { offerId: offers[n % 2] }));
          if (claim) await dare(n % 4 > 1 ? bar[n % 2].call('biz.redeem.confirm', { venueId, claimId: claim.id }) : api.call('coupons.cancel', { claimId: claim.id }));
        },
        async () => {
          const booking = await dare(api.call('bookings.create', { ...evening, time: ['18:00', '18:30', '19:30'][n % 3] }));
          if (booking && n % 4 === 0) await dare(api.call('bookings.cancel', { bookingId: booking.id }));
        },
        () => dare(api.call('coupons.claim', { offerId: offers[(n + 1) % 2] })),
        () => dare(api.call('reviews.save', { venueId, stars: 4, text: 'Dobra kawa i miła obsługa.' })),
        () => dare(api.call('saves.set', { type: 'venue', id: venueId, saved: n % 2 === 0 })),
      ];
      for (let i = 0; i < steps.length * 2; i += 1) await steps[(i + n) % steps.length]();
    };
    const work = async () => {
      for (let i = 0; i < 6; i += 1) {
        await dare(bar[0].call('biz.hours.setToday', { venueId, closed: i % 2 === 0 }));
        await dare(bar[1].call('biz.today.get', { venueId }));
        await dare(call('Ania', 'admin.people.adjustPoints', { personId: world.ids[crowd[i]], points: 10, reason: 'Na próbę' }));
        await dare(call('Ania', 'admin.people.block', { personId: world.ids.Tlum11, reason: 'spam', text: 'Próba' }));
        await dare(call('Ania', 'admin.people.unblock', { personId: world.ids.Tlum11 }));
        await shim.sql('select private.tick()');
      }
    };
    await Promise.all([...crowd.map(guest), work()]);
    assert.deepEqual([...new Set(seen)].filter((why) => ['server', 'offline', 'invalid'].includes(why) || why.startsWith('Error')), [], JSON.stringify(seen));
    const [done] = await shim.sql(`select (select count(*)::int from public.claims where offer_id = any ($1::uuid[]) and status = 'used') as used,
      (select count(*)::int from public.claims where offer_id = any ($1::uuid[]) and status = 'cancelled') as cancelled, (select count(*)::int from public.bookings where date = $2 and status = 'confirmed') as tables`, [`{${offers.join(',')}}`, evening.date]);
    assert.ok(Number(done.used) > 0 && Number(done.cancelled) > 0 && Number(done.tables) > 0, JSON.stringify(done));
    const [books] = await shim.sql(`select
      (select count(*)::int from (select l.user_id from public.points_ledger l group by l.user_id having sum(l.points) < 0) x) as below_zero,
      (select count(*)::int from (select c.user_id from public.claims c where c.status = 'active' group by c.user_id having count(*) > 1) x) as two_active,
      (select count(*)::int from public.offers o where o.stock is not null and o.stock < (select count(*) from public.claims c where c.offer_id = o.id and c.status in ('active', 'used'))) as over_stock,
      (select count(*)::int from public.claims c where c.status = 'cancelled' and c.cost > 0 and (select sum(l.points) from public.points_ledger l where l.claim_id = c.id) <> 0) as not_given_back,
      (select count(*)::int from (select b.starts_at, (select sum(o.party) from public.bookings o where o.venue_id = b.venue_id and o.status in ('confirmed', 'pending') and o.starts_at <= b.starts_at and b.starts_at < o.ends_at) as people
         from public.bookings b where b.venue_id = $1 and b.status in ('confirmed', 'pending')) x where x.people > 8) as over_seats,
      (select count(*)::int from (select t.user_id from public.taps t where not t.test group by t.user_id, t.venue_id having count(*) > 1) x) as tapped_twice`, [venueId]);
    assert.deepEqual(Object.fromEntries(Object.entries(books).map(([key, n]) => [key, Number(n)])), { below_zero: 0, two_active: 0, over_stock: 0, not_given_back: 0, over_seats: 0, tapped_twice: 0 });
  });

  test('a guest leaves: the answer gets lost, the other phone is signed out, the same address starts from zero', async () => {
    const phones = [await world.newPhone('Iga'), await world.newPhone('Iga')];
    const old = world.ids.Iga;
    shim.fail({ match: 'api_account_delete', drop: 'after' });
    const gone = await phones[0].call('account.delete', { confirm: true }).catch(({ code: why }) => why);
    assert.ok(gone === 'not_signed_in' || gone.status === 'deleted', JSON.stringify(gone));
    assert.equal((await refused(phones[1].call('points.get'))).code, 'not_signed_in');
    assert.equal(phones[1].auth.person(), null);
    const again = await world.newPhone('Iga');
    assert.notEqual(world.ids.Iga, old);
    assert.equal((await refused(again.call('tap.checkIn', { code }))).reason, 'terms');
    await again.call('profile.acceptTerms', { version: GUEST_TERMS, name: 'Iga', age16: true, offersConsent: false, locale: 'pl' });
    assert.equal((await again.call('points.get')).balance, 0);
    assert.deepEqual((await again.call('bookings.mine', { when: 'upcoming' })).items, []);
  });

  test('an owner leaves: thirty days to change their mind, then the venue closes and the address is free', async () => {
    await join('Zosia');
    const hers = await openVenue('Zosia', 'Bistro Zosi');
    const phone = await world.phone('Zosia');
    const first = await phone.call('account.delete', { confirm: true });
    assert.equal(first.status, 'scheduled');
    assert.deepEqual(await phone.call('account.delete', { confirm: true }), first, 'asked twice, the same day');
    assert.equal((await phone.call('session.get')).me.deletion?.dueAt, first.dueAt);
    assert.equal((await phone.call('account.keep')).deletion, null);
    const { dueAt } = await phone.call('account.delete', { confirm: true });
    assert.ok(Date.parse(dueAt) > clock() + DAY);
    const now = clock();
    await jump(shim, Date.parse(dueAt) - 60_000);
    await shim.sql('select private.tick()');
    assert.equal((await call(null, 'venues.get', { venueId: hers })).name, 'Bistro Zosi', 'a minute earlier it is all still there');
    await jump(shim, Date.parse(dueAt) + 60_000);
    await shim.sql('select private.tick()');
    assert.equal((await refused(call(null, 'venues.get', { venueId: hers }))).code, 'not_found');
    assert.equal((await refused(phone.call('points.get'))).code, 'not_signed_in');
    const { items } = await call('Ania', 'admin.queue.list', { kinds: ['account_deletion'] });
    assert.deepEqual(items, [], 'nothing is left for the admin to decide');
    const [{ n }] = await shim.sql('select count(*)::int as n from auth.users where email = $1', [address('Zosia')]);
    assert.equal(n, '0');
    const again = await world.newPhone('Zosia');
    assert.equal((await again.call('session.get')).me.name, '');
    assert.equal((await refused(again.call('biz.venues.mine'))).reason, 'terms');
    await jump(shim, now);
  });
});
