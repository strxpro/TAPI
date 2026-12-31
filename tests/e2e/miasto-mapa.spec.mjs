/** The map behind the carousel: the page scrolls over it, a touch beside the photograph or its button opens „W pobliżu” over the same place. */
import { expect, test } from './harness.mjs';

const home = { boot: { start: 'cold' }, storage: {}, location: null };
const scrolled = (h) => h.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].filter((x) => x.querySelector?.('.od-map')).map((x) => x.scrollTop)));
const chosen = (h) => h.page.locator('.od-frame > button:not([aria-hidden])').getAttribute('data-morph');
const ready = async (h) => {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 15_000 });
  await expect(h.page.locator('.od-map .tmap-piece-layer canvas').first()).toBeAttached();
  await h.wait(700);
  const box = await h.page.locator('.od-map').boundingBox();
  // Beside the tip of the frame: higher up the photograph is in front.
  return { x: 44, y: box.y + box.height - 100 };
};
/** The full map, with the ice, the list and the card of this place. */
const nearby = async (h, id) => {
  await expect(h.page.locator('.map-all')).toBeVisible();
  await expect(h.page.locator('.nav-tab[aria-current]')).toContainText('W pobliżu');
  await expect(h.page.locator('.deck-one:not([inert]) .tuz')).toHaveAttribute('data-morph', id);
};

test('zwykłe przesunięcie w górę na mapie przewija ekran, a nie otwiera mapy', home, async (h) => {
  const at = await ready(h);
  await h.drag(at, [0, -300], { ms: 260, rest: 60 });
  await h.wait(900);
  await expect(h.page.locator('.map-all')).toHaveCount(0);
  expect(await scrolled(h)).toBeGreaterThan(200);
  await expect(h.page.getByRole('heading', { name: 'Na co masz ochotę?' })).toBeInViewport();
});

test('mapa jest tłem: ledwo widoczna i miękka', home, async (h) => {
  await ready(h);
  const shut = await h.page.locator('.od-map .tmap').first().evaluate((el) => ({ opacity: Number(getComputedStyle(el).opacity), blur: getComputedStyle(el).filter }));
  expect(shut.opacity).toBeGreaterThan(0.2);
  expect(shut.opacity).toBeLessThan(0.5);
  expect(shut.blur).toContain('blur');
});

test('dotknięcie mapy otwiera „W pobliżu” z tym samym lokalem na środku', home, async (h) => {
  const at = await ready(h);
  const id = await chosen(h);
  await h.page.touchscreen.tap(at.x, at.y);
  await nearby(h, id);
});

test('guzik mapy robi to samo, a po powrocie stoi ten sam lokal', home, async (h) => {
  await ready(h);
  const id = await chosen(h);
  await h.page.getByRole('button', { name: 'Pokaż na mapie' }).first().tap();
  await nearby(h, id);
  await h.wait(900);
  await h.page.locator('.nav-tab').first().tap();
  await expect(h.page.locator('.od-unfold')).toBeInViewport();
  expect(await chosen(h)).toBe(id);
});
