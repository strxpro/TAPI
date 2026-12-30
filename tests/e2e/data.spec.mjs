/** The data client in a real browser: hooks, the choice of the engine, the first visit and the cellar. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'data.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/data/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const says = (h, id, text) => expect(h.page.locator(`#${id}`)).toHaveText(text);
const backend = { url: 'https://example.supabase.co', key: 'sb_publishable_test' };
const json = (body) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
const preflight = { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } };

test('dane: pokaz, strony, zdjęcia i odliczanie', { view }, async (h) => {
  await says(h, 'engine', 'demo not_configured');
  await says(h, 'venues', 'ready 3 świeże');
  await h.tap('text=Więcej');
  await says(h, 'venues', 'ready 6 świeże');
  await expect(h.page.locator('text=Więcej')).toBeHidden();
  await expect(h.page.locator('#photo')).toBeAttached();
  await says(h, 'gone', 'not_found');
  await says(h, 'left', '0');
  const renders = await h.page.evaluate(() => window.renders());
  // Two on mount (StrictMode), then one a second.
  expect(renders).toBeLessThan(8);
  await h.page.waitForTimeout(1200);
  expect(await h.page.evaluate(() => window.renders())).toBe(renders);
});

test('dane: konto w środku czynności, potem świeże liczby w mniej niż 100 ms', { view }, async (h) => {
  await says(h, 'points', 'not_signed_in');
  await h.tap('text=Rezerwuj');
  await expect(h.page.getByRole('dialog')).toContainText('session booking');
  await h.tap('text=Zamknij');
  await says(h, 'book', 'nic');
  await h.tap('text=Rezerwuj');
  await h.tap('text=Zaloguj');
  await says(h, 'book', 'zarezerwowane');
  await says(h, 'me', 'Ola');
  await says(h, 'points', '101');
  const took = await h.page.evaluate(async () => {
    const points = document.getElementById('points');
    const start = performance.now();
    const seen = new Promise((resolve) => new MutationObserver(() => resolve(performance.now() - start)).observe(points, { characterData: true, childList: true, subtree: true }));
    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Rezerwuj').click();
    return seen;
  });
  await says(h, 'points', '102');
  expect(took).toBeLessThan(100);
});

test('dane: serce widać od razu, odmowa je cofa i mówi dlaczego', { view }, async (h) => {
  await h.page.evaluate(() => window.data.engine.auth.verifyCode('a@b.pl', '123456'));
  await says(h, 'me', 'Ola');
  await h.page.locator('text=Serce').dispatchEvent('click');
  await says(h, 'saved', 'zapisany');
  await says(h, 'saved', 'nie');
  await expect(h.page.locator('#problem')).toHaveText(/\S/);
});

test('dane: serwer milczy, więc po 2,5 s jest pokaz i już nic do serwera nie idzie', { view, boot: { backend }, network: () => new Promise(() => {}) }, async (h) => {
  await says(h, 'engine', 'demo unreachable');
  const took = await h.page.evaluate(() => window.startedIn);
  expect(took).toBeGreaterThan(2_300);
  expect(took).toBeLessThan(3_200);
  const asked = h.requests.length;
  await says(h, 'venues', 'ready 3 świeże');
  await h.page.waitForTimeout(1500);
  expect(h.requests.length).toBe(asked);
});

test('dane: serwer odpowiada, potem piwnica: zostaje ostatnia odpowiedź, nigdy przykłady', { view, boot: { backend }, allowErrors: true, network: (url) => (cellar ? undefined : answer(url)) }, async (h) => {
  await says(h, 'engine', 'live null');
  await says(h, 'venues', 'ready 1 świeże');
  await says(h, 'points', 'not_signed_in');
  await h.emit('active', { active: false });
  await expect.poll(() => h.memory.storage['api.snapshot'] ?? '').toContain('Prawdziwy');
  expect(h.memory.storage['api.seen']).toBe(backend.url);
  cellar = true;
  await h.restart();
  await says(h, 'engine', 'live null');
  await says(h, 'venues', 'ready 1 stare');
  await says(h, 'online', 'brak');
  cellar = false;
  await says(h, 'online', 'jest');
  await says(h, 'venues', 'ready 1 świeże');
});

let cellar = false;
function answer(url) {
  if (url.includes('api_session_get')) return json({ me: null, hasVenues: false, unread: 0, now: new Date().toISOString() });
  if (url.includes('api_venues_list')) return json({ items: [{ id: 'p1', name: 'Prawdziwy lokal', saved: false }], cursor: null });
  return preflight;
}
