/** A story as a window: the ring on the first screen, sideways to the next place, up to the map, and a pause that needs no resting finger. */
import { expect, test } from './harness.mjs';

/** A Tuesday, 14:00 in Kraków: the sample town has stories of several places. */
const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const row = (h) => h.page.locator('#stories .or-one');
const who = (h) => h.page.locator('.s-who b');
const room = (h) => h.page.locator('.s-room');
const time = (h) => h.page.locator('.s-bars b').first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
/** The first one in the row, until its window has filled the screen. */
async function watch(h) {
  await expect(row(h).first()).toBeVisible();
  await h.wait(1500);
  await h.tap(row(h).first());
  await expect(who(h)).toBeVisible();
  await expect.poll(() => time(h)).toBeGreaterThan(0.01);
}

test('relacje stoją na pierwszym ekranie, a otoczka blednie po obejrzeniu', city, async (h) => {
  await expect(row(h).first()).toBeVisible();
  const { bottom, screen } = await row(h).first().evaluate((el) => ({ bottom: el.getBoundingClientRect().top + 60, screen: innerHeight }));
  expect(bottom).toBeLessThan(screen);
  const label = await row(h).first().getAttribute('aria-label');
  const fresh = () => h.page.locator(`#stories [aria-label="${label}"] [data-piece]:not([data-seen])`).count();
  const before = await fresh();
  expect(before).toBeGreaterThan(0);
  await watch(h);
  await h.tap(h.page.getByRole('button', { name: 'Zamknij' }).last());
  await expect(room(h)).toHaveCount(0);
  await expect.poll(fresh).toBe(before - 1);
});

test('kółko pokazuje tę relację, którą otwiera, a lokale z czymś nowym stoją przed resztą', city, async (h) => {
  await expect(row(h).first()).toBeVisible();
  await h.wait(1500);
  const srcOf = (where) => h.page.locator(where).first().evaluate((el) => (el.querySelector('img')?.currentSrc ?? '').replace(/-\d+(?=\.\w+$)/, '').slice(-200));
  const many = await row(h).count();
  for (let i = 0; i < Math.min(3, many - 1); i++) {
    const one = row(h).nth(i);
    await one.evaluate((el) => el.scrollIntoView({ inline: 'center', block: 'nearest' }));
    await h.wait(300);
    const shown = await one.locator('.or-in').evaluate((el) => ({ photo: el.querySelector('img')?.currentSrc ?? null, words: el.innerText }));
    await h.tap(one);
    await h.wait(1100);
    if (shown.photo) expect(await srcOf('.s-pane[data-at=now]')).toBe(shown.photo.replace(/-\d+(?=\.\w+$)/, '').slice(-200));
    else expect(await h.page.locator('.s-pane[data-at=now] img').count()).toBe(0);
    await h.tap(h.page.getByRole('button', { name: 'Zamknij' }).last());
    await expect(room(h)).toHaveCount(0);
    await h.wait(400);
  }
});

test('dymek „▶ 3” na dużym zdjęciu przyjmuje dotyk od pierwszej chwili, zanim kulka do niego dojedzie', city, async (h) => {
  await expect(row(h).first()).toBeVisible();
  // The first place in the middle that has a story; measured in the frame in which its button comes, while the ball is still at its start.
  const place = await h.page.evaluate(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    for (let i = 0; i < 12; i++) {
      const el = document.querySelector('.od-frames .otoczka-go');
      if (el) {
        let seen = null;
        for (let n = 0; n < 240; n++) {
          const { x, y, width, height } = el.getBoundingClientRect();
          const middle = x > 0 && x + width < innerWidth;
          if (middle) { seen = { width, height, hit: el.contains(document.elementFromPoint(x + width / 2, y + height / 2)), sign: el.querySelector('span').getBoundingClientRect().width }; break; }
          await frame();
        }
        return seen;
      }
      [...document.querySelectorAll('.od-top > button.od-hidden')].at(-1).click();
      for (let n = 0; n < 20; n++) await frame();
    }
    return null;
  });
  expect(place).not.toBeNull();
  expect(place.height).toBeGreaterThanOrEqual(44);
  expect(place.width).toBeGreaterThanOrEqual(44);
  expect(place.hit).toBe(true);
});

test('w bok: krótkie pociągnięcie wraca, długie daje następny lokal i z powrotem', city, async (h) => {
  await watch(h);
  const first = await who(h).innerText();
  await h.drag(room(h), [-70, 0], { ms: 300, rest: 150 });
  await h.wait(700);
  await expect(who(h)).toHaveText(first);
  await expect(h.page.locator('.s-show')).not.toHaveAttribute('data-flies');
  await h.drag(room(h), [-230, 0], { ms: 300 });
  await expect(who(h)).not.toHaveText(first);
  await expect.poll(() => time(h)).toBeGreaterThan(0.01);
  await h.wait(600);
  await h.drag(room(h), [230, 0], { ms: 300 });
  await expect(who(h)).toHaveText(first);
});

test('w górę: pytanie o drogę przychodzi od razu, pod nim stoi ta sama relacja, zamknięte ją oddaje', city, async (h) => {
  await watch(h);
  const first = await who(h).innerText();
  // Not far enough: it is still the story.
  await h.drag(room(h), [0, -110], { ms: 300, rest: 150 });
  await h.wait(900);
  await expect(h.page.locator('.s-show')).not.toHaveAttribute('data-flies');
  await h.drag(room(h), [0, -330], { ms: 400 });
  const way = h.page.locator('[data-sheet=way]');
  await expect(way).toBeVisible();
  await expect(way).toContainText(first);
  await h.wait(900);
  await expect(h.page.locator('.s-show')).not.toHaveAttribute('data-flies');
  await expect(who(h)).toHaveText(first);
  await h.emit('back', {});
  await expect(way).toHaveCount(0);
  await expect(h.page.locator('.s-show')).not.toHaveAttribute('data-flies');
  await expect(who(h)).toHaveText(first);
  await h.wait(300);
  await h.tap(h.page.getByRole('button', { name: `Jak dotrzeć: ${first}` }));
  await expect(way).toBeVisible();
});

test('pauza guzikiem i spacją, strzałka idzie dalej', city, async (h) => {
  await watch(h);
  await h.tap(h.page.getByRole('button', { name: 'Zatrzymaj' }));
  const stood = await time(h);
  await h.wait(500);
  expect(await time(h)).toBeCloseTo(stood, 3);
  await h.tap(h.page.getByRole('button', { name: 'Puść dalej' }));
  await expect.poll(() => time(h)).toBeGreaterThan(stood + 0.03);
  await h.page.evaluate(() => document.activeElement?.blur());
  await h.page.keyboard.press(' ');
  await expect(h.page.getByRole('button', { name: 'Puść dalej' })).toBeVisible();
  const words = await h.page.locator('.s-show').innerText();
  await h.page.keyboard.press('ArrowRight');
  await expect.poll(() => h.page.locator('.s-show').innerText()).not.toBe(words);
});

test('ograniczony ruch: następny lokal i droga działają bez lotu', { ...city, reducedMotion: true }, async (h) => {
  await watch(h);
  const first = await who(h).innerText();
  await h.drag(room(h), [-230, 0], { ms: 300 });
  await expect(who(h)).not.toHaveText(first);
  await h.wait(300);
  await h.tap(h.page.getByRole('button', { name: /^Jak dotrzeć: / }));
  await expect(h.page.locator('[data-sheet=way]')).toBeVisible();
});
