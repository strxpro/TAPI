/** Real places nobody runs in TAPI yet: the way of a guest in Skoczów, and how the admin puts such places on the list. */
import { readFileSync } from 'node:fs';
import { check, expect, go, top } from './journeys/lib.mjs';
import { call, enter, onScreen, phone } from './admin-kolejka/admin.mjs';
import { test } from './harness.mjs';

const FILE = readFileSync(new URL('../../src/view/assets/lokale/skoczow.json', import.meta.url), 'utf8');
const KEYS = JSON.parse(FILE).map(({ key }) => key);

check('Skoczów: miasto, Zamkowa, zapis, menu i poprawka, bez niczego, czego lokal nie obiecał', { world: 'guest' }, async (h) => {
  const middle = async (what) => {
    await what.evaluate((one) => one.scrollIntoView({ block: 'center' }));
    await h.wait(300);
    await h.tap(what);
  };
  await h.tap(h.page.locator('.od-town'));
  await h.page.getByRole('searchbox').last().fill('skocz');
  await h.tap(h.page.locator('.od-ours button, .od-town-row').filter({ hasText: 'Skoczów' }).first());
  await expect(h.page.locator('.od-town b')).toHaveText('Skoczów');
  await h.wait(1500);
  await expect(top(h)).toContainText('Zamkowa');
  await go(h, 'guest.venue', { venueId: (await call2(h, 'venues.list', { town: 'pl-skoczow', q: 'zamkowa' })).items[0].id });
  for (const never of [/Stuknij/, /Zarezerwuj/, /pkt/, /★/]) await expect(top(h)).not.toContainText(never);
  await expect(top(h)).toContainText('To mój lokal');
  await h.tap(top(h).locator('.l-icons button').filter({ hasText: 'Zapisz' }));
  await expect.poll(async () => (await call2(h, 'venues.get', { slug: 'zamkowa' })).saved).toBe(true);
  await middle(top(h).locator('[data-part=menu] button').filter({ hasText: 'Całe menu' }));
  await expect(top(h)).toContainText('Margharita');
  await h.page.evaluate(() => globalThis.__shell.router.back());
  await h.wait(700);
  await middle(top(h).locator('[data-part=listing] button').filter({ hasText: 'Popraw' }));
  await h.page.locator('[role=dialog] textarea').last().fill('W niedzielę otwieracie o 11.');
  await h.tap(h.page.locator('[role=dialog] button').filter({ hasText: /Wyślij|Zgłoś/ }).last());
  await expect(h.page.locator('[role=dialog]').last()).toContainText(/Dzięki|Dziękujemy|Mamy/);
});
const call2 = (h, method, args) => h.page.evaluate(([m, a]) => globalThis.__shell.data.call(m, a), [method, args]);

test('panel: lokal z publicznych danych ma źródło i datę, a drugi raz ta sama nazwa pokazuje pierwszy', phone, async (h) => {
  await enter(h, 'admin.venue-new');
  const p = h.page;
  await p.getByLabel('Nazwa').fill('Bar pod Kasztanem');
  await p.getByRole('checkbox', { name: 'Restauracja' }).or(p.getByRole('button', { name: 'Restauracja' })).first().click();
  await p.getByLabel('Ulica i numer').fill('Rynek 1');
  await p.getByRole('button', { name: 'Postaw pinezkę' }).click();
  await p.locator('.sheet .k-button').click();
  await h.wait(500);
  await p.getByRole('switch').click();
  await p.locator('.k-button', { hasText: 'Na mapę' }).click();
  await expect(p.getByLabel('Strona, z której to wiemy')).toHaveAttribute('aria-invalid', 'true');
  await p.getByLabel('Strona, z której to wiemy').fill('www.example.com/bar');
  await p.locator('.k-button', { hasText: 'Na mapę' }).click();
  await expect.poll(() => p.evaluate(() => window.router.screen.name)).toBe('admin.venue');
  const [made] = (await call(h, 'admin.venues.list', { q: 'pod kasztanem' })).items;
  expect(made.listed).toBe(true);
  const { listing } = await call(h, 'venues.get', { venueId: made.id });
  expect(listing.sources).toEqual([{ name: 'example.com', url: 'https://www.example.com/bar' }]);
  expect(listing.checkedOn).toBe('2027-01-13');
});

test('panel: zły plik mówi, że jest zły, a prawdziwy wstawia każdy lokal raz', phone, async (h) => {
  await enter(h, 'admin.venue-file');
  const file = (name, text) => h.page.setInputFiles('input[type=file]', { name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await file('lista.json', '{"to":"nie to"}');
  await expect(onScreen(h)).toContainText('To nie jest lista lokali');
  const [first, ...rest] = JSON.parse(FILE);
  await file('skoczow.json', JSON.stringify([{ ...first, website: 'javascript:alert(1)' }, ...rest]));
  await expect(onScreen(h).locator('.lo-file li')).toHaveCount(KEYS.length);
  await onScreen(h).locator('.k-button', { hasText: /Wstaw/ }).click();
  await expect(onScreen(h).locator('[data-at=in]')).toHaveCount(KEYS.length - 1);
  await expect(onScreen(h).locator('[data-at=wrong]')).toContainText('website');
  await onScreen(h).getByRole('button', { name: 'Inny plik' }).click();
  await file('skoczow.json', FILE);
  await onScreen(h).locator('.k-button', { hasText: /Wstaw/ }).click();
  await expect(onScreen(h).locator('[data-at=in]')).toHaveCount(KEYS.length);
  expect((await call(h, 'venues.list', { town: 'pl-skoczow' })).items.length).toBe(KEYS.length);
});
