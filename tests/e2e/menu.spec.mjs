/** The menu of a venue, edited in its own place. */
import { guestSees, part, phone, press, write, back } from './biz-lokal/phone.mjs';
import { expect, test } from './harness.mjs';

test('[B-MENU-01, B-MENU-02] odczyt ze zdjęcia jest wyłączony i mówi to wprost', async () => {
  const h = await phone();
  await part(h, 'biz-menu');
  await expect(h.page.getByText('Zdjęcia karty jeszcze nie czytamy.', { exact: false })).toBeAttached();
  await expect(h.page.getByRole('button', { name: 'Zdjęcie karty' })).toHaveCount(0);
  await h.close();
});

test('[B-MENU-03, B-MENU-04] dział, danie, cena z palca i z klawiatury, kolejność, usuwanie z pytaniem', async () => {
  const h = await phone();
  await part(h, 'biz-menu');
  await press(h, 'Nowa sekcja');
  await write(h, 'Nazwa sekcji', 'Zupy');
  await press(h, 'Zapisz', 1000);
  await expect(h.page.getByRole('heading', { name: 'Zupy' })).toBeAttached();
  await press(h, 'Dodaj danie');
  await write(h, 'Nazwa', 'Rosół');
  await h.tap(h.page.getByRole('slider', { name: 'Cena' }).last());
  await h.wait(200);
  await h.page.getByLabel('Wpisz: Cena').fill('24,50');
  await h.page.keyboard.press('Enter');
  await h.wait(300);
  await press(h, 'Zapisz', 1000);
  await expect(h.page.getByRole('button', { name: /Rosół/ })).toContainText('24,50');
  await press(h, /Rosół/);
  await press(h, 'Usuń danie');
  await expect(h.page.getByRole('button', { name: /Rosół/ })).toHaveCount(0);
  await press(h, 'Cofnij');
  await expect(h.page.getByRole('button', { name: /Rosół/ })).toHaveCount(1);
  await press(h, 'Ułóż');
  await press(h, 'Zupy: Wyżej');
  await press(h, 'Zupy: Wyżej');
  await press(h, 'Gotowe', 1100);
  await expect(h.page.getByRole('heading', { level: 2 }).first()).toHaveText('Zupy');
  await press(h, 'Nazwa sekcji: Zupy');
  await press(h, /^Usuń sekcję/);
  await expect(h.page.getByText('Usunąć z 1 daniem?')).toBeVisible();
  await press(h, 'Zostaw');
  await press(h, 'Zostaw');
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-MENU-03] „dziś nie ma” przesunięciem, a otwarte danie ze zmianą nie znika od stuknięcia obok', async () => {
  const h = await phone();
  await part(h, 'biz-menu');
  await h.drag(h.page.getByRole('button', { name: /^Espresso/ }).last(), [-190, 0], { ms: 260, rest: 60 });
  await h.wait(1100);
  await expect(h.page.locator('.b-off')).toHaveText('Espresso');
  await press(h, /^Cappuccino/);
  await write(h, 'Nazwa', 'Cappuccino duże');
  await press(h, /^Flat white/);
  await expect(h.page.getByLabel('Nazwa', { exact: true })).toHaveValue('Cappuccino duże');
  await back(h);
  await expect(h.page.getByText('Wyjść bez zapisu?')).toBeVisible();
  await press(h, 'Porzuć', 1000);
  expect(await guestSees(h)).toContain('Zorzyk');
  await h.close();
});

test('[B-MENU-03] „dziś nie ma” też przyciskiem: dwa stuknięcia, a powrót jednym, bez zapisywania reszty', async () => {
  const h = await phone();
  await part(h, 'biz-menu');
  await press(h, /^Espresso/);
  await press(h, 'Dziś nie ma', 900);
  await expect(h.page.getByRole('radio', { name: 'Dziś nie ma' })).toHaveAttribute('aria-checked', 'true');
  await press(h, 'Gotowe');
  await expect(h.page.locator('.b-off')).toHaveText('Espresso');
  await press(h, 'Espresso, Znów jest', 900);
  await expect(h.page.locator('.b-off')).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Espresso, Znów jest' })).toHaveCount(0);
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-MENU-05] obsługa mówi, czego dziś nie ma, i nic więcej w daniu nie zmienia', async () => {
  const h = await phone({ name: 'Wit' });
  await part(h, 'biz-menu');
  const row = h.page.locator('.b-menu-section').getByRole('button').filter({ hasText: 'zł' }).first();
  const name = (await row.locator('span').filter({ hasText: /\S/ }).first().innerText()).trim().split('\n')[0];
  await h.tap(row);
  await h.wait(800);
  // The next tab is mounted beside this one and has a field of its own.
  await expect(h.page.locator('.b-dish').getByRole('textbox')).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Usuń danie' })).toHaveCount(0);
  await press(h, 'Dziś nie ma', 900);
  await press(h, 'Gotowe');
  await expect(h.page.locator('.b-off')).toHaveText(name);
  await press(h, `${name}, Znów jest`, 900);
  await expect(h.page.locator('.b-off')).toHaveCount(0);
  await h.close();
});
