import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const field = (h) => h.page.getByRole('searchbox');
const dialog = (h) => h.page.getByRole('dialog');
async function open(h) {
  await h.tap(button(h, 'Szukaj'));
  await expect(field(h)).toBeVisible();
  await expect(dialog(h).getByText(/wynik/)).toBeVisible();
}

test('G-SZUKAJ-01 rodzaje tylko te, które są, a liczba zgadza się z listą', city, async (h) => {
  await open(h);
  const kinds = dialog(h).getByRole('group', { name: 'Rodzaj' }).getByRole('button');
  expect(await kinds.count()).toBeGreaterThan(2);
  for (let i = 0; i < 3; i++) {
    await h.tap(kinds.nth(i));
    await expect(button(h, 'Wyczyść')).toBeVisible();
    await h.wait(400);
    const said = Number.parseInt(await dialog(h).getByText(/wynik/).textContent(), 10);
    expect(said).toBeGreaterThan(0);
    await expect(dialog(h).locator('.k-stack [data-morph^="venue-"]')).toHaveCount(said);
    await h.tap(button(h, 'Wyczyść'));
    await expect(dialog(h).getByText('12 wyników')).toBeVisible();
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
  await expect(dialog(h).getByText(/Nic takiego nie mamy/)).toBeVisible();
  await expect(dialog(h).locator('[data-morph^="venue-"]')).toHaveCount(3);
  await h.tap(button(h, 'Wyczyść'));
  await expect(field(h)).toHaveValue('');
  await expect(dialog(h).getByText('12 wyników')).toBeVisible();
});

test('G-SZUKAJ-03 tekst i filtry wracają po obejrzeniu lokalu', city, async (h) => {
  await open(h);
  await h.tap(button(h, 'Otwarte teraz'));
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
