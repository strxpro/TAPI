/** The guide: the next colour is pulled out with a thumb, the pin at the top collects the steps, and the yellow pin is always whole. */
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
    for (let i = 0; i < 7; i++) {
      await next(h).tap();
      await h.wait(i % 2 ? 180 : 620);
    }
    await h.wait(700);
    for (let i = 0; i < 4; i++) {
      await h.emit('back', {});
      await h.wait(i % 2 ? 160 : 520);
    }
    await h.wait(500);
    const { frames, bad } = await seen(h);
    expect(frames).toBeGreaterThan(60);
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

test('przewodnik: pinezka u góry rozkłada się w tęczę poznanych kroków i wchodzi w wybrany', first(320, 568), async (h) => {
  await begin(h);
  for (let i = 0; i < 3; i++) {
    await next(h).tap();
    await h.wait(1000);
  }
  await h.page.locator('.ws-sign').tap();
  const stripes = h.page.locator('button.ws-pas');
  await expect(stripes).toHaveCount(4);
  await h.wait(1500);
  // Every word is whole on its own stripe: the next one lies over the end of it.
  const cut = await stripes.evaluateAll((all) => all.slice(0, -1).filter((one, i) => one.querySelector('.nazwa').getBoundingClientRect().bottom > all[i + 1].getBoundingClientRect().top).length);
  expect(cut).toBe(0);
  await h.page.getByRole('button', { name: 'Mapa', exact: true }).tap();
  await h.wait(1200);
  await expect(stripes).toHaveCount(0);
  await expect(h.page.locator('.ws-paint:not([inert]) .ws-words').first()).toContainText('miasto');
});

test('przewodnik: przytrzymanie na końcu wypuszcza pierścienie i otwiera miasto', first(390, 844), async (h) => {
  await begin(h);
  for (let i = 0; i < 7; i++) {
    await next(h).tap();
    await h.wait(900);
  }
  await expect(next(h)).toHaveAccessibleName('Do miasta');
  await h.hold(next(h), 1700);
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 4000 });
  // The finger that opened the city has not pressed what stands under it.
  await expect(h.page.locator('.layer[data-screen="guest.city"]:not([data-away])')).toBeVisible();
});

test('przewodnik przy wyłączonych animacjach: osiem kroków i miasto', first(360, 640, { reducedMotion: true }), async (h) => {
  await begin(h);
  for (let i = 0; i < 8; i++) {
    // The hill is there to be seen, not only to be hit.
    await expect.poll(() => hill(h)).toBeGreaterThan(40);
    await next(h).tap();
    await h.wait(350);
  }
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 4000 });
});

test('pierwsze kroki 320: zdanie mieści się na szkle, a kciuk zalewa ekran kolorem i otwiera mapę', first(320, 568, { storage: { 'shell.kroki': 'town' }, boot: { start: 'recovered' } }), async (h) => {
  const line = h.page.locator('.wk-line[data-open]');
  await expect(line).toBeVisible({ timeout: 9000 });
  await h.wait(700);
  const box = await line.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  const words = await line.locator('b').boundingBox();
  const menu = await h.page.locator('.nav').boundingBox();
  expect(words.y + words.height).toBeLessThanOrEqual(menu.y);
  await h.drag(line.locator('.wk-go'), { x: 150, y: 150 }, 240);
  await expect(h.page.locator('.layer[data-screen="guest.map"]:not([data-away])')).toBeVisible();
  await expect(h.page.locator('.wk[data-flood]')).toHaveCount(0, { timeout: 5000 });
});
