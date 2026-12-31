/** Shared by the tests of a venue, coupons and bookings: the view, the sign-in, small helpers. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect } from '../harness.mjs';

export const view = process.env.TAPI_LOKAL_VIEW ?? join(ARTIFACTS, `lokal-${process.pid}.html`);
if (!process.env.TAPI_LOKAL_VIEW) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/lokal/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}
/** A Wednesday, 14:00 in Kraków. */
export const NOW = '2027-01-13T13:00:00.000Z';
export const phone = { view, now: NOW, boot: { start: 'recovered' } };

const ready = (h) => h.page.waitForFunction(() => Boolean(window.data?.engine));
/** The first person of the sample city: some points, some history. */
export async function signIn(h, email = 'ola@example.org', name = 'Ola') {
  await ready(h);
  await h.page.evaluate(async ([mail, who]) => {
    const { data } = window;
    const { shownCode } = await data.engine.auth.sendCode(mail, 'pl');
    await data.engine.auth.verifyCode(mail, shownCode);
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
export const venue = (h, id) => show(h, 'guest.venue', { venueId: id });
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
