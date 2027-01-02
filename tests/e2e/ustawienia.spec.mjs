import { expect, test } from './harness.mjs';
import { back, become, button, faults, go, goToMe, open, panel, room, screen, signIn, toggle } from './ja/konto.mjs';

const look = (h) => h.page.evaluate(() => document.documentElement.dataset.theme ?? document.querySelector('[data-theme]')?.dataset.theme);
/** Kuba starts from nothing, as in the app. With the sample history he would run a venue, and that is closed first. */
const emptyGuest = { sample: false };
const settings = async (h, role) => { await (role === undefined ? goToMe(h) : become(h, role)); await go(h, 'Ustawienia'); };

test('G-USTAWIENIA-02 wygląd i język zmieniają się od razu i zostają', async (h) => {
  await settings(h);
  await h.tap(h.page.getByRole('radio', { name: 'Noc' }));
  await expect.poll(() => look(h)).toBe('dark');
  await expect.poll(() => h.calls('app.theme').at(-1)?.params).toEqual({ theme: 'dark' });
  await h.tap(room(h).getByRole('radio', { name: 'Italiano' }));
  await expect(room(h).getByRole('heading', { name: 'Lingua' })).toBeVisible();
  await h.restart('cold');
  await h.page.waitForSelector('.demo-mark');
  await expect.poll(() => look(h)).toBe('dark');
  await expect(h.page.locator('nav')).toContainText('Profilo');
});

test('G-USTAWIENIA-02 wielkość liter działa w całej aplikacji od razu i zostaje', async (h) => {
  const size = () => h.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await settings(h);
  const before = await size();
  await h.tap(panel(h).getByRole('radio', { name: 'Największe' }));
  await expect.poll(size).toBeGreaterThan(before * 1.2);
  await h.restart('cold');
  await h.page.waitForSelector('.demo-mark');
  expect(await size()).toBeGreaterThan(before * 1.2);
  await goToMe(h);
  await go(h, 'Ustawienia');
  await h.tap(panel(h).getByRole('radio', { name: 'Zwykłe' }));
  await expect.poll(size).toBe(before);
});

test('G-USTAWIENIA-02 W-34 wibracje i dźwięk: próba, wyłączenie i pamięć', async (h) => {
  await settings(h);
  await open(h, 'Dotknij i poczuj', /^Bum/);
  await expect.poll(() => h.calls('feel.play').length + h.calls('feel').length).toBeGreaterThan(0);
  await h.tap(toggle(h, 'Wibracje'));
  await expect(toggle(h, 'Wibracje')).not.toBeChecked();
  await h.restart('cold');
  await settings(h);
  await expect(toggle(h, 'Wibracje')).not.toBeChecked();
});

test('G-USTAWIENIA-05 prywatność startuje bezpiecznie, zmiana zostaje', async (h) => {
  await settings(h, 1);
  await open(h, /^Kto Cię widzi/);
  await expect(toggle(h, /moje wizyty/)).not.toBeChecked();
  await h.tap(toggle(h, /moje wizyty/));
  await expect(toggle(h, /moje wizyty/)).toBeChecked();
  await h.wait(600);
  await back(h);
  await open(h, /^Kto Cię widzi/);
  await expect(toggle(h, /moje wizyty/)).toBeChecked();
});

test('„Pomagaj ulepszać TAPI”: wyłącza się jednym ruchem także bez konta i zostaje wyłączone', emptyGuest, async (h) => {
  const help = () => toggle(h, /^Pomagaj ulepszać TAPI/);
  await settings(h);
  await open(h, /^Kto Cię widzi/);
  await expect(help()).toBeChecked();
  await help().evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(help());
  await expect(help()).not.toBeChecked();
  await expect(h.page.getByText('Nic nie liczymy na tym telefonie.').last()).toBeVisible();
  await h.restart('cold');
  await settings(h);
  await open(h, /^Kto Cię widzi/);
  await expect(help()).not.toBeChecked();
});

test('W-02 odmowa: przełącznik wraca i mówi dlaczego', async (h) => {
  await settings(h, 1);
  await open(h, /^Kto Cię widzi/);
  await faults(h, { 'profile.update': { code: 'server' } });
  await h.tap(toggle(h, /moje wizyty/));
  await expect(h.page.getByRole('alert').first()).toContainText(/\S/);
  await expect(toggle(h, /moje wizyty/)).not.toBeChecked();
});

test('G-USTAWIENIA-04 moje dane: prawdziwy plik, a trzy na dobę to limit', async (h) => {
  await settings(h, 0);
  await open(h, /^Konto i bezpieczeństwo/, 'Pobierz');
  await expect.poll(() => h.calls('share.file').length).toBe(1);
  const { name, mime, text } = h.calls('share.file')[0].params;
  expect([mime, /^tapi-\d{4}-\d\d-\d\d$/.test(name)]).toEqual(['application/json', true]);
  expect(JSON.stringify(JSON.parse(text))).toContain('pokaz@tapi.app');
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

test('G-USTAWIENIA-04 nowy adres e-mail: zły kod nie przechodzi, dobry zmienia adres', async (h) => {
  await settings(h, 1);
  await open(h, /^Konto i bezpieczeństwo/, /^E-mail/);
  const sheet = h.page.getByRole('dialog').last();
  await sheet.getByRole('textbox').fill('kuba.nowy@tapi.app');
  await open(h, 'Wyślij kod');
  await expect(sheet).toContainText('kuba.nowy@tapi.app');
  const code = /\d{6}/.exec((await sheet.textContent()) ?? '')?.[0] ?? '';
  expect(code).toHaveLength(6);
  const wrong = code === '111111' ? '222222' : '111111';
  await sheet.getByRole('textbox').last().fill(wrong);
  await expect(sheet.getByText(/nie ten kod/)).toBeVisible();
  await open(h, 'Wpisz za mnie');
  await expect(h.page.locator('[data-screen="guest.account"]').getByText('kuba.nowy@tapi.app')).toBeVisible();
});

test('G-USTAWIENIA-04 sposoby logowania i urządzenia: to urządzenie jest nazwane, Google da się połączyć i odłączyć', async (h) => {
  await settings(h, 1);
  await open(h, /^Konto i bezpieczeństwo/);
  const here = h.page.locator('[data-screen="guest.account"]');
  await expect(here.getByText('To urządzenie')).toBeVisible();
  await h.tap(here.getByRole('button', { name: /Połącz/ }).first());
  await expect(here.getByRole('button', { name: /Odłącz/ }).first()).toBeVisible();
  await h.tap(here.getByRole('button', { name: /Odłącz/ }).first());
  await expect(here.getByRole('button', { name: /Odłącz/ })).toHaveCount(0);
});

test('G-USTAWIENIA-01 usunięcie od razu: gość znika, a puszczenie palca niczego nie robi', emptyGuest, async (h) => {
  await settings(h, 1);
  await open(h, 'Usuń konto');
  await h.tap(h.page.getByRole('radio', { name: 'Od razu' }));
  const hold = button(h, 'Usuń konto na zawsze');
  await h.wait(900);
  await h.hold(hold, 200);
  await expect(hold).toBeVisible();
  await h.hold(hold, 1800);
  await expect(h.page.getByRole('dialog').getByText('Usunąć konto na stałe?')).toHaveCount(0);
  await expect(h.page.getByText('gosc@tapi.app')).toHaveCount(0);
  await h.restart('cold');
  await goToMe(h);
  await expect(signIn(h)).toBeVisible();
});

test('G-USTAWIENIA-01 usunięcie za 30 dni: konto działa dalej i mówi, do kiedy', emptyGuest, async (h) => {
  await settings(h, 1);
  await open(h, 'Usuń konto');
  await expect(h.page.getByRole('radio', { name: 'Za 30 dni' })).toBeChecked();
  await h.wait(900);
  await h.hold(button(h, 'Usuń konto na zawsze'), 1800);
  await expect(room(h).getByRole('heading', { name: /^Konto zniknie najpóźniej/ })).toBeVisible();
  await expect(button(h, 'Twój profil: Kuba')).toBeVisible();
  await open(h, 'Zostaję');
  await expect(panel(h).getByRole('heading', { name: /^Konto zniknie/ })).toHaveCount(0);
});

test('G-USTAWIENIA-01 cofnięcie z pytania o wylogowanie i usunięcie wraca do ustawień', async (h) => {
  await settings(h, 1);
  await open(h, 'Usuń konto');
  await expect(button(h, 'Usuń konto na zawsze')).toBeVisible();
  await back(h);
  await expect(button(h, 'Usuń konto na zawsze')).toHaveCount(0);
  await open(h, 'Wyloguj');
  await expect(h.page.getByText('Wylogować?')).toBeVisible();
  await back(h);
  await expect(h.page.getByText('Wylogować?')).toHaveCount(0);
  await expect(button(h, 'Wyloguj')).toBeVisible();
});

test('G-USTAWIENIA-01 właściciel albo ostatni admin: termin z możliwością powrotu albo jasna odmowa', async (h) => {
  await settings(h, 0);
  await open(h, 'Usuń konto');
  await h.wait(900);
  await h.hold(button(h, 'Usuń konto na zawsze'), 1800);
  await expect(h.page.getByRole('alert').or(button(h, 'Zostaję')).first()).toBeVisible();
});

test('G-USTAWIENIA-06 pomoc, brak danych kontaktowych powiedziany wprost, regulamin do skopiowania i wysłania', async (h) => {
  await settings(h);
  await open(h, /^Pomoc/);
  await screen(h, 'guest.help');
  await open(h, 'Jak działa kupon?');
  await expect(h.page.getByText(/działa \d+ minut/)).toBeVisible();
  await expect(h.page.getByText(/Pojawią się przed startem/).or(button(h, 'Napisz')).first()).toBeAttached();
  await open(h, 'Regulamin');
  await expect(h.page.locator('.ls-text')).toBeVisible();
  await open(h, 'Wyślij');
  await expect.poll(() => h.calls('share.file').at(-1)?.params.mime).toBe('text/plain');
  expect(h.calls('share.file').at(-1).params.text.length).toBeGreaterThan(5000);
  // The document lies over the help, so the first step back only puts it away.
  await back(h, 'guest.help');
  await expect(h.page.locator('.ls-text')).toHaveCount(0);
  await back(h);
});

test('G-USTAWIENIA-06 pomoc prowadzi prosto na ekran, o którym mówi', async (h) => {
  await settings(h);
  await open(h, /^Pomoc/);
  const row = h.page.locator('[data-screen="guest.help"]').getByRole('button', { name: 'W pobliżu' });
  await row.evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(row);
  await open(h, 'Jasne, zaczynam');
  await screen(h, 'guest.map');
});
