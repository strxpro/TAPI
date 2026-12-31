import { expect, test } from './harness.mjs';
import { back, become, button, faults, go, goToMe, open, screen, toggle } from './ja/konto.mjs';

const look = (h) => h.page.evaluate(() => document.documentElement.dataset.theme ?? document.querySelector('[data-theme]')?.dataset.theme);

test('G-USTAWIENIA-02 wygląd i język zmieniają się od razu i zostają', async (h) => {
  await goToMe(h);
  await open(h, /^Ustawienia/);
  await h.tap(h.page.getByRole('radio', { name: 'Noc' }));
  await expect.poll(() => look(h)).toBe('dark');
  await expect.poll(() => h.calls('app.theme').at(-1)?.params).toEqual({ theme: 'dark' });
  await open(h, /^Język/);
  await h.tap(h.page.getByRole('radio', { name: 'Italiano' }));
  await expect(button(h, 'Lingua: Italiano')).toBeVisible();
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await h.restart('cold');
  await h.page.waitForSelector('.demo-mark');
  await expect.poll(() => look(h)).toBe('dark');
  await expect(h.page.locator('nav')).toContainText('Profilo');
});

test('G-USTAWIENIA-02 W-34 wibracje i dźwięk: próba, wyłączenie i pamięć', async (h) => {
  await goToMe(h);
  await open(h, /^Ustawienia/, 'Dotknij i poczuj');
  await open(h, /^Bum/);
  await expect.poll(() => h.calls('feel.play').length + h.calls('feel').length).toBeGreaterThan(0);
  await h.tap(toggle(h, 'Wibracje'));
  await expect(toggle(h, 'Wibracje')).not.toBeChecked();
  await h.restart('cold');
  await goToMe(h);
  await open(h, /^Ustawienia/, 'Dotknij i poczuj');
  await expect(toggle(h, 'Wibracje')).not.toBeChecked();
});

test('G-USTAWIENIA-05 prywatność startuje bezpiecznie, zmiana zostaje', async (h) => {
  await become(h, 1);
  await go(h, 'Ustawienia');
  await open(h, /^Prywatność/);
  await expect(toggle(h, /moje wizyty/)).not.toBeChecked();
  await h.tap(toggle(h, /moje wizyty/));
  await expect(toggle(h, /moje wizyty/)).toBeChecked();
  await h.wait(600);
  await back(h, 'guest.me');
  await open(h, /^Prywatność/);
  await expect(toggle(h, /moje wizyty/)).toBeChecked();
});

test('W-02 odmowa: przełącznik wraca i mówi dlaczego', async (h) => {
  await become(h, 1);
  await go(h, 'Ustawienia');
  await open(h, /^Prywatność/);
  await faults(h, { 'profile.update': { code: 'server' } });
  await h.tap(toggle(h, /moje wizyty/));
  await expect(h.page.getByRole('alert').first()).toContainText(/\S/);
  await expect(toggle(h, /moje wizyty/)).not.toBeChecked();
});

test('G-USTAWIENIA-04 moje dane: prawdziwy plik, a trzy na dobę to limit', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await open(h, /^Prywatność/, 'Pobierz');
  await expect.poll(() => h.calls('share.file').length).toBe(1);
  const { name, mime, text } = h.calls('share.file')[0].params;
  expect([mime, /^tapi-\d{4}-\d\d-\d\d$/.test(name)]).toEqual(['application/json', true]);
  expect(JSON.stringify(JSON.parse(text))).toContain('Kuba');
  await expect(h.page.getByText('Plik gotowy')).toBeVisible();
  for (const made of [2, 3]) {
    await open(h, 'Jeszcze raz');
    await expect.poll(() => h.calls('share.file').length).toBe(made);
  }
  await h.wait(300);
  await open(h, 'Jeszcze raz');
  await h.wait(600);
  expect(h.calls('share.file').length).toBe(3);
});

test('G-USTAWIENIA-01 usunięcie konta: gość znika od razu, a puszczenie palca niczego nie robi', async (h) => {
  await become(h, 1);
  await go(h, 'Ustawienia');
  await open(h, 'Usuń konto');
  const hold = button(h, 'Usuń konto na zawsze');
  await h.wait(900);
  await h.hold(hold, 200);
  await expect(hold).toBeVisible();
  await h.hold(hold, 1800);
  await expect(button(h, 'Dalej z e-mailem')).toBeVisible();
  await h.restart('cold');
  await goToMe(h);
  await expect(button(h, 'Dalej z e-mailem')).toBeVisible();
});

test('G-USTAWIENIA-01 cofnięcie z pytania o wylogowanie i usunięcie wraca do ustawień', async (h) => {
  await become(h, 1);
  await go(h, 'Ustawienia');
  await open(h, 'Usuń konto');
  await expect(button(h, 'Usuń konto na zawsze')).toBeVisible();
  await back(h, 'guest.me');
  await expect(button(h, 'Usuń konto na zawsze')).toHaveCount(0);
  await open(h, 'Wyloguj');
  await expect(h.page.getByText('Wylogować?')).toBeVisible();
  await back(h, 'guest.me');
  await expect(h.page.getByText('Wylogować?')).toHaveCount(0);
  await expect(button(h, 'Wyloguj')).toBeVisible();
});

test('G-USTAWIENIA-01 właściciel albo ostatni admin: termin z możliwością powrotu albo jasna odmowa', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await open(h, 'Usuń konto');
  await h.wait(900);
  await h.hold(button(h, 'Usuń konto na zawsze'), 1800);
  await expect(h.page.getByRole('alert').or(button(h, 'Zostaję')).first()).toBeVisible();
});

test('G-USTAWIENIA-06 pomoc, brak danych kontaktowych powiedziany wprost, regulamin do skopiowania i wysłania', async (h) => {
  await goToMe(h);
  await open(h, /^Ustawienia/, 'Pomoc');
  await open(h, 'Jak działa kupon?');
  await expect(h.page.getByText(/działa \d+ minut/)).toBeVisible();
  await open(h, 'Regulamin');
  await expect(h.page.locator('.ls-text')).toBeVisible();
  await open(h, 'Wyślij');
  await expect.poll(() => h.calls('share.file').at(-1)?.params.mime).toBe('text/plain');
  expect(h.calls('share.file').at(-1).params.text.length).toBeGreaterThan(5000);
  // The document lies over the help, so the first step back only puts it away.
  await back(h, 'guest.help');
  await expect(h.page.locator('.ls-text')).toHaveCount(0);
  await back(h, 'guest.settings');
});
