/**
 * Every screen lies in a pack of its own and is opened only when somebody goes there. So here somebody goes
 * everywhere: every tab of the three worlds with a finger, then every other screen and every sheet the router
 * knows. A new one is found by itself; one that needs parameters asks for them below.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, check, enter, expect, place, top } from './journeys/lib.mjs';

const SHELL = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/view/shell');
/** The names listed in an interface, with what stands behind each. */
function listed(file, name) {
  const text = readFileSync(join(SHELL, file), 'utf8');
  const body = text.slice(text.indexOf(`export interface ${name} {`)).split('\n}')[0];
  return Object.fromEntries([...body.matchAll(/^ {2}'?([\w.-]+)'?: (.+);$/gm)].map(([, key, type]) => [key, type]));
}
const ROUTES = listed('routes.ts', 'RouteParams');
const SHEETS = listed('sheets.ts', 'SheetMap');
const WORLDS = ['guest', 'biz', 'admin'];

/** Things that exist in the demo, asked for the way the screens ask. */
async function real(h) {
  const get = async (method, args, pick) => {
    const done = await ask(h, method, args);
    if (!done.ok) throw new Error(`${method}: ${done.code} ${JSON.stringify(done.details)}`);
    const value = pick(Array.isArray(done.value) ? done.value : (done.value.items ?? done.value));
    if (value === undefined) throw new Error(`${method}: w pokazie nie ma czego otworzyć`);
    return value;
  };
  const venueId = 'v-zorzyk';
  const offer = await get('coupons.list', { claimable: true }, ([one]) => one);
  return {
    venueId,
    offer: { offerId: offer.id, venueId: offer.venue.id },
    claimId: await get('coupons.claim', { offerId: offer.id }, ({ id }) => id),
    eventId: await get('events.list', {}, ([one]) => one.id),
    bookingId: await get('bookings.mine', { when: 'past' }, ([one]) => one.id),
    planId: await get('plans.mine', {}, ([one]) => one.id),
    roomId: await get('rooms.mine', {}, ([one]) => one.id),
    personId: await get('admin.people.list', {}, ([one]) => one.id),
    storyVenueId: await get('stories.list', {}, ([one]) => one.venue.id),
  };
}

const paramsOf = (it) => ({
  'guest.venue': { venueId: it.venueId },
  'guest.menu': { venueId: it.venueId },
  'guest.reviews': { venueId: it.venueId },
  'guest.event': { eventId: it.eventId },
  'guest.stories': { venueId: it.storyVenueId },
  'guest.stamp': { code: 'BR7K2XQM', via: 'typed' },
  'guest.claim': { claimId: it.claimId },
  'guest.booking': { bookingId: it.bookingId },
  'guest.plan': { planId: it.planId },
  'guest.room': { roomId: it.roomId },
  'guest.invite': { kind: 'friend', code: 'NIEZNANY' },
  'admin.venue': { venueId: it.venueId },
  'admin.person': { personId: it.personId },
  'sign-in': { reason: 'points' },
  terms: { reason: 'points' },
  offer: it.offer,
  book: { venueId: it.venueId },
  report: { target: 'venue', targetId: it.venueId },
  legal: { doc: 'privacy', section: 'rozmowy' },
});
/** Every parameter in the type is optional. */
const free = (type) => !/\w: /.test(type.replace(/^\{ params: (.*); result: .*$/, '$1').replace(/\w+\?: [^;}]+/g, ''));

/** The screen came, not its placeholder and not the words for a broken one. */
async function stands(h, layer, name) {
  await expect(layer, name).toBeVisible();
  await expect(layer.locator('.stand-in'), `${name}: stoi zastępczy ekran`).toHaveCount(0);
  await expect.poll(async () => (await layer.innerText()).trim().length + (await layer.locator('svg, img, canvas, input').count()), { message: `${name} jest pusty` }).toBeGreaterThan(0);
  expect(h.errors, name).toEqual([]);
}

/** A web view without the parts of the browser that came after iOS 16. */
const old = async (h) => {
  await h.page.addInitScript(() => {
    delete globalThis.DecompressionStream;
    delete Uint8Array.fromBase64;
  });
  await h.page.reload({ waitUntil: 'load' });
  await h.page.locator('.nav').waitFor();
};

for (const [phone, prepare] of [['nowy telefon', null], ['telefon bez DecompressionStream', old]]) {
  for (const world of WORLDS) {
    check(`${phone}: każda zakładka świata ${world} otwiera się od palca`, { world }, async (h) => {
      await prepare?.(h);
      await enter(h, world);
      const tabs = await h.page.locator('.nav button').count();
      expect(tabs).toBeGreaterThanOrEqual(5);
      const seen = new Set();
      for (let i = 0; i < tabs; i++) {
        await h.tap(h.page.locator('.nav button').nth(i));
        await h.wait(700);
        const name = await place(h);
        await stands(h, top(h), name);
        seen.add(name);
      }
      expect(seen.size).toBeGreaterThanOrEqual(5);
    });
  }
}

for (const world of WORLDS) {
  check(`każdy ekran świata ${world} otwiera się ze swojej paczki`, { world, ...(world === 'admin' ? { venue: null } : {}) }, async (h) => {
    const params = paramsOf(await real(h));
    const names = Object.keys(ROUTES).filter((name) => name.startsWith(`${world}.`));
    expect(names.length).toBeGreaterThan(5);
    await enter(h, world);
    for (const name of names) {
      if (!params[name] && !free(ROUTES[name])) throw new Error(`${name}: dopisz parametry w paramsOf()`);
      await h.page.evaluate(([to, given]) => globalThis.__shell.router.open({ name: to, params: given }), [name, params[name] ?? {}]);
      await expect.poll(() => place(h), { message: name }).toBe(name);
      await h.wait(500);
      await stands(h, top(h), name);
    }
  });
}

async function sheet(h, name, params, where) {
  if (!params[name] && !free(SHEETS[name])) throw new Error(`${name}: dopisz parametry w paramsOf()`);
  const key = await h.page.evaluate(([to, given]) => globalThis.__shell.sheets.open(to, given), [name, params[name] ?? {}]);
  await stands(h, h.page.locator('[role=dialog]').last(), `${where}: ${name}`);
  await h.wait(350);
  await h.page.evaluate((it) => globalThis.__shell.sheets.close(it), key);
  await expect(h.page.locator('[role=dialog]'), `${where}: ${name} nie zniknął`).toHaveCount(0);
}
/** For somebody signed in there is nothing to do here: these two answer and close by themselves. */
const DOORS = ['sign-in', 'terms'];

check('każdy arkusz otwiera się i zamyka w każdym świecie', {}, async (h) => {
  const params = paramsOf(await real(h));
  const names = Object.keys(SHEETS).filter((name) => !DOORS.includes(name));
  expect(names.length).toBeGreaterThan(8);
  for (const world of WORLDS) {
    await enter(h, world);
    for (const name of names) await sheet(h, name, params, world);
  }
});

check('logowanie i zgody otwierają się temu, kto ich jeszcze nie ma', { world: 'guest', venue: null }, async (h) => {
  const params = paramsOf({});
  await h.page.evaluate(() => globalThis.__shell.data.engine.auth.signOut());
  await h.wait(600);
  await sheet(h, 'sign-in', params, 'bez konta');
  await h.page.evaluate(async () => {
    const { data } = globalThis.__shell;
    const { shownCode } = await data.engine.auth.sendCode('ktos.nowy@example.com', 'pl');
    await data.engine.auth.verifyCode('ktos.nowy@example.com', shownCode);
  });
  await h.wait(600);
  await sheet(h, 'terms', params, 'nowe konto');
});
