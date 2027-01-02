/** The magnifier of the two panels: every section of that world, and the things of the venue or of TAPI. */
import { check, enter, expect } from './journeys/lib.mjs';
import { real } from './journeys/places.mjs';

const field = (h) => h.page.getByRole('dialog').last().getByRole('searchbox');
const found = (h, text) => h.page.getByRole('dialog').last().locator('.q-in').filter({ hasText: text }).first();
const name = (h) => h.page.evaluate(() => globalThis.__shell.router.screen.name);
const open = async (h) => {
  await h.tap(h.page.locator('.corner .find'));
  await expect(field(h)).toBeVisible();
  await h.wait(500);
};

check('lupa w firmie: spis działów, dział po słowie, rezerwacja po nazwisku i danie', { world: 'guest' }, async (h) => {
  await real(h);
  await enter(h, 'biz');
  const [find, city] = await Promise.all(['.corner .find', '.corner .to-city'].map((one) => h.page.locator(one).boundingBox()));
  expect(find.width >= 44 && find.height >= 44 && find.x + find.width <= city.x).toBe(true);
  await open(h);
  await expect(found(h, 'Godziny otwarcia')).toBeVisible();
  const guest = await h.page.evaluate(async () => {
    const { data, worlds } = globalThis.__shell;
    const venueId = worlds.venueId();
    const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const days = await data.call('biz.bookings.days', { venueId, from: day(0), to: day(20) });
    const { bookings } = await data.call('biz.bookings.list', { venueId, date: days.find((one) => one.pending + one.confirmed > 0).date });
    return bookings.find((one) => one.status === 'pending' || one.status === 'confirmed').name;
  });
  await field(h).fill(guest.slice(0, 4));
  await expect(found(h, 'Rezerwacja,')).toBeVisible();
  await field(h).fill('urlop');
  await h.tap(found(h, 'Godziny otwarcia'));
  await expect.poll(() => name(h)).toBe('biz.hours');
});

check('lupa w panelu TAPI: dział, lokal i osoba; nieznane słowo prowadzi do szukania na mieście', { world: 'guest' }, async (h) => {
  await real(h);
  await enter(h, 'admin');
  await open(h);
  await expect(found(h, 'Dziennik')).toBeVisible();
  await field(h).fill('zorzyk');
  await expect(found(h, 'Zorzyk')).toBeVisible();
  await field(h).fill('faktury');
  await h.tap(found(h, 'Faktury'));
  await expect.poll(() => name(h)).toBe('admin.invoices');
  await h.emit('back', {});
  await h.wait(700);
  await open(h);
  await field(h).fill('qwertz');
  await expect(h.page.getByRole('dialog').last().getByText('Nie ma tu „qwertz”')).toBeVisible();
  await h.tap(h.page.getByRole('dialog').last().getByRole('button', { name: 'Szukaj na mieście' }));
  await expect.poll(() => h.page.evaluate(() => globalThis.__shell.router.world)).toBe('guest');
  await expect(field(h)).toHaveValue('qwertz');
});
