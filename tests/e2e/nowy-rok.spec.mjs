/** Around the new year the ice of the first screen breaks in colours: once on a phone, with one sentence. */
import { expect, test } from './harness.mjs';

const EVE = '2026-12-31T19:00:00+01:00';
const phone = { now: EVE, storage: { 'tapi.newyear': null } };
const show = (h) => h.page.locator('.ny');
const card = (h) => h.page.locator('.ny-card');
const town = (h) => expect(h.page.locator('.od-top')).toBeVisible();
const kept = (h) => h.memory.storage['tapi.newyear'];
const listen = (h) => h.page.evaluate(() => { window.__feelLog = []; });

test('nowy rok: lód pęka raz, zdanie schodzi pod palcem, a po ponownym otwarciu jest zwykły dzień', phone, async (h) => {
  await town(h);
  await listen(h);
  await expect(show(h)).toBeAttached();
  await expect(card(h)).toBeVisible({ timeout: 6000 });
  await expect(card(h)).toContainText('Niech w nowym roku lód pęka tylko na mapie.');
  await expect(card(h).locator('.ny-year')).toHaveText('2027');
  await h.wait(900);
  expect((await h.page.evaluate(() => window.__feelLog)).filter((one) => ['rysa', 'konfetti', 'stempel'].includes(one))).toEqual(['rysa', 'konfetti', 'stempel']);
  await h.tap(card(h));
  await expect(show(h)).toHaveCount(0);
  expect(kept(h)).toBe('2027');
  await h.restart();
  await town(h);
  await h.wait(1800);
  await expect(show(h)).toHaveCount(0);
});

test('nowy rok: lód nie zabiera palca, a zdanie samo schodzi', { ...phone, now: '2027-01-01T08:00:00+01:00' }, async (h) => {
  await town(h);
  await expect(show(h)).toBeAttached();
  await h.wait(300);
  // The bar and the search work the whole time; whoever goes away before the end sees it when he is back.
  await h.tap(h.page.locator('nav').getByRole('button').nth(1));
  await expect(show(h)).toHaveCount(0);
  expect(kept(h) ?? null).toBeNull();
  await h.wait(700);
  await h.tap(h.page.locator('nav').getByRole('button').nth(0));
  await expect(card(h)).toBeVisible({ timeout: 8000 });
  await expect(card(h).locator('.ny-year')).toHaveText('2027');
  await expect(show(h)).toHaveCount(0, { timeout: 12_000 });
});

test('nowy rok: przy ograniczonym ruchu samo zdanie', { ...phone, reducedMotion: true, width: 320, height: 640, locale: 'it' }, async (h) => {
  await town(h);
  await listen(h);
  await expect(card(h)).toBeVisible();
  const box = await card(h).boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await h.page.locator('.ny > canvas').evaluateAll((all) => all.every((one) => one.width === 300))).toBe(true);
  expect(await h.page.evaluate(() => window.__feelLog)).not.toContain('konfetti');
});

test('nowy rok: w każdy inny dzień nic', { ...phone, now: '2027-01-02T00:10:00+01:00' }, async (h) => {
  await town(h);
  await h.wait(1500);
  await expect(show(h)).toHaveCount(0);
});

test('nowy rok: pinezka pierwszych kroków czeka, aż zdanie zejdzie', { ...phone, storage: { 'tapi.newyear': null, 'shell.kroki': 'town' } }, async (h) => {
  await town(h);
  await expect(card(h)).toBeVisible({ timeout: 6000 });
  const pin = h.page.locator('.wk-pin');
  await expect(pin).toBeHidden();
  await h.tap(card(h));
  await expect(show(h)).toHaveCount(0);
  await expect(pin).toBeVisible();
});

test('nowy rok: aplikacja otwarta od wczoraj też go zauważa', { ...phone, now: '2027-01-02T12:00:00+01:00' }, async (h) => {
  await town(h);
  await h.wait(1200);
  await expect(show(h)).toHaveCount(0);
  await h.page.clock.setSystemTime(new Date('2027-12-31T09:00:00+01:00'));
  await h.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(card(h).locator('.ny-year')).toHaveText('2028', { timeout: 6000 });
});

test('nowy rok: powitanie ma pierwszeństwo', { ...phone, storage: { 'tapi.newyear': null, 'shell.siemka': null } }, async (h) => {
  await h.wait(3000);
  await expect(show(h)).toHaveCount(0);
});
