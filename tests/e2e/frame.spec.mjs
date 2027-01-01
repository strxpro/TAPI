/** The living frame under real fingers: a block becomes a screen, can be caught, thrown, taken back; worlds, sheets, tabs. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'frame.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/frame/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const dymka = '[data-morph=venue-dymka]';
const now = (h) => h.page.evaluate(() => ({ name: router.screen.name, depth: router.nav.stacks[router.tab].length, progress: router.progress(), moving: router.snapshot().transition?.phase ?? null }));
const settled = (h) => expect.poll(async () => (await now(h)).moving).toBe(null);
const isOn = (h, name) => expect.poll(async () => (await now(h)).name).toBe(name);
/** Nothing of the machinery stays behind. */
const clean = async (h) => {
  await settled(h);
  const left = () => h.page.evaluate(() => ({
    ghosts: document.querySelectorAll('.ghosts').length,
    clipped: [...document.querySelectorAll('.layer')].filter((l) => l.style.clipPath || l.style.transform || l.firstElementChild.style.transform).length,
    hidden: [...document.querySelectorAll('[data-morph], [data-share]')].filter((e) => e.style.visibility === 'hidden').length,
    squeezed: [...document.querySelectorAll('.layer .k-block, .layer .k-stack, .layer .k-line, .layer .k-head')].filter((e) => e.style.transform).length,
    seen: document.querySelectorAll('.layer:not([data-away])').length,
    floods: document.querySelectorAll('.flood').length,
  }));
  await expect.poll(left).toEqual({ ghosts: 0, clipped: 0, hidden: 0, squeezed: 0, seen: 1, floods: 0 });
};
/** The menu is there and can be touched: on a tab, on a screen opened from it and under a sheet. */
const navStands = (h) => h.page.evaluate(() => {
  const words = [...document.querySelectorAll('.nav-tab')].map((tab) => tab.getBoundingClientRect());
  const top = (box) => document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
  return words.length === 5 && words.every((box) => box.bottom <= innerHeight && top(box)?.closest('.nav'));
});
/** Upper edge of what can be seen of the screen that moves, in px. */
const edge = (h, layer) => h.page.evaluate((one) => {
  const element = document.querySelector(one);
  const numbers = /path\(["'](.*?)["']\)/.exec(element.style.clipPath)?.[1].match(/-?[\d.]+/g)?.map(Number) ?? [];
  return numbers.length ? Math.min(...numbers.filter((_, i) => i % 2)) + element.getBoundingClientRect().top : null;
}, layer);

test('klocek rośnie w ekran, menu stoi, strzałka wraca tą samą drogą', { view }, async (h) => {
  await h.tap(dymka);
  await isOn(h, 'guest.venue');
  await clean(h);
  expect(await navStands(h)).toBe(true);
  await h.tap('.layer:not([data-away]) .k-close, .layer:not([data-away]) button[aria-label="Wróć"]');
  await isOn(h, 'guest.city');
  await clean(h);
  expect(await navStands(h)).toBe(true);
});

test('palec ściąga w dół: idzie 1:1, puszczony blisko wraca, rzucony zamyka', { view }, async (h) => {
  await h.tap(dymka);
  await clean(h);
  const f = await h.finger({ x: 200, y: 180 });
  await f.move(0, 20, 60);
  const start = await edge(h, '.layer.deep');
  await f.move(0, 80, 150);
  const later = await edge(h, '.layer.deep');
  expect(Math.abs(later - start - 80)).toBeLessThan(2);
  expect((await now(h)).moving).toBe('hold');
  await h.page.waitForTimeout(120);
  await f.up();
  await clean(h);
  expect((await now(h)).name).toBe('guest.venue');
  await h.drag({ x: 200, y: 180 }, [0, 260], { ms: 140 });
  await isOn(h, 'guest.city');
  await clean(h);
});

test('przewinięty ekran nie zamyka się od ciągnięcia w dół', { view }, async (h) => {
  await h.tap(dymka);
  await clean(h);
  await h.drag({ x: 200, y: 600 }, [0, -300], { ms: 200, rest: 100 });
  await expect.poll(() => h.page.evaluate(() => document.querySelector('.layer.deep .k-view').scrollTop)).toBeGreaterThan(100);
  await h.drag({ x: 200, y: 300 }, [0, 60], { ms: 200, rest: 100 });
  expect((await now(h)).name).toBe('guest.venue');
  await clean(h);
});

test('złapany w locie stoi pod palcem i daje się odrzucić', { view }, async (h) => {
  await h.page.locator(dymka).click();
  // Early in the flight: one that has as good as landed is a screen to tap, not to catch.
  await h.page.waitForTimeout(20);
  const f = await h.finger({ x: 300, y: 500 });
  const held = await now(h);
  expect(held.moving).toBe('hold');
  await h.page.waitForTimeout(150);
  expect((await now(h)).progress).toBeCloseTo(held.progress, 5);
  await f.move(0, 220, 120);
  await f.up();
  await isOn(h, 'guest.city');
  await clean(h);
});

test('stuknięcie w prawie otwarty ekran działa, choć ten jeszcze dosiada', { view }, async (h) => {
  // The very frame in which the flight has come within a hair of the end, on any machine.
  await h.page.evaluate(() => {
    window.__clicks = 0;
    const wait = () => {
      const layer = document.querySelector('.layer[data-screen="guest.venue"]');
      const moving = router.snapshot().transition;
      if (!layer || !moving || router.progress() < 0.97) return void requestAnimationFrame(wait);
      const button = layer.querySelector('button');
      const box = button.getBoundingClientRect();
      const at = { bubbles: true, cancelable: true, isPrimary: true, pointerId: 9, button: 0, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
      button.addEventListener('click', (event) => { window.__clicks += event.defaultPrevented ? 0 : 1; }, { once: true });
      button.dispatchEvent(new PointerEvent('pointerdown', at));
      window.__held = router.snapshot().transition?.phase ?? null;
      button.dispatchEvent(new PointerEvent('pointerup', at));
      button.dispatchEvent(new MouseEvent('click', at));
    };
    requestAnimationFrame(wait);
  });
  await h.page.locator(dymka).click();
  await expect.poll(() => h.page.evaluate(() => window.__clicks)).toBe(1);
  expect(await h.page.evaluate(() => window.__held)).toBe('run');
});

test('dotknięcie w locie bez ruchu nie zatrzymuje na zawsze i nie klika', { view }, async (h) => {
  await h.page.locator(dymka).dblclick();
  await isOn(h, 'guest.venue');
  await clean(h);
  expect((await now(h)).depth).toBe(2);
});

test('Android: wstecz w trakcie otwierania zawraca', { view, boot: { platform: 'android' } }, async (h) => {
  await h.page.locator(dymka).click();
  await h.page.waitForTimeout(90);
  await h.emit('back', {});
  expect((await now(h)).name).toBe('guest.city');
  await clean(h);
  await h.emit('back', {});
  await expect.poll(() => h.calls('app.leave').length).toBe(1);
});

test('zmiana zakładki w trakcie otwierania i z powrotem', { view }, async (h) => {
  await h.page.locator(dymka).click();
  await h.page.waitForTimeout(60);
  await h.page.evaluate(() => router.select('guest.crew'));
  await isOn(h, 'guest.crew');
  await h.page.waitForTimeout(80);
  await h.page.evaluate(() => router.select('guest.city'));
  await isOn(h, 'guest.venue');
  await h.page.waitForTimeout(700);
  await clean(h);
  expect(await navStands(h)).toBe(true);
});

test('Profil to panel nad ekranem: rośnie ze swojej ikony, wraca do niej, a droga z niego prowadzi z powrotem', { view }, async (h) => {
  const panel = h.page.locator('.sheet[data-sheet=me]');
  await h.tap('[data-tab="guest.me"]');
  await expect(panel).toBeVisible();
  await clean(h);
  expect((await now(h)).name).toBe('guest.city');
  await expect(h.page.locator('.nav-tab[aria-current] .nav-word')).toHaveText('Profil');
  expect(await navStands(h)).toBe(true);
  await h.page.evaluate(() => router.push('guest.booking', { bookingId: '1' }));
  await isOn(h, 'guest.booking');
  await clean(h);
  await expect(panel).toHaveCount(0);
  await h.emit('back', {});
  await isOn(h, 'guest.city');
  await expect(panel).toBeVisible();
  await clean(h);
  await h.tap('.nav >> text=Odkrywaj');
  await expect(panel).toHaveCount(0);
  await clean(h);
  // The face in the corner opens the same one.
  await h.tap('.ava');
  await expect(panel).toBeVisible();
  await clean(h);
  await h.drag({ x: 60, y: 420 }, [0, 340], { ms: 200 });
  await expect(panel).toHaveCount(0);
  await clean(h);
});

test('szukaj i awatar stoją zawsze: na zakładce, po przewinięciu, we wszystkich zakładkach', { view }, async (h) => {
  const seen = () => h.page.evaluate(() => ['.find', '.ava'].every((one) => {
    const box = document.querySelector(one).getBoundingClientRect();
    return box.width >= 44 && box.height >= 44 && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest(one);
  }));
  expect(await seen()).toBe(true);
  await h.tap('.nav >> text=W pobliżu');
  await clean(h);
  await h.drag({ x: 200, y: 600 }, [0, -400], { ms: 250, rest: 100 });
  await expect.poll(() => h.page.evaluate(() => document.querySelector('.layer[data-screen="guest.map"] .k-view').scrollTop)).toBeGreaterThan(200);
  expect(await seen()).toBe(true);
  await h.tap('.find');
  await expect(h.page.getByRole('dialog')).toBeVisible();
});

test('lupa ma jedno miejsce: na zakładce, na otwartym ekranie i nad arkuszem; ustępuje tylko własnemu szukaniu', { view }, async (h) => {
  const place = () => h.page.evaluate(() => {
    const find = document.querySelector('.find');
    const { x, y, width, height } = find.getBoundingClientRect();
    return document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.find') === find ? `${Math.round(x)} ${Math.round(y)}` : 'zasłonięta';
  });
  const home = await place();
  expect(home).not.toBe('zasłonięta');
  await h.page.evaluate(() => router.push('guest.booking', { bookingId: '1' }));
  await clean(h);
  expect(await place()).toBe(home);
  await h.tap('[data-tab="guest.me"]');
  await clean(h);
  expect(await place()).toBe(home);
  await h.tap('.find');
  await expect(h.page.locator('.sheet[data-sheet=search]')).toBeVisible();
  await expect(h.page.locator('.find')).toHaveAttribute('data-gone', 'true');
  await clean(h);
  await h.emit('back', {});
  await clean(h);
  await expect.poll(place).toBe(home);
  await expect(h.page.locator('.sheet[data-sheet=me]')).toBeVisible();
});

test('od lewej krawędzi wraca się z ekranu otwartego z boku', { view }, async (h) => {
  await h.tap('text=Lista');
  await isOn(h, 'guest.ranking');
  await clean(h);
  const f = await h.finger({ x: 6, y: 420 });
  await f.move(120, 4, 160);
  expect((await now(h)).moving).toBe('hold');
  await f.move(120, 0, 100);
  await f.up();
  await isOn(h, 'guest.city');
  await clean(h);
});

test('wiersz listy rośnie w szczegół, lista zostaje na miejscu', { view }, async (h) => {
  await h.tap('text=Lista');
  await clean(h);
  await h.page.evaluate(() => (document.querySelector('.layer.deep .k-view').scrollTop = 600));
  await h.tap('[data-morph=row-14]');
  await isOn(h, 'guest.booking');
  await clean(h);
  await h.emit('back', {});
  await clean(h);
  expect(await h.page.evaluate(() => document.querySelector('.layer:not([data-away]) .k-view').scrollTop)).toBe(600);
});

test('arkusz: fokus w środku, klawiatura podnosi, palec zamyka', { view }, async (h) => {
  const answer = h.page.evaluate(() => sheets.ask('report', { target: 'venue', targetId: 'v' }).then((r) => r ?? 'odrzucony'));
  await expect(h.page.getByRole('dialog', { name: 'Zgłoś' })).toBeVisible();
  await settled(h);
  await expect(h.page.locator('[data-autofocus]')).toBeFocused();
  expect(await h.page.evaluate(() => document.querySelector('.layer').inert && document.querySelector('.corner').inert)).toBe(true);
  expect(await navStands(h)).toBe(true);
  const at = async () => (await h.page.locator('.sheet').boundingBox()).y;
  const low = await at();
  await h.emit('keyboard', { height: 336, ms: 250 });
  // It stands right above the keyboard, not above the menu, which is under the keys now.
  await expect.poll(async () => { const { y, height } = await h.page.locator('.sheet').boundingBox(); return Math.round(844 - 336 - y - height); }).toBe(8);
  expect(low - (await at())).toBeGreaterThan(200);
  await h.emit('keyboard', { height: 0, ms: 250 });
  await expect.poll(async () => Math.abs(low - (await at()))).toBeLessThan(1);
  const box = await h.page.locator('.sheet').boundingBox();
  await h.drag({ x: 160, y: box.y + 60 }, [0, 40], { ms: 200, rest: 100 });
  await settled(h);
  await expect(h.page.getByRole('dialog')).toBeVisible();
  await h.drag({ x: 160, y: box.y + 60 }, [0, 200], { ms: 150 });
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  expect(await answer).toBe('odrzucony');
  await clean(h);
});

test('zmiana świata w obie strony: papier zakrywa, pasek i tło są już nowe', { view }, async (h) => {
  await h.tap('.nav >> text=Profil');
  await h.page.waitForTimeout(600);
  await h.tap('.k-block[aria-label="Mój lokal"]');
  await isOn(h, 'biz.today');
  await expect(h.page.locator('html')).toHaveAttribute('data-world', 'biz');
  await clean(h);
  await expect(h.page.locator('.nav-tab').nth(2)).toHaveText('Odbierz');
  // The phone paints its own edges in the ground of the new world.
  await expect.poll(async () => h.calls('app.chrome').at(-1)?.params.background === (await h.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ground').trim() || getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()))).toBe(true);
  await h.tap('.k-block[aria-label="Miasto"]');
  await expect(h.page.locator('html')).toHaveAttribute('data-world', 'guest');
  await isOn(h, 'guest.city');
  await clean(h);
});

test('dotknięta otwarta zakładka: najpierw początek listy; przewinięcie przeżywa zmianę zakładki', { view }, async (h) => {
  await expect(h.page.locator('[data-tab="guest.crew"] .nav-count')).toHaveText('3');
  await expect(h.page.locator('[data-tab="guest.me"] .nav-count')).toHaveText('3');
  const top = () => h.page.evaluate(() => document.querySelector('.layer[data-screen="guest.map"] .k-view').scrollTop);
  await h.tap('.nav >> text=W pobliżu');
  await h.page.waitForTimeout(600);
  await h.drag({ x: 200, y: 600 }, [0, -400], { ms: 250, rest: 100 });
  await expect.poll(top).toBeGreaterThan(200);
  await h.tap('.nav >> text=Odkrywaj');
  await h.page.waitForTimeout(600);
  await h.tap('.nav >> text=W pobliżu');
  await h.page.waitForTimeout(600);
  expect(await top()).toBeGreaterThan(200);
  await h.tap('.nav >> text=W pobliżu');
  await expect.poll(top).toBe(0);
});

test('ekran, którego nie ma, i ekran, który się zepsuł, mówią o tym', { view }, async (h) => {
  await h.tap('.nav >> text=Znajomi');
  await expect(h.page.locator('.layer[data-screen="guest.crew"]')).toContainText('Ten ekran dopiero powstaje');
  await h.page.waitForTimeout(600);
  await h.page.evaluate(() => router.push('guest.help'));
  await expect(h.page.getByRole('alert')).toContainText('To nasz błąd');
  await clean(h);
  await h.tap('[role=alert] >> text=Wróć');
  await isOn(h, 'guest.crew');
  h.errors.splice(0, h.errors.length, ...h.errors.filter((text) => !text.includes('zepsuty ekran')));
});

test('brak sieci ma pasek', { view, path: '/?offline' }, async (h) => {
  await expect(h.page.locator('.strip')).toContainText('Brak sieci');
  // It has a row of its own: nothing of the screen lies under it.
  for (const width of [390, 320]) {
    await h.page.setViewportSize({ width, height: 700 });
    await h.wait(300);
    const { bottom, left, right, first } = await h.page.evaluate(() => {
      const strip = document.querySelector('.strip').getBoundingClientRect();
      const tops = [...document.querySelectorAll('.layer:not([data-away]) :is(.k-block, .k-head, button, h1)')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => r.top);
      return { bottom: strip.bottom, left: strip.left, right: strip.right, first: Math.min(...tops) };
    });
    expect(bottom).toBeLessThanOrEqual(first);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(width);
  }
});

test('serwer kończy sesję: jedno zdanie i droga do logowania', { view, path: '/?offline' }, async (h) => {
  await h.page.evaluate(() => { window.__asked = null; gate.ask = async (reason) => { window.__asked = reason; return false; }; endSession(); });
  await expect(h.page.getByText('Sesja się skończyła')).toBeVisible();
  await h.page.getByRole('button', { name: 'Zaloguj' }).click();
  expect(await h.page.evaluate(() => window.__asked)).toBe('account');
});

test('znaczek „Pokaz” wyjaśnia', { view }, async (h) => {
  await h.tap('.demo-mark');
  await expect(h.page.getByRole('dialog', { name: 'To jest pokaz' })).toBeVisible();
});

test('mniej ruchu: przenikanie, a palec dalej działa', { view, reducedMotion: true }, async (h) => {
  await h.tap(dymka);
  await isOn(h, 'guest.venue');
  await clean(h);
  await h.drag({ x: 200, y: 180 }, [0, 260], { ms: 140 });
  await isOn(h, 'guest.city');
  await clean(h);
  await h.page.evaluate(() => void worlds.enter('biz'));
  await isOn(h, 'biz.today');
  await clean(h);
});

const gone = async (h, within) => {
  await expect.poll(() => h.calls('app.ready').length).toBeGreaterThan(0);
  const began = Date.now();
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
  expect(Date.now() - began).toBeLessThan(within);
  await expect.poll(() => navStands(h)).toBe(true);
  await clean(h);
};

/** What the canvas of the welcome shows: how much of it is ink, 0–1, and whether a hole is open in it. */
const canvasNow = (h) => h.page.evaluate(() => {
  const canvas = document.querySelector('.intro canvas');
  if (!canvas) return null;
  const small = Object.assign(document.createElement('canvas'), { width: 39, height: 84 });
  const pen = small.getContext('2d');
  pen.drawImage(canvas, 0, 0, 39, 84);
  const dots = pen.getImageData(0, 0, 39, 84).data;
  let [ink, open] = [0, 0];
  for (let i = 0; i < dots.length; i += 4) {
    if (dots[i + 3] < 40) open++;
    else if (dots[i] + dots[i + 1] + dots[i + 2] < 200) ink++;
  }
  return { ink: ink / (39 * 84), open: open / (39 * 84), waits: canvas.className === 'intro-waits' };
});

test('powitanie: za pierwszym razem całe, a dotknięcie je pogania', { view, path: '/?intro', storage: { 'shell.intro': null } }, async (h) => {
  await expect(h.page.locator('.intro')).toBeVisible();
  // It begins with the „t” alone, never with the finished word.
  const first = await canvasNow(h);
  expect(first.waits).toBe(true);
  expect(first.ink).toBeGreaterThan(0.015);
  expect(first.ink).toBeLessThan(0.07);
  await h.wait(1200);
  await expect(h.page.locator('.intro')).toBeVisible();
  await h.page.touchscreen.tap(195, 500);
  await gone(h, 2400);
  expect(h.memory.storage['shell.intro']).toBeTruthy();
});

test('powitanie następnym razem: też od początku, tylko żwawiej', { view, path: '/?intro' }, async (h) => {
  expect((await canvasNow(h)).waits).toBe(true);
  await gone(h, 4200);
});

test('powitanie nie zacina się: gdy telefon nie daje klatek, i tak ustępuje ekranowi', { view, path: '/?intro' }, async (h) => {
  await h.page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    let left = 12;
    const kept = [];
    // A phone that saves its strength does not lose frames, it gives them later.
    setInterval(() => document.querySelector('.intro') || kept.splice(0).forEach(real), 50);
    window.requestAnimationFrame = (what) => (left-- > 0 || !document.querySelector('.intro') ? real(what) : kept.push(what));
  });
  await h.page.reload({ waitUntil: 'commit' });
  await expect(h.page.locator('.intro')).toBeVisible();
  await gone(h, 6000);
});

test('powitanie przy ograniczonym ruchu: znak stoi i ustępuje ekranowi', { view, path: '/?intro', storage: { 'shell.intro': null }, reducedMotion: true }, (h) => gone(h, 2600));

for (const locale of ['pl', 'en', 'it']) {
  test(`pasek mieści słowa przy 320 px (${locale})`, { view, locale, width: 320, height: 640 }, async (h) => {
    await h.page.evaluate(() => document.fonts.ready);
    for (const world of ['guest', 'biz', 'admin']) {
      await h.page.evaluate((w) => void worlds.enter(w), world);
      await expect(h.page.locator('html')).toHaveAttribute('data-world', world);
      await clean(h);
      // Whole words in letters of at least 11 px that never touch their neighbours nor the side of the screen.
      const words = await h.page.evaluate(() => [...document.querySelectorAll('.nav-word')].map((e) => {
        const { left, right } = e.getBoundingClientRect();
        return { word: e.textContent, left, right, letters: parseFloat(getComputedStyle(e).fontSize), tab: e.closest('.nav-tab').clientWidth };
      }));
      words.forEach(({ word, left, letters, tab }, i) => {
        expect({ word, free: left - (words[i - 1]?.right ?? 0) >= 1.5, letters: letters >= 11, tab: tab >= 44 }).toEqual({ word, free: true, letters: true, tab: true });
      });
      expect(words.at(-1).right).toBeLessThanOrEqual(318);
    }
  });
}

test('tani telefon (4×): klatki przy otwieraniu i zamykaniu', { view, cpu: 4 }, async (h) => {
  const measure = (run) =>
    h.page.evaluate(async (code) => {
      const gaps = [];
      let last = performance.now();
      let on = true;
      const step = (t) => { gaps.push(t - last); last = t; if (on) requestAnimationFrame(step); };
      requestAnimationFrame(step);
      new Function(code)();
      await new Promise((done) => setTimeout(done, 900));
      on = false;
      const sorted = gaps.sort((a, b) => a - b);
      return { median: Math.round(sorted[Math.floor(sorted.length / 2)]), p90: Math.round(sorted[Math.floor(sorted.length * 0.9)]), worst: Math.round(sorted.at(-1)), frames: sorted.length };
    }, run);
  await expect(h.page.locator(dymka)).toBeVisible();
  const open = await measure('document.querySelector("[data-morph=venue-dymka]").click()');
  const close = await measure('router.back()');
  const flood = await measure('worlds.enter("biz")');
  console.log('klatki 4x', JSON.stringify({ open, close, flood }));
  expect(open.median).toBeLessThan(34);
  expect(close.median).toBeLessThan(34);
});
