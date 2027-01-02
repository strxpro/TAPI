/** „Twój profil” and the maker of a face: three ways to a picture, fields that keep themselves, and how others see it. */
import { expect, test } from './harness.mjs';
import { become, faults, panel, screen } from './ja/konto.mjs';

const field = (h, name) => h.page.getByRole('textbox', { name, exact: true });
const line = (h, name) => h.page.locator('.pr-one', { has: h.page.getByLabel(name, { exact: true }) });
const face = (h) => h.page.locator('.pr-face .t-pin');
const PHOTO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function profile(h, role = 0) {
  await become(h, role);
  await h.tap('.ty-who button');
  await screen(h, 'guest.profile');
  await h.wait(700);
}
async function maker(h) {
  await h.tap('.pr-ways [data-main]');
  await screen(h, 'guest.avatar');
  await expect(h.page.locator('.aw-pin')).toBeVisible();
  await h.wait(700);
}
const tab = async (h, name) => {
  const one = h.page.locator('.aw-tabs button').filter({ hasText: name });
  await one.evaluate((el) => el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }));
  await h.wait(200);
  await h.tap(one);
  await h.wait(300);
};

test('75 twarz na górze Profilu otwiera „Twój profil” z trzema drogami do zdjęcia', async (h) => {
  await profile(h);
  for (const name of ['Zrób zdjęcie', 'Wybierz zdjęcie', /awatar$/]) await expect(h.page.locator('.pr-ways').getByRole('button', { name })).toBeVisible();
  for (const box of await h.page.locator('.pr-ways button').all()) expect((await box.boundingBox()).height).toBeGreaterThanOrEqual(88);
  await h.emit('back', {});
  await expect(panel(h)).toBeVisible();
});

test('75 kreator: część, kolor, cofnij, wylosuj, a „Gotowe” zakłada awatar wszędzie', { sample: false }, async (h) => {
  await profile(h, 1);
  await expect(face(h).locator('img')).toHaveCount(0);
  await maker(h);
  const layer = (name) => h.page.locator(`.aw-pin > svg[data-layer=${name}]`);
  const before = await layer('hair').innerHTML();
  await tab(h, 'Włosy');
  await h.tap(h.page.getByRole('radio', { name: 'Fryzura, 7 z 26' }));
  await expect.poll(() => layer('hair').innerHTML()).not.toBe(before);
  const styled = await layer('hair').innerHTML();
  await h.tap(h.page.getByRole('radio', { name: /^Kolor włosów, 4 z/ }));
  await expect.poll(() => layer('hair').innerHTML()).not.toBe(styled);
  await h.tap(h.page.getByRole('button', { name: 'Cofnij' }));
  await expect.poll(() => layer('hair').innerHTML()).toBe(styled);
  await h.tap(h.page.getByRole('button', { name: 'Wylosuj' }));
  await expect.poll(() => layer('hair').innerHTML()).not.toBe(styled);
  await h.tap(h.page.getByRole('button', { name: 'Gotowe' }));
  await screen(h, 'guest.profile');
  await expect(face(h).locator('img')).toBeVisible();
  await expect(h.page.getByRole('button', { name: 'Usuń awatar' })).toBeVisible();
  await h.emit('back', {});
  await expect(h.page.locator('.ty-face img')).toBeVisible();
  await h.restart('cold');
  await h.page.waitForSelector('.demo-mark');
  await h.tap(h.page.locator('nav').getByRole('button').nth(4));
  await expect(h.page.locator('.ty-face img')).toBeVisible();
});

test('75 kreator: wyjście palcem nie gubi rysunku, odmowa nie udaje zapisu', { sample: false }, async (h) => {
  await profile(h, 1);
  await maker(h);
  const shape = h.page.getByRole('radio', { name: 'Kształt, 4 z 6' });
  await h.tap(shape);
  // A finger to the right leaves it too, and the words come just the same.
  await h.drag({ x: 60, y: 120 }, [230, 3], { ms: 140 });
  await screen(h, 'guest.profile');
  await expect(h.page.locator('.k-say-one')).toContainText('Awatar jeszcze nie jest zapisany');
  await expect(face(h).locator('img')).toHaveCount(0);
  await h.wait(700);
  await maker(h);
  await expect(shape).toBeChecked();
  await faults(h, { 'profile.update': { code: 'server' } });
  await h.tap(h.page.locator('.aw-foot button'));
  await expect(h.page.locator('.aw-foot')).toContainText(/Jeszcze raz/);
  await faults(h, {});
  await h.tap(h.page.locator('.aw-foot button'));
  await screen(h, 'guest.profile');
  await expect(face(h).locator('img')).toBeVisible();
});

test('75 kreator bez pytań o płeć, każda część ma nazwę dla czytnika, mniejszy ruch nic nie odbiera', { reducedMotion: true }, async (h) => {
  await profile(h);
  await maker(h);
  const names = await h.page.locator('.aw-tabs button').allInnerTexts();
  expect(names.length).toBe(11);
  expect(names.join(' ')).not.toMatch(/kobie|męż|płeć|damsk|męsk/i);
  for (const name of ['Włosy', 'Oczy', 'Nos', 'Usta', 'Zarost', 'Okulary', 'Czapki', 'Kolczyki', 'Ubranie', 'Tło']) {
    await tab(h, name);
    const all = h.page.locator('.aw-page').getByRole('radio');
    expect(await all.count()).toBeGreaterThan(5);
    for (const label of await all.evaluateAll((list) => list.map((one) => one.getAttribute('aria-label')))) expect(label).toBeTruthy();
  }
});

test('75 zdjęcie z galerii, brak zgody na aparat mówi, co zrobić, a zdjęcie da się usunąć', {
  sample: false,
  native: { 'photo.get': ({ from }) => (from === 'camera' ? { status: 'denied', permission: 'blocked' } : { status: 'photo', base64: PHOTO, mime: 'image/png', width: 1, height: 1 }) },
}, async (h) => {
  await profile(h, 1);
  await h.tap(h.page.getByRole('button', { name: 'Zrób zdjęcie' }));
  await expect(h.page.locator('.pr-trouble')).toBeVisible();
  await expect(face(h).locator('img')).toHaveCount(0);
  await h.tap(h.page.getByRole('button', { name: 'Wybierz zdjęcie' }));
  await expect(face(h).locator('img')).toBeVisible();
  await expect(h.page.locator('.pr-trouble')).toHaveCount(0);
  await h.tap(h.page.getByRole('button', { name: 'Usuń zdjęcie' }));
  await expect(face(h).locator('img')).toHaveCount(0);
});

test('75 pola zapisują się same: o mnie, nazwisko, data urodzenia', { sample: false, now: '2027-01-05T13:00:00Z' }, async (h) => {
  await profile(h, 1);
  await field(h, 'O mnie').fill('Kawa, rower i winyle');
  await expect(line(h, 'O mnie').getByText('Zapisane')).toBeVisible();
  await expect(h.page.locator('.pr-card em')).toHaveText('Kawa, rower i winyle');
  const everyone = h.page.locator('.pr-seen').getByRole('radio', { name: 'Wszyscy' });
  await everyone.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await h.wait(200);
  await h.tap(everyone);
  await expect(h.page.locator('.pr-card em')).toHaveCount(0);
  const born = h.page.getByLabel('Data urodzenia', { exact: true });
  await born.fill('2020-05-01');
  await born.blur();
  await expect(line(h, 'Data urodzenia').getByRole('alert')).toHaveText('TAPI jest od 16 lat');
  await born.fill('1998-01-05');
  await expect(line(h, 'Data urodzenia').getByText('Zapisane')).toBeVisible();
  await field(h, 'Nazwisko').fill('Nowak');
  // Somebody who leaves before the pause loses nothing.
  await h.emit('back', {});
  await expect(panel(h)).toBeVisible();
  await expect(h.page.locator('.ty-slip').filter({ hasText: 'Sto lat, Kuba!' })).toBeVisible();
  await h.tap('.ty-who button');
  await screen(h, 'guest.profile');
  await expect(field(h, 'Nazwisko')).toHaveValue('Nowak');
});

test('75 nick ma własny guzik: zajęty mówi to od razu, wolny zapisuje', { sample: false }, async (h) => {
  await profile(h, 1);
  await field(h, 'Nick').fill('hania');
  await expect(line(h, 'Nick').getByRole('alert')).toHaveText('Ten nick jest zajęty');
  await field(h, 'Nick').fill('kuba.nowy');
  await expect(line(h, 'Nick')).toContainText('Wolny');
  await h.tap(h.page.getByRole('button', { name: 'Ustaw ten nick' }));
  await expect(h.page.locator('.pr-card small')).toContainText('@kuba.nowy');
});
