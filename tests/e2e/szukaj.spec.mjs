import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const field = (h) => h.page.getByRole('searchbox');
const dialog = (h) => h.page.getByRole('dialog');
const line = (h) => dialog(h).getByText(/wynik/);
async function open(h) {
  await h.tap(button(h, 'Szukaj'));
  await expect(field(h)).toBeVisible();
  await expect(line(h)).toBeVisible();
}

test('G-SZUKAJ-01 filtry: tylko rodzaje, które są, a liczba na przycisku zgadza się z listą', city, async (h) => {
  await h.tap(button(h, 'Filtruj i sortuj').first());
  const kinds = dialog(h).getByRole('group', { name: 'Kategoria' }).getByRole('button');
  await expect(kinds.first()).toBeVisible();
  expect(await kinds.count()).toBeGreaterThan(3);
  await h.wait(500);
  for (const i of [1, 2]) {
    await h.tap(kinds.nth(i));
    await expect(kinds.nth(i)).toHaveAttribute('aria-pressed', 'true');
    await h.wait(500);
    const said = Number.parseInt((await dialog(h).getByRole('button', { name: /^Pokaż \d/ }).textContent()).replace(/\D+/, ''), 10);
    expect(said).toBeGreaterThan(0);
    if (i === 2) {
      await h.tap(dialog(h).getByRole('button', { name: /^Pokaż \d/ }));
      await expect(dialog(h)).toHaveCount(0);
      await expect(h.page.getByText(new RegExp(`^${said} miejsc`)).first()).toBeAttached();
    } else await h.tap(dialog(h).getByRole('button', { name: 'Wyczyść' }));
  }
});

test('G-SZUKAJ-02 szybkie pisanie pyta najwyżej dwa razy, „sernik” znajduje danie z ceną', city, async (h) => {
  await open(h);
  await h.page.evaluate(() => {
    globalThis.asked = [];
    globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void globalThis.asked.push(key) });
  });
  await field(h).pressSequentially('sernik', { delay: 60 });
  await expect(button(h, /^Zorzyk, Sernik.*zł/)).toBeVisible();
  expect(await h.page.evaluate(() => globalThis.asked.filter((one) => one === 'venues.list').length)).toBeLessThanOrEqual(2);
  await field(h).fill('zarko');
  await expect(button(h, /^Żarko/)).toBeVisible();
});

test('G-SZUKAJ-02 G-SZUKAJ-03 nic nie ma: zdanie, trzy prawdziwe miejsca i „Wyczyść”', city, async (h) => {
  await open(h);
  await field(h).fill('xyzzy');
  await expect(dialog(h).getByText('Nic nie znaleźliśmy')).toBeVisible();
  await expect(dialog(h).locator('.k-venue')).toHaveCount(3);
  await h.tap(dialog(h).getByRole('button', { name: 'Wyczyść' }).last());
  await expect(field(h)).toHaveValue('');
  await expect(dialog(h).getByText(/^12 wyników/)).toBeVisible();
});

test('G-SZUKAJ-03 tekst i filtry wracają po obejrzeniu lokalu', city, async (h) => {
  await open(h);
  await h.tap(dialog(h).getByRole('button', { name: 'Otwarte teraz' }));
  await field(h).fill('sernik');
  await h.tap(button(h, /^Zorzyk, Sernik/));
  await expect(dialog(h)).toHaveCount(0);
  await h.wait(900);
  await h.tap(h.page.getByRole('button', { name: 'Zamknij' }).last());
  await expect(field(h)).toHaveValue('sernik', { timeout: 6000 });
  await expect(button(h, 'Otwarte teraz')).toHaveAttribute('aria-pressed', 'true');
});

test('G-MIASTO-07 „Dlaczego taka kolejność?” odpowiada w środku', city, async (h) => {
  await open(h);
  await h.tap(button(h, 'Dlaczego taka kolejność?'));
  await expect(dialog(h).getByText(/reklam/i).last()).toBeVisible();
});

test('G-SZUKAJ-03 obejrzany wynik zostaje w ostatnio szukanych, a „Wyczyść” je zabiera', city, async (h) => {
  await open(h);
  await field(h).fill('zarko');
  await h.tap(dialog(h).getByRole('button', { name: /^Żarko/ }));
  await expect(dialog(h)).toHaveCount(0);
  await h.wait(900);
  await h.tap(h.page.getByRole('button', { name: 'Zamknij' }).last());
  await expect(field(h)).toHaveValue('zarko', { timeout: 6000 });
  await field(h).fill('');
  await expect(dialog(h).getByText('Ostatnio szukane')).toBeVisible();
  await h.tap(dialog(h).getByRole('button', { name: 'zarko' }));
  await expect(field(h)).toHaveValue('zarko');
  await field(h).fill('');
  await h.tap(dialog(h).getByRole('button', { name: 'Wyczyść' }).first());
  await expect(dialog(h).getByText('Ostatnio szukane')).toHaveCount(0);
});
