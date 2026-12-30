/** A phone in the business world. The demo behind it is filled through its own API, never by hand. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { open } from '../harness.mjs';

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
    await build({ entryPoints: [join(ROOT, 'src/view/api/demo/testing.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', loader: { '.webp': 'dataurl' } });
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
    await h.page.locator('.nav button').filter({ hasText: { today: 'Dziś', bookings: 'Rezerwacje', redeem: 'Odbierz' }[at] }).click();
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
