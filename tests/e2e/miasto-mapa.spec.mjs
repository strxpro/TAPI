/** The strip of the map under the carousel: the page scrolls over it, a touch or a pull of its button unfolds it. */
import { expect, test } from './harness.mjs';

const home = { boot: { start: 'cold' }, storage: {}, location: null };
const stage = (h) => h.page.locator('.od-map .tmap-piece').getAttribute('data-stage');
const scrolled = (h) => h.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].filter((x) => x.querySelector?.('.od-map')).map((x) => x.scrollTop)));
const ready = async (h) => {
  await expect(h.page.locator('.od-map .tmap-piece-layer canvas').first()).toBeAttached();
  await h.wait(700);
  const box = await h.page.locator('.od-map').boundingBox();
  return { x: 70, y: box.y + box.height * 0.45 };
};

test('zwykłe przesunięcie w górę na mapie przewija ekran, a nie otwiera mapy', home, async (h) => {
  const at = await ready(h);
  await h.drag(at, [0, -300], { ms: 260, rest: 60 });
  await h.wait(900);
  expect(await stage(h)).toBe('shut');
  expect(await scrolled(h)).toBeGreaterThan(200);
  await expect(h.page.getByRole('heading', { name: 'Na co masz ochotę?' })).toBeInViewport();
});

test('dotknięcie rozwija mapę, strzałka ją zwija', home, async (h) => {
  const at = await ready(h);
  await h.page.touchscreen.tap(at.x, at.y);
  await expect.poll(() => stage(h)).toBe('full');
  await h.page.getByRole('button', { name: 'Zwiń mapę' }).tap();
  await expect.poll(() => stage(h)).toBe('shut');
});

test('guzik mapy daje się pociągnąć: mapa jedzie pod palcem', home, async (h) => {
  await ready(h);
  const knob = await h.page.getByRole('button', { name: 'Rozwiń mapę' }).boundingBox();
  await h.drag({ x: knob.x + 23, y: knob.y + 23 }, [0, -320], { ms: 320, rest: 40 });
  await expect.poll(() => stage(h)).toBe('full');
  expect(await scrolled(h)).toBeLessThan(5);
});
