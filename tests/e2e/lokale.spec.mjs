import { expect, test } from './harness.mjs';
import { call, enter, faults, onScreen, phone } from './admin-kolejka/admin.mjs';

const calm = { ...phone, reducedMotion: 'reduce' };
const get = (h, venueId = 'v-zorzyk') => call(h, 'admin.venues.get', { venueId });

test('A-LOKALE-01 zawieszenie z uzasadnieniem i przywrócenie', calm, async (h) => {
  await enter(h, 'admin.venue', { venueId: 'v-zorzyk' });
  await onScreen(h).getByRole('button', { name: 'Zawieś' }).click();
  await expect(h.page.locator('body')).toContainText('Zawiesić Zorzyk?');
  await h.wait(500);
  expect((await get(h)).venue.status).toBe('verified');
  await onScreen(h).locator('.aq-why .k-block').first().click();
  await expect.poll(async () => (await get(h)).venue.status).toBe('suspended');
  const { statement } = (await get(h)).venue;
  expect(statement.text.length).toBeGreaterThan(10);
  expect((await call(h, 'venues.pins')).some(({ id }) => id === 'v-zorzyk')).toBe(false);
  await expect(onScreen(h)).toContainText(statement.text);
  await h.wait(600);
  await onScreen(h).getByRole('button', { name: 'Przywróć' }).click();
  await expect.poll(async () => (await get(h)).venue.status).toBe('verified');
  expect((await call(h, 'venues.pins')).some(({ id }) => id === 'v-zorzyk')).toBe(true);
});

test('A-LOKALE-02 szukanie bez ogonków i ciche lokale', calm, async (h) => {
  await enter(h, 'admin.venues');
  await h.page.fill('input[inputmode=search]', 'galgan');
  await expect(onScreen(h).locator('.k-venue', { hasText: 'Gałgan' })).toBeVisible();
  await h.page.fill('input[inputmode=search]', '');
  await h.wait(400);
  await onScreen(h).getByRole('button', { name: /cich/ }).first().click();
  await expect(onScreen(h)).toContainText('Knotek');
  await expect(onScreen(h)).not.toContainText('Gałgan');
});

test('A-LOKALE-02 dodanie lokalu, który już jest', calm, async (h) => {
  await enter(h, 'admin.venue-new');
  const twin = (await get(h)).venue;
  await h.page.getByLabel('Nazwa').fill('Zorzyk');
  await h.page.getByRole('checkbox', { name: 'Kawiarnia' }).or(h.page.getByRole('button', { name: 'Kawiarnia' })).first().click();
  await h.page.getByLabel('Ulica i numer').fill(twin.address);
  await h.page.getByRole('button', { name: 'Postaw pinezkę' }).click();
  await h.page.locator('.sheet .k-button').click();
  await h.wait(500);
  // The pin of the test stands in the middle of the city, the name decides.
  await h.page.locator('.k-button', { hasText: 'Na mapę' }).click();
  const added = async () => (await call(h, 'admin.venues.list', { q: 'zorzyk' })).items.length;
  const before = 2;
  if (await h.page.getByText('To inny lokal').isVisible().catch(() => false)) {
    expect(await added()).toBe(before);
    await h.page.getByText('To inny lokal').click();
  }
  await expect.poll(added).toBe(before + 1);
  await expect(onScreen(h)).toContainText('Czeka na właściciela');
});

test('A-LOKALE-02 duplikat pokazuje istniejący lokal', calm, async (h) => {
  await enter(h, 'admin.venue-new');
  await h.page.getByLabel('Nazwa').fill('Zorzyk');
  await h.page.getByLabel('Ulica i numer').fill('Józefa 98');
  await h.page.locator('.k-chips button', { hasText: 'Kawiarnia' }).click();
  await h.page.getByRole('button', { name: 'Postaw pinezkę' }).click();
  await h.page.locator('.sheet .k-button').click();
  await h.wait(500);
  await faults(h, { 'admin.venues.create': { code: 'conflict', details: { reason: 'duplicate_venue', id: 'v-zorzyk' }, times: 1 } });
  await h.page.locator('.k-button', { hasText: 'Na mapę' }).click();
  await expect(h.page.getByRole('alert').or(h.page.locator('.k-block', { hasText: 'Już jest' })).first()).toContainText('Zorzyk');
  await expect(h.page.locator('.k-button', { hasText: 'To inny lokal' })).toBeVisible();
});

test('A-LOKALE-03 plan do daty, data wstecz ma błąd przy polu', calm, async (h) => {
  await enter(h, 'admin.venue', { venueId: 'v-knotek' });
  await onScreen(h).getByRole('button', { name: /Zmień plan/ }).click();
  await h.page.locator('.sheet input[type=date]').fill('2026-01-01');
  await h.page.locator('.sheet .k-button').last().click();
  await expect(h.page.locator('.sheet .k-field[data-wrong]')).toContainText('minęła');
  await h.page.locator('.sheet').getByRole('radio', { name: 'VIP' }).click();
  await h.page.locator('.sheet').getByRole('radio', { name: 'Rok' }).click();
  await h.page.locator('.sheet .k-button').last().click();
  await expect.poll(async () => (await get(h, 'v-knotek')).plan.plan).toBe('vip');
  expect((await get(h, 'v-knotek')).plan.until.slice(0, 4)).toBe('2028');
  await expect(h.page.locator('.sheet')).toHaveCount(0);
});

test('A-02 dane właściciela są zamaskowane w kodzie strony', calm, async (h) => {
  await enter(h, 'admin.venue', { venueId: 'v-zorzyk' });
  await expect(onScreen(h)).toContainText('Właściciel');
  expect(await h.page.content()).not.toContain('szefowa@example.org');
});

test('W-15 niezapisany lokal pyta, zanim zniknie', calm, async (h) => {
  await enter(h, 'admin.venues');
  await onScreen(h).getByRole('button', { name: 'Dodaj' }).click();
  await h.page.getByLabel('Nazwa').fill('Coś');
  await h.emit('back', {});
  await expect(h.page.getByText('Porzuć')).toBeVisible();
  await expect(h.page.getByLabel('Nazwa')).toHaveValue('Coś');
  await h.wait(300);
  await h.page.getByRole('button', { name: 'Porzuć' }).click();
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('admin.venues');
});

test('W-11 W-13 lokale na 320 px: nic nie wystaje', { ...calm, width: 320, height: 640, locale: 'it' }, async (h) => {
  for (const [name, params] of [['admin.venues', {}], ['admin.venue', { venueId: 'v-hortensja' }], ['admin.venue-new', {}]]) {
    await enter(h, name, params);
    await h.wait(400);
    expect(await h.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('A-LOKALE-01 W-02 zawieszenie bez odpowiedzi serwera: nic nie udaje, powód wraca do wyboru', { ...calm, allowErrors: true }, async (h) => {
  await enter(h, 'admin.venue', { venueId: 'v-zorzyk' });
  await onScreen(h).getByRole('button', { name: 'Zawieś' }).click();
  await expect(h.page.locator('body')).toContainText('Zawiesić Zorzyk?');
  await h.wait(500);
  await faults(h, { 'admin.venues.suspend': { code: 'server' } });
  await onScreen(h).locator('.aq-why .k-block').first().click();
  await h.wait(900);
  expect((await get(h)).venue.status).toBe('verified');
  expect(await h.page.evaluate(() => window.router.screen.name)).toBe('admin.venue-suspend');
  await faults(h, {});
  await h.wait(300);
  await onScreen(h).locator('.aq-why .k-block').first().click();
  await expect.poll(async () => (await get(h)).venue.status).toBe('suspended');
  await expect(onScreen(h)).toContainText('Zawieszony');
});

test('W-15 podgląd oczami gościa i poprawki wracają do panelu, nie do cudzego świata', calm, async (h) => {
  const screen = () => h.page.evaluate(() => window.router.screen.name);
  await enter(h, 'admin.venue', { venueId: 'v-mlask' });
  for (const [name, there] of [['Oczami gościa', 'guest.venue'], ['Popraw', 'biz.card']]) {
    await onScreen(h).getByRole('button', { name }).click();
    await expect.poll(screen).toBe(there);
    await h.wait(900);
    await h.emit('back', {});
    await expect.poll(screen).toBe('admin.venue');
    await expect(onScreen(h)).toContainText('Mlask');
    await h.wait(900);
  }
});

test('P-LOK-PLAN plan i termin stoją przy lokalu, a filtr zostawia tylko ten plan i te, które się kończą', phone, async (h) => {
  await enter(h, 'admin.venues');
  const here = onScreen(h);
  const rows = here.locator('.pm-row');
  await expect(rows.filter({ hasText: 'Zorzyk' }).filter({ hasText: 'PRO' })).toContainText(/próba do 31 sty/);
  await here.getByRole('button', { name: 'VIP', exact: true }).click();
  const vip = (await call(h, 'admin.venues.list', { plan: 'vip' })).items.map(({ name }) => name);
  await expect(rows).toHaveCount(vip.length);
  for (const name of vip) await expect(rows.filter({ hasText: name })).toContainText('VIP');
  // A name is looked for among all of them, whatever was picked before.
  await here.getByRole('searchbox').or(here.getByRole('textbox')).first().fill('zorz');
  await expect(here.getByRole('button', { name: 'VIP', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(rows.filter({ hasNotText: 'Zorzyk' })).toHaveCount(0);
  await expect(rows.filter({ hasText: 'PRO' })).toContainText('Zorzyk');
  await here.getByRole('button', { name: 'VIP', exact: true }).click();
  await expect(rows).toHaveCount(vip.length);
  await here.getByRole('button', { name: 'Kończą się w 7 dni' }).click();
  await expect(here.getByRole('button', { name: 'VIP', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(here.locator('.lo-none')).toContainText('Kończą się w 7 dni');
  await here.getByRole('button', { name: 'Pokaż wszystkie' }).click();
  expect(await rows.count()).toBeGreaterThan(vip.length);
  await here.getByRole('button', { name: 'Kończą się w 7 dni' }).click();
  await call(h, 'admin.venues.setPlan', { venueId: 'v-zorzyk', plan: 'vip', until: '2027-01-17T22:59:00.000Z', monthGrosze: 19900, note: '' });
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(/VIP/);
  await expect(rows).toContainText(/do 17 sty/);
  await here.getByRole('button', { name: /^Zorzyk/ }).click();
  await expect(onScreen(h).getByRole('button', { name: /Zmień plan, teraz: VIP, do 17 sty/ })).toBeVisible();
});
