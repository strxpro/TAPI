/** A phone in the business world. The demo behind it is filled through its own API, never by hand. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { after, test as nodeTest } from 'node:test';
import { closeBrowser, open } from '../harness.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const folder = mkdtempSync(join(tmpdir(), 'tapi-biz-'));
let view = process.env.TAPI_BIZ_VIEW;
/** Our own page when the whole app is not asked for. */
function bizView() {
  if (view) return view;
  const file = join(folder, 'app.html');
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/biz-start/page.tsx', `--out=${file}`], { cwd: ROOT, encoding: 'utf8' });
  if (built.status !== 0) throw new Error(built.stdout + built.stderr);
  return (view = file);
}
let testing;
async function demoOf(date, time) {
  testing ??= (async () => {
    const outfile = join(folder, 'demo.mjs');
    await build({ entryPoints: [join(ROOT, 'src/view/api/demo/testing.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', loader: { '.webp': 'dataurl', '.avif': 'dataurl' } });
    return import(pathToFileURL(outfile).href);
  })();
  return (await testing).bench(date, time);
}

/** Wednesday, half past eleven in the morning: open, two bookings of the evening wait for an answer. */
export const DAY = '2027-01-13';
/**
 * @param options as in `open()`, and:
 *   `before(api, bench)`: what happened before the phone was taken in hand (the owner of Zorzyk is signed in),
 *   `starting`: somebody without a venue enters the business world,
 *   `venue`: whose panel is open, `world`, `at`: [name, params] of the place it opens in, `date`, `time`
 */
export async function phone({ before, venue = 'v-zorzyk', world = 'biz', at, date = DAY, time = '11:30', starting = false, storage = {}, boot = {}, ...options } = {}) {
  const demo = await demoOf(date, time);
  await demo.enter('Hanka');
  const extra = await before?.(demo.api, demo);
  const h = await open({
    view: bizView(),
    now: new Date(demo.now()).toISOString(),
    ...options,
    boot,
    storage: { ...Object.fromEntries(demo.storage), 'shell.world': world, ...(venue && { 'shell.venue': venue }), ...storage },
  });
  if (starting) {
    await h.page.locator('.nav').waitFor();
    await h.page.evaluate(() => void globalThis.__shell.worlds.enter('biz'));
  }
  await h.page.locator('.k-screen >> visible=true').first().waitFor();
  await h.wait(500);
  h.extra = extra;
  if (at) {
    await h.page.locator('.nav button').filter({ hasText: { today: 'Pulpit', bookings: 'Rezerwacje', redeem: 'Odbierz' }[at] }).click();
    await h.wait(700);
  }
  return h;
}
export const faults = (h, given) => h.page.evaluate((all) => { globalThis.__tapiFaults = all; }, given);
/** Opens a place of the panel that belongs to a button of another team. */
export const go = async (h, name, params = {}) => {
  await h.page.evaluate(([to, given]) => globalThis.__shell.router.push(to, given), [name, params]);
  await h.wait(700);
};

let registered = false;
/** Like `test` of the harness, on a phone from `phone()`. The name starts with the ids of docs/QA.md. */
export function check(name, options, body) {
  if (!registered) after(closeBrowser);
  registered = true;
  const { allowErrors = false, ...rest } = options;
  return nodeTest(name, { timeout: 90_000 }, async () => {
    const h = await phone(rest);
    try {
      await body(h);
      if (!allowErrors && h.errors.length) throw new Error(`Strona zgłosiła błędy:\n${h.errors.join('\n')}`);
    } catch (error) {
      error.message += `\n  zrzut: ${await h.shot(`BLAD-${name}`).catch(() => 'brak')}\n  błędy: ${h.errors.join('; ') || 'brak'}`;
      throw error;
    } finally {
      await h.close();
    }
  });
}
export const button = (h, name) => h.page.getByRole('button', { name, disabled: false }).last();
export const press = async (h, name) => { await button(h, name).click(); await h.wait(500); };
/** What the server really has, asked the same way the screens ask. */
export const ask = (h, method, args = {}) => h.page.evaluate(
  ([name, given]) => globalThis.__shell.data.engine.call(name, given).then((value) => ({ ok: true, value }), ({ code, details }) => ({ ok: false, code, details })),
  [method, args],
);

const OPEN = [{ open: '10:00', close: '20:00' }];
export const WEEK = { 1: OPEN, 2: OPEN, 3: OPEN, 4: OPEN, 5: OPEN, 6: OPEN, 7: OPEN };
/** Somebody new sends a venue to be checked. Ends as that person. */
export async function sent(api, demo, name = 'Baza Kotów') {
  await demo.enter('Nowy');
  const venue = await api.call('biz.venues.create', { name, kind: 'cafe', address: 'Józefa 12', lat: 50.051, lng: 19.945, week: WEEK });
  await api.call('biz.venues.submit', { venueId: venue.id, termsVersion: (await api.call('session.get')).terms.biz, phone: '600700800', message: 'To ja' });
  return venue.id;
}
/** …and the admin answers. */
export const answered = (approve) => async (api, demo) => {
  const id = await sent(api, demo);
  await demo.enter('Hanka');
  const { items } = await api.call('admin.queue.list', {});
  const item = items.find((one) => JSON.stringify(one).includes('Baza Kotów'));
  await api.call('admin.queue.decide', { itemId: item.id, approve, ...(!approve && { reason: 'wrong_data', text: 'Pod Józefa 12 jest pralnia.' }) });
  demo.pass(700_000);
  await demo.enter('Nowy');
  return id;
};
