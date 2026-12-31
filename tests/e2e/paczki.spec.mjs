/**
 * Every screen lies in a pack of its own and is opened only when somebody goes there. So here somebody goes
 * everywhere: every tab of the three worlds with a finger, then every other screen and every sheet the router
 * knows. A new one is found by itself; one that needs parameters asks for them below.
 */
import { ask, check, enter, expect, place, top } from './journeys/lib.mjs';
import { DOORS, free, OVER, paramsOf, real, ROUTES, SHEETS, worldOf, WORLDS } from './journeys/places.mjs';

/** The panel of the person: a tab that opens a sheet over the screen it was called from. */
const PANEL = 'guest.me';
const panel = (h) => h.page.locator('[role=dialog][data-sheet=me]');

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
        const door = await h.page.locator('.nav button').nth(i).getAttribute('data-tab');
        const name = door === PANEL ? PANEL : await place(h);
        await stands(h, name === PANEL ? panel(h) : top(h), name);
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
      if (params[name] === null) continue;
      if (!params[name] && !free(ROUTES[name])) throw new Error(`${name}: dopisz parametry w paramsOf()`);
      await h.page.evaluate(([to, given]) => globalThis.__shell.router.open({ name: to, params: given }), [name, params[name] ?? {}]);
      if (name !== PANEL) await expect.poll(() => place(h), { message: name }).toBe(name);
      await h.wait(500);
      await stands(h, name === PANEL ? panel(h) : top(h), name);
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
check('każdy arkusz otwiera się i zamyka w każdym świecie', {}, async (h) => {
  const params = paramsOf(await real(h));
  const names = Object.keys(SHEETS).filter((name) => !DOORS.includes(name));
  expect(names.length).toBeGreaterThan(8);
  for (const world of WORLDS) {
    await enter(h, world);
    // The shell's own open over any world, the others over the one they were made for.
    for (const name of names) {
      if (params[name] === null || (worldOf(name) ?? world) !== world) continue;
      if (OVER[name]) {
        await h.page.evaluate(([to, given]) => globalThis.__shell.router.open({ name: to, params: given }), [OVER[name], params[OVER[name]]]);
        await stands(h, top(h), OVER[name]);
        await h.wait(700);
      }
      await sheet(h, name, params, world);
    }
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
