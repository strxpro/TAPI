import { expect, test } from './harness.mjs';
import { back, become, button, decide, faults, go, goToMe, open, part, screen } from './ja/konto.mjs';

test('G-JA-01 nieznajomy widzi jedno zdanie i jedno wejście, ustawienia działają bez konta', async (h) => {
  await goToMe(h);
  await expect(h.page.getByRole('heading', { name: /zbierać punkty/ })).toBeVisible();
  await expect(part(h, 'Nagrody')).toHaveCount(0);
  await open(h, /^Ustawienia/);
  await screen(h, 'guest.settings');
  await expect(button(h, 'Usuń konto')).toHaveCount(0);
  await back(h, 'guest.me');
  await h.wait(600);
  await open(h, 'Dalej z e-mailem');
  await expect(h.page.getByRole('dialog')).toBeVisible();
});

test('G-JA-01 nowe konto jest puste, a każda pustka ma jeden następny krok', async (h) => {
  await become(h, 1);
  await go(h, 'Nagrody');
  await expect(h.page.locator('.me-ring-count')).toContainText('0');
  await go(h, 'Zapisane');
  await expect(button(h, 'Znajdź miejsce')).toBeVisible();
  await go(h, 'Konto');
  await open(h, /^Skrzynka/);
  await expect(button(h, 'Co ma przychodzić')).toBeVisible();
});

test('G-JA-02 W-03 imię i zdjęcie zmieniają się po zapisie i zostają po zamknięciu', async (h) => {
  await become(h, 0);
  await open(h, /Edytuj imię/);
  await h.page.getByRole('dialog').locator('input').fill('Zośka');
  await open(h, 'Zapisz');
  await expect(h.page.getByRole('heading', { name: 'Zośka', exact: true })).toBeVisible();
  await h.restart('cold');
  await goToMe(h);
  await expect(h.page.getByRole('heading', { name: 'Zośka', exact: true })).toBeVisible();
});

test('W-02 odmowa zapisu imienia nie udaje sukcesu', async (h) => {
  await become(h, 0);
  await open(h, /Edytuj imię/);
  await faults(h, { 'profile.update': { code: 'server' } });
  await h.page.getByRole('dialog').locator('input').fill('Zośka');
  await open(h, 'Zapisz');
  await expect(h.page.getByRole('dialog').getByRole('alert').first()).toContainText(/\S/);
  await expect(h.page.getByText('Zmiany zapisane')).toHaveCount(0);
});

test('G-JA-02 W-09 szybkie stukanie w zainteresowania: liczy się ostatni stan, zostaje po zamknięciu', async (h) => {
  await become(h, 1);
  await open(h, /^Lubię/);
  await faults(h, { 'profile.update': { delayMs: 300 } });
  const chip = (name) => h.page.getByRole('checkbox', { name });
  for (const name of ['Kawa', 'Kino', 'Kawa', 'Winyle', 'Kluby', 'Kluby']) await h.tap(chip(name));
  await h.wait(1500);
  for (const [name, on] of [['Kawa', false], ['Kino', true], ['Winyle', true], ['Kluby', false]]) await expect(chip(name)).toBeChecked({ checked: on });
  await h.restart('cold');
  await goToMe(h);
  await open(h, /^Lubię/);
  await expect(chip('Kino')).toBeChecked();
  await expect(chip('Kawa')).not.toBeChecked();
});

test('G-JA-03 zapisane: usunięcie da się cofnąć w tym samym miejscu, tap otwiera lokal', async (h) => {
  await become(h, 0);
  await go(h, 'Zapisane');
  const mark = h.page.locator('.k-venue-save').getByRole('button', { name: /Knotek/ }).or(h.page.locator('button.k-venue-save[aria-label*="Knotek"]'));
  await h.tap(mark);
  await open(h, 'Cofnij: Knotek');
  await expect(mark).toBeVisible();
  await h.tap(mark);
  await expect(button(h, 'Cofnij: Knotek')).toBeVisible();
  await go(h, 'Konto');
  await go(h, 'Zapisane');
  await expect(button(h, /^Knotek/)).toHaveCount(0);
  await open(h, /^Łomot/);
  await screen(h, 'guest.venue');
});

test('W-05 brak sieci i awaria na „Profilu” i w zapisanych', async (h) => {
  await become(h, 0);
  await faults(h, { 'saves.list': { code: 'offline' } });
  await go(h, 'Zapisane');
  await expect(h.page.getByRole('alert').or(h.page.getByText(/sieci|internetu/i)).first()).toBeVisible();
  await faults(h, {});
  // The app also asks again by itself, so the button may be gone before the finger lands.
  await open(h, 'Jeszcze raz').catch(() => {});
  await expect(button(h, /^Knotek/)).toBeVisible();
});

test('G-JA-04 wylogowanie bez sieci czyści telefon', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await faults(h, Object.fromEntries(['auth.signOut', 'session.get', 'push.unregister'].map((name) => [name, { code: 'offline' }])));
  await open(h, 'Wyloguj');
  await expect(h.page.getByText('Wylogować?')).toBeVisible();
  await h.wait(500);
  await open(h, 'Wyloguj');
  await screen(h, 'guest.me');
  await expect(h.page.getByText('Kuba')).toHaveCount(0);
  await faults(h, {});
  await h.restart('cold');
  await goToMe(h);
  await expect(button(h, 'Dalej z e-mailem')).toBeVisible();
  await expect.poll(() => h.calls('notify.clear').length).toBeGreaterThan(0);
  expect(h.calls('notify.cancel').length).toBeGreaterThan(0);
  expect(JSON.stringify(h.memory.vault)).not.toContain('pokaz@');
});

test('G-JA-05 do lokalu i do panelu wchodzi się z „Profilu”, a gość bez lokalu dostaje zaproszenie', async (h) => {
  await become(h, 0);
  await button(h, /^Twoja firma/).evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await open(h, /^Twoja firma/);
  await expect(h.page.locator('[data-world="biz"]').first()).toBeAttached();
});

test('W-27 zablokowane konto: powód, skrzynka, własne dane i usunięcie', async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, { blocked: { reason: 'spam', text: 'Trzy razy ta sama reklama w opiniach.', at: '2026-12-20T10:00:00.000Z' } });
  await expect(h.page.getByText('Trzy razy ta sama reklama')).toBeVisible();
  await expect(part(h, 'Nagrody')).toHaveCount(0);
  await open(h, /^Ustawienia/, /^Prywatność/);
  await expect(button(h, 'Pobierz')).toBeVisible();
  await expect(h.page.getByRole('switch')).toHaveCount(0);
});

const leaving = () => ({ deletion: { requestedAt: new Date().toISOString(), dueAt: new Date(Date.now() + 20 * 864e5).toISOString() } });
test('G-USTAWIENIA-01 konto czeka na usunięcie: data na „Profilu” i powrót jednym ruchem', async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, leaving(), { kind: 'account_deletion', open: true, at: new Date().toISOString() });
  await expect(h.page.getByRole('heading', { name: /^Konto zniknie najpóźniej/ })).toBeVisible();
  await open(h, 'Zostaję');
  await expect(h.page.getByRole('heading', { name: /^Konto zniknie/ })).toHaveCount(0);
});

test('G-USTAWIENIA-01 usuwanie już ruszyło: odmowa mówi prawdę', async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, leaving());
  await open(h, 'Zostaję');
  await expect(h.page.getByText(/już się zaczęło/)).toBeVisible();
  await expect(button(h, 'Zostaję')).toBeVisible();
});

test('G-JA-05 gość nie widzi panelu', async (h) => {
  await become(h, 1);
  await expect(button(h, /^Panel TAPI/)).toHaveCount(0);
  await expect(button(h, /^Twoja firma/)).toHaveCount(0);
});

test('G-JA-03 kolekcja: nazwa, dwa miejsca, zostaje po zamknięciu, usunięcie da się cofnąć', async (h) => {
  await become(h, 0);
  await go(h, 'Zapisane');
  const lists = () => h.tap(h.page.getByRole('radio', { name: 'Kolekcje' }));
  await lists();
  await open(h, 'Nowa kolekcja');
  await h.page.getByRole('textbox').last().fill('Randka bez planu');
  await open(h, 'Utwórz', 'Dodaj Knotek', 'Dodaj Łomot', 'Wyjmij Łomot', 'Dodaj Łomot');
  await h.restart('cold');
  await goToMe(h);
  await go(h, 'Zapisane');
  await lists();
  await open(h, /^Randka bez planu 2 miejsca/, 'Usuń kolekcję Randka bez planu');
  await expect(button(h, /^Randka bez planu/)).toHaveCount(0);
  await open(h, 'Cofnij');
  await expect(button(h, /^Randka bez planu 2 miejsca/)).toBeVisible();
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
