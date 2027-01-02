/**
 * The real interface on the real migrations: the app from src/view, built for the shim, held by a finger in Chromium.
 * Answers get lost on the way, sessions end, and what is on the screen has to agree with what is in the database.
 *
 *   TAPI_APP=1 npm test -- backend/aplikacja      about a minute
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { databaseFor, hasPostgres, prepareDatabase, startShim } from './shim.mjs';
import { ALWAYS, APPLY, GUEST_TERMS, MIGRATIONS, PIN, SUPABASE, address, dateIn, inDays, l10n, liveWorld } from './swiaty.mjs';

const DATABASE = databaseFor('aplikacja');
const ready = process.env.TAPI_APP && (await hasPostgres());

describe('the app on the database', { skip: ready ? false : 'only with TAPI_APP=1' }, () => {
  let shim;
  let world;
  let open;
  let expect;
  let closeBrowser;
  let folder;
  let view;
  let venueId;
  let code;
  let offerId;
  const phones = [];
  const call = async (who, method, args) => (await world.phone(who)).call(method, args);

  before(async () => {
    await prepareDatabase(DATABASE, [{ sql: SUPABASE }, ...MIGRATIONS]);
    shim = await startShim({ database: DATABASE, resendSeconds: 0 });
    world = await liveWorld(shim, { probing: false });
    for (const who of ['Ola', 'Bartek']) await call(who, 'profile.acceptTerms', { version: GUEST_TERMS, name: who, age16: true, offersConsent: false, locale: 'pl' });
    await world.makeAdmin('Ola');
    ({ id: venueId } = await call('Ola', 'biz.venues.create', { name: 'Kawiarnia Pod Dębem', kind: 'cafe', address: 'ul. Długa 1', ...PIN }));
    await call('Ola', 'biz.hours.save', { venueId, week: ALWAYS, exceptions: [] });
    await call('Ola', 'biz.venues.submit', { venueId, ...APPLY });
    const { items: [item] } = await call('Ola', 'admin.queue.list', { kinds: ['venue'] });
    await call('Ola', 'admin.queue.decide', { itemId: item.id, approve: true });
    await call('Ola', 'biz.plan.startTrial', { venueId });
    await call('Ola', 'biz.bookings.saveSettings', { venueId, settings: { enabled: true, slotMin: 30, seats: 20, stayMin: 90, maxParty: 8, leadMin: 0, autoConfirmUpTo: 8, hours: null } });
    ({ id: offerId } = await call('Ola', 'biz.offers.save', { venueId, publish: true, offer: { title: l10n('Ciastko do kawy'), terms: l10n(''), reward: { type: 'gift' }, cost: 50, stock: 5, perGuest: 1, validFrom: null, validTo: null, window: null, photo: null } }));
    ({ code } = (await call('Ola', 'biz.stands.list', { venueId })).stands[0]);

    ({ open, expect, closeBrowser } = await import(resolve('tests/e2e/harness.mjs')));
    folder = mkdtempSync(join(tmpdir(), 'tapi-app-'));
    view = join(folder, 'app.html');
    const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--dev', '--entry=tests/e2e/journeys/page.tsx', `--out=${view}`], {
      encoding: 'utf8', env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: shim.url, EXPO_PUBLIC_SUPABASE_KEY: shim.key },
    });
    assert.equal(built.status, 0, built.stdout + built.stderr);
  });
  after(async () => {
    for (const phone of phones) await phone.close().catch(() => {});
    await closeBrowser?.();
    await shim?.close();
    if (folder) rmSync(folder, { recursive: true, force: true });
  });

  /** A new phone. The browser may not ask this computer by itself, so the harness carries the questions. */
  async function phone() {
    const h = await open({ view, reducedMotion: true });
    phones.push(h);
    await h.page.context().route((url) => url.href.startsWith(shim.url), async (route) => {
      const response = await route.fetch().catch(() => null);
      await (response ? route.fulfill({ response }) : route.abort()).catch(() => {});
    });
    await h.restart('cold');
    await expect.poll(() => h.page.evaluate(() => globalThis.__shell?.data?.serverNow() !== undefined)).toBe(true);
    await expect(h.page.locator('.nav')).toBeVisible();
    h.errors.length = 0;
    return h;
  }
  const top = (h) => h.page.locator('.layer:not([data-away])').last();
  const go = async (h, name, params = {}, wait = 900) => {
    await h.page.evaluate(([to, given]) => globalThis.__shell.router.push(to, given), [name, params]);
    await h.wait(wait);
  };
  const press = async (h, name, wait = 700) => {
    await h.page.getByRole('button', { name }).last().click();
    await h.wait(wait);
  };
  async function typeCode(h, who) {
    await h.page.getByRole('textbox').last().fill(address(who));
    shim.codes.delete(address(who));
    await h.page.keyboard.press('Enter');
    await expect.poll(() => shim.codes.has(address(who))).toBe(true);
    await h.wait(700);
    await h.page.keyboard.type(shim.codes.get(address(who)), { delay: 40 });
  }
  const of = (who, table) => shim.sql(`select x.* from public.${table} x join auth.users u on u.id = x.user_id where u.email = $1`, [address(who)]);

  test('a stranger scans the stand, signs in on the way, takes a coupon and a table; every answer is lost once', async () => {
    shim.settings.tokenSeconds = 20;
    const h = await phone();
    await go(h, 'guest.stamp', { code, via: 'link' });
    await press(h, 'Zbierz');
    await typeCode(h, 'Nowa');
    await expect(h.page.getByText('Mam skończone 16 lat')).toBeVisible();
    await h.page.getByRole('textbox').last().fill('Nowa');
    await h.page.getByText('Mam skończone 16 lat').click();
    await h.page.getByText('Akceptuję regulamin').click();
    shim.fail({ match: 'api_tap_check_in', drop: 'after' });
    await press(h, 'Wchodzę');
    await expect(top(h).getByText('pierwszy raz')).toBeVisible();
    assert.deepEqual((await of('Nowa', 'taps')).map(({ earned }) => earned), ['100']);
    await press(h, 'Dalej');

    await go(h, 'guest.venue', { venueId });
    shim.fail({ match: 'api_coupons_claim', drop: 'after' });
    const stub = top(h).locator(`[data-morph="offer-${offerId}"] .kupon-stub`);
    await stub.scrollIntoViewIfNeeded();
    await h.drag(stub, [80, 0], { ms: 300, rest: 80 });
    await expect(top(h).getByText('Pokaż obsłudze').first()).toBeVisible();
    const claims = await of('Nowa', 'claims');
    assert.equal(claims.length, 1);
    await expect(top(h).getByText('Miłego!')).toHaveCount(0);
    await call('Ola', 'biz.redeem.confirm', { venueId, claimId: claims[0].id });
    await expect(top(h).getByText('Miłego!')).toBeVisible();

    await go(h, 'guest.venue', { venueId });
    await h.tap(top(h).locator('.l-cta'));
    await h.wait(700);
    const tomorrow = new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${dateIn(1)}T12:00:00Z`));
    await h.tap(h.page.getByRole('radio', { name: tomorrow }));
    await h.wait(700);
    await h.tap(h.page.locator('.b-hours .k-key').nth(1));
    shim.fail({ match: 'api_bookings_create', drop: 'after' });
    await h.tap(h.page.getByRole('button', { name: /^Zarezerwuj:/ }));
    await expect(top(h).locator('.b-state')).toHaveText('Przyjęta');
    assert.deepEqual((await of('Nowa', 'bookings')).map(({ status, date }) => [status, date]), [['confirmed', dateIn(1)]]);

    // Every session ends on the server. The screen with private things goes away, nothing pretends to be signed in.
    await shim.endSessions();
    shim.settings.tokenSeconds = 3600;
    await expect.poll(async () => {
      await h.page.evaluate(() => globalThis.__shell.data.call('points.get', {}).catch(() => null));
      return h.page.evaluate(() => globalThis.__shell.data.person);
    }, { timeout: 25_000 }).toBe(null);
    assert.deepEqual(h.errors, []);
  });

  test('every screen of the three worlds opens on answers of the database', async () => {
    // The test before has ended every session.
    for (const who of ['Ola', 'Bartek']) world.keep(who, await world.newPhone(who));
    const personId = world.ids.Bartek;
    const { id: planId } = await call('Ola', 'plans.save', { name: 'Sobota', request: { date: dateIn(1), from: '11:00', to: '18:00', moods: ['foodie'], pace: 'normal', budgetGrosze: null, start: null, seed: 1 }, stops: [{ type: 'venue', id: venueId }] });
    const { id: roomId } = await call('Ola', 'rooms.create', { name: 'Sylwester', startsAt: inDays(1) });
    const { id: eventId } = await call('Ola', 'biz.events.save', { venueId, event: { title: l10n('Winyle'), about: l10n('Gramy z płyt.'), kind: 'music', startsAt: inDays(2), endsAt: null, priceGrosze: 0, ticketUrl: null, cover: null } });
    const { id: bookingId } = await call('Bartek', 'bookings.create', { venueId, date: dateIn(2), time: '18:00', party: 2, name: 'Bartek' });
    await call('Bartek', 'tap.checkIn', { code });
    await call('Bartek', 'reviews.save', { venueId, stars: 5, text: 'Bardzo dobra kawa i spokój.' });
    const h = await phone();
    await go(h, 'guest.stamp', { code, via: 'link' });
    await press(h, 'Zbierz');
    await typeCode(h, 'Ola');
    await expect.poll(() => h.page.evaluate(() => globalThis.__shell.data.person)).not.toBe(null);
    await h.wait(700);
    const V = { venueId };
    const worlds = {
      guest: [['guest.venue', V], ['guest.menu', V], ['guest.reviews', V], ['guest.event', { eventId }], ['guest.events'], ['guest.bookings'], ['guest.coupons'], ['guest.points'], ['guest.visits'], ['guest.shop'], ['guest.surprise'], ['guest.saved'], ['guest.inbox'],
        ['guest.ranking'], ['guest.plans'], ['guest.plan', { planId }], ['guest.planner'], ['guest.room', { roomId }], ['guest.privacy'], ['guest.notifications'], ['guest.account'], ['guest.interests'], ['guest.settings'], ['guest.help']],
      biz: ['today', 'bookings', 'redeem', 'offers', 'venue', 'card', 'hours', 'menu', 'photos', 'preview', 'results', 'reviews', 'settings', 'stands', 'team', 'plan'].map((name) => [`biz.${name}`, V]),
      admin: [['admin.queue'], ['admin.audit'], ['admin.broadcasts'], ['admin.business'], ['admin.events'], ['admin.flags'], ['admin.goal'], ['admin.people'], ['admin.person', { personId }], ['admin.spots'], ['admin.stands'], ['admin.venue', V], ['admin.venues']],
    };
    const wrong = [];
    for (const [name, screens] of Object.entries(worlds)) {
      await h.page.evaluate((to) => globalThis.__shell.worlds.enter(to), name);
      await h.wait(900);
      for (const [screen, params] of screens) {
        const [before, errors] = [shim.log.length, h.errors.length];
        await go(h, screen, params, 450);
        const shown = await h.page.evaluate(() => globalThis.__shell.router.screen.name);
        const words = (await top(h).innerText()).replace(/\s+/g, ' ');
        if (shown !== screen) wrong.push(`${screen}: shows ${shown}`);
        if (words.length < 5 || /Nie weszło|Brak połączenia|undefined|NaN|Invalid/.test(words)) wrong.push(`${screen}: ${words.slice(0, 120)}`);
        wrong.push(...shim.log.slice(before).filter(({ status, path }) => status >= 400 && path.includes('/rpc/')).map(({ status, path }) => `${screen}: ${status} ${path}`));
        // Pictures live on http here; the app only takes them from https.
        wrong.push(...h.errors.slice(errors).filter((error) => !error.startsWith('Loading the image')).map((error) => `${screen}: ${error.slice(0, 200)}`));
      }
    }
    assert.deepEqual(wrong, []);
    assert.ok(bookingId);
  });
});
