/** One phone, three worlds: the whole app on the demo engine. The person is Hanka: a guest, the owner of Zorzyk and the admin. */
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTIFACTS, expect } from '../harness.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
if (!process.env.TAPI_BIZ_VIEW) {
  const file = join(ARTIFACTS, `journeys-${process.pid}.html`);
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/journeys/page.tsx', `--out=${file}`], { cwd: ROOT, encoding: 'utf8' });
  if (built.status) throw new Error(built.stdout + built.stderr);
  process.env.TAPI_BIZ_VIEW = file;
}
// The view is chosen when that module loads.
export const { ask, check, faults, go, DAY } = await import('../biz-start/phone.mjs');
export { expect };

/** The screen on top, without those that wait under it. */
export const top = (h) => h.page.locator('.layer:not([data-away])').last();
export const place = (h) => h.page.evaluate(() => globalThis.__shell.router.screen.name);
export const tab = async (h, name) => {
  await h.tap(h.page.locator('.nav').getByText(name, { exact: true }));
  await h.wait(700);
};

/** To another world, without the walk through the doors. */
export async function enter(h, world) {
  await h.page.evaluate((to) => globalThis.__shell.worlds.enter(to), world);
  await expect.poll(() => h.page.evaluate(() => globalThis.__shell.router.world)).toBe(world);
  await h.wait(900);
}
