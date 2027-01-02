/** The map behind the carousel: the page scrolls over it, a touch beside the photograph or its button opens „W pobliżu” over the same place. */
import { expect, test } from './harness.mjs';

const home = { boot: { start: 'cold' }, storage: {}, location: null };
const scrolled = (h) => h.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].filter((x) => x.querySelector?.('.od-map')).map((x) => x.scrollTop)));
const chosen = (h) => h.page.locator('.od-frame > button:not([aria-hidden])').getAttribute('data-morph');
const ready = async (h) => {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 15_000 });
  await expect(h.page.locator('.od-map .tmap-tlo > img')).toBeAttached();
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
});

test('mapa jest tłem: jeden mały gotowy obraz, bez płótna i bez filtra, jedzie za karuzelą', home, async (h) => {
  await ready(h);
  const picture = h.page.locator('.od-map .tmap-tlo > img');
  const look = () => picture.evaluate((el) => ({ seen: Number(getComputedStyle(el).opacity), filter: getComputedStyle(el).filter, mpx: (el.naturalWidth * el.naturalHeight) / 1e6, at: el.style.transform }));
  const before = await look();
  expect(before.seen).toBeGreaterThan(0.2);
  expect(before.seen).toBeLessThan(0.5);
  expect(before.filter).toBe('none');
  expect(before.mpx).toBeLessThan(0.6);
  await expect(h.page.locator('[data-screen="guest.city"] canvas')).toHaveCount(0);
  await h.drag('.od-stage', [-180, 0], { ms: 200 });
  await h.wait(900);
  expect((await look()).at).not.toBe(before.at);
});

test('dotknięcie mapy otwiera „W pobliżu” z tym samym lokalem na środku', home, async (h) => {
  const at = await ready(h);
  const id = await chosen(h);
  await h.page.touchscreen.tap(at.x, at.y);
  await nearby(h, id);
});

test('guzik mapy robi to samo, a po powrocie stoi ten sam lokal', home, async (h) => {
  await ready(h);
  // Today's events come first; the button of the map belongs to the places.
  for (let i = 0; i < 6 && !(await chosen(h)).startsWith('venue-'); i++) {
    await h.drag('.od-stage', [-200, 0], { ms: 200 });
    await h.wait(900);
  }
  const id = await chosen(h);
  await h.page.getByRole('button', { name: 'Pokaż na mapie' }).first().tap();
  await nearby(h, id);
  await h.wait(900);
  await h.page.locator('.nav-tab').first().tap();
  await expect(h.page.locator('.od-stage')).toBeInViewport();
  expect(await chosen(h)).toBe(id);
});
