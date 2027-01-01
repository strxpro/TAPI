/** Stories and events of a venue. */
import { readFileSync } from 'node:fs';
import { back, faults, part, phone, PHOTO, press, tab, write } from './biz-lokal/phone.mjs';
import { expect, test } from './harness.mjs';

const picture = { ...PHOTO, mime: 'image/webp', width: 900, height: 1200, base64: readFileSync(new URL('../../src/view/assets/photos/burger-1.webp', import.meta.url)).toString('base64') };
const show = async (h) => {
  await h.tap(h.page.getByRole('button', { name: /^Opublikuj relację/ }).last());
  await h.wait(1300);
};

test('[B-RELACJE-01, B-RELACJE-02] relacja ze zdjęciem: przerwane wysyłanie czeka, potem wychodzi i daje się zdjąć', async () => {
  const h = await phone({ native: { 'photo.get': picture, 'film.get': picture } });
  await tab(h, 'Oferty');
  await part(h, 'story-new');
  await write(h, 'Jedno zdanie', 'Burgery prosto z rusztu');
  await faults(h, { 'media.upload': { code: 'offline', times: 1 } });
  await press(h, 'Z galerii', 1500);
  await expect(h.page.getByRole('alert')).toContainText('Zdjęcie nie doszło');
  await press(h, 'Spróbuj ponownie', 1500);
  await press(h, '6 h');
  await expect(h.page.getByLabel('Jedno zdanie')).toHaveValue('Burgery prosto z rusztu');
  await show(h);
  // What has just gone out opens at once: the same story as a picture for Instagram.
  await press(h, 'Wyślij na Instagram', 2500);
  const sent = h.calls('share.image').at(-1).params;
  expect(sent.name).toBe('relacja');
  expect(sent.base64.length).toBeGreaterThan(20_000);
  await back(h);
  const row = h.page.getByRole('button', { name: /Burgery prosto z rusztu/ }).first();
  await expect(row).toContainText('Jeszcze');
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.tap(row);
  await h.wait(900);
  await expect(h.page.getByText('0 zalogowanych osób')).toBeVisible();
  await h.hold(h.page.getByRole('button', { name: /^Przytrzymaj, by zdjąć/ }).last(), 1400);
  await h.wait(1200);
  await expect(h.page.getByRole('button', { name: /Burgery prosto z rusztu/ })).toHaveCount(0);
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-RELACJE-01] guzik pod relacją: to, co widzi firma, dostaje gość', async () => {
  const h = await phone({ native: { 'photo.get': picture, 'film.get': picture } });
  await tab(h, 'Oferty');
  await part(h, 'story-new');
  await press(h, 'Zrób zdjęcie', 1500);
  const words = h.page.getByRole('radiogroup', { name: 'Przycisk pod relacją' }).getByRole('radio');
  const seen = h.page.locator('.s-look .s-do > .k-button').last();
  for (const word of await words.allInnerTexts()) {
    await press(h, word);
    await expect(seen).toHaveText(word);
  }
  await press(h, 'Zobacz menu');
  await show(h);
  await expect(h.page.locator('.r-seen .s-do > .k-button')).toHaveText('Zobacz menu');
  await h.close();
});

test('[B-LOKAL-06] zdjęcie i zdanie czekają w szkicu po każdym wyjściu, także przez otwartą zakładkę', async () => {
  const h = await phone({ native: { 'photo.get': picture, 'film.get': picture } });
  await tab(h, 'Oferty');
  const ways = [() => tab(h, 'Oferty'), () => press(h, 'Zamknij'), () => back(h)];
  for (const [i, leave] of ways.entries()) {
    await part(h, 'story-new');
    if (!i) {
      await press(h, 'Zrób zdjęcie', 1500);
      await write(h, 'Jedno zdanie', 'Burgery prosto z rusztu');
    }
    await expect(h.page.locator('.s-look img').last()).toBeVisible();
    await expect(h.page.getByLabel('Jedno zdanie')).toHaveValue('Burgery prosto z rusztu');
    await leave();
    await expect(h.page.getByLabel('Jedno zdanie')).toHaveCount(0);
  }
  await part(h, 'story-new');
  await press(h, 'Zacznij od nowa');
  await expect(h.page.getByRole('button', { name: 'Zrób zdjęcie' })).toBeVisible();
  await expect(h.page.getByLabel('Jedno zdanie')).toHaveValue('');
  await h.close();
});

test('[B-RELACJE-02] odmowa dostępu do aparatu prowadzi do ustawień', async () => {
  const h = await phone({ native: { 'photo.get': { status: 'denied' } } });
  await tab(h, 'Oferty');
  await part(h, 'story-new');
  await press(h, 'Zrób zdjęcie');
  await press(h, 'Otwórz ustawienia');
  expect(h.calls('open').length + h.calls('settings').length).toBeGreaterThan(0);
  await h.close();
});

test('[B-RELACJE-05] na BASE relacja mówi, co daje PRO, bez udawanego formularza', async () => {
  const h = await phone({ venue: 'v-ulep', name: 'Klemens' });
  await tab(h, 'Oferty');
  await expect(h.page.getByRole('heading', { name: 'Relacje są w PRO' })).toBeVisible();
  await expect(h.page.getByRole('button', { name: 'Zrób zdjęcie' })).toHaveCount(0);
  await h.close();
});

test('[B-RELACJE-04] wydarzenie: błąd przy polu, publikacja, zmiana, odwołanie', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'event-new');
  await press(h, 'Opublikuj');
  await expect(h.page.getByLabel('Jak się nazywa?')).toHaveAttribute('aria-invalid', 'true');
  await write(h, 'Jak się nazywa?', 'Wieczór winyli');
  await press(h, 'Bilet');
  await press(h, 'Opublikuj');
  await expect(h.page.getByText('Wpisz kwotę, na przykład 24,50')).toBeAttached();
  await write(h, 'Cena biletu', '35');
  await press(h, 'Opublikuj', 1300);
  const row = h.page.getByRole('button', { name: /Wieczór winyli/ }).first();
  await expect(row).toContainText('35');
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.tap(row);
  await h.wait(900);
  await expect(h.page.getByText('Damy znać wszystkim, którzy je zapisali.')).toBeAttached();
  await h.page.getByRole('button', { name: /^Odwołać wydarzenie/ }).last().evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.hold(h.page.getByRole('button', { name: /^Odwołać wydarzenie/ }).last(), 1400);
  await h.wait(1300);
  await expect(h.page.locator('.k-list').filter({ hasText: 'Wieczór winyli' })).toContainText('Odwołane');
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-LOKAL-06] zaczęte wydarzenie pyta raz przy wyjściu', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'event-new');
  await write(h, 'Jak się nazywa?', 'Turniej szachowy');
  await back(h);
  await expect(h.page.getByText('Zapisać zmiany?')).toBeVisible();
  await press(h, 'Porzuć', 1000);
  await expect(h.page.getByText('Nowy kupon')).toBeVisible();
  await h.close();
});
