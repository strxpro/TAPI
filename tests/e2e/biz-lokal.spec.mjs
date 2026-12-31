/** The page of a venue: card, photos, hours, preview. */
import { readFileSync } from 'node:fs';
import { back, faults, guestSees, part, phone, PHOTO, press, slider, write } from './biz-lokal/phone.mjs';
import { expect, test } from './harness.mjs';

const picture = { ...PHOTO, mime: 'image/webp', width: 900, height: 1200, base64: readFileSync(new URL('../../src/view/assets/photos/burger-1.webp', import.meta.url)).toString('base64') };
const save = (h) => press(h, 'Zapisz zmiany', 1100);

test('[B-LOKAL-01] zmiana w panelu jest zmianą u gości, a błąd nic nie gubi', async () => {
  const h = await phone();
  await part(h, 'biz-card');
  await write(h, 'Opis', 'Nowy opis, prosto z pieca.');
  await faults(h, { 'biz.venue.update': { code: 'offline', times: 1 } });
  await save(h);
  await expect(h.page.getByRole('alert')).toContainText('Nie ma sieci');
  await expect(h.page.getByLabel('Opis', { exact: true })).toHaveValue('Nowy opis, prosto z pieca.');
  await save(h);
  await expect(h.page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
  await back(h);
  expect(await guestSees(h)).toContain('Nowy opis, prosto z pieca.');
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-LOKAL-02, B-LOKAL-05] nowa nazwa czeka na zgodę, telefon wchodzi od razu, podgląd to mówi', async () => {
  const h = await phone({ venue: 'v-ulep', name: 'Klemens' });
  await part(h, 'biz-card');
  await write(h, 'Nazwa', 'Ulepione');
  await write(h, 'Telefon', '+48 600 100 200');
  await save(h);
  await expect(h.page.getByLabel('Nazwa', { exact: true })).toHaveValue('Ulepione');
  await back(h);
  await expect(h.page.locator('[data-test=pending]')).toHaveText('Nowa nazwa czeka na TAPI: Ulepione');
  await expect(h.page.locator('.bv-name-big')).toContainText('Ulep');
  await h.tap(h.page.getByText('Podgląd', { exact: true }));
  await h.wait(1200);
  await expect(h.page.locator('.b-preview-bar')).toContainText('Nowa nazwa czeka na TAPI');
  await expect(h.page.locator('.b-preview-room')).toContainText('Ulep');
  await expect(h.page.locator('.b-preview-room')).not.toContainText('Ulepione');
  await h.close();
});

test('[B-LOKAL-06, B-LOKAL-08] linki sprawdzone przy polu, jedno pytanie przy wyjściu, szkic wraca po ubiciu', async () => {
  const h = await phone();
  await part(h, 'biz-card');
  await write(h, 'Instagram', 'https://instagram.com.zlo.pl/x');
  await write(h, 'Telefon', 'zadzwoń');
  await save(h);
  await expect(h.page.getByText('Ten adres tu nie pasuje')).toBeAttached();
  await expect(h.page.getByText('Telefon ma same cyfry')).toBeAttached();
  await write(h, 'Instagram', '@zorzyk');
  await write(h, 'Telefon', '+48 600 100 200');
  await h.restart();
  // The phone comes back to the same screen, with the same words.
  await h.wait(1200);
  await expect(h.page.getByText('Wróciły niezapisane zmiany')).toBeVisible();
  await back(h);
  await expect(h.page.getByText('Zapisać zmiany?')).toBeVisible();
  await press(h, 'Zapisz', 1300);
  await part(h, 'biz-card');
  await expect(h.page.getByLabel('Instagram', { exact: true })).toHaveValue(/^https:\/\/(www\.)?instagram\.com\/zorzyk/);
  await back(h);
  await expect(h.page.getByText('Zapisać zmiany?')).toHaveCount(0);
  await h.close();
});

test('[B-LOKAL-03] godziny: palec ciągnie krawędź co kwadrans, przerwa, kopia na dzień i tydzień, dzień zamknięty', async () => {
  const h = await phone();
  await part(h, 'biz-hours');
  const edge = h.page.getByRole('slider', { name: 'piątek, zamknięcie' }).last();
  const before = Number(await edge.getAttribute('aria-valuenow'));
  await h.page.locator('.h-row[data-on]').last().evaluate((row) => row.scrollIntoView({ block: 'center' }));
  await h.wait(200);
  await h.drag(h.page.locator('.h-row[data-on] .h-edge[data-end=to]').last(), [60, 0], { ms: 400, rest: 150 });
  await h.wait(400);
  const after = Number(await edge.getAttribute('aria-valuenow'));
  expect(after).toBeGreaterThan(before);
  expect(after % 15).toBe(0);
  await press(h, 'Przerwa');
  await press(h, 'Skopiuj');
  await press(h, /^sobota/);
  await expect(h.page.getByRole('button', { name: /^sobota, .+–.+, .+–.+/ })).toBeAttached();
  await press(h, 'Na cały tydzień');
  await press(h, /^niedziela/);
  await press(h, 'Zamknij');
  await save(h);
  await expect(h.page.getByRole('button', { name: /^niedziela, zamknięte/i })).toBeAttached();
  await expect(h.page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-LOKAL-03] dzień wyjątkowy ma własne godziny i wraca do zwykłych', async () => {
  const h = await phone();
  await part(h, 'biz-hours');
  await press(h, 'Inne dni');
  await press(h, 'Dodaj dzień');
  await h.tap(h.page.locator('.k-days > button').nth(2));
  await h.wait(600);
  await press(h, 'Zamknij');
  await save(h);
  await expect(h.page.getByRole('button', { name: /^niedz.*, zamknięte$/i })).toBeAttached();
  await press(h, 'Jak zwykle');
  await save(h);
  await expect(h.page.getByText('Święto, urlop, impreza?')).toBeVisible();
  await h.close();
});

test('[B-LOKAL-04] zdjęcia: dodaj, przeciągnij na główne, usuń i cofnij', async () => {
  const h = await phone({ native: { 'photo.get': picture } });
  await part(h, 'biz-photos');
  const before = await h.page.locator('.b-tile').count();
  await press(h, 'Galeria', 1800);
  await expect(h.page.locator('.b-tile')).toHaveCount(before + 1);
  const first = await h.page.locator('.b-tile img').first().getAttribute('src');
  const f = await h.finger(h.page.locator('.b-tile').nth(1));
  await h.wait(400);
  await f.move(-60, -260, 300);
  await f.up();
  await h.wait(700);
  await press(h, /^Zdjęcie 3/);
  await press(h, 'Na główne', 900);
  expect(await h.page.locator('.b-tile img').first().getAttribute('src')).not.toBe(first);
  await press(h, 'Usuń');
  await expect(h.page.locator('.b-tile')).toHaveCount(before);
  await press(h, 'Cofnij');
  await expect(h.page.locator('.b-tile')).toHaveCount(before + 1);
  await press(h, /^Zdjęcie 3/);
  await press(h, 'Usuń');
  await back(h);
  await h.wait(600);
  await part(h, 'biz-photos');
  await expect(h.page.locator('.b-tile')).toHaveCount(before);
  await h.close();
});

test('[B-LOKAL-01] obsługa widzi wizytówkę, ale jej nie zmienia', async () => {
  const h = await phone({ name: 'Wit' });
  await part(h, 'biz-card');
  await expect(h.page.getByText('Zmienia to właściciel lokalu.').last()).toBeVisible();
  await expect(h.page.getByLabel('Opis', { exact: true })).toBeDisabled();
  await back(h);
  await part(h, 'biz-hours');
  await expect(slider(h, /otwarcie/)).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Przerwa', exact: true })).toHaveCount(0);
  await h.close();
});

for (const width of [320, 430]) {
  test(`[W] nic nie wychodzi poza ekran przy ${width} px`, async () => {
    const h = await phone({ width, height: width === 320 ? 568 : 932, locale: 'it', reducedMotion: true });
    for (const id of ['biz-card', 'biz-photos', 'biz-menu', 'biz-hours', 'biz-reviews']) {
      await part(h, id);
      const wide = await h.page.evaluate(() => [...document.querySelectorAll('.k-view')].filter((view) => view.scrollWidth > view.clientWidth + 1).length);
      expect(wide, id).toBe(0);
      await back(h);
    }
    expect(h.errors).toEqual([]);
    await h.close();
  });
}
