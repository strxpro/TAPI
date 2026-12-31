/** Shared by the tests of the tap, the map and the points: the view, the sign-in, small helpers. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect } from '../harness.mjs';

export const view = process.env.TAPI_STUKNIJ_VIEW ?? join(ARTIFACTS, `stuknij-${process.pid}.html`);
if (!process.env.TAPI_STUKNIJ_VIEW) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/stuknij/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}
/** A Wednesday, 14:00 in Kraków. */
export const NOW = '2027-01-13T13:00:00.000Z';
export const phone = { view, now: NOW, boot: { start: 'recovered' } };

const ready = (h) => h.page.waitForFunction(() => Boolean(window.data?.engine));
/** Somebody new: no points, no history. */
export async function signIn(h, email = 'nowa.osoba@example.org', name = 'Ola') {
  await ready(h);
  await h.page.evaluate(async ([mail, who]) => {
    const { data } = window;
    // The first person of the sample city owns a venue and has a history; the second one starts from nothing.
    for (const address of ['pierwsza@example.org', mail]) {
      const { shownCode } = await data.engine.auth.sendCode(address, 'pl');
      await data.engine.auth.verifyCode(address, shownCode);
    }
    const session = await data.call('session.get', {});
    await data.call('profile.acceptTerms', { version: session.terms.guest, name: who, age16: true, offersConsent: false, locale: 'pl' });
  }, [email, name]);
}
export async function show(h, name, params = {}) {
  await ready(h);
  await h.page.evaluate(([to, args]) => window.router.push(to, args), [name, params]);
  await expect.poll(() => h.page.evaluate(() => window.router?.screen.name)).toBe(name);
  await h.wait(700);
}
export const sheet = async (h, name, params) => {
  await ready(h);
  await h.page.evaluate(([to, args]) => window.sheets.open(to, args), [name, params]);
  await h.wait(600);
};
export const call = (h, method, args = {}) => h.page.evaluate(([m, a]) => window.data.call(m, a).then((value) => ({ value }), (error) => ({ code: error.code, details: error.details })), [method, args]);
export const faults = (h, value) => h.page.evaluate((v) => { globalThis.__tapiFaults = v; }, value);
export const screenName = (h) => h.page.evaluate(() => window.router?.screen.name);
/** The screen on top, without the ones that wait under it. */
export const top = (h) => h.page.locator('.layer:not([data-away])').last();
export { expect };
/** The sample stands: `[{ code, venue }]`. */
export const stands = async (h) => (await ready(h), h.page.evaluate(() => window.data.engine.demo.stands().then((all) => all.map(({ code, venue }) => ({ code, id: venue.id, name: venue.name })))));
export const later = (h, minutes) => h.page.evaluate(() => Date.now()).then((now) => h.page.clock.setSystemTime(new Date(now + minutes * 60_000)));
export const asked = async (h) => h.page.evaluate(() => {
  globalThis.asked = [];
  globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void globalThis.asked.push(key) });
});
export const count = (h, method) => h.page.evaluate((name) => globalThis.asked.filter((one) => one === name).length, method);
