/** The guide: three steps, the next colour is pulled out with a thumb, and the yellow pin is always whole. */
import { expect, test } from './harness.mjs';

const first = (width, height, more = {}) => ({ storage: { 'shell.siemka': null }, width, height, ...more });
const guide = (h) => h.page.locator('.ws-guide');
const next = (h) => h.page.locator('.ws-next');
const at = (h) => guide(h).getAttribute('data-step');

/** How much of the hill with „Dalej” stands on the glass, px. */
const hill = (h) => h.page.evaluate(() => {
  const layer = [...document.querySelectorAll('.ws-layer')].find((one) => one.style.visibility === 'visible');
  return innerHeight - layer.querySelector('.ws-hill > svg path').getBoundingClientRect().top;
});

async function begin(h) {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
  await h.wait(900);
  await h.page.locator('.ws-door').first().tap();
  await expect(next(h)).toBeVisible();
  await h.wait(1300);
}
/** Writes down every frame in which the yellow pin is cut by the glass or lies under the button. */
const watch = (h) => h.page.evaluate(() => {
  const bad = (window.__pin = { frames: 0, bad: [] });
  const look = () => {
    const pin = document.querySelector('.ws-pin');
    const [frame, foot] = [document.querySelector('.ws-guide')?.getBoundingClientRect(), document.querySelector('.ws-next')?.getBoundingClientRect()];
    if (!frame) return;
    requestAnimationFrame(look);
    const box = pin?.getBoundingClientRect();
    if (!box || box.width < 8 || getComputedStyle(pin).visibility === 'hidden') return;
    bad.frames++;
    const out = Math.max(frame.left - box.left, frame.top - box.top, box.right - frame.right, box.bottom - frame.bottom);
    const under = foot && foot.width ? Math.min(box.bottom - foot.top, box.right - foot.left, foot.right - box.left) : 0;
    if (out > 1.5 || under > 6) bad.bad.push({ out: Math.round(out), under: Math.round(under), step: document.querySelector('.ws-guide').dataset.step });
  };
  look();
});
const seen = (h) => h.page.evaluate(() => window.__pin);

for (const [width, height] of [[320, 568], [390, 844]]) {
  test(`przewodnik ${width}×${height}: żółta pinezka jest cała i nad przyciskiem w każdej klatce, także przy szybkim stukaniu i cofaniu`, first(width, height), async (h) => {
    await begin(h);
    await watch(h);
    for (let i = 0; i < 2; i++) {
      await next(h).tap();
      await h.wait(i % 2 ? 180 : 620);
    }
    await h.wait(700);
    for (let i = 0; i < 2; i++) {
      await h.emit('back', {});
      await h.wait(i % 2 ? 160 : 520);
    }
    await h.wait(500);
    const { frames, bad } = await seen(h);
    expect(frames).toBeGreaterThan(40);
    expect(bad).toEqual([]);
  });
}

test('przewodnik: kolor idzie za kciukiem, puszczony nisko wraca, puszczony wyżej wchodzi w następny krok', first(390, 844), async (h) => {
  await begin(h);
  const start = await at(h);
  const thumb = await h.finger(next(h));
  await thumb.move(0, -150, 160);
  await expect(guide(h)).toHaveAttribute('data-moving', '');
  await thumb.move(0, 130, 160);
  await h.wait(120);
  await thumb.up();
  await h.wait(900);
  expect(await at(h)).toBe(start);
  await expect(guide(h)).not.toHaveAttribute('data-moving', '');
  await h.drag(next(h), { x: 195, y: 330 }, 240);
  await h.wait(1200);
  expect(await at(h)).not.toBe(start);
  await expect(next(h)).toBeVisible();
});

test('przewodnik: mówi, który to krok, a na końcu da się założyć konto i wrócić', first(360, 640), async (h) => {
  await begin(h);
  const count = h.page.locator('.ws-count');
  for (const said of ['1 z 3', '2 z 3', '3 z 3']) {
    await expect(count).toHaveText(said);
    if (said === '3 z 3') break;
    await next(h).tap();
    await h.wait(1000);
  }
  await h.page.getByRole('button', { name: 'Załóż konto' }).tap();
  await expect(h.page.getByRole('heading', { name: 'Załóż konto' })).toBeVisible();
  await h.wait(700);
  await h.emit('back', {});
  await expect(next(h)).toHaveAccessibleName('Do miasta');
  expect(await at(h)).toBe('vote');
});

test('przewodnik: górka ma kolor następnego kroku, nigdy ten sam, co obraz nad nią', first(390, 844), async (h) => {
  await begin(h);
  const colours = () => h.page.evaluate(() => {
    const layer = [...document.querySelectorAll('.ws-layer')].find((one) => one.style.visibility === 'visible');
    const panels = [...layer.querySelectorAll('.ws-panel')].map((one) => getComputedStyle(one).backgroundColor);
    return { hill: getComputedStyle(layer.querySelector('.ws-hill > svg path')).fill, behind: panels };
  });
  const { hill, behind } = await colours();
  expect(behind.length).toBe(5);
  expect(behind).not.toContain(hill);
});

test('przewodnik: przytrzymanie na końcu wypuszcza pierścienie i otwiera miasto', first(390, 844), async (h) => {
  await begin(h);
  for (let i = 0; i < 2; i++) {
    await next(h).tap();
    await h.wait(900);
  }
  await expect(next(h)).toHaveAccessibleName('Do miasta');
  await h.hold(next(h), 1700);
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 4000 });
  // The finger that opened the city has not pressed what stands under it.
  await expect(h.page.locator('.layer[data-screen="guest.city"]:not([data-away])')).toBeVisible();
});

test('przewodnik przy wyłączonych animacjach: trzy kroki i miasto', first(360, 640, { reducedMotion: true }), async (h) => {
  await begin(h);
  for (let i = 0; i < 3; i++) {
    // The hill is there to be seen, not only to be hit.
    await expect.poll(() => hill(h)).toBeGreaterThan(40);
    await next(h).tap();
    await h.wait(350);
  }
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 4000 });
});

test('przewodnik: po „Do miasta” palec, który stukał dalej, nie otwiera aparatu, i nic nie zasłania relacji', first(390, 844, { reducedMotion: true }), async (h) => {
  await begin(h);
  for (let i = 0; i < 2; i++) {
    await next(h).tap();
    await h.wait(400);
  }
  const { x, y, width, height } = await next(h).boundingBox();
  const spot = { x: x + width / 2, y: y + height / 2 };
  await h.page.touchscreen.tap(spot.x, spot.y);
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 4000 });
  await h.page.touchscreen.tap(spot.x, spot.y);
  await h.wait(900);
  await expect(h.page.locator('.layer[data-screen="guest.city"]:not([data-away])')).toBeVisible();
  await expect(h.page.locator('.k-say-one')).toHaveCount(0);
});
