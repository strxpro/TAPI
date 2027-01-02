/** "Przytrzymaj, przesuń, puść" on a venue, wherever it stands, and what the hand feels on the way. */
import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const fan = (h) => h.page.locator('.k-fan button');
const kinds = (h, since = 0) => h.calls('feel.play').slice(since).map(({ params }) => params.pattern.filter(({ type }) => type).map(({ type }) => type).join('+'));
/** The list of all places, and one of them in the middle of the screen. */
const place = async (h) => {
  const all = h.page.locator('#today').getByRole('button', { name: 'Wszystkie' });
  // Floors are built when somebody comes near them.
  const city = h.page.locator('.od-screen .k-view').first();
  await expect(h.page.locator('#prizes')).toBeAttached();
  for (let i = 0; i < 12 && !(await all.count()); i++) {
    await city.evaluate((el) => el.scrollBy(0, 500));
    await h.wait(250);
  }
  await all.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.tap(all);
  await expect(h.page.locator('.ms-in').first()).toBeVisible();
  await h.wait(800);
  return h.page.locator('.layer:not([data-away]) [data-morph^="venue-"]:has(.ms-in), .layer:not([data-away]) .ms-in[data-morph^="venue-"]').last();
};
const inView = async (h, locator) => {
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  return locator;
};
const middle = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
};
const slide = async (finger, from, to, ms = 260) => finger.move(to.x - from.x, to.y - from.y, ms);

for (const [what, more] of [['390', {}], ['360, ciemny, bez ruchu', { width: 360, height: 640, theme: 'dark', reducedMotion: true }]]) {
  test(`przytrzymane miejsce: trzy rzeczy wokół palca, puszczenie na trasie otwiera trasę (${what})`, { ...city, ...more }, async (h) => {
    const card = await inView(h, await place(h));
    const at = await middle(card);
    const before = h.calls('feel.play').length;
    const finger = await h.finger(at);
    await expect(fan(h)).toHaveCount(3);
    await h.wait(350);
    // Pressed, halfway, caught.
    expect(kinds(h, before)).toEqual(['soft', 'selection', 'selection+rigid']);
    for (const one of await fan(h).all()) {
      const { x, y, width } = await one.boundingBox();
      expect(x >= 0 && y >= 0 && x + width <= h.page.viewportSize().width).toBe(true);
    }
    await slide(finger, at, await middle(fan(h).nth(1)));
    await expect(h.page.locator('.k-fan > button[data-near]')).toHaveText('Trasa');
    expect(kinds(h, before).at(-1)).toBe('selection');
    await finger.up();
    await expect(h.page.locator('[data-sheet=way]')).toBeVisible();
    await expect(h.page.locator('.quick')).toHaveCount(0);
  });
}

test('puszczenie obok chowa wybór, a lokal się nie otwiera; puszczenie w miejscu zostawia go do dotknięcia', city, async (h) => {
  const card = await inView(h, await place(h));
  const at = await middle(card);
  const finger = await h.finger(at);
  await expect(fan(h)).toHaveCount(3);
  await slide(finger, at, { x: at.x, y: at.y + 90 }, 160);
  await finger.up();
  await expect(h.page.locator('.quick')).toHaveCount(0);
  await h.wait(500);
  await expect(h.page.locator('.ms-in').first()).toBeVisible();

  await h.hold(at, 700);
  await h.wait(300);
  await expect(fan(h)).toHaveCount(3);
  await h.emit('back', {});
  await expect(h.page.locator('.quick')).toHaveCount(0);
  await expect(h.page.locator('.ms-in').first()).toBeVisible();
});

test('przewijanie listy i krótkie dotknięcie nie są przytrzymaniem', city, async (h) => {
  const card = await inView(h, await place(h));
  const at = await middle(card);
  await h.drag(at, [0, -160], { ms: 500 });
  await h.wait(500);
  await expect(h.page.locator('.quick')).toHaveCount(0);
  await h.tap(await inView(h, h.page.locator('.ms-in').first()));
  await h.wait(900);
  await expect(h.page.locator('.quick')).toHaveCount(0);
  await expect(h.page.getByRole('heading', { level: 1 }).last()).toBeVisible();
});

test('palec po dolnym pasku: ząbek na każdej zakładce, puszczenie wchodzi', city, async (h) => {
  const tabs = h.page.locator('.nav-tab');
  await expect(tabs).toHaveCount(5);
  await h.wait(600);
  let here = await middle(tabs.nth(0));
  const before = h.calls('feel.play').length;
  const finger = await h.finger(here);
  await h.wait(120);
  for (let i = 1; i < 5; i++) {
    const next = await middle(tabs.nth(i));
    await slide(finger, here, next, 200);
    here = next;
    // Asked at every tab: a busy computer skips frames on a long way, and a tab nobody drew has no tooth.
    await expect.poll(() => kinds(h, before).filter((kind) => kind === 'selection').length).toBe(i);
  }
  await finger.up();
  await expect(tabs.nth(4)).toHaveAttribute('aria-current', 'page');
});
