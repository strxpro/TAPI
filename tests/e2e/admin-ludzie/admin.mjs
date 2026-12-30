/** Shared by the tests of people, business, content and the log: the view, the sign-in, small helpers. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect } from '../harness.mjs';

export const view = process.env.TAPI_LUDZIE_VIEW ?? join(ARTIFACTS, `admin-ludzie-${process.pid}.html`);
if (!process.env.TAPI_LUDZIE_VIEW) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/admin-ludzie/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}
/** A Wednesday, 14:00 in Kraków. */
export const NOW = '2027-01-13T13:00:00.000Z';
export const phone = { view, now: NOW, boot: { start: 'recovered' } };

export async function enter(h, name = 'admin.queue', params = {}) {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  await h.page.evaluate(async ([to, args]) => {
    const { data, worlds, router } = window;
    let session = await data.call('session.get', {});
    if (!session.me) {
      const { shownCode } = await data.engine.auth.sendCode('szefowa@example.org', 'pl');
      await data.engine.auth.verifyCode('szefowa@example.org', shownCode);
      session = await data.call('session.get', {});
      await data.call('profile.acceptTerms', { version: session.terms.guest, name: 'Hela', age16: true, offersConsent: true, locale: 'pl' });
      for (let i = 0; i < 100 && worlds.access('admin') !== 'open'; i++) await new Promise((r) => setTimeout(r, 20));
    }
    await worlds.open({ name: to, params: args }, { animate: false });
  }, [name, params]);
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe(name);
}
export const call = (h, method, args = {}) => h.page.evaluate(([m, a]) => window.data.call(m, a), [method, args]);
export const faults = (h, value) => h.page.evaluate((v) => { globalThis.__tapiFaults = v; }, value);
export const onScreen = (h) => h.page.locator('.layer:not([data-away])').last();
export { expect };
