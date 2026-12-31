/** The three roads that cross the worlds, walked on one phone with the same person: guest, venue, admin. */
import { asStaff } from './biz-liczby/demo.mjs';
import { ask, check, enter, expect, faults, go, place, tab, top, DAY } from './journeys/lib.mjs';

const word = (h, name) => h.page.getByRole('button', { name }).last();
const press = async (h, name, wait = 700) => {
  await word(h, name).click();
  await h.wait(wait);
};
/** The door an owner uses to go back to the city. */
const toCity = async (h) => {
  await tab(h, 'Pulpit');
  await press(h, /Zmień lokal/);
  await press(h, 'Na miasto', 1200);
  expect(await h.page.evaluate(() => globalThis.__shell.router.world)).toBe('guest');
};
const big = (h, name) => h.page.getByRole('heading', { name }).last();
const guest = { world: 'guest' };
const mine = async (h) => (await ask(h, 'bookings.mine', { when: 'upcoming' })).value.items.filter(({ venue }) => venue.id === 'v-zorzyk');

check('G-REZERWACJA-05 B-REZERWACJE-01 gość pyta o stolik, lokal przyjmuje, gość to widzi', guest, async (h) => {
  await go(h, 'guest.venue', { venueId: 'v-zorzyk' });
  await h.tap(top(h).getByRole('button', { name: 'Stolik', exact: true }));
  await h.wait(900);
  const table = top(h).locator('[data-part=table]');
  // Six people are more than this venue accepts without asking.
  for (let i = 0; i < 4; i++) await h.tap(table.locator('.stol-chair[aria-pressed=false]').first());
  await h.wait(500);
  await h.tap(table.getByRole('radio', { name: '13:30' }));
  await h.wait(400);
  await h.tap(table.getByRole('button', { name: /^Zarezerwuj/ }));
  await expect.poll(() => place(h)).toBe('guest.booking');
  await expect(top(h).locator('.b-state')).toHaveText('Czeka na lokal');
  expect(await mine(h)).toMatchObject([{ date: DAY, time: '13:30', party: 6, status: 'pending' }]);

  await enter(h, 'biz');
  await tab(h, 'Rezerwacje');
  await expect(top(h).locator('.rz-ask')).toContainText('13:30');
  // A second tap while the first one travels must not answer the next guest.
  await word(h, 'Przyjmij').dblclick();
  await h.wait(1500);
  expect((await mine(h))[0].status).toBe('confirmed');
  const { value } = await ask(h, 'biz.bookings.list', { venueId: 'v-zorzyk', date: DAY });
  expect(value.bookings.filter(({ status }) => status === 'pending').map(({ time }) => time)).toContain('17:30');

  await toCity(h);
  await expect.poll(() => place(h)).toBe('guest.booking');
  await expect(top(h).locator('.b-state')).toHaveText('Przyjęta');
});

check('G-KUPON B-ODBIERZ gość bierze kupon, obsługa wydaje, ekran gościa świętuje', guest, async (h) => {
  await go(h, 'guest.venue', { venueId: 'v-zorzyk' });
  await h.drag(top(h).locator('[data-part=rewards] .kupon-stub'), [80, 0], { ms: 300, rest: 80 });
  await expect.poll(() => place(h)).toBe('guest.claim');
  const claim = async () => (await ask(h, 'coupons.mine', {})).value.items.find(({ offerId }) => offerId === 'o-zorzyk-sernik');
  const taken = await claim();
  expect(taken.status).toBe('active');
  await expect(top(h).getByText('Miłego!')).toHaveCount(0);

  await enter(h, 'biz');
  await tab(h, 'Odbierz');
  await top(h).getByRole('radio', { name: 'Wpisz kod' }).click();
  await h.wait(500);
  for (const key of taken.code) await h.tap(top(h).getByRole('button', { name: `Znak ${key}`, exact: true }));
  await expect(big(h, /^TAK/)).toBeVisible();
  // Seeing the coupon is not giving it: only the hold settles it, and only once the server said so.
  expect((await claim()).status).toBe('active');
  await faults(h, { 'biz.redeem.confirm': { code: 'offline', times: 1 } });
  await h.hold(top(h).locator('.k-hold-hand'), 1600);
  await h.wait(900);
  await expect(big(h, 'Nagroda odebrana')).toHaveCount(0);
  expect((await claim()).status).toBe('active');
  await faults(h, {});
  await h.hold(top(h).locator('.k-hold-hand'), 1600);
  await expect(big(h, 'Nagroda odebrana')).toBeVisible();
  expect((await claim()).status).toBe('used');

  await enter(h, 'guest');
  await expect(big(h, 'Miłego!')).toBeVisible();
  // The same coupon a second time.
  expect((await ask(h, 'biz.redeem.confirm', { venueId: 'v-zorzyk', claimId: taken.id })).value?.status ?? 'refused').toMatch(/used|refused/);
});

check('B-START-01 A-KOLEJKA-01 G-MIASTO nowy lokal: wysłany, wpuszczony, na mieście', guest, async (h) => {
  const inCity = async () => (await ask(h, 'venues.list', { limit: 50 })).value.items.some(({ name }) => name === 'Baza Kotów');
  await enter(h, 'biz');
  await tab(h, 'Pulpit');
  await press(h, /Zmień lokal/);
  await press(h, 'Dodaj lokal', 1000);
  await press(h, 'Zaczynamy', 500);
  await h.page.getByRole('searchbox', { name: 'Nazwa' }).fill('Baza Kotów');
  await press(h, 'Dodaj', 900);
  await press(h, 'Kawiarnia', 900);
  await h.page.getByRole('textbox', { name: 'Ulica i numer' }).fill('Józefa 12');
  await press(h, 'Dalej', 1300);
  await press(h, 'Tu są drzwi', 1100);
  await press(h, 'Dalej', 900);
  await h.page.getByRole('textbox', { name: 'Telefon' }).fill('600700800');
  await press(h, 'Dalej', 900);
  // How to check them: a call is chosen already.
  await press(h, 'Dalej', 900);
  for (const box of await h.page.getByRole('checkbox').all()) await box.click();
  await press(h, 'Wyślij', 1300);
  await expect(top(h).getByRole('heading', { name: 'Sprawdzamy' })).toBeVisible();
  expect(await inCity()).toBe(false);

  await enter(h, 'admin');
  const first = async () => (await ask(h, 'admin.queue.list')).value.items[0];
  for (let i = 0; i < 20 && (await first())?.venue?.name !== 'Baza Kotów'; i++) {
    // Through the app's own data layer, so that the card on screen hears of it.
    await h.page.evaluate((itemId) => globalThis.__shell.data.call('admin.queue.decide', { itemId, approve: true, reason: 'other', text: 'Tak' }), (await first()).id);
  }
  await expect(h.page.locator('.aq-ask')).toContainText('Baza Kotów');
  await h.wait(600);
  await h.drag('.aq-ask', [300, 0], { ms: 180 });
  await expect(h.page.locator('.aq-undo')).toContainText('Jest w TAPI');

  await enter(h, 'biz');
  await expect(big(h, 'Witamy w TAPI, Baza Kotów')).toBeVisible();
  await enter(h, 'guest');
  await expect.poll(inCity).toBe(true);
  const { value } = await ask(h, 'venues.list', { limit: 50 });
  await go(h, 'guest.venue', { venueId: value.items.find(({ name }) => name === 'Baza Kotów').id });
  await expect(top(h).getByRole('heading', { name: 'Baza Kotów' })).toBeVisible();
});

check('W-04 właściciel wraca z Firmy na miasto z obu miejsc', guest, async (h) => {
  await enter(h, 'biz');
  await toCity(h);
  await enter(h, 'biz');
  await tab(h, 'Profil');
  const door = top(h).getByRole('button', { name: 'Przełącz na widok gościa' });
  await door.scrollIntoViewIfNeeded();
  await door.click();
  await expect.poll(() => h.page.evaluate(() => globalThis.__shell.router.world)).toBe('guest');
});

check('B-ODBIERZ lokal w trakcie sprawdzania: zdanie i droga, nie pusty ekran', { venue: null, before: async (api, demo) => {
  const { sent } = await import('./biz-start/phone.mjs');
  await sent(api, demo);
} }, async (h) => {
  await enter(h, 'biz');
  await tab(h, 'Odbierz');
  await expect(top(h).getByText('Najpierw sprawdzimy lokal')).toBeVisible();
  await expect(top(h).getByRole('button', { name: 'Skanuj' })).toHaveCount(0);
  await press(h, 'Co się dzieje');
  expect(await place(h)).toBe('biz.today');
});

check('W-08 klocki nie puchną po zmianie zakładki na wolnym telefonie', { world: 'biz', cpu: 6 }, async (h) => {
  for (const name of ['Rezerwacje', 'Odbierz', 'Oferty', 'Profil', 'Odbierz']) await tab(h, name);
  await h.wait(900);
  const nav = await h.page.locator('.nav').boundingBox();
  const code = await top(h).getByRole('radio', { name: 'Wpisz kod' }).boundingBox();
  expect(code.y + code.height).toBeLessThanOrEqual(nav.y + 1);
});

check('W-02 W-06 bez sieci długi formularz pokazuje powód nad przyciskiem, tekst zostaje', { world: 'biz' }, async (h) => {
  await go(h, 'biz.event-edit');
  await h.page.getByRole('textbox').first().fill('Wieczór z kotem');
  await faults(h, { 'biz.events.save': { code: 'offline' } });
  await press(h, /^Opublikuj/, 1200);
  await expect(h.page.getByText('Nie ma sieci', { exact: true })).toBeInViewport();
  await expect(h.page.getByRole('textbox').first()).toHaveValue('Wieczór z kotem');
  expect(await place(h)).toBe('biz.event-edit');
});

check('B-OFERTY obsługa nie dostaje formularza, którego serwer nie przyjmie', { world: 'biz', before: async (_, demo) => {
  await asStaff(demo);
  await demo.enter('Bruno');
} }, async (h) => {
  for (const route of ['biz.offer-edit', 'biz.event-edit']) {
    await go(h, route);
    await expect(top(h).getByRole('heading', { name: 'Tylko szef' })).toBeVisible();
    await expect(top(h).getByRole('textbox')).toHaveCount(0);
    await press(h, 'Wróć');
  }
});
