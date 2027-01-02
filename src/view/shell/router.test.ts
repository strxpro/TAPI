import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HistorySync, Router, screenOn, tabShown, wayBack, type HistoryPort, type Nav } from './router';
import { TABS, type Tab } from './routes';
import { Sheets } from './sheets';

const names = (router: Router) => router.nav.stacks[router.tab].map(({ name }) => name);
const rect = { x: 10, y: 20, width: 300, height: 200 };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('router', () => {
  test('each tab keeps its own stack and scroll', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    router.keepScroll(router.screen.key, 420.4);
    const { key } = router.screen;
    router.select('guest.map');
    assert.deepEqual(names(router), ['guest.map']);
    router.select('guest.city');
    assert.deepEqual(names(router), ['guest.city', 'guest.venue']);
    assert.equal(router.screen.key, key);
    assert.equal(router.scrollOf(key), 420);
  });

  test('tapping the open tab: to its beginning, then reselect', () => {
    const router = new Router();
    const reselected: Tab[] = [];
    router.onReselect((tab) => reselected.push(tab));
    router.push('guest.venue', { venueId: 'a' });
    router.push('guest.menu', { venueId: 'a' });
    router.select('guest.city');
    assert.deepEqual(names(router), ['guest.city']);
    assert.deepEqual(reselected, []);
    router.select('guest.city');
    assert.deepEqual(reselected, ['guest.city']);
  });

  test('a double tap opens a screen once', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    router.push('guest.venue', { venueId: 'a' });
    router.push('guest.venue', { venueId: 'b' });
    assert.deepEqual(names(router), ['guest.city', 'guest.venue', 'guest.venue']);
  });

  test('replace leaves nothing to go back to, pop goes over several', () => {
    const router = new Router();
    router.push('guest.planner');
    router.push('guest.plan', { planId: '1' });
    router.replace('guest.plan', { planId: '2' });
    assert.deepEqual(router.screen.params, { planId: '2' });
    router.push('guest.venue', { venueId: 'a' });
    router.pop(3);
    assert.deepEqual(names(router), ['guest.city']);
    router.pop();
    assert.deepEqual(names(router), ['guest.city']);
  });

  test('a screen of another world is a mistake, not a silent jump', () => {
    assert.throws(() => new Router().push('admin.audit', {}), /another world/);
  });

  test('back order: sheets, screens, tab root, first tab, leave', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'city' });
    router.select('guest.crew');
    router.push('guest.bookings');
    router.push('guest.booking', { bookingId: '1' });
    router.openSheet('report', {}, { restore: true });
    router.openSheet('language', {}, { restore: true });
    const steps = [];
    for (let step = router.back(); step; step = router.back()) steps.push(`${step}:${router.screen.name}`);
    assert.deepEqual(steps, [
      'sheet:guest.booking', 'sheet:guest.booking', 'screen:guest.bookings', 'screen:guest.crew', 'tab:guest.venue', 'screen:guest.city',
    ]);
    assert.equal(router.back(), null);
    assert.equal(wayBack(router.nav).length, 1);
  });

  test('„Profil” is the panel over the tab on screen, and what it opens leads back to it', () => {
    const router = new Router();
    let again = 0;
    router.onReselect(() => (again += 1));
    router.select('guest.crew');
    router.openSheet('language', {}, { restore: true });
    router.select('guest.me');
    assert.deepEqual([router.tab, router.nav.sheets.map(({ sheet }) => sheet)], ['guest.crew', ['me']]);
    router.select('guest.me');
    assert.equal(again, 1);
    router.push('guest.settings');
    assert.deepEqual([names(router), router.nav.sheets.length], [['guest.crew', 'guest.settings'], 0]);
    router.push('guest.privacy');
    router.pop(2);
    assert.deepEqual([names(router), router.nav.sheets.map(({ sheet }) => sheet)], [['guest.crew'], ['me']]);
    assert.equal(router.back(), 'sheet');
    assert.equal(router.screen.name, 'guest.crew');
  });

  test('what the panel has opened belongs to „Profil”: the menu says so, and no other tab keeps it', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'city' });
    router.select('guest.me');
    router.push('guest.bookings');
    router.push('guest.booking', { bookingId: '1' });
    assert.deepEqual([router.tab, tabShown(router.nav)], ['guest.city', 'guest.me']);
    let again = 0;
    router.onReselect(() => (again += 1));
    router.select('guest.me');
    assert.deepEqual([names(router), router.nav.sheets.map(({ sheet }) => sheet), again], [['guest.city', 'guest.venue'], ['me'], 1]);
    router.push('guest.booking', { bookingId: '1' });
    router.select('guest.city');
    assert.deepEqual([names(router), tabShown(router.nav), router.nav.sheets.length], [['guest.city', 'guest.venue'], 'guest.city', 0]);
    router.select('guest.me');
    router.push('guest.booking', { bookingId: '1' });
    router.select('guest.crew');
    assert.equal(tabShown(router.nav), 'guest.crew');
    router.select('guest.city');
    assert.deepEqual(names(router), ['guest.city', 'guest.venue']);
  });

  test('words that nobody has saved wait in „Profil” when another tab is opened', () => {
    const router = new Router();
    router.select('guest.me');
    router.push('guest.account');
    let asked = 0;
    router.block(router.screen.key, () => Boolean(++asked));
    router.select('guest.crew');
    router.select('guest.city');
    assert.deepEqual([names(router), tabShown(router.nav), asked], [['guest.city', 'guest.account'], 'guest.me', 0]);
    router.select('guest.city');
    router.select('guest.me');
    assert.deepEqual([names(router), asked], [['guest.city', 'guest.account'], 2]);
  });

  test('what is touched in the panel over a venue opens in the city and leads back to the panel', () => {
    const router = new Router({ world: 'biz' });
    router.openSheet('me', {}, { restore: true });
    assert.throws(() => router.push('admin.audit', {}), /another world/);
    router.push('guest.inbox');
    assert.deepEqual([router.world, names(router), router.nav.sheets.length], ['guest', ['guest.city', 'guest.inbox'], 0]);
    router.back();
    assert.deepEqual([names(router), router.nav.sheets.map(({ sheet }) => sheet)], [['guest.city'], ['me']]);
    router.enter('biz');
    assert.equal(router.screen.name, 'biz.today');
  });

  test('a screen that takes the place of one opened from the panel leads back to the panel too', () => {
    const router = new Router();
    router.openSheet('me', {}, { restore: true });
    router.push('guest.inbox');
    router.replace('guest.plan', { planId: '2' });
    assert.deepEqual([names(router), router.nav.sheets.length], [['guest.city', 'guest.plan'], 0]);
    router.back();
    assert.deepEqual([names(router), router.nav.sheets.map(({ sheet }) => sheet)], [['guest.city'], ['me']]);
  });

  test('a tab of the city is reached from the panel over a venue as well', () => {
    const router = new Router({ world: 'biz' });
    router.openSheet('me', {}, { restore: true });
    router.select('guest.tap');
    assert.deepEqual([router.world, router.tab, router.nav.sheets.length], ['guest', 'guest.tap', 0]);
    router.enter('biz');
    assert.throws(() => router.select('guest.tap'), /another world/);
  });
  test('a link to the profile opens the panel, from another world too', () => {
    const router = new Router({ world: 'biz' });
    router.open({ name: 'guest.me', params: {} });
    assert.deepEqual([router.world, router.tab, router.nav.sheets[0]?.sheet], ['guest', 'guest.city', 'me']);
    const old = JSON.parse(router.save()) as { nav: Nav };
    old.nav.tabs.guest = 'guest.me';
    assert.equal(new Router({ saved: JSON.stringify(old) }).tab, 'guest.city');
  });

  test('unsaved changes stop every way back', () => {
    const router = new Router({ world: 'biz' });
    router.push('biz.offer-edit', {});
    let asked = 0;
    const free = router.block(router.screen.key, () => Boolean(++asked));
    assert.equal(router.back(), 'blocked');
    assert.equal(router.beginBack('screen'), null);
    assert.equal(asked, 1);
    // A touch of the open tab goes back too: to its first screen.
    router.select(router.tab);
    assert.equal(router.screen.name, 'biz.offer-edit');
    assert.equal(asked, 2);
    free();
    assert.equal(router.back(), 'screen');
  });

  test('a link opens over what was in that tab, and not twice', () => {
    const router = new Router();
    router.select('guest.crew');
    router.push('guest.settings');
    router.select('guest.map');
    const booking = { name: 'guest.booking', params: { bookingId: '7' } } as const;
    router.open(booking, { tab: 'guest.crew' });
    assert.equal(router.tab, 'guest.crew');
    assert.deepEqual(names(router), ['guest.crew', 'guest.settings', 'guest.booking']);
    router.open(booking, { tab: 'guest.crew' });
    assert.equal(names(router).length, 3);
    const root = router.nav.stacks['guest.map'][0]?.key;
    router.open({ name: 'guest.map', params: { venueId: 'a' } });
    assert.deepEqual(router.screen.params, { venueId: 'a' });
    assert.equal(router.screen.key, root);
  });
});

describe('transitions', () => {
  test('morph carries the element there and back', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' }, { morph: { id: 'venue-a', rect } });
    const there = router.snapshot().transition;
    assert.deepEqual(there?.motion, { kind: 'morph', id: 'venue-a', rect });
    assert.equal(there?.direction, 'forward');
    router.settle(there?.id ?? 0);
    assert.equal(router.snapshot().transition, null);
    router.back();
    const back = router.snapshot().transition;
    assert.equal(back?.motion.kind, 'morph');
    assert.equal(back?.direction, 'back');
  });

  test('tabs do not move, worlds flood from the touched point', () => {
    const router = new Router();
    router.select('guest.map');
    assert.equal(router.snapshot().transition, null);
    router.enter('admin', { x: 200, y: 640 });
    assert.deepEqual(router.snapshot().transition?.motion, { kind: 'flood', origin: { x: 200, y: 640 } });
    router.enter('guest');
    assert.equal(router.tab, 'guest.map');
  });

  test('a finger decides: cancel changes nothing, commit pops', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    const cancelled = router.beginBack('screen');
    cancelled?.move(0.3);
    assert.equal(router.progress(), 0.3);
    assert.equal(router.screen.name, 'guest.venue');
    assert.equal(cancelled?.release(), 0);
    assert.equal(router.screen.name, 'guest.venue');
    assert.equal(router.snapshot().transition?.target, 0);
    router.settle(cancelled?.id ?? 0);

    const flick = router.beginBack('screen');
    flick?.move(0.2);
    assert.equal(flick?.release({ velocity: 3 }), 1);
    assert.equal(router.screen.name, 'guest.city');
    assert.equal(router.beginBack('screen'), null);
  });

  test('a screen pushed aside asks the same question as the arrow, and only when it is let go far enough', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    router.settle(router.snapshot().transition?.id ?? 0);
    let asked = 0;
    let lost = true;
    router.block(router.screen.key, () => (asked += 1) > 0 && lost);
    assert.equal(router.beginBack('screen'), null);
    const near = router.beginBack('screen', true);
    assert.equal(near?.motion.kind, 'slide');
    assert.equal(near?.release({ to: 0 }), 0);
    assert.equal(asked, 0);
    router.settle(near?.id ?? 0);
    const far = router.beginBack('screen', true);
    assert.equal(far?.release({ to: 1 }), 0);
    assert.equal(asked, 1);
    assert.equal(router.screen.name, 'guest.venue');
    router.settle(far?.id ?? 0);
    lost = false;
    assert.equal(router.beginBack('screen', true)?.release({ to: 1 }), 1);
    assert.equal(router.screen.name, 'guest.city');
  });

  test('a moving screen can be caught and sent the other way', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    router.back();
    const id = router.snapshot().transition?.id ?? 0;
    router.setProgress(id, 0.6);
    const caught = router.grab();
    assert.equal(caught?.progress, 0.6);
    router.settle(id);
    assert.equal(router.snapshot().transition?.phase, 'hold', 'a late report of the animation must not end it');
    caught?.move(0.1);
    caught?.release();
    assert.equal(router.screen.name, 'guest.venue');
  });

  test('something else happens under the finger: the gesture is dead', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    const gesture = router.beginBack('screen');
    router.select('guest.map');
    assert.equal(gesture?.move(0.9), false);
    gesture?.release({ to: 1 });
    assert.equal(router.tab, 'guest.map');
    assert.equal(router.nav.stacks['guest.city'].length, 2);
  });

  test('new parameters during a gesture are not lost', () => {
    const router = new Router({ world: 'biz' });
    router.push('biz.reviews');
    router.settle(router.snapshot().transition?.id ?? 0);
    const root = router.nav.stacks['biz.today'][0]?.key ?? '';
    router.select('biz.bookings');
    const { key } = router.screen;
    router.push('biz.booking-settings');
    const gesture = router.beginBack('screen');
    router.setParams<'biz.bookings'>(key, { date: '2027-01-05' });
    gesture?.release({ to: 1 });
    assert.deepEqual(router.screen.params, { date: '2027-01-05' });
    assert.ok(root);
  });
});

describe('sheets', () => {
  test('answers, dismissals and layers', async () => {
    const router = new Router();
    const sheets = new Sheets(router);
    const answered = sheets.ask('book', { venueId: 'a' });
    const key = router.nav.sheets[0]?.key ?? '';
    sheets.open('language');
    assert.equal(router.nav.sheets.length, 2);
    sheets.close(key, { bookingId: '9' });
    assert.deepEqual(await answered, { bookingId: '9' });
    assert.equal(router.nav.sheets.length, 0);

    const dismissed = sheets.ask('type-code', {});
    router.settle(router.snapshot().transition?.id ?? 0);
    router.back();
    router.settle(router.snapshot().transition?.id ?? 0);
    assert.equal(await dismissed, undefined);
  });

  test('a sheet caught while it was closing has not been dismissed', async () => {
    const router = new Router();
    const sheets = new Sheets(router);
    let result: unknown = 'waiting';
    void sheets.ask('type-code', {}).then((value) => (result = value));
    router.back();
    const caught = router.grab();
    caught?.move(0.1);
    caught?.release();
    router.settle(caught?.id ?? 0);
    await tick();
    assert.equal(result, 'waiting');
    sheets.close(router.nav.sheets[0]?.key ?? '', { code: 'BR7K2XQM' });
    await tick();
    assert.deepEqual(result, { code: 'BR7K2XQM' });
  });

  test('going to a screen closes them', () => {
    const router = new Router();
    new Sheets(router).open('search');
    router.push('guest.venue', { venueId: 'a' });
    assert.equal(router.nav.sheets.length, 0);
    assert.equal(router.back(), 'screen');
  });
});

describe('memory', () => {
  test('comes back to the same picture', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    router.keepScroll(router.screen.key, 300);
    router.openSheet('sign-in', { reason: 'coupon' }, { restore: true });
    router.openSheet('type-code', {}, { restore: false });
    const again = new Router({ saved: router.save() });
    assert.deepEqual(again.screen, router.screen);
    assert.equal(again.scrollOf(router.screen.key), 300);
    assert.deepEqual(again.nav.sheets.map(({ sheet }) => sheet), ['sign-in']);
    again.push('guest.menu', { venueId: 'a' });
    const keys = Object.values(again.nav.stacks).flat().map(({ key }) => key);
    assert.equal(new Set(keys).size, keys.length);
  });

  test('scroll of closed screens is not kept for ever', () => {
    const router = new Router();
    router.push('guest.venue', { venueId: 'a' });
    const { key } = router.screen;
    router.keepScroll(key, 300);
    router.back();
    assert.ok(!router.save().includes(`"${key}"`));
  });

  test('anything broken or foreign starts from the beginning', () => {
    const good = JSON.parse(new Router().save()) as { nav: Nav };
    const wrong = { ...good, nav: { ...good.nav, tabs: { ...good.nav.tabs, guest: 'guest.gone' } } };
    for (const saved of ['', 'x', 'null', '{}', '{"v":99}', JSON.stringify(wrong)]) {
      assert.equal(new Router({ saved }).screen.name, 'guest.city');
    }
    assert.equal(Object.values(TABS).flat().length, 15);
  });

  test('signing out empties everything', () => {
    const router = new Router({ world: 'biz' });
    router.push('biz.team');
    router.enter('guest');
    router.select('guest.crew');
    router.push('guest.points');
    router.reset();
    assert.equal(router.screen.name, 'guest.crew');
    assert.equal(router.nav.stacks['biz.today'].length, 1);
  });
});

/** Works like the browser's: `go` answers later, a push cuts off what was ahead. */
class FakeHistory implements HistoryPort {
  entries: { state: unknown; url: string }[] = [{ state: null, url: '/' }];
  at = 0;
  #listener: (state: unknown, animated: boolean) => void = () => {};
  state = () => this.entries[this.at]?.state;
  push(state: unknown, url: string) {
    this.entries = [...this.entries.slice(0, this.at + 1), { state, url }];
    this.at += 1;
  }
  replace(state: unknown, url: string) {
    this.entries[this.at] = { state, url };
  }
  go(delta: number) {
    setTimeout(() => {
      const next = this.at + delta;
      if (!this.entries[next]) return;
      this.at = next;
      this.#listener(this.state(), false);
    });
  }
  listen(listener: (state: unknown, animated: boolean) => void) {
    this.#listener = listener;
    return () => (this.#listener = () => {});
  }
  get url() {
    return this.entries[this.at]?.url;
  }
}
const urlOf = (nav: Nav) => `#${screenOn(nav).name}${nav.sheets.length}`;

describe('browser history', () => {
  const start = (saved?: string, port = new FakeHistory()) => {
    const router = new Router({ saved: saved ?? null });
    return { router, port, sync: new HistorySync(router, port, urlOf) };
  };

  test('the back button follows the back order', async () => {
    const { router, port } = start();
    router.push('guest.venue', { venueId: 'a' });
    router.select('guest.crew');
    router.openSheet('language', {}, { restore: true });
    assert.equal(port.at, 3);
    const seen = [];
    while (port.at > 0) {
      port.go(-1);
      await tick();
      seen.push(port.url);
    }
    assert.deepEqual(seen, ['#guest.crew0', '#guest.venue0', '#guest.city0']);
    assert.equal(router.back(), null);
  });

  test('our own back moves the browser, also several times at once', async () => {
    const { router, port } = start();
    router.push('guest.venue', { venueId: 'a' });
    router.push('guest.menu', { venueId: 'a' });
    router.back();
    router.back();
    router.push('guest.event', { eventId: 'e' });
    await tick();
    await tick();
    assert.equal(port.at, 1);
    assert.equal(port.url, '#guest.event0');
  });

  test('forward comes back to the screen that was closed', async () => {
    const { router, port } = start();
    router.push('guest.venue', { venueId: 'a' });
    const { key } = router.screen;
    port.go(-1);
    await tick();
    assert.equal(router.screen.name, 'guest.city');
    port.go(1);
    await tick();
    assert.equal(router.screen.key, key);
    assert.equal(port.at, 1);
  });

  test('forward after signing out shows nothing of the previous person', async () => {
    const { router, port, sync } = start();
    router.push('guest.points');
    router.reset();
    sync.forget();
    await tick();
    assert.equal(port.at, 0);
    port.go(1);
    await tick();
    assert.equal(router.screen.name, 'guest.city');
  });

  test('a reload in the middle keeps the way back', async () => {
    const { router, port, sync } = start();
    router.push('guest.venue', { venueId: 'a' });
    router.push('guest.menu', { venueId: 'a' });
    sync.stop();
    const again = start(router.save(), port);
    assert.equal(port.at, 2);
    port.go(-1);
    await tick();
    assert.equal(again.router.screen.name, 'guest.venue');
    port.go(-1);
    await tick();
    assert.equal(again.router.screen.name, 'guest.city');
  });

  test('unsaved changes: the browser is put back', async () => {
    const { router, port } = start();
    router.push('guest.planner');
    router.block(router.screen.key, () => true);
    port.go(-1);
    await tick();
    assert.equal(router.screen.name, 'guest.planner');
    assert.equal(port.at, 1);
  });

  test('a gesture that is not decided does not touch the address', async () => {
    const { router, port } = start();
    router.push('guest.venue', { venueId: 'a' });
    const gesture = router.beginBack('screen');
    gesture?.move(0.4);
    assert.equal(port.at, 1);
    gesture?.release({ to: 1 });
    await tick();
    assert.equal(port.at, 0);
  });
});
