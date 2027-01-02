/** The toys of the city: the wheel of the day, the strips of places and the deck. All by finger. */
import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T18:04:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const show = async (h, locator, block = 'center') => {
  await expect(locator).toBeAttached({ timeout: 8000 });
  await locator.evaluate((el, at) => el.scrollIntoView({ block: at, inline: 'nearest' }), block);
  await h.wait(1800);
};
/** Floors are built when somebody comes near them, so the way down goes in steps. */
const down = async (h, locator) => {
  const view = h.page.locator('.od-screen .k-view').first();
  for (let i = 0; i < 12 && !(await locator.count()); i++) {
    await view.evaluate((el) => el.scrollBy(0, 500));
    await h.wait(250);
  }
  await show(h, locator);
};
/** The wheel stands on a screen of its own. */
const wheelOf = async (h) => {
  await down(h, button(h, /^Co jest otwarte o/));
  await h.tap(button(h, /^Co jest otwarte o/));
  await expect(h.page.locator('.td')).toBeVisible();
  await h.wait(1500);
};
const places = async (h) => {
  const all = h.page.locator('#today').getByRole('button', { name: 'Wszystkie' });
  await down(h, all);
  await h.tap(all);
  await expect(h.page.locator('.ms-in').first()).toBeVisible();
  await h.wait(900);
};

test('koło doby: palec w lewo to później, liczba otwartych się zmienia, pinezka wraca do teraz', city, async (h) => {
  const knob = h.page.getByRole('slider', { name: 'Godzina' });
  await wheelOf(h);
  const count = h.page.locator('.td-count');
  const now = await count.textContent();
  const wheel = await h.page.locator('.td').boundingBox();
  await h.drag({ x: 300, y: wheel.y + 175 }, [-230, 4], { ms: 260 });
  await h.wait(1500);
  expect(Number(await knob.getAttribute('aria-valuenow'))).toBeGreaterThan(3);
  expect(await count.textContent()).not.toBe(now);
  await h.tap(knob);
  await expect(knob).toHaveAttribute('aria-valuenow', '0');
  await expect(count).toHaveText(now);
});

test('koło doby: lokal ze wzgórza otwiera się', city, async (h) => {
  await wheelOf(h);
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
  await h.tap(h.page.getByRole('radio', { name: 'Karty' }));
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

test('bez animacji: bęben losuje, koło skacze o pół godziny, talia zmienia kartę', { ...city, reducedMotion: true }, async (h) => {
  const draw = h.page.locator('#kinds').getByRole('button', { name: 'Wylosuj' });
  await down(h, draw);
  await h.tap(draw);
  await expect(h.page.locator('.bb-thing[data-morph]')).toHaveCount(1);
  await wheelOf(h);
  const knob = h.page.getByRole('slider', { name: 'Godzina' });
  await knob.focus();
  await h.page.keyboard.press('ArrowRight');
  await expect(knob).toHaveAttribute('aria-valuenow', '1');
  await h.emit('back', {});
  await h.wait(500);
  await places(h);
  await h.tap(h.page.getByRole('radio', { name: 'Karty' }));
  await h.tap(button(h, 'Następne miejsce'));
  await expect(h.page.locator('.mt-at')).toContainText('2 z');
});

test('wydarzenie: „Idę” i „Zapisz” stoją nad dolnym menu także na małym telefonie', { ...city, now: '2027-01-05T13:00:00Z', width: 360, height: 640 }, async (h) => {
  await h.tap(button(h, /^Wejdź: Spacer nad Wisłą/));
  const page = h.page.locator('.ev-page');
  await expect(page).toBeVisible();
  await h.wait(900);
  const menu = await h.page.locator('.nav-tab').last().boundingBox();
  for (const name of ['Idę', /^Zapisz/]) {
    const box = await page.locator('.ev-foot').getByRole('button', { name }).first().boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(menu.y + 1);
  }
});
