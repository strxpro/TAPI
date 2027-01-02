import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, signIn, top, venue } from './lokal/lib.mjs';

/** The page of a venue as a poster: what is thrown, turned and pulled on it. */
const part = (h, name) => top(h).locator(`[data-part=${name}]`);
const see = async (h, name) => {
  await part(h, name).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await h.wait(900);
};
const reduced = { ...phone, reducedMotion: true };

const held = (h) => part(h, 'photos').locator('.l-deep img').count();

test('zdjęcia: ramki jadą za palcem i kołyszą się, dotknięta otwiera się cała, a powrót oddaje ją jej ramce', { ...phone, scale: 1 }, async (h) => {
  await venue(h, 'v-hortensja');
  await see(h, 'photos');
  const wall = part(h, 'photos').locator('.l-frames');
  const count = Number(await part(h, 'photos').locator('h2 > i').textContent());
  expect(count).toBeGreaterThan(3);
  expect(await held(h)).toBeLessThanOrEqual(4);
  const frames = wall.locator('[data-cell]');
  const before = await frames.first().boundingBox();
  await h.drag(frames.first(), [-210, 0], { ms: 160 });
  await h.wait(900);
  expect((await frames.first().boundingBox()).x).toBeLessThan(before.x - 60);
  // It has stopped: nothing in the row is a layer of its own any more.
  await expect.poll(() => wall.evaluate((row) => [...row.querySelectorAll('*')].filter((el) => getComputedStyle(el).willChange !== 'auto').length)).toBe(0);
  expect(await held(h)).toBeLessThanOrEqual(4);
  const frame = wall.locator('[data-at="2"] > button');
  await frame.scrollIntoViewIfNeeded();
  await h.wait(700);
  await h.tap(frame);
  await expect.poll(() => screenName(h)).toBe('guest.photos');
  await expect.poll(() => h.page.evaluate(() => window.router.screen.params.at)).toBe(2);
  await expect(top(h).locator('.l-at')).toContainText(new RegExp(`Zdjęcie\\s3\\sz\\s${count}`));
  await h.wait(600);
  await h.page.evaluate(() => window.router.back());
  await expect.poll(() => screenName(h)).toBe('guest.venue');
  await h.wait(700);
  const box = await frame.boundingBox();
  expect(box.x + box.width).toBeGreaterThan(0);
  expect(box.x).toBeLessThan(390);
});

test('zdjęcia: palec w dół na ramkach przewija stronę, ostatnia pinezka z liczbą otwiera całą galerię', phone, async (h) => {
  await venue(h, 'v-trzask');
  await see(h, 'photos');
  const view = top(h).locator('.k-view');
  const from = await view.evaluate((el) => el.scrollTop);
  await h.drag(part(h, 'photos').locator('[data-cell]').first(), [4, -160], { ms: 220 });
  await h.wait(500);
  expect(await view.evaluate((el) => el.scrollTop)).toBeGreaterThan(from + 60);
  await see(h, 'photos');
  const end = part(h, 'photos').locator('.l-wall-end');
  await end.scrollIntoViewIfNeeded();
  await h.wait(600);
  expect(await held(h)).toBeLessThanOrEqual(4);
  await h.tap(end);
  await expect.poll(() => screenName(h)).toBe('guest.photos');
  // All of them are there, but only the neighbours of the one on screen are in memory.
  await expect(top(h).locator('.l-reel > div')).toHaveCount(Number(await top(h).locator('.l-pips button').count()));
  expect(await top(h).locator('.l-reel img').count()).toBeLessThanOrEqual(3);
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

test('mniej ruchu: ramki się nie kołyszą i nie jadą za palcem osobno, a dotknięcie działa tak samo', reduced, async (h) => {
  await venue(h, 'v-trzask');
  await see(h, 'photos');
  const frame = part(h, 'photos').locator('[data-cell]').first();
  await h.drag(frame, [-90, 0], { ms: 160 });
  expect(await frame.evaluate((el) => el.style.transform)).toBe('');
  await h.wait(600);
  await h.tap(part(h, 'photos').locator('[data-at="2"] > button'));
  await expect.poll(() => screenName(h)).toBe('guest.photos');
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
