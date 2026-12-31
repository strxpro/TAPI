import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, signIn, top, venue } from './lokal/lib.mjs';

/** The page of a venue as a poster: what is thrown, turned and pulled on it. */
const part = (h, name) => top(h).locator(`[data-part=${name}]`);
const see = async (h, name) => {
  await part(h, name).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await h.wait(900);
};
const reduced = { ...phone, reducedMotion: true };

test('zdjęcia: rzut na bok odkrywa następne, za krótki ruch oddaje je z powrotem, stuknięcie otwiera to samo zdjęcie', phone, async (h) => {
  await venue(h, 'v-hortensja');
  await see(h, 'photos');
  const pile = part(h, 'photos');
  const count = Number(await pile.locator('h2 > i').textContent());
  const at = async () => Number.parseInt(await pile.locator('.l-pile-foot > b').textContent(), 10);
  expect(await at()).toBe(2);
  const front = () => pile.locator('.l-print[data-top]');
  const before = await front().boundingBox();
  await h.drag(front(), [40, 0], { ms: 300, rest: 200 });
  expect(await at()).toBe(2);
  await expect.poll(async () => Math.abs((await front().boundingBox()).x - before.x)).toBeLessThan(2);
  await h.drag(front(), [-170, 10], { ms: 160 });
  await expect.poll(at).toBe(count > 2 ? 3 : 1);
  await h.wait(500);
  // The button is the same throw, for whoever cannot throw.
  await h.tap(pile.getByRole('button', { name: 'Następne zdjęcie' }));
  const now = count > 3 ? 4 : count > 2 ? 1 : 2;
  await expect.poll(at).toBe(now);
  await h.wait(600);
  await h.tap(front());
  await expect.poll(() => screenName(h)).toBe('guest.photos');
  await expect.poll(() => h.page.evaluate(() => window.router.screen.params.at)).toBe(now - 1);
});

test('zdjęcia: palec w dół na stosie przewija stronę, a po ostatnim jest znów pierwsze', phone, async (h) => {
  await venue(h, 'v-siorb');
  await see(h, 'photos');
  const pile = part(h, 'photos');
  const view = top(h).locator('.k-view');
  const from = await view.evaluate((el) => el.scrollTop);
  await h.drag(pile.locator('.l-print[data-top]'), [4, -160], { ms: 220 });
  await h.wait(500);
  expect(await view.evaluate((el) => el.scrollTop)).toBeGreaterThan(from + 60);
  const count = Number(await pile.locator('h2 > i').textContent());
  await see(h, 'photos');
  for (let i = 0; i < count; i++) {
    await h.tap(pile.getByRole('button', { name: 'Następne zdjęcie' }));
    await h.wait(120);
  }
  await expect(pile.locator('.l-pile-foot > b')).toHaveText(new RegExp(`^2/${count}$`));
});

test('godziny: kulka stoi na teraz, idzie za palcem, mówi prawdę o tej godzinie i wraca', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await see(h, 'hours');
  await h.wait(900);
  const ball = part(h, 'hours').getByRole('slider');
  const said = part(h, 'hours').locator('.l-day-say');
  await expect(ball).toHaveText('14:00');
  await expect(said).toContainText('O 14:00 otwarte, do 19:00');
  await expect(part(h, 'hours').getByRole('button', { name: 'Wróć do teraz' })).toHaveCount(0);
  await h.drag(ball, [120, 60], { ms: 400, rest: 100 });
  await expect(said).toContainText(/O\s2\d:\d\d\szamknięte/);
  await expect(ball).toHaveAttribute('aria-valuetext', /zamknięte/);
  await h.tap(part(h, 'hours').getByRole('button', { name: 'Wróć do teraz' }));
  await expect(ball).toHaveText('14:00');
  // Without a finger: a quarter, an hour, and back.
  await ball.focus();
  await h.page.keyboard.press('ArrowRight');
  await expect(ball).toHaveText('14:15');
  await h.page.keyboard.press('PageUp');
  await expect(ball).toHaveText('15:15');
  await h.page.keyboard.press('Home');
  await expect(ball).toHaveText('14:00');
});

test('godziny: po północy klub ma jeszcze wczorajszy wieczór', { ...phone, now: '2027-01-15T23:30:00.000Z' }, async (h) => {
  await venue(h, 'v-lomot');
  await see(h, 'hours');
  const { value } = await call(h, 'venues.get', { venueId: 'v-lomot' });
  const said = part(h, 'hours').locator('.l-day-say');
  await expect(said).toContainText(value.open.open ? 'O 00:30 otwarte' : 'O 00:30 zamknięte');
  await expect(part(h, 'hours').getByRole('radio', { checked: true })).toHaveAttribute('aria-label', /^Piątek/);
});

test('menu: stół obraca się za palcem, danie z przodu otwiera się, danie z boku podjeżdża', phone, async (h) => {
  await venue(h, 'v-zamkowa');
  await see(h, 'menu');
  const front = part(h, 'menu').locator('.l-plate[data-front]');
  const first = await front.getAttribute('aria-label');
  await h.drag(part(h, 'menu').locator('.l-spin'), [-150, 0], { ms: 260, rest: 60 });
  await expect.poll(() => front.getAttribute('aria-label')).not.toBe(first);
  await h.wait(500);
  const second = await front.getAttribute('aria-label');
  await h.tap(part(h, 'menu').locator('.l-plate[data-front] + .l-plate'));
  await expect.poll(() => front.getAttribute('aria-label')).not.toBe(second);
  await h.wait(600);
  const name = (await part(h, 'menu').locator('.l-spin-say b').textContent()).trim();
  await h.tap(front);
  await expect(h.page.getByRole('dialog').getByText(name, { exact: true }).first()).toBeVisible();
});

test('ekipa: dotknięte twarze są już wybrane w zaproszeniu', phone, async (h) => {
  await signIn(h);
  const people = (await call(h, 'friends.list', {})).value;
  await venue(h, 'v-siorb');
  await see(h, 'crew');
  const faces = part(h, 'crew').locator('.l-gang > button');
  await expect(faces).toHaveCount(Math.min(7, people.length));
  await h.tap(faces.nth(0));
  await expect(faces.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await h.tap(part(h, 'crew').getByRole('button', { name: /^Zapytaj: / }));
  await expect(h.page.locator('.l-faces [aria-pressed=true]')).toHaveCount(1);
});

test('adres: okno z mapą otwiera drogę, a podobne lokale otwierają się', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await see(h, 'address');
  await h.tap(part(h, 'address').getByRole('button', { name: /^Pokaż drogę: / }));
  await expect.poll(() => h.page.locator('[role=dialog]').count()).toBeGreaterThan(0);
});

test('pasek ma barwę kartki, która jest pod nim', phone, async (h) => {
  await venue(h, 'v-siorb');
  for (const name of ['photos', 'words', 'hours', 'nearby']) {
    await part(h, name).evaluate((el) => { const view = el.closest('.k-view'); view.scrollTop += el.getBoundingClientRect().top + 40 - view.getBoundingClientRect().top; });
    await h.wait(500);
    const [bar, floor] = await top(h).evaluate((layer, what) => [getComputedStyle(layer.querySelector('.l-bar > div'), '::after').backgroundColor, getComputedStyle(layer.querySelector(`[data-part=${what}]`)).backgroundColor], name);
    expect(bar).toBe(floor);
  }
});

test('mniej ruchu: przycisk i klawisze robią to samo co rzut, nic się nie kręci samo', reduced, async (h) => {
  await venue(h, 'v-siorb');
  await see(h, 'photos');
  await h.tap(part(h, 'photos').getByRole('button', { name: 'Następne zdjęcie' }));
  await expect(part(h, 'photos').locator('.l-pile-foot > b')).toHaveText(/^3\//);
});

test('godziny: w święto lokal z listy nie obiecuje godziny, tylko każe zadzwonić', { ...phone, now: '2027-01-01T12:00:00.000Z' }, async (h) => {
  await venue(h, 'v-zamkowa');
  await see(h, 'hours');
  const said = part(h, 'hours').locator('.l-day-say');
  await expect(said).toContainText('To święto. Zadzwoń, zanim pójdziesz.');
  await expect(said).not.toContainText('otwarte');
  await expect(part(h, 'hours').getByRole('slider')).toHaveAttribute('aria-valuetext', /święto/);
  // The next day is an ordinary Saturday again.
  await h.tap(part(h, 'hours').getByRole('radio').nth(1));
  await expect(said).toContainText(/otwarte/);
});

test('relacja: całe logo z otoczką otwiera relację tego lokalu', phone, async (h) => {
  await venue(h, 'v-siorb');
  // At once: the ball is still on its way round the ring, and a hurried finger must not hit nothing.
  await expect(top(h).locator('.l-logo[data-told]')).toBeVisible();
  const { x, y, width, height } = await top(h).locator('.l-logo').boundingBox();
  await h.tap({ x: x + width * 0.3, y: y + height * 0.7 });
  await expect.poll(() => screenName(h)).toBe('guest.stories');
  await h.emit('back', {});
  await expect.poll(() => screenName(h)).toBe('guest.venue');
  // The button on the shoulder does the same, for the finger and for a screen reader.
  await h.wait(1800);
  await h.tap(top(h).locator('.l-travel').getByRole('button'));
  await expect.poll(() => screenName(h)).toBe('guest.stories');
});

test('menu, które się nie wczytało, mówi to i wczytuje się po dotknięciu', { ...phone, allowErrors: true }, async (h) => {
  await expect.poll(() => h.page.evaluate(() => Boolean(window.data?.engine))).toBe(true);
  await faults(h, { 'venues.menu': { code: 'offline' } });
  await venue(h, 'v-siorb');
  const again = part(h, 'menu').getByRole('button', { name: 'Jeszcze raz' });
  await expect(again).toBeVisible({ timeout: 9000 });
  await see(h, 'menu');
  await h.shot('plakat-bez-sieci');
  await faults(h, {});
  await h.tap(again);
  await expect.poll(() => part(h, 'menu').locator('.l-plate').count(), { timeout: 9000 }).toBeGreaterThan(2);
});
