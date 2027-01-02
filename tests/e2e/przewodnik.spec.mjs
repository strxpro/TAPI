/** The guide: four sentences, each with a piece of the app one tries at once; a finger to the right brings the last one back. */
import { expect, test } from './harness.mjs';

const first = (width, height, more = {}) => ({ storage: { 'shell.siemka': null }, sample: false, now: '2027-01-05T13:00:00Z', width, height, ...more });
/** The page on top; the one it slides over is still under it for a moment. */
const page = (h) => h.page.locator('.ws-paint:not([inert]):not(:has(.ws-paint))').last();
const on = (h, name) => page(h).getByRole('button', { name, exact: true });
const ASKS = ['Zobacz, co się dziś dzieje', 'Zbliż telefon przy kasie, dostajesz punkty', 'Zdrap codzienną nagrodę', 'Umów się ze znajomymi'];
async function stands(h, step) {
  await expect(page(h).getByRole('heading', { name: ASKS[step - 1], exact: true })).toBeVisible({ timeout: 8000 });
  await expect(page(h).getByRole('img', { name: `${step} z 4` })).toBeVisible();
  await h.wait(700);
}
async function begin(h) {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
  await h.wait(900);
  await h.tap(h.page.locator('.ws-door').first());
  await stands(h, 1);
}
/** The button waits in a quiet colour until the thing has been tried. */
const tried = (h, name = 'Dalej') => expect(on(h, name)).toHaveAttribute('data-look', 'main', { timeout: 6000 });
const city = async (h) => {
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.locator('.layer[data-screen="guest.city"]:not([data-away])')).toBeVisible();
};
/** Nothing of the page hangs over its edge, and the button stands whole above the home bar. */
async function fits(h, name = 'Dalej') {
  const found = await page(h).evaluate((el, word) => {
    const button = [...el.querySelectorAll('.k-button')].find((one) => one.textContent.trim() === word)?.getBoundingClientRect();
    const title = el.querySelector('.ws-ask').getBoundingClientRect();
    return { wide: document.documentElement.scrollWidth - innerWidth, bottom: button ? innerHeight - button.bottom : -1, title: title.left >= 0 && title.right <= innerWidth + 1 };
  }, name);
  expect(found.wide).toBeLessThanOrEqual(0);
  expect(found.bottom).toBeGreaterThanOrEqual(8);
  expect(found.title).toBe(true);
}

for (const [width, height] of [[390, 844], [360, 640]]) {
  test(`przewodnik ${width}×${height}: każdy ruch robi palec, widać skutek i dopiero wtedy guzik woła dalej`, first(width, height), async (h) => {
    await begin(h);
    await fits(h);
    await expect(on(h, 'Dalej')).toHaveAttribute('data-look', 'soft');
    // 1. The carousel of the day goes under the finger.
    await h.drag(page(h).locator('.pf-window'), [-170, 0], { ms: 220 });
    await tried(h);
    await h.tap(on(h, 'Dalej'));
    await stands(h, 2);
    // 2. The phone goes to the stand, and the points are those of a real first visit.
    await h.tap(page(h).getByRole('button', { name: 'Zbliż telefon do stojaka' }));
    await expect(page(h).getByRole('status')).toContainText('+100', { timeout: 4000 });
    await tried(h);
    await h.tap(on(h, 'Dalej'));
    await stands(h, 3);
    // 3. The foil comes off under the finger.
    const foil = await page(h).locator('.pf-foil').boundingBox();
    for (let i = 0; i < 6; i++) {
      if (await page(h).locator('.pf-foil[data-off]').count()) break;
      const y = foil.y + foil.height * (0.12 + i * 0.15);
      await h.drag({ x: foil.x + 12, y }, [foil.width - 24, 0], { ms: 260 });
    }
    await tried(h);
    await expect(page(h).getByText('przykład', { exact: true })).toBeVisible();
    await h.tap(on(h, 'Dalej'));
    await stands(h, 4);
    // 4. „Idę tam”.
    await h.tap(on(h, 'Idę tam'));
    await expect(page(h).getByText('Idziecie we troje')).toBeVisible();
    await tried(h, 'Załóż konto');
    await fits(h, 'Załóż konto');
    await h.tap(on(h, 'Do miasta'));
    await city(h);
  });
}

test('przewodnik: palec w prawo wraca krok po kroku aż do „Siemka!”, a krótki ruch zostawia ekran na miejscu', first(390, 844), async (h) => {
  await begin(h);
  await h.tap(on(h, 'Dalej'));
  await stands(h, 2);
  // Pulled a little and let go slowly: it comes back.
  const thumb = await h.finger({ x: 6, y: 190 });
  await thumb.move(70, 0, 200);
  await h.wait(160);
  await thumb.up();
  await h.wait(700);
  await stands(h, 2);
  await h.drag({ x: 6, y: 190 }, [290, 0], { ms: 200 });
  await stands(h, 1);
  await h.drag({ x: 6, y: 190 }, [290, 0], { ms: 200 });
  await expect(h.page.getByRole('heading', { name: 'Siemka!' })).toBeVisible();
  await h.wait(900);
  await expect(h.page.locator('.ws-door')).toHaveCount(3);
});

test('przewodnik: „Pomiń” na każdym kroku prowadzi do miasta, a strzałka telefonu o krok wstecz', first(360, 640), async (h) => {
  await begin(h);
  await h.tap(on(h, 'Dalej'));
  await stands(h, 2);
  await h.emit('back', {});
  await stands(h, 1);
  await h.tap(on(h, 'Pomiń'));
  await city(h);
});

test('przewodnik: z ostatniego kroku da się założyć konto i wrócić do niego', first(390, 844), async (h) => {
  await begin(h);
  for (const step of [2, 3, 4]) {
    await h.tap(on(h, 'Dalej'));
    await stands(h, step);
  }
  await h.tap(on(h, 'Załóż konto'));
  await expect(page(h).getByRole('heading', { name: 'Załóż konto' })).toBeVisible();
  await h.wait(900);
  await h.emit('back', {});
  await stands(h, 4);
});

test('przewodnik przy wyłączonych animacjach: cztery kroki i miasto', first(360, 640, { reducedMotion: true }), async (h) => {
  await begin(h);
  for (const step of [2, 3, 4]) {
    await h.tap(on(h, 'Dalej'));
    await stands(h, step);
  }
  await h.tap(on(h, 'Do miasta'));
  await city(h);
});

test('przewodnik: gdy nikt niczego nie dotyka, nic poza jednym palcem się nie rusza', first(390, 844), async (h) => {
  await begin(h);
  await h.wait(1500);
  const { frames, endless, will } = await h.page.evaluate(async () => {
    const ask = window.requestAnimationFrame;
    let frames = 0;
    window.requestAnimationFrame = (run) => { frames++; return ask(run); };
    await new Promise((done) => setTimeout(done, 1500));
    window.requestAnimationFrame = ask;
    return {
      frames,
      endless: document.getAnimations().filter((one) => one.playState === 'running' && one.effect.getTiming().iterations === Infinity).length,
      will: [...document.querySelectorAll('.ws *')].filter((el) => getComputedStyle(el).willChange !== 'auto').length,
    };
  });
  expect(frames).toBeLessThanOrEqual(2);
  expect(endless).toBeLessThanOrEqual(2);
  expect(will).toBeLessThanOrEqual(6);
});
