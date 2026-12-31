/** The toys of the city: the table, the wheel of the day, the strips of places and the deck. All by finger. */
import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T18:04:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const show = async (h, locator, block = 'center') => {
  await expect(locator).toBeAttached({ timeout: 8000 });
  await locator.evaluate((el, at) => el.scrollIntoView({ block: at, inline: 'nearest' }), block);
  await h.wait(1800);
};
const scrolled = (h) => h.page.locator('.od-screen .k-view').first().evaluate((el) => el.scrollTop);
const middle = async (locator) => { const box = await locator.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 3 }; };
const places = async (h) => {
  const all = button(h, /^Wszystkie miejsca/);
  await show(h, all);
  await h.tap(all);
  await expect(h.page.locator('.ms-in').first()).toBeVisible();
  await h.wait(900);
};

test('stół: rzecz idzie za palcem, rzucona popycha inne, nic nie wypada, a stuknięta otwiera listę', city, async (h) => {
  const coffee = button(h, /^Kawa, /);
  await show(h, coffee);
  const others = h.page.locator('.stt-puck');
  const spots = () => others.evaluateAll((all) => all.map((el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  const before = await spots();
  const from = await middle(coffee);
  const f = await h.finger(from);
  await f.move(-70, 60, 200);
  const held = await middle(coffee);
  expect(Math.abs(held.x - from.x + 70)).toBeLessThan(24);
  await f.move(-120, 40, 90);
  await f.up();
  await h.wait(1600);
  const after = await spots();
  expect(after.filter(([x, y], i) => Math.hypot(x - before[i][0], y - before[i][1]) > 12).length).toBeGreaterThan(1);
  const table = await h.page.locator('.stt').boundingBox();
  for (const [x, y] of after) {
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(390);
    expect(y).toBeGreaterThan(table.y);
    expect(y).toBeLessThan(table.y + table.height);
  }
  // A throw is not a tap.
  await expect(h.page.locator('.ms-in')).toHaveCount(0);
  await h.tap(await middle(coffee));
  await expect(h.page.getByRole('radio', { name: 'Kawa' })).toBeChecked();
});

test('stół: palec w górę zaczęty na rzeczy przewija stronę', city, async (h) => {
  const food = button(h, /^Jedzenie, /);
  await show(h, food);
  const was = await scrolled(h);
  await h.drag(await middle(food), [4, -220], { ms: 160 });
  await h.wait(500);
  expect(await scrolled(h)).toBeGreaterThan(was + 120);
});

test('koło doby: palec w lewo to później, liczba otwartych się zmienia, pinezka wraca do teraz', city, async (h) => {
  const knob = h.page.getByRole('slider', { name: 'Godzina' });
  await show(h, h.page.locator('#now'), 'start');
  const count = h.page.locator('.td-count');
  const now = await count.getAttribute('aria-label');
  const wheel = await h.page.locator('.td').boundingBox();
  await h.drag({ x: 300, y: wheel.y + 175 }, [-230, 4], { ms: 260 });
  await h.wait(1500);
  expect(Number(await knob.getAttribute('aria-valuenow'))).toBeGreaterThan(3);
  expect(await count.getAttribute('aria-label')).not.toBe(now);
  await h.tap(knob);
  await expect(knob).toHaveAttribute('aria-valuenow', '0');
  await expect(count).toHaveAttribute('aria-label', now);
});

test('koło doby: lokal ze wzgórza otwiera się', city, async (h) => {
  await show(h, h.page.locator('#now'), 'start');
  const spot = h.page.locator('.td-spot[data-front]').first();
  const name = (await spot.getAttribute('aria-label')).split(',')[0];
  await h.tap(spot);
  await expect(h.page.getByRole('heading', { level: 1, name })).toBeVisible();
});

test('lista: pas pociągnięty za próg zapisuje, puszczony wcześniej wraca', city, async (h) => {
  await places(h);
  const band = h.page.locator('.ml-band').nth(1);
  const { y } = await band.boundingBox();
  await h.drag({ x: 330, y: y + 40 }, [-50, 2], { ms: 200, rest: 60 });
  await h.wait(700);
  await expect(h.page.getByRole('heading', { name: 'Zapisz na potem' })).toHaveCount(0);
  expect(Math.abs((await band.boundingBox()).x)).toBeLessThan(1);
  await h.drag({ x: 330, y: y + 40 }, [-180, 2], { ms: 220, rest: 60 });
  await expect(h.page.getByRole('heading', { name: 'Zapisz na potem' })).toBeVisible();
});

test('talia: palcem i strzałką po jednym, a powrót z lokalu oddaje to samo miejsce', city, async (h) => {
  await places(h);
  await h.tap(h.page.getByRole('radio', { name: 'Talia' }));
  await h.wait(600);
  const at = h.page.locator('.mt-at');
  await expect(at).toContainText('1 z');
  const box = await h.page.locator('.mt').boundingBox();
  await h.drag({ x: 300, y: box.y + 200 }, [-150, 3], { ms: 200, rest: 60 });
  await expect(at).toContainText('2 z');
  await h.wait(700);
  await h.tap(button(h, 'Następne miejsce'));
  await expect(at).toContainText('3 z');
  await h.wait(700);
  const here = h.page.locator('.mt-slide:not([aria-hidden]) .ms-in');
  const name = (await here.getAttribute('aria-label')).split(',')[0];
  await h.tap(here);
  await expect(h.page.getByRole('heading', { level: 1, name })).toBeVisible();
  await h.wait(700);
  await h.emit('back', {});
  await h.wait(700);
  await expect(at).toContainText('3 z');
});

test('bez animacji: stół leży, koło skacze o pół godziny, talia zmienia kartę', { ...city, reducedMotion: true }, async (h) => {
  await show(h, button(h, /^Kawa, /));
  await h.tap(button(h, 'Nie wiem, wylosuj'));
  await expect(h.page.locator('[data-roll=landed]')).toHaveCount(1);
  const knob = h.page.getByRole('slider', { name: 'Godzina' });
  await knob.focus();
  await h.page.keyboard.press('ArrowRight');
  await expect(knob).toHaveAttribute('aria-valuenow', '1');
  await places(h);
  await h.tap(h.page.getByRole('radio', { name: 'Talia' }));
  await h.tap(button(h, 'Następne miejsce'));
  await expect(h.page.locator('.mt-at')).toContainText('2 z');
});

test('wydarzenie: „Do planu” i „Zapisz” stoją nad dolnym menu także na małym telefonie', { ...city, now: '2027-01-05T13:00:00Z', width: 360, height: 640 }, async (h) => {
  const field = button(h, /^Dziś 18:00, Spacer nad Wisłą/);
  await show(h, field);
  await h.tap(field);
  const page = h.page.locator('.ev-page');
  await expect(page).toBeVisible();
  await h.wait(900);
  const menu = await h.page.locator('.nav-tab').last().boundingBox();
  for (const name of ['Do planu', /^Zapisz/]) {
    const box = await page.getByRole('button', { name }).first().boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(menu.y + 1);
  }
});
