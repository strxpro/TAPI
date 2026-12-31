import { expect, test } from './harness.mjs';
import { call, enter, faults, onScreen, phone } from './admin-kolejka/admin.mjs';

const calm = { ...phone, reducedMotion: 'reduce' };
const list = async (h) => (await call(h, 'admin.broadcast.list')).items;
async function write(h, title = 'Bułka rozdaje rogale', body = 'Dziś od 17.') {
  await onScreen(h).locator('.k-block').first().click();
  await h.page.locator('.sheet textarea').nth(0).fill(title);
  await h.page.locator('.sheet textarea').nth(1).fill(body);
}
const done = async (h) => {
  await h.page.locator('.sheet .k-button').last().click();
  await expect(h.page.locator('.sheet')).toHaveCount(0);
  await h.wait(300);
};

test('A-WYSLIJ-01 podgląd powiadomienia ma szerokość ekranu także wtedy, gdy wczytane są style powitania', calm, async (h) => {
  await enter(h, 'admin.send');
  // The greeting draws a phone as well: its stylesheet stays in the document for good.
  const there = await h.page.evaluate(async () => {
    await globalThis.__tapi.load('guest-wejscie').catch(() => null);
    return [...document.styleSheets].some((sheet) => [...sheet.cssRules].some(({ selectorText }) => selectorText === '.ws-phone'));
  });
  expect(there).toBe(true);
  await write(h, 'Weekend w Rynku, trzy lokale i parada');
  await done(h);
  const room = await h.page.evaluate(() => innerWidth);
  const phoneBox = await onScreen(h).locator('.wys-phone').boundingBox();
  const title = await onScreen(h).locator('.wys-title').boundingBox();
  const head = await onScreen(h).locator('.wys-reach').boundingBox();
  expect(phoneBox.width).toBe(room - 40);
  expect(title.width).toBeGreaterThan(200);
  expect(phoneBox.y).toBeGreaterThanOrEqual(head.y + head.height);
});

test('A-WYSLIJ-01 w nocy idzie na 9:00 i ekran mówi to przed wysłaniem', { ...calm, now: '2027-01-13T21:00:00.000Z' }, async (h) => {
  await enter(h, 'admin.send');
  await write(h);
  await done(h);
  await expect(onScreen(h)).toContainText('Jest noc. Wyślemy: jutro, 09:00');
  await h.hold('.k-hold', 1500);
  await expect(onScreen(h)).toContainText('Zaplanowane');
  const [one] = await list(h);
  expect([one.status, one.sendAt]).toEqual(['scheduled', '2027-01-14T08:00:00.000Z']);
});

test('A-WYSLIJ-01 liczba w szacunku to liczba wysłanych, trzecia w tygodniu nie wychodzi', calm, async (h) => {
  await enter(h, 'admin.send');
  const { people } = await call(h, 'admin.broadcast.estimate', { audience: {} });
  await expect(onScreen(h)).toContainText(`Do ${people} `);
  const L = { pl: 'Druga', en: '', it: '' };
  await call(h, 'admin.broadcast.send', { title: L, body: L, link: { to: 'city' }, audience: {}, sendAt: '2027-01-14T12:00:00.000Z' });
  await write(h);
  await done(h);
  await h.hold('.k-hold', 1500);
  await expect(onScreen(h)).toContainText('Poszło');
  expect((await list(h)).find(({ status }) => status === 'sent').people).toBe(people);
  await h.wait(400);
  await h.page.getByRole('button', { name: 'Nowa' }).click();
  await write(h, 'Trzecia');
  await done(h);
  await h.hold('.k-hold', 1500);
  await expect(onScreen(h).getByRole('alert')).toContainText('Dość wysyłek');
  expect(await list(h)).toHaveLength(2);
});

test('A-WYSLIJ-02 przytrzymaj: puszczone w połowie nic nie robi, do końca wysyła raz', phone, async (h) => {
  await enter(h, 'admin.send');
  await write(h);
  await done(h);
  await h.hold('.k-hold', 400);
  await h.wait(500);
  expect(await list(h)).toHaveLength(0);
  await h.hold('.k-hold', 1600);
  await expect(onScreen(h)).toContainText('Poszło');
  await h.wait(500);
  // The finger that let go did not press what has grown under it.
  await expect(onScreen(h)).toContainText('Poszło');
  expect(await list(h)).toHaveLength(1);
});

test('A-WYSLIJ-02 bez odbiorców nie ma czego przytrzymać', calm, async (h) => {
  await enter(h, 'admin.send');
  await write(h);
  await done(h);
  await onScreen(h).locator('.k-item', { hasText: 'Kto' }).click();
  await h.page.locator('.sheet .k-chips button', { hasText: 'Włoski' }).click();
  // One guest of the demo speaks Italian: an interest that guest does not have leaves nobody.
  const nobody = h.page.locator('.sheet', { hasText: 'Nikt z tej grupy' });
  for (const chip of await h.page.locator('.sheet .k-chips[aria-label="Co lubią"] button').all()) {
    if (await nobody.count()) break;
    await chip.click();
    await h.wait(700);
    if (!(await nobody.count())) await chip.click();
  }
  await expect(nobody).toHaveCount(1);
  await done(h);
  await expect(onScreen(h)).toContainText('Teraz do nikogo');
  await expect(onScreen(h).locator('.k-hold')).toHaveCount(0);
  await expect(onScreen(h)).toContainText('Zmień, do kogo');
});

test('A-WYSLIJ-03 limity, brak języka i alkohol', calm, async (h) => {
  await enter(h, 'admin.send');
  await write(h, 'Piwo za pół ceny', 'Tylko dziś.');
  await expect(h.page.locator('.sheet')).toContainText('Bez alkoholu');
  await expect(h.page.locator('.sheet .k-button').last()).toHaveAttribute('aria-disabled', 'true');
  await h.page.locator('.sheet textarea').nth(0).fill('');
  await h.page.locator('.sheet textarea').nth(0).pressSequentially('A'.repeat(55));
  expect((await h.page.locator('.sheet textarea').nth(0).inputValue()).length).toBeLessThanOrEqual(50);
  await done(h);
  await expect(onScreen(h)).toContainText('Bez tłumaczenia: angielski, włoski');
});

test('A-WYSLIJ-04 zaplanowana wysyłka i odwołanie', calm, async (h) => {
  await enter(h, 'admin.send');
  await write(h);
  await done(h);
  await onScreen(h).locator('.k-item', { hasText: 'Kiedy' }).click();
  await h.page.locator('.sheet').getByRole('radio', { name: 'Później' }).click();
  await h.page.locator('.sheet').getByText('18:30', { exact: true }).click();
  await done(h);
  await h.hold('.k-hold', 1500);
  await expect(onScreen(h)).toContainText('Zaplanowane');
  await h.wait(500);
  await h.page.getByRole('button', { name: 'Historia' }).last().click();
  await onScreen(h).locator('.k-block', { hasText: 'Bułka' }).click();
  await h.page.locator('.sheet .k-button', { hasText: 'Odwołaj' }).click();
  await expect.poll(async () => (await list(h))[0].status).toBe('cancelled');
  await expect(onScreen(h)).toContainText('Odwołane');
});

test('W-02 W-06 bez sieci wysyłka zostaje na ekranie', calm, async (h) => {
  await enter(h, 'admin.send');
  await write(h);
  await done(h);
  await faults(h, { 'admin.broadcast.send': { code: 'offline', times: 1 } });
  await h.hold('.k-hold', 1500);
  await expect(onScreen(h).getByRole('alert')).toBeVisible();
  await expect(onScreen(h)).toContainText('rogale');
  expect(await list(h)).toHaveLength(0);
});

test('stojak: od zamówienia do drzwi, odwołanie z powodem', calm, async (h) => {
  await enter(h, 'admin.stands');
  const order = async (id) => (await call(h, 'admin.stands.list')).items.find((one) => one.id === id);
  await onScreen(h).getByRole('button', { name: /Hortensji/ }).first().click();
  await h.page.locator('.sheet .k-button', { hasText: 'W drodze' }).click();
  await expect.poll(async () => (await order('so-hortensja')).status).toBe('shipped');
  await expect(h.page.locator('.sheet')).toHaveCount(0);
  await onScreen(h).getByRole('button', { name: /Zorzyk/ }).first().click();
  await h.page.locator('.sheet .k-button', { hasText: 'Odwołaj zamówienie' }).click();
  await expect(h.page.locator('.sheet .k-button').last()).toHaveAttribute('aria-disabled', 'true');
  await h.page.locator('.sheet textarea').fill('Przelew nie dotarł.');
  await h.page.locator('.sheet .k-button').last().click();
  await expect.poll(async () => (await order('so-zorzyk')).status).toBe('cancelled');
  expect((await order('so-zorzyk')).reason).toBe('Przelew nie dotarł.');
});

test('W-11 W-21 wysyłka na 320 px po angielsku', { ...calm, width: 320, height: 640, locale: 'en' }, async (h) => {
  for (const name of ['admin.send', 'admin.broadcasts', 'admin.stands']) {
    await enter(h, name);
    await h.wait(400);
    expect(await h.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('W-05 bez sieci: ponowienie jest słowem z ekranu, a nie nazwą z kodu', { ...calm, allowErrors: true }, async (h) => {
  await enter(h);
  await faults(h, { 'admin.broadcast.estimate': { code: 'offline' } });
  await enter(h, 'admin.send');
  const alert = onScreen(h).getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).not.toContainText('retry');
  await faults(h, {});
  await alert.getByRole('button').click();
  await expect(onScreen(h)).toContainText('ze zgodą');
});
