/** Router, back, links and memory in a real browser: once inside the phone, once as a web page. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'shell.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/shell/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const on = (h) => h.page.locator('[data-screen]').last();
const isOn = (h, name) => expect(on(h)).toHaveAttribute('data-screen', name);
const path = (h) => h.page.evaluate(() => location.pathname + location.hash);
const where = (h) => h.page.evaluate(() => router.screen.name);

test('telefon: wstecz schodzi po kolei i na końcu wychodzi', { view, boot: { platform: 'android' } }, async (h) => {
  await h.tap('text=Lokal 2');
  await isOn(h, 'guest.venue');
  await h.tap('text=guest.crew');
  await h.page.evaluate(() => void sheets.open('sign-in', { reason: 'points' }));
  await isOn(h, 'sign-in');
  for (const name of ['guest.crew', 'guest.venue', 'guest.city']) {
    await h.emit('back', {});
    await isOn(h, name);
  }
  expect(h.calls('app.leave').length).toBe(0);
  await h.emit('back', {});
  await expect.poll(() => h.calls('app.leave').length).toBe(1);
  expect(await h.page.evaluate(() => [history.state, location.hash])).toEqual([null, '']);
});

test('telefon: po ubiciu widoku wraca ten sam ekran, arkusz i miejsce na liście', { view }, async (h) => {
  await expect(h.page.locator('text=Lokal 59')).toBeAttached();
  await h.page.evaluate(() => (document.getElementById('list').scrollTop = 1200));
  await h.tap('text=Lokal 21');
  await h.page.evaluate(() => void sheets.open('sign-in', { reason: 'coupon' }));
  await h.emit('active', { active: false });
  await expect.poll(() => h.memory.storage['shell.nav'] ?? '').toContain('sign-in');
  await h.restart();
  await isOn(h, 'sign-in');
  await expect(h.page.locator('h1')).toHaveText('{"venueId":"v21"}');
  await h.emit('back', {});
  await h.emit('back', {});
  await isOn(h, 'guest.city');
  await expect.poll(() => h.page.evaluate(() => document.getElementById('list')?.scrollTop)).toBe(1200);
  await h.restart('cold');
  await isOn(h, 'guest.city');
  await expect(h.page.locator('text=Lokal 59')).toBeAttached();
  expect(await h.page.evaluate(() => document.getElementById('list').scrollTop)).toBe(0);
});

test('telefon: zimny start z powiadomienia firmy czeka na sesję', { view, boot: { opened: { from: 'notification', link: { to: 'biz_reviews', venueId: 'v1' } } } }, async (h) => {
  await isOn(h, 'guest.city');
  await h.page.evaluate(() => setSession(true));
  await isOn(h, 'biz.reviews');
  expect(await h.page.evaluate(() => worlds.venueId())).toBe('v1');
  await h.emit('back', {});
  await isOn(h, 'biz.venue');
  await h.emit('opened', { from: 'link', url: 'tapi://s/BR7K2XQM' });
  await isOn(h, 'guest.stamp');
  await h.emit('opened', { from: 'link', url: 'tapi://q/nie-nasze' });
  await expect.poll(() => h.page.evaluate(() => failed)).toEqual(['foreign']);
});

test('konto w środku czynności: arkusz, potem czynność', { view }, async (h) => {
  await h.page.evaluate(() => {
    setSession(false);
    setTimeout(() => gate.run('coupon', () => 'odebrany').then((r) => (window.result = r)), 50);
  });
  await expect(h.page.locator('h2')).toHaveText('Konto: coupon');
  await h.tap('text=Gotowe');
  await expect.poll(() => h.page.evaluate(() => window.result)).toBe('odebrany');
});

test('zepsuty ekran nie zabiera reszty aplikacji', { view }, async (h) => {
  await h.page.evaluate(() => router.push('guest.help'));
  await expect(h.page.getByRole('alert')).toContainText('Ten ekran się zaciął');
  await h.tap('text=Spróbuj ponownie');
  await expect(h.page.getByRole('button', { name: 'Uruchom od nowa' })).toBeVisible();
  await h.tap('text=Wróć');
  await isOn(h, 'guest.city');
  await h.page.evaluate(() => { repair(); router.push('guest.help'); });
  await expect(h.page.locator('h1')).toHaveText('Naprawiony');
  // The screen was broken on purpose; anything else still fails the test.
  h.errors.splice(0, h.errors.length, ...h.errors.filter((text) => !text.includes('zepsuty ekran')));
});

test('przeglądarka: przyciski wstecz i dalej, odświeżenie, adres do wysłania', { view, native: false }, async (h) => {
  await h.tap('text=Lokal 3');
  await isOn(h, 'guest.venue');
  expect(await path(h)).toBe('/#/v/v3');
  await h.tap('text=guest.map');
  expect(await path(h)).toBe('/#/');
  await h.page.goBack();
  await expect.poll(() => where(h)).toBe('guest.venue');
  await h.page.reload();
  await expect(h.page.locator('h1')).toHaveText('{"venueId":"v3"}');
  await h.page.goBack();
  await expect.poll(() => where(h)).toBe('guest.city');
  await h.page.goForward();
  await expect.poll(() => where(h)).toBe('guest.venue');
  await h.page.evaluate(() => router.back());
  await expect.poll(() => path(h)).toBe('/#/');
});

test('przeglądarka: link otwiera się raz, nie przy każdym odświeżeniu', { view, native: false, path: '/pokaz/v/pod-lipa' }, async (h) => {
  await expect(h.page.locator('h1')).toHaveText('{"slug":"pod-lipa"}');
  expect(await path(h)).toBe('/pokaz/#/v/pod-lipa');
  await h.page.evaluate(() => router.back());
  await isOn(h, 'guest.city');
  await expect.poll(() => path(h)).toBe('/pokaz/#/');
  await h.page.reload();
  await isOn(h, 'guest.city');
});

test('przeglądarka: adres wklejony do otwartej karty i do nowej', { view, native: false, path: '/#/w/koncert' }, async (h) => {
  await isOn(h, 'guest.event');
  await h.page.evaluate(() => (location.hash = '#/v/pod-lipa'));
  await isOn(h, 'guest.venue');
  await h.page.goBack();
  await expect.poll(() => where(h)).toBe('guest.event');
});

/* ── the whole app, with a handle on its shell ── */
const whole = join(ARTIFACTS, 'shell-cala.html');
const made = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/journeys/page.tsx', `--out=${whole}`], { encoding: 'utf8' });
if (made.status) throw new Error(made.stderr);

test('arkusz z polem: kursor stoi w nim za każdym otwarciem, a po zamknięciu wraca tam, gdzie był', { view: whole, width: 360, height: 640 }, async (h) => {
  const nav = h.page.locator('.nav').getByRole('button').first();
  await expect(nav).toBeVisible();
  await h.wait(900);
  const focused = () => h.page.evaluate(() => document.activeElement?.tagName ?? null);
  for (const [name, params] of [['type-code', {}], ['capsule-words', {}], ['new-email', {}], ['biz-reason', { what: 'decline' }], ['crew-code', {}]]) {
    for (const turn of [1, 2]) {
      await nav.focus();
      await h.page.evaluate(([sheet, given]) => void globalThis.__shell.sheets.open(sheet, given), [name, params]);
      // Its field comes with the third answer, not with the sheet.
      if (name === 'biz-reason') { await h.wait(650); await h.tap(h.page.getByRole('button', { name: 'Inny powód' })); }
      await expect.poll(focused, { message: `${name}, ${turn}. raz` }).toMatch(/INPUT|TEXTAREA/);
      await h.wait(650);
      expect(await focused(), `${name}, ${turn}. raz, po wjechaniu`).toMatch(/INPUT|TEXTAREA/);
      // Nothing was scrolled to bring the field in: the sheet does that by itself.
      expect(await h.page.evaluate(() => [...document.querySelectorAll('.frame, .sheet-room, .sheet-lift')].map((one) => one.scrollTop + one.scrollLeft)), name).toEqual([0, 0, 0]);
      await h.emit('back', {});
      await expect(h.page.locator('.sheet-room')).toHaveCount(0);
      await expect(nav).toBeFocused();
    }
  }
});
