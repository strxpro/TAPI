import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ApiError, makeLink, type Api, type AppLink, type Session } from '../api/contract';
import { SAMPLE_OWNER } from '../config/login';
import { openTarget, publicPath, readAddress, readAppLink, targetOf, type OpenedBy } from './deeplinks';
import { Gate, type SessionNeed } from './gate';
import { Router } from './router';
import { Sheets } from './sheets';
import { DemoPeople, lastWorld, Worlds, type Memory } from './world';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const link = (url: string): OpenedBy => ({ from: 'link', url });

function memory(start: Record<string, string> = {}): Memory & { all: Map<string, string> } {
  const all = new Map(Object.entries(start));
  return { all, get: (key) => all.get(key) ?? null, set: (key, value) => (value === null ? all.delete(key) : all.set(key, value)) };
}

interface Who {
  id?: string;
  hasVenues?: boolean;
  isAdmin?: boolean;
  termsAccepted?: boolean;
  biz_signup?: boolean;
}
function session(who: Who | null): Session {
  const on = true;
  return {
    me: who && {
      id: who.id ?? 'ola', name: 'Ola', avatar: null, email: `${who.id ?? 'ola'}@example.com`, locale: 'pl', interests: [], createdAt: '2026-01-01T00:00:00Z',
      termsAccepted: who.termsAccepted ?? true, offersConsent: false, privacy: { friendsSeeVisits: false, inFriendsRanking: true },
      isAdmin: who.isAdmin ?? false, blocked: null, deletion: null,
    },
    hasVenues: who?.hasVenues ?? false,
    unread: 0,
    flags: { bookings: on, planner: on, stories: on, friends: on, rooms: on, room_photos: on, reviews: on, menu_scan: on, vip: on, biz_signup: who?.biz_signup ?? on, google: on },
    terms: { guest: '1', biz: '1' },
    now: '2027-01-05T12:00:00Z',
  };
}
function shell(store = memory(), saved?: string) {
  const router = new Router({ world: lastWorld(store), saved: saved ?? null });
  const sheets = new Sheets(router);
  const gate = new Gate(sheets);
  const worlds = new Worlds(router, gate, store);
  return { router, sheets, gate, worlds, store };
}

describe('worlds', () => {
  test('business needs a venue, admin needs an admin', () => {
    const { worlds } = shell();
    assert.equal(worlds.access('biz'), 'unknown');
    worlds.setSession(session(null));
    assert.equal(worlds.access('biz'), 'account');
    worlds.setSession(session({}));
    assert.equal(worlds.access('biz'), 'start');
    assert.equal(worlds.access('admin'), 'closed');
    worlds.setSession(session({ biz_signup: false }));
    assert.equal(worlds.access('biz'), 'closed');
    worlds.setSession(session({ hasVenues: true }));
    assert.equal(worlds.access('biz'), 'open');
    worlds.setSession(session({ hasVenues: true, termsAccepted: false }));
    assert.equal(worlds.access('biz'), 'account');
    worlds.setSession(session({ isAdmin: true }));
    assert.equal(worlds.access('admin'), 'open');
  });

  test('adding the first venue, and backing out of it', async () => {
    const { worlds, router } = shell();
    worlds.setSession(session({}));
    assert.equal(await worlds.enter('biz', { origin: { x: 1, y: 2 } }), 'entered');
    assert.equal(router.screen.name, 'biz.start');
    assert.equal(worlds.starting(), true);
    router.back();
    assert.equal(router.world, 'guest');
    assert.equal(worlds.starting(), false);

    await worlds.enter('biz');
    worlds.setSession(session({ hasVenues: true }));
    assert.equal(worlds.starting(), false);
    router.back();
    assert.equal(router.screen.name, 'biz.today');
  });

  test('access taken away leads back to the guest', async () => {
    const { worlds, router, store } = shell();
    worlds.setSession(session({ hasVenues: true }));
    await worlds.enter('biz', { venueId: 'v1' });
    router.push('biz.team');
    assert.equal(store.get('shell.world'), 'biz');
    worlds.setSession(session({}));
    assert.equal(router.world, 'guest');
    assert.equal(router.nav.stacks['biz.today'].length, 1);
    assert.equal(store.get('shell.world'), null);
  });

  test('another person sees nothing of the previous one', async () => {
    const { worlds, router } = shell();
    let left = 0;
    worlds.onPersonLeft(() => left++);
    worlds.setSession(session({ hasVenues: true }));
    await worlds.enter('biz', { venueId: 'v1' });
    router.enter('guest');
    router.push('guest.points');
    worlds.setSession(session({ id: 'jan', hasVenues: true }));
    assert.equal(left, 1);
    assert.equal(router.screen.name, 'guest.city');
    assert.equal(worlds.venueId(), null);
  });

  test('signing in keeps the place', () => {
    const { worlds, router } = shell();
    worlds.setSession(session(null));
    router.push('guest.venue', { venueId: 'a' });
    worlds.setSession(session({}));
    assert.equal(router.screen.name, 'guest.venue');
  });

  test('the venue: chosen, gone, visited by the admin', async () => {
    const { worlds } = shell();
    const mine = [{ id: 'v1', access: 'waiting' }, { id: 'v2', access: 'active' }].map((v) => ({ ...v, access: v.access as 'active' | 'waiting' }));
    const refs = mine as unknown as Parameters<Worlds['keepVenue']>[0];
    worlds.setSession(session({ hasVenues: true }));
    worlds.keepVenue(refs);
    assert.equal(worlds.venueId(), 'v2');
    worlds.setVenue('v1');
    worlds.keepVenue(refs);
    assert.equal(worlds.venueId(), 'v1');
    worlds.keepVenue([]);
    assert.equal(worlds.venueId(), null);
    worlds.setSession(session({ isAdmin: true }));
    assert.equal(await worlds.enter('biz', { venueId: 'foreign' }), 'entered');
    worlds.keepVenue([]);
    assert.equal(worlds.venueId(), 'foreign');
  });
});

describe('gate', () => {
  test('asks once, then finishes everything that waited', async () => {
    const { gate, sheets, router } = shell();
    gate.setSession(session(null));
    const done: string[] = [];
    const all = Promise.all([
      gate.run('coupon', () => done.push('coupon')),
      gate.run('save', () => done.push('save')),
    ]);
    await tick();
    assert.equal(router.nav.sheets.length, 1);
    assert.deepEqual(router.nav.sheets[0]?.params, { reason: 'coupon' });
    assert.deepEqual(done, []);
    sheets.close(router.nav.sheets[0]?.key ?? '', true);
    await all;
    assert.deepEqual(done, ['coupon', 'save']);
  });

  test('a closed sheet does nothing and says nothing', async () => {
    const { gate, router } = shell();
    gate.setSession(session(null));
    let ran = false;
    const result = gate.run('booking', () => (ran = true));
    await tick();
    router.back();
    router.settle(router.snapshot().transition?.id ?? 0);
    assert.equal(await result, undefined);
    assert.equal(ran, false);
  });

  test('refused by the server: signs in, then terms, then goes on', async () => {
    const { gate, sheets, router } = shell();
    const answers = [new ApiError('not_signed_in', {}), new ApiError('not_allowed', { reason: 'terms' })];
    const result = gate.run('save', async () => {
      const error = answers.shift();
      if (error) throw error;
      return 'saved';
    });
    for (const sheet of ['sign-in', 'terms']) {
      await tick();
      const top = router.nav.sheets.at(-1);
      assert.equal(top?.sheet, sheet);
      sheets.close(top?.key ?? '', true);
      router.settle(router.snapshot().transition?.id ?? 0);
    }
    assert.equal(await result, 'saved');
  });

  test('other errors pass through', async () => {
    const { gate } = shell();
    await assert.rejects(gate.run('save', () => Promise.reject(new ApiError('offline', {}))), { code: 'offline' });
  });

  test('the data client: resume and cancel', async () => {
    const { gate, sheets, router } = shell();
    let need: (need: SessionNeed) => void = () => {};
    gate.listen((listener) => {
      need = listener;
      return () => {};
    });
    const heard: string[] = [];
    need({ lack: 'session', reason: 'points', resume: () => heard.push('resume'), cancel: () => heard.push('cancel') });
    assert.equal(router.nav.sheets[0]?.sheet, 'sign-in');
    sheets.close(router.nav.sheets[0]?.key ?? '', true);
    await tick();
    need({ lack: 'terms', resume: () => heard.push('resume'), cancel: () => heard.push('cancel') });
    router.back();
    router.settle(router.snapshot().transition?.id ?? 0);
    await tick();
    assert.deepEqual(heard, ['resume', 'cancel']);
  });
});

describe('deep links', () => {
  test('addresses, from any host', () => {
    assert.deepEqual(readAddress('tapi://s/br7k2xqm'), { kind: 'stand', code: 'BR7K2XQM' });
    assert.deepEqual(readAddress('https://tapi.app/s/BR7K2XQM'), { kind: 'stand', code: 'BR7K2XQM' });
    assert.deepEqual(readAddress('https://podglad.example.com/demo/v/kawiarnia-pod-lipa?utm=1'), { kind: 'venue', code: 'kawiarnia-pod-lipa' });
    assert.deepEqual(readAddress('http://192.168.0.5:4321/z/BR7K2XQM'), { kind: 'friend', code: 'BR7K2XQM' });
    assert.deepEqual(readAddress('tapi://r/BR7K2XQM'), { kind: 'room', code: 'BR7K2XQM' });
    for (const url of ['', 'tapi://', 'tapi://q/abc', 'https://tapi.app/', 'javascript:alert(1)', 'https://tapi.app/v/', 'mailto:a@b.pl']) {
      assert.equal(readAddress(url), null, url);
    }
  });

  test('every shared link leads somewhere, and its screen gives the same address back', () => {
    for (const kind of ['venue', 'event', 'plan', 'friend', 'room', 'team'] as const) {
      const url = makeLink(kind, 'BR7K2XQM');
      const target = targetOf(link(url), false);
      assert.ok(target, kind);
      const router = new Router();
      router.open(target.place, { tab: target.tab });
      assert.equal(`https://tapi.app${publicPath(router.nav)}`, url);
    }
    assert.equal(publicPath(new Router().nav), '');
    const id = '0b9f1f64-5717-4562-b3fc-2c963f66afa6';
    assert.deepEqual(targetOf(link(`tapi://v/${id}`), false)?.place, { name: 'guest.venue', params: { venueId: id } });
  });

  test('a coupon is something else for the guest and for the staff', async () => {
    const guest = shell();
    guest.worlds.setSession(session({}));
    assert.equal(await openTarget(guest.worlds, link('tapi://k/abcDEF123')), 'opened');
    assert.equal(guest.router.screen.name, 'guest.coupons');
    const staff = shell();
    const opening = openTarget(staff.worlds, link('tapi://k/abcDEF123'));
    staff.worlds.setSession(session({ hasVenues: true }));
    assert.equal(await opening, 'opened');
    assert.equal(staff.router.screen.name, 'biz.redeem');
    assert.deepEqual(staff.router.screen.params, { code: 'abcDEF123' });
  });

  test('notifications are checked before use', () => {
    assert.deepEqual(readAppLink({ to: 'venue', venueId: 'a' }), { to: 'venue', venueId: 'a' });
    for (const wrong of [null, 'venue', {}, { to: 'gone' }, { to: 'toString' }, { to: 'venue' }, { to: 'booking', bookingId: 7 }, { to: 'room', roomId: '' }]) {
      assert.equal(readAppLink(wrong), null);
    }
  });

  test('every kind of notification has a place', async () => {
    const all: AppLink[] = [
      { to: 'venue', venueId: 'v' }, { to: 'event', eventId: 'e' }, { to: 'city' }, { to: 'points' }, { to: 'coupons' }, { to: 'claim', claimId: 'c' },
      { to: 'booking', bookingId: 'b' }, { to: 'inbox' }, { to: 'room', roomId: 'r' }, { to: 'talk', talkId: 't' }, { to: 'friends' },
      { to: 'biz_bookings', venueId: 'v', date: '2027-01-05', bookingId: 'b' }, { to: 'biz_today', venueId: 'v' }, { to: 'biz_reviews', venueId: 'v' }, { to: 'biz_letters', venueId: 'v' }, { to: 'letters', venueId: 'v' },
      { to: 'biz_team', venueId: 'v' }, { to: 'biz_plan', venueId: 'v' }, { to: 'biz_stands', venueId: 'v' }, { to: 'biz_results', venueId: 'v' }, { to: 'biz_settings', venueId: 'v' },
      { to: 'biz_venue', venueId: 'v' }, { to: 'admin_queue' },
    ];
    const { worlds, router } = shell();
    worlds.setSession(session({ hasVenues: true, isAdmin: true }));
    for (const to of all) {
      assert.equal(await openTarget(worlds, { from: 'notification', link: to }), 'opened', to.to);
      assert.equal(router.nav.sheets.length, 0);
    }
    assert.equal(worlds.venueId(), 'v');
  });

  test('cold start: a business link waits for the session', async () => {
    const { worlds, router } = shell();
    const opening = openTarget(worlds, { from: 'notification', link: { to: 'biz_bookings', venueId: 'v9', date: '2027-01-05', bookingId: 'b' } });
    await tick();
    assert.equal(router.screen.name, 'guest.city');
    worlds.setSession(session({ hasVenues: true }));
    assert.equal(await opening, 'opened');
    assert.equal(router.screen.name, 'biz.bookings');
    assert.deepEqual(router.screen.params, { date: '2027-01-05', bookingId: 'b' });
    assert.equal(worlds.venueId(), 'v9');
  });

  test('no access: refused, signed out: asked to sign in', async () => {
    const { worlds, router, sheets } = shell();
    worlds.setSession(session({}));
    assert.equal(await openTarget(worlds, { from: 'notification', link: { to: 'admin_queue' } }), 'refused');
    assert.equal(router.world, 'guest');
    worlds.setSession(session(null));
    const opening = openTarget(worlds, { from: 'notification', link: { to: 'admin_queue' } });
    await tick();
    assert.equal(router.nav.sheets[0]?.sheet, 'sign-in');
    sheets.close(router.nav.sheets[0]?.key ?? '', true);
    await tick();
    worlds.setSession(session({ isAdmin: true }));
    assert.equal(await opening, 'opened');
    assert.equal(router.screen.name, 'admin.queue');
    assert.equal(await openTarget(worlds, link('https://example.com/')), 'foreign');
  });
});

describe('people in the demo', () => {
  function demo(mode: Api['mode']) {
    const accounts: string[] = [];
    let now: string | null = null;
    const api = {
      mode,
      auth: {
        signOut: async () => void (now = null),
        sendCode: async () => ({ resendAt: '', shownCode: '123456' }),
        verifyCode: async (email: string) => {
          if (!accounts.includes(email)) accounts.push(email);
          now = email;
          return { personId: email };
        },
      },
      call: async () => {
        const full = session({ id: now ?? '', isAdmin: now === SAMPLE_OWNER });
        return { ...full, me: full.me && { ...full.me, email: now ?? '' } };
      },
    } as unknown as Api;
    return { api, accounts, who: () => now };
  }

  test('does not exist in the live app', () => {
    assert.equal(DemoPeople.of(demo('live').api, memory()), null);
  });

  test('picking a guest signs in the guest alone, and the sample owner stays on the list', async () => {
    const { api, accounts, who } = demo('demo');
    const people = DemoPeople.of(api, memory());
    const guest = people?.list().find(({ role }) => role === 'guest');
    assert.ok(people && guest);
    await people.switchTo(guest);
    assert.equal(who(), guest.email);
    assert.equal(accounts.length, 1);
    assert.deepEqual(people.list().map(({ role }) => role), ['guest', 'owner']);
  });

  test('a real address takes the place of the sample one', () => {
    const store = memory();
    const people = DemoPeople.of(demo('demo').api, store);
    people?.notice(session({ id: 'jan', isAdmin: true }));
    assert.equal(DemoPeople.of(demo('demo').api, store)?.list()[0]?.email, 'jan@example.com');
  });
});
