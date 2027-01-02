/** Everything behind the mark „Pokaz”: who one can be, and what this phone does when TAPI goes through the tabs by itself. */
import { expect, test } from './harness.mjs';
import { become } from './ja/konto.mjs';

const top = (h) => h.page.getByRole('dialog').last();
const crew = (h) => h.page.locator('.layer[data-screen="guest.crew"]');

test('Kuba naprawdę zaczyna od zera: bez punktów i bez znajomych', { sample: false }, async (h) => {
  await become(h, 1);
  await expect(top(h)).toContainText('Kuba');
  await expect(top(h)).toContainText(/Kuba\s*0\s*punktów do wydania/);
  await expect(top(h)).toContainText('Zebrane razem 0 z');
  await h.emit('back', {});
  await h.tap('.nav [data-tab="guest.crew"]');
  await h.wait(800);
  for (const name of ['Zosia', 'Mati', 'Hania', 'Bartek', 'Ola']) await expect(crew(h).getByText(name, { exact: true })).toHaveCount(0);
});

test('nikt ze znajomych Oli nie nazywa się jak przykładowe konta', async (h) => {
  await become(h, 0);
  await h.emit('back', {});
  await h.tap('.nav [data-tab="guest.crew"]');
  await expect(crew(h).getByText('Zosia', { exact: true }).first()).toBeVisible();
  for (const name of ['Kuba', 'Ola']) await expect(crew(h).getByText(name, { exact: true })).toHaveCount(0);
});

test('„Sprawdź płynność” przechodzi po zakładkach samo, wraca na miejsce i mówi dwie liczby, które da się skopiować', async (h) => {
  await become(h, 0);
  await h.emit('back', {});
  await h.wait(500);
  await h.page.evaluate(() => {
    window.__tabs = new Set();
    new MutationObserver(() => window.__tabs.add(document.querySelector('.nav [aria-current]')?.dataset.tab)).observe(document.querySelector('.nav'), { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  });
  await h.tap('.demo-mark');
  await h.wait(500);
  await h.tap(top(h).getByRole('button', { name: /^Sprawdź płynność/ }));
  await expect(h.page.locator('.trial')).toBeVisible();
  await expect(top(h).getByRole('button', { name: 'Skopiuj wynik' })).toBeVisible({ timeout: 45_000 });
  await expect(h.page.locator('.trial')).toHaveCount(0);
  const tabs = await h.page.evaluate(() => [...window.__tabs]);
  expect(tabs).toEqual(expect.arrayContaining(['guest.map', 'guest.crew', 'guest.city']));
  expect(tabs).not.toContain('guest.tap');
  await expect(top(h).locator('.sm-two b')).toHaveCount(2);
  await h.wait(500);
  await h.tap(top(h).getByRole('button', { name: 'Skopiuj wynik' }));
  await expect(top(h).getByRole('button', { name: 'Skopiowane' })).toBeVisible();
  expect(h.calls('clipboard.set').at(-1).params.text.length).toBeGreaterThan(20);
});

test('dotknięcie szkła przerywa sprawdzanie i nic się nie otwiera', async (h) => {
  await h.page.waitForSelector('.demo-mark');
  await h.tap('.demo-mark');
  await h.wait(500);
  await h.tap(top(h).getByRole('button', { name: /^Sprawdź płynność/ }));
  await expect(h.page.locator('.trial')).toBeVisible();
  await h.wait(1200);
  await h.page.touchscreen.tap(195, 400);
  await expect(h.page.locator('.trial')).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.locator('.sheet[data-sheet=smooth]')).toHaveCount(0);
});
