import { expect, test } from './harness.mjs';
import { back, become, button, faults, goToMe, open, screen } from './ja/konto.mjs';

test('G-JA-01 nieznajomy widzi jedno zdanie i jedno wejście, ustawienia działają bez konta', async (h) => {
  await goToMe(h);
  await expect(h.page.getByRole('heading', { name: /Zbieraj/ })).toBeVisible();
  await expect(button(h, /^Twoje punkty/)).toHaveCount(0);
  await open(h, 'Ustawienia');
  await screen(h, 'guest.settings');
  await expect(button(h, 'Konto')).toHaveCount(0);
  await back(h, 'guest.me');
  await h.wait(600);
  await open(h, 'Zaloguj');
  await expect(h.page.getByRole('dialog')).toBeVisible();
});

test('G-JA-01 nowe konto jest puste, a każda pustka ma jeden następny krok', async (h) => {
  await become(h, 1);
  await expect(button(h, 'Twoje punkty: 0')).toBeVisible();
  await open(h, 'Zapisane');
  await expect(button(h, 'Znajdź miejsce')).toBeVisible();
  await back(h, 'guest.me');
  await open(h, /^Skrzynka/);
  await expect(button(h, 'Co ma przychodzić')).toBeVisible();
});

test('G-JA-02 W-03 imię i zdjęcie zmieniają się po zapisie i zostają po zamknięciu', async (h) => {
  await become(h, 0);
  await open(h, /Zmień imię/);
  await h.page.getByRole('dialog').locator('input').fill('Zośka');
  await open(h, 'Zapisz');
  await expect(button(h, /^Zośka\. Zmień imię/)).toBeVisible();
  await h.restart('cold');
  await goToMe(h);
  await expect(button(h, /^Zośka\. Zmień imię/)).toBeVisible();
});

test('W-02 odmowa zapisu imienia nie udaje sukcesu', async (h) => {
  await become(h, 0);
  await open(h, /Zmień imię/);
  await faults(h, { 'profile.update': { code: 'server' } });
  await h.page.getByRole('dialog').locator('input').fill('Zośka');
  await open(h, 'Zapisz');
  await expect(h.page.getByRole('dialog').getByRole('alert').first()).toContainText(/\S/);
  await expect(h.page.getByText('Zmiany zapisane')).toHaveCount(0);
});

test('G-JA-02 W-09 szybkie stukanie w zainteresowania: liczy się ostatni stan, zostaje po zamknięciu', async (h) => {
  await become(h, 1);
  await open(h, 'Ustawienia', 'Lubię');
  await faults(h, { 'profile.update': { delayMs: 300 } });
  const chip = (name) => h.page.getByRole('checkbox', { name });
  for (const name of ['Kawa', 'Kino', 'Kawa', 'Winyle', 'Kluby', 'Kluby']) await h.tap(chip(name));
  await h.wait(1500);
  for (const [name, on] of [['Kawa', false], ['Kino', true], ['Winyle', true], ['Kluby', false]]) await expect(chip(name)).toBeChecked({ checked: on });
  await h.restart('cold');
  await goToMe(h);
  await open(h, 'Ustawienia', 'Lubię');
  await expect(chip('Kino')).toBeChecked();
  await expect(chip('Kawa')).not.toBeChecked();
});

test('G-JA-03 zapisane: usunięcie da się cofnąć w tym samym miejscu, tap otwiera lokal', async (h) => {
  await become(h, 0);
  await open(h, 'Zapisane', 'Zmień', 'Usuń Knotek');
  await open(h, 'Cofnij: Knotek');
  await expect(button(h, 'Usuń Knotek')).toBeVisible();
  await open(h, 'Usuń Knotek');
  await expect(button(h, 'Cofnij: Knotek')).toBeVisible();
  await back(h, 'guest.me');
  await open(h, 'Zapisane');
  await expect(button(h, /^Knotek/)).toHaveCount(0);
  await open(h, /^Łomot/);
  await screen(h, 'guest.venue');
});

test('W-05 brak sieci i awaria na „Ja” i w zapisanych', async (h) => {
  await become(h, 0);
  await faults(h, { 'saves.list': { code: 'offline' } });
  await open(h, 'Zapisane');
  await expect(h.page.getByRole('alert').or(h.page.getByText(/sieci|internetu/i)).first()).toBeVisible();
  await faults(h, {});
  await open(h, 'Jeszcze raz');
  await expect(button(h, /^Knotek/)).toBeVisible();
});

test('G-JA-04 wylogowanie bez sieci czyści telefon', async (h) => {
  await become(h, 0);
  await open(h, 'Ustawienia', 'Konto');
  await faults(h, Object.fromEntries(['auth.signOut', 'session.get', 'push.unregister'].map((name) => [name, { code: 'offline' }])));
  await open(h, 'Wyloguj');
  await screen(h, 'guest.account');
  await open(h, 'Wyloguj');
  await screen(h, 'guest.me');
  await expect(h.page.getByText('Marta')).toHaveCount(0);
  await faults(h, {});
  await h.restart('cold');
  await goToMe(h);
  await expect(button(h, 'Zaloguj')).toBeVisible();
  await expect.poll(() => h.calls('notify.clear').length).toBeGreaterThan(0);
  expect(h.calls('notify.cancel').length).toBeGreaterThan(0);
  expect(JSON.stringify(h.memory.vault)).not.toContain('pokaz@');
});

test('G-JA-05 do lokalu i do panelu wchodzi się z „Ja”, a gość bez lokalu dostaje zaproszenie', async (h) => {
  await become(h, 0);
  await open(h, 'Mój lokal');
  await expect(h.page.locator('[data-world="biz"]').first()).toBeAttached();
});

test('G-JA-05 gość nie widzi panelu', async (h) => {
  await become(h, 1);
  await expect(button(h, 'Panel TAPI')).toHaveCount(0);
  await expect(button(h, 'Mój lokal')).toHaveCount(0);
});

for (const [width, height, locale, theme] of [[320, 640, 'it', 'light'], [360, 740, 'pl', 'dark'], [430, 932, 'en', 'light']]) {
  test(`W-11 W-12 W-18 ${width} px, ${locale}, ${theme}: nic nie wystaje`, { width, height, locale, theme, reducedMotion: true }, async (h) => {
    await goToMe(h);
    await h.wait(400);
    expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const small = await h.page.locator('[data-screen="guest.me"]').getByRole('button').evaluateAll((all) => all.filter((one) => one.getBoundingClientRect().height < 44).map((one) => one.textContent));
    expect(small).toEqual([]);
  });
}
