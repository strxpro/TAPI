/** What the shell owes to every world: doors, the legal sheet, the mark of the demo, the keyboard. */
import { expect, test } from './harness.mjs';

const recovered = { boot: { start: 'recovered' } };
const world = (h) => h.page.locator('html');
const door = async (h, n) => {
  await h.tap('.demo-mark');
  await h.wait(500);
  await h.tap(`.demo-door >> nth=${n}`);
};

test('adres #/firma otwiera w pokazie Firmę, a #/miasto miasto', { native: false, path: '/#/firma' }, async (h) => {
  await expect(world(h)).toHaveAttribute('data-world', 'biz', { timeout: 15000 });
  await expect(h.page.locator('.layer[data-screen="biz.today"]')).toBeVisible();
});

test('znaczek pokazu niczego nie zasłania przy 320 px, w trzech światach', { ...recovered, width: 320, height: 640 }, async (h) => {
  const covered = () =>
    h.page.evaluate(() => {
      const mark = document.querySelector('.demo-mark span').getBoundingClientRect();
      const top = [...document.querySelectorAll('.layer:not([data-away])')].at(-1);
      return [...top.querySelectorAll('.k-block, button, h1, h2, p, [role=button]')]
        .filter((el) => el.checkVisibility({ opacityProperty: true }))
        .map((el) => ({ el, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width && box.height && box.left < mark.right && box.right > mark.left && box.top < mark.bottom - 1 && box.bottom > mark.top + 1)
        .map(({ el }) => el.className + ' ' + el.textContent.slice(0, 30));
    });
  for (const n of [0, 1, 2]) {
    if (n) await door(h, n);
    await h.wait(1800);
    const tabs = h.page.locator('.nav-tab');
    for (let i = 0; i < (await tabs.count()); i++) {
      await tabs.nth(i).click();
      await h.wait(700);
      expect(await covered()).toEqual([]);
      // „Profil” is the panel over the tab, and the panel has the whole height.
      if (await h.page.locator('[data-sheet=me]').count()) await h.emit('back', {});
      await h.wait(500);
    }
  }
});

test('regulamin otwiera się nad Firmą i zostaje w jej świecie', recovered, async (h) => {
  await door(h, 1);
  await expect(world(h)).toHaveAttribute('data-world', 'biz');
  await h.wait(900);
  await h.emit('opened', { from: 'notification', link: { to: 'biz_settings', venueId: 'v-zorzyk' } });
  await expect(h.page.locator('.layer[data-screen="biz.settings"]')).toBeVisible();
  await h.wait(700);
  await h.tap('.layer[data-screen="biz.settings"] >> text=/^Regulamin/');
  await expect(h.page.locator('.sheet .ls')).toBeVisible();
  await expect(world(h)).toHaveAttribute('data-world', 'biz');
  await h.emit('back', {});
  await expect(h.page.locator('.sheet .ls')).toHaveCount(0);
  await expect(h.page.locator('.layer[data-screen="biz.settings"]')).toBeVisible();
});

test('klawiatura chowa się po stuknięciu obok pola, nie w polu', recovered, async (h) => {
  await h.wait(1200);
  await h.tap('.find');
  await h.wait(700);
  await h.page.locator('.sheet input').first().focus();
  await h.emit('keyboard', { height: 300, ms: 0 });
  await h.wait(500);
  const focused = () => h.page.evaluate(() => document.activeElement?.tagName);
  const input = await h.page.locator('.sheet input').first().boundingBox();
  await h.tap({ x: input.x + 20, y: input.y + input.height / 2 });
  expect(await focused()).toBe('INPUT');
  const beside = await h.page.locator('.sheet >> text=/^[0-9]+ wynik/').boundingBox();
  await h.tap({ x: beside.x + beside.width / 2, y: beside.y + beside.height / 2 });
  await expect.poll(focused).not.toBe('INPUT');
  await expect(h.page.locator('.sheet input').first()).toBeVisible();
});

test('przewinięta lista zajmuje rząd znaczka, więc znaczek ustępuje i wraca', recovered, async (h) => {
  await door(h, 2);
  await expect(world(h)).toHaveAttribute('data-world', 'admin');
  await h.wait(1200);
  await h.tap('.nav-tab >> text=Biznes');
  await h.wait(900);
  const scroll = (to) => h.page.evaluate((y) => { [...document.querySelectorAll('.layer:not([data-away]) .k-view')].at(-1).scrollTop = y; }, to);
  await expect(h.page.locator('.demo-mark')).toBeVisible();
  await scroll(400);
  await expect(h.page.locator('.demo-mark')).toBeHidden();
  await scroll(0);
  await expect(h.page.locator('.demo-mark')).toBeVisible();
});

test('arkusz wyższy od ekranu przewija się do końca', { ...recovered, width: 320, height: 568 }, async (h) => {
  await door(h, 2);
  await expect(world(h)).toHaveAttribute('data-world', 'admin');
  await h.wait(1500);
  await h.tap('text=/^Więcej$/');
  await h.wait(900);
  await h.drag({ x: 160, y: 460 }, [0, -340], { ms: 160, rest: 120 });
  await h.wait(500);
  const end = await h.page.evaluate(() => {
    const body = document.querySelector('.sheet-body');
    return { inside: body.clientHeight <= innerHeight, over: body.scrollHeight - body.clientHeight, at: body.scrollTop };
  });
  expect(end.inside).toBe(true);
  expect(end.over === 0 || end.at > 0).toBe(true);
  expect(end.over).toBeGreaterThan(0);
});

test('zmiana świata: stary ekran stoi, dopóki papier go nie zakryje', recovered, async (h) => {
  await h.wait(1200);
  await h.page.evaluate(() => {
    window.__gone = null;
    const look = () => {
      const old = document.querySelector('.layer[data-screen="guest.city"]');
      if (document.querySelector('.flood') && old && window.__gone === null) window.__gone = getComputedStyle(old).visibility;
      requestAnimationFrame(look);
    };
    look();
  });
  await door(h, 1);
  await expect(world(h)).toHaveAttribute('data-world', 'biz');
  expect(await h.page.evaluate(() => window.__gone)).toBe('visible');
});
