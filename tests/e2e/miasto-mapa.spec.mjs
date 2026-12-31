/** The map behind the carousel: the page scrolls over it, a touch beside the photograph or a pull of its button unfolds it. */
import { expect, test } from './harness.mjs';

const home = { boot: { start: 'cold' }, storage: {}, location: null };
const stage = (h) => h.page.locator('.od-map .tmap-piece').getAttribute('data-stage');
const scrolled = (h) => h.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].filter((x) => x.querySelector?.('.od-map')).map((x) => x.scrollTop)));
const ready = async (h) => {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 15_000 });
  await expect(h.page.locator('.od-map .tmap-piece-layer canvas').first()).toBeAttached();
  await h.wait(700);
  const box = await h.page.locator('.od-map').boundingBox();
  // Beside the tip of the frame: higher up the photograph is in front.
  return { x: 44, y: box.y + box.height - 100 };
};

test('zwykłe przesunięcie w górę na mapie przewija ekran, a nie otwiera mapy', home, async (h) => {
  const at = await ready(h);
  await h.drag(at, [0, -300], { ms: 260, rest: 60 });
  await h.wait(900);
  expect(await stage(h)).toBe('shut');
  expect(await scrolled(h)).toBeGreaterThan(200);
  await expect(h.page.getByRole('heading', { name: 'Na co masz ochotę?' })).toBeInViewport();
});

test('mapa jest tłem: ledwo widoczna i miękka, a rozwinięta ostra i cała', home, async (h) => {
  const at = await ready(h);
  const seen = () => h.page.locator('.od-map .tmap').first().evaluate((el) => ({ opacity: Number(getComputedStyle(el).opacity), blur: getComputedStyle(el).filter }));
  const shut = await seen();
  expect(shut.opacity).toBeGreaterThan(0.2);
  expect(shut.opacity).toBeLessThan(0.5);
  expect(shut.blur).toContain('blur');
  await h.page.touchscreen.tap(at.x, at.y);
  await expect.poll(() => stage(h)).toBe('full');
  expect(await seen()).toEqual({ opacity: 1, blur: 'none' });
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

test('na rozwiniętej mapie jest to samo koło: schowane za krawędziami, przybliża za kciukiem i znika', { ...home, storage: { 'tapi.map.edges': '1' } }, async (h) => {
  const at = await ready(h);
  await h.page.touchscreen.tap(at.x, at.y);
  await expect.poll(() => stage(h)).toBe('full');
  const wheel = h.page.locator('.od-map .dial-wheel');
  const level = h.page.locator('.od-map').getByRole('slider', { name: /Przybliżenie/ });
  await expect(level).toBeAttached();
  await expect(wheel).toBeHidden();
  const names = ['Miasto', 'Dzielnica', 'Ulica', 'Drzwi'];
  const { width } = h.page.viewportSize();
  for (const [x, dy, side] of [[width - 6, 180, 'right'], [6, -180, 'left']]) {
    const was = names.indexOf(await level.getAttribute('aria-valuetext'));
    const thumb = await h.finger({ x, y: dy > 0 ? 200 : 380 });
    await thumb.move(0, dy, 260);
    await expect(wheel).toBeVisible();
    await expect(h.page.locator('.od-map .dial')).toHaveAttribute('data-side', side);
    await h.wait(120);
    await thumb.up();
    await expect(wheel).toBeHidden();
    await expect.poll(async () => Math.sign(names.indexOf(await level.getAttribute('aria-valuetext')) - was)).toBe(-Math.sign(dy));
  }
  expect(await stage(h)).toBe('full');
});
