/** The kit alone, on its own showcase page (src/view/kit/showcase.tsx). */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import decodeQR from '../../node_modules/qr/decode.js';
import { expect, test } from './harness.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const folder = mkdtempSync(join(tmpdir(), 'tapi-zestaw-'));
const view = join(folder, 'kit.html');
after(() => rmSync(folder, { recursive: true, force: true }));
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=src/view/kit/showcase.tsx', `--out=${view}`], { cwd: ROOT, encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const scene = (name, options = {}) => ({ view, path: `/#s=${name}${options.zoom ? `&zoom=${options.zoom}` : ''}`, ...options });
const button = (h, name) => h.page.getByRole('button', { name, exact: true });
const middle = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const skinOf = (locator) => locator.locator('.k-skin').first();

/** Every letter of every word lies inside its block, and nothing scrolls sideways. */
const spill = (h) =>
  h.page.evaluate(() => {
    const bad = [];
    for (const word of document.querySelectorAll('.k-word')) {
      const box = word.getBoundingClientRect();
      if (!box.width || getComputedStyle(word).visibility === 'hidden') continue;
      for (const line of word.children) {
        const at = line.getBoundingClientRect();
        if (at.left < box.left - 1.5 || at.right > box.right + 1.5) bad.push(`${line.textContent}: ${at.left - box.left} / ${at.right - box.right}`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) bad.push('strona przewija się w bok');
    return bad;
  });

for (const name of ['city', 'venue', 'today', 'queue', 'words', 'form', 'dense', 'states', 'hard']) {
  for (const [width, zoom, theme] of [[320, 130, 'dark'], [430, 100, 'light']]) {
    test(`${name}: litery w klockach, ${width} px, tekst ${zoom} %, ${theme}`, scene(name, { width, zoom, theme }), async (h) => {
      await h.wait(400);
      expect(await spill(h)).toEqual([]);
      // Whatever can be pressed has a name and is big enough for a thumb.
      const poor = await h.page.evaluate(() =>
        [...document.querySelectorAll('[data-press]')]
          .filter((el) => el.checkVisibility() && !el.closest('.k-bars'))
          .filter((el) => el.offsetHeight < 44 || el.offsetWidth < 44 || !(el.getAttribute('aria-label') || el.textContent.trim()))
          .map((el) => `${el.textContent} ${el.offsetWidth}×${el.offsetHeight}`),
      );
      expect(poor).toEqual([]);
    });
  }
}

test('naciśnięty klocek puchnie, sąsiedzi ustępują, potem wszystko wraca', scene('city'), async (h) => {
  const at = await middle(h.page.locator('[data-morph=venue-mlynek]'));
  const before = await h.page.locator('[data-morph=venue-mlynek]').boundingBox();
  await h.page.mouse.move(at.x, at.y);
  await h.page.mouse.down();
  await h.wait(200);
  const block = h.page.locator('[data-morph=venue-mlynek]');
  expect(await skinOf(block).evaluate((el) => el.style.clipPath.startsWith('path('))).toBe(true);
  const grown = await block.locator('.k-face').first().evaluate((el) => new DOMMatrix(el.style.transform).d);
  expect(grown).toBeGreaterThan(1.05);
  const pushed = await h.page.locator('[data-tone=indigo] .k-face').first().evaluate((el) => new DOMMatrix(el.style.transform).d);
  expect(pushed).toBeLessThan(0.98);
  // The box itself never moved: only transform and clip-path.
  expect(await block.boundingBox()).toEqual(before);
  await h.page.mouse.up();
  await expect.poll(() => h.page.locator('[data-moving]').count()).toBe(0);
});

test('wybrany klocek rośnie bez skoku i da się zawrócić w locie', scene('venue'), async (h) => {
  const menu = h.page.getByRole('radio', { name: 'Menu' });
  const width = () => h.page.locator('[data-option=menu] .k-face').first().evaluate((el) => el.offsetWidth * new DOMMatrix(getComputedStyle(el).transform).a);
  const from = await width();
  await menu.click();
  const start = await width();
  expect(start).toBeLessThan(from * 1.7);
  await h.page.getByRole('radio', { name: 'Stolik' }).click();
  await expect(h.page.getByRole('radio', { name: '19:00' })).toBeVisible();
  await expect.poll(() => h.page.locator('[data-moving]').count()).toBe(0);
  await h.page.getByRole('button', { name: 'Więcej' }).click();
  await expect(h.page.getByText('3 os.')).toBeVisible();
});

test('przytrzymanie: za krótko nic, do końca raz, z klawiatury też', scene('venue'), async (h) => {
  const hold = h.page.getByRole('button', { name: /Odbierz Gyoza/ });
  const at = await middle(hold);
  await h.page.mouse.move(at.x, at.y);
  await h.page.mouse.down();
  await h.wait(500);
  await h.page.mouse.up();
  await h.wait(300);
  await expect(h.page.getByText('Twoje')).toHaveCount(0);
  await hold.focus();
  await h.page.keyboard.down(' ');
  await h.wait(1500);
  await h.page.keyboard.up(' ');
  await expect(h.page.getByText('Twoje').first()).toBeAttached();
  expect(h.calls('feel.play').length).toBeGreaterThan(8);
});

test('przytrzymanie dla czytnika ekranu: stuknięcie pyta wprost', scene('venue'), async (h) => {
  await h.page.getByRole('button', { name: /Odbierz Gyoza/ }).evaluate((el) => el.click());
  await button(h, 'Tak').click();
  await expect(h.page.getByText('Twoje')).toHaveCount(0);
  await h.wait(700);
  await button(h, 'Tak').click();
  await expect(h.page.getByText('Twoje').first()).toBeAttached();
});

test('jedno stuknięcie w Przytrzymaj niczego nie odbiera ani nie pyta', scene('venue'), async (h) => {
  await h.tap(h.page.getByRole('button', { name: /Odbierz Gyoza/ }));
  await h.wait(200);
  await expect(button(h, 'Tak')).toHaveCount(0);
  await expect(h.page.getByText('Twoje')).toHaveCount(0);
});

const pull = async (h, dx, steps = 8) => {
  await h.page.mouse.move(200, 300);
  await h.page.mouse.down();
  await h.page.mouse.move(200 + dx, 300, { steps });
};
test('decyzja: krótki ruch wraca, rzut zatwierdza, Cofnij przywraca kartę', scene('queue'), async (h) => {
  await pull(h, 60);
  await h.wait(150);
  await h.page.mouse.up();
  await h.wait(500);
  await expect(h.page.getByRole('heading', { name: /Bułkę/ })).toBeVisible();
  await pull(h, 180, 4);
  await h.page.mouse.up();
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toBeVisible();
  await h.page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(h.page.getByRole('heading', { name: /Bułkę/ })).toBeVisible();
  await h.wait(900);
  await button(h, 'Nie').click();
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toBeVisible();
});

test('pola: etykieta zostaje, błąd pod polem, kod z wklejenia', scene('form'), async (h) => {
  await button(h, 'Zapisz').click();
  await expect(h.page.getByRole('alert')).toHaveText('Tu brakuje małpy.');
  const mail = h.page.getByLabel('E-mail', { exact: true });
  await expect(mail).toHaveAttribute('aria-invalid', 'true');
  expect(await mail.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17);
  const code = h.page.getByLabel('Kod z e-maila');
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await code.fill('');
  await code.fill('12 34-56 789');
  await expect(code).toHaveValue('123456');
});

test('kod QR czyta się ze zrzutu, w ciemnym motywie też', scene('dense', { theme: 'dark', scale: 2 }), async (h) => {
  const qr = h.page.getByRole('img', { name: 'Kod QR' });
  await qr.scrollIntoViewIfNeeded();
  await h.wait(500);
  const png = (await qr.screenshot()).toString('base64');
  const image = await h.page.evaluate(async (data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    const pen = canvas.getContext('2d');
    pen.drawImage(picture, 0, 0);
    return { width: canvas.width, height: canvas.height, data: [...pen.getImageData(0, 0, canvas.width, canvas.height).data] };
  }, png);
  expect(decodeQR({ ...image, data: Uint8Array.from(image.data) })).toBe('https://tapi.city/k/7K2MQX');
});

test('lista: przesunięcie usuwa, Cofnij oddaje', scene('dense'), async (h) => {
  const row = h.page.getByRole('button', { name: /Marek/ });
  await row.scrollIntoViewIfNeeded();
  const at = await middle(row);
  await h.page.mouse.move(at.x + 120, at.y);
  await h.page.mouse.down();
  await h.page.mouse.move(at.x - 110, at.y, { steps: 6 });
  await h.page.mouse.up();
  await expect(row).toHaveCount(0);
  await h.page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(row).toBeVisible();
});

test('ograniczony ruch: bez lotu, wszystko działa', scene('venue', { reducedMotion: true }), async (h) => {
  await h.page.getByRole('radio', { name: 'Menu' }).click();
  await h.wait(60);
  await expect(h.page.locator('[data-moving]')).toHaveCount(0);
  await expect(h.page.getByText('Shoyu')).toBeVisible();
});

test('pętla rysowania gaśnie, gdy nic się nie rusza', scene('city'), async (h) => {
  await h.wait(600);
  const frames = await h.page.evaluate(async () => {
    let count = 0;
    const real = window.requestAnimationFrame;
    window.requestAnimationFrame = (then) => (count++, real(then));
    await new Promise((done) => setTimeout(done, 400));
    window.requestAnimationFrame = real;
    return count;
  });
  expect(frames).toBe(0);
});

test('przytrzymanie odmówione wraca i da się przytrzymać znowu', scene('hard', { height: 1200 }), async (h) => {
  const hold = h.page.getByRole('button', { name: /^Usuń/ });
  await h.hold(hold, 1500);
  await expect(h.page.locator('.k-hold-face').first()).toContainText('Razy 1');
  await expect(h.page.locator('.k-hold-fill')).toBeHidden();
  await h.hold(hold, 1500);
  await expect(h.page.locator('.k-hold-face').first()).toContainText('Razy 2');
});

test('wielkie litery w polu ustępują długiej nazwie', scene('hard'), async (h) => {
  const field = h.page.locator('.k-field[data-look=word] input');
  const size = () => field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await field.fill('Kot');
  const short = await size();
  await field.fill('Wieczór planszówek i pierogów');
  expect(await size()).toBeLessThan(short);
  expect(await field.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('wiersz listy: słowa nie pękają, dopisek schodzi pod spód', scene('hard', { width: 320, zoom: 130 }), async (h) => {
  const row = h.page.locator('.k-item', { hasText: 'Śródmiejska' });
  const broken = await row.evaluate((el) => {
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const bad = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const word of node.data.matchAll(/\p{L}+/gu)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (range.getClientRects().length > 1) bad.push(word[0]);
      }
    }
    return bad;
  });
  expect(broken).toEqual([]);
});

test('jedno dotknięcie to jeden wzór: krótkie stuknięcie na przewijanym ekranie nie gra dwa razy', scene('hard', { height: 1200 }), async (h) => {
  await h.page.evaluate(() => { window.__feelLog = []; });
  await h.page.getByRole('radio', { name: 'Przerwij' }).evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const at = { bubbles: true, pointerId: 9, isPrimary: true, clientX: x + width / 2, clientY: y + height / 2 };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.click();
  });
  expect(await h.page.evaluate(() => window.__feelLog)).toEqual(['zatrzask']);
});

test('decyzja: karta w locie daje się złapać i cofnąć, zanim cokolwiek poszło', scene('queue'), async (h) => {
  const { clock, mouse } = h.page;
  const box = await h.page.locator('.k-decide').first().boundingBox();
  // The page's own clock stands still between the steps, so a slow machine does not let the card land first.
  await clock.pauseAt(new Date((await h.page.evaluate(() => Date.now())) + 1000));
  await button(h, 'Tak').evaluate((yes) => yes.click());
  await clock.runFor(100);
  await mouse.move(box.x + 300, box.y + 120);
  await mouse.down();
  for (let i = 1; i <= 20; i++) {
    await mouse.move(box.x + 300 - i * 14, box.y + 120);
    await clock.runFor(33);
  }
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toHaveCount(0);
  await mouse.up();
  await clock.runFor(1200);
  await expect(h.page.getByRole('heading', { name: /Bułkę/ })).toBeVisible();
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toHaveCount(0);
});

test('jeden klocek rozpada się na trzy od pierwszej klatki', scene('apart'), async (h) => {
  await h.page.addInitScript(() => {
    window.__first = null;
    const look = () => {
      const skins = document.querySelectorAll('.k-skin');
      if (skins.length < 3) return requestAnimationFrame(look);
      window.__first = [...skins].map((el) => el.hasAttribute('data-moving') && (el.style.visibility === 'hidden' || /path/.test(el.style.clipPath)));
    };
    requestAnimationFrame(look);
  });
  await h.page.reload();
  await expect.poll(() => h.page.evaluate(() => window.__first)).toEqual([true, true, true]);
  await h.wait(1200);
  await expect(h.page.locator('.k-skin[data-moving]')).toHaveCount(0);
});
