/** `useTalk` in a real browser, on the page from docs/CZAT.md. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'talk.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/talk/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const says = (h, id, text) => expect(h.page.locator(`#${id}`)).toHaveText(text);
const rows = (h) => h.page.locator('li > span');
const syncs = (h) => h.page.evaluate(() => window.calls.filter(({ method }) => method === 'talks.sync').length);

test('rozmowa: jedna pętla pytań, nowa wiadomość sama wchodzi, przykryta milczy', { view }, async (h) => {
  await says(h, 'status', 'ready ekipa');
  await expect(rows(h)).toHaveText(['raz', 'dwa']);
  await h.page.evaluate(() => window.say('ekipa', 'trzy'));
  await expect(rows(h)).toHaveText(['raz', 'dwa', 'trzy']);
  await says(h, 'heard', 'came');
  // Whoever wrote it is not one of its readers.
  await says(h, 'readers', '');
  const before = await syncs(h);
  await h.page.waitForTimeout(6_300);
  const asked = (await syncs(h)) - before;
  expect(asked).toBeGreaterThanOrEqual(2);
  // StrictMode mounts twice: two loops would ask twice as often.
  expect(asked).toBeLessThanOrEqual(4);
  await h.tap('text=Przykryj');
  await h.page.waitForTimeout(200);
  const covered = await syncs(h);
  await h.page.evaluate(() => window.say('ekipa', 'cztery'));
  await h.page.waitForTimeout(4_500);
  expect(await syncs(h)).toBe(covered);
  await h.tap('text=Przykryj');
  await expect(rows(h)).toHaveText(['raz', 'dwa', 'trzy', 'cztery']);
});

test('rozmowa: pisanie nie rysuje listy, wysłane stoi od razu i nie skacze', { view }, async (h) => {
  await says(h, 'status', 'ready ekipa');
  const before = await h.page.evaluate(() => ({ ...window.drawn }));
  const field = h.page.getByLabel('Wiadomość');
  await field.pressSequentially('hej wam', { delay: 20 });
  await expect(field).toHaveValue('hej wam');
  expect(await h.page.evaluate(() => window.drawn)).toEqual(before);
  expect(await h.page.evaluate(() => window.calls.some(({ args }) => args.doing === 'typing'))).toBe(true);
  await h.page.keyboard.press('Enter');
  await expect(rows(h)).toHaveText(['raz', 'dwa', 'hej wam']);
  const key = await h.page.locator('li').last().getAttribute('data-key');
  await expect(h.page.locator('li').last()).toHaveAttribute('data-state', 'sent');
  await h.page.waitForTimeout(2_300);
  await expect(rows(h)).toHaveText(['raz', 'dwa', 'hej wam']);
  expect(await h.page.locator('li').last().getAttribute('data-key')).toBe(key);
  await expect(field).toHaveValue('');
  await says(h, 'readers', 'Jan Kos');
});

test('rozmowa: serce od razu, odmowa z „Ponów”, a druga rozmowa ma swoje', { view }, async (h) => {
  await says(h, 'status', 'ready ekipa');
  await h.tap('text=Serce: raz');
  await expect(h.page.locator('li i')).toHaveText(['heart 1']);
  await h.page.evaluate(() => (window.server.refuse = true));
  await h.page.getByLabel('Wiadomość').fill('nie przejdzie');
  await h.page.keyboard.press('Enter');
  await expect(h.page.locator('li').last()).toHaveAttribute('data-state', 'failed');
  await says(h, 'unsent', 'failed');
  await h.page.getByLabel('Wiadomość').fill('w połowie');
  await h.tap('text=Druga rozmowa');
  await says(h, 'status', 'ready jan');
  await expect(rows(h)).toHaveText(['osobno']);
  await expect(h.page.getByLabel('Wiadomość')).toHaveValue('');
  await h.tap('text=Druga rozmowa');
  await expect(rows(h)).toHaveText(['raz', 'dwa', 'nie przejdzie']);
  await expect(h.page.getByLabel('Wiadomość')).toHaveValue('w połowie');
  await h.page.evaluate(() => (window.server.refuse = false));
  await h.tap('text=Ponów');
  await expect(h.page.locator('li').last()).toHaveAttribute('data-state', 'sent');
  await says(h, 'unsent', 'nic');
});
