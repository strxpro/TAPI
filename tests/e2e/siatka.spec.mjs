/** The window, the fields and the grid on the showcase page of the kit (src/view/kit/showcase-okno.tsx). */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expect, test } from './harness.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const folder = mkdtempSync(join(tmpdir(), 'tapi-siatka-'));
const view = join(folder, 'kit.html');
after(() => rmSync(folder, { recursive: true, force: true }));
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=src/view/kit/showcase.tsx', `--out=${view}`], { cwd: ROOT, encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const scene = (name, options = {}) => ({ view, path: `/#s=${name}${options.zoom ? `&zoom=${options.zoom}` : ''}`, ...options });

/** What is drawn, not what is laid out: the element is moved, its field is cut. */
const fields = (h) =>
  h.page.evaluate(() =>
    [...document.querySelectorAll('.siatka > .kafel:not([aria-hidden])')].map((el) => {
      const pane = el.querySelector('.kafel-pane');
      const at = pane.getBoundingClientRect();
      const [, right, bottom] = pane.style.clipPath.match(/inset\((?:0px|0) ([-\d.]+)px ([-\d.]+)px/).map(Number);
      const rect = (node) => {
        const b = node?.getBoundingClientRect();
        return b && b.width ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
      };
      /** Of a photograph only what its frame shows. */
      const hole = (node) => {
        const b = node?.getBoundingClientRect();
        const [, t, r, low, l] = node?.style.clipPath.match(/inset\(([-\d.]+)px ([-\d.]+)px ([-\d.]+)px ([-\d.]+)px/)?.map(Number) ?? [];
        return b && l !== undefined ? { x: b.x + l, y: b.y + t, w: b.width - l - r, h: b.height - t - low } : null;
      };
      return { name: el.querySelector('.kafel-title')?.textContent ?? '', x: at.x, y: at.y, w: at.width - right, h: at.height - bottom, title: rect(el.querySelector('.kafel-title')), text: rect(el.querySelector('.kafel-text')), sign: rect(el.querySelector('.znak')), thing: rect(el.querySelector('.kafel-thing')), frame: hole(el.querySelector('.kafel-frame')) };
    }),
  );
/** `null`: a field that waits for its data has no letters yet. */
const meet = (a, b, by = 0.6) => !!a && !!b && a.x + a.w > b.x + by && b.x + b.w > a.x + by && a.y + a.h > b.y + by && b.y + b.h > a.y + by;
const round = (all) => all.map(({ name, x, y, w, h }) => [name, ...[x, y, w, h].map((v) => Math.round(v * 2) / 2)]);

for (const name of ['siatka', 'kafle']) {
  for (const [width, zoom, theme] of [[320, 130, 'dark'], [360, 100, 'light'], [430, 115, 'light']]) {
    test(`${name}: bez dziur i nakładania, litery na czystym tle, ${width} px, tekst ${zoom} %`, scene(name, { width, zoom, theme }), async (h) => {
      await h.wait(900);
      const all = await fields(h);
      const bad = [];
      all.forEach((a, i) => {
        all.slice(i + 1).forEach((b) => meet(a, b) && bad.push(`${a.name} na ${b.name}`));
        if (a.text && (a.text.x < a.x || a.text.x + a.text.w > a.x + a.w + 1 || a.text.y < a.y || a.text.y + a.text.h > a.y + a.h + 1)) bad.push(`litery poza polem: ${a.name}`);
        if (a.thing && meet(a.text, a.thing)) bad.push(`rzecz na literach: ${a.name}`);
        if (meet(a.text, a.frame)) bad.push(`zdjęcie na literach: ${a.name}`);
        if (a.sign && (meet(a.sign, a.thing) || meet(a.sign, a.frame))) bad.push(`logo na zdjęciu: ${a.name}`);
        // The sign floats in the corner of the letters: their box goes under it, the name does not.
        if (a.sign && (a.sign.x < a.x + 8 || a.sign.x + a.sign.w > a.x + a.w - 8 || a.sign.y < a.y + 8)) bad.push(`logo przy krawędzi: ${a.name}`);
        if (meet(a.sign, a.title)) bad.push(`logo na nazwie: ${a.name}`);
        for (const [what, at] of [['rzecz', a.thing], ['zdjęcie', a.frame]]) {
          if (at && (at.x < a.x - 0.5 || at.y < a.y - 0.5 || at.x + at.w > a.x + a.w + 0.5 || at.y + at.h > a.y + a.h + 0.5)) bad.push(`${what} poza polem: ${a.name}`);
        }
        all.forEach((b) => b !== a && a.thing && meet(a.thing, b.text) && bad.push(`${a.name} zasłania litery: ${b.name}`));
      });
      expect(bad).toEqual([]);
      expect(await h.page.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('.k-view').scrollWidth].every((w) => w <= innerWidth))).toBe(true);
      const [left, right] = [Math.min(...all.map((a) => a.x)), Math.max(...all.map((a) => a.x + a.w))];
      const [top, bottom] = [Math.min(...all.map((a) => a.y)), Math.max(...all.map((a) => a.y + a.h))];
      const covered = all.reduce((sum, a) => sum + (a.w + 8) * (a.h + 8), 0);
      expect(Math.abs(covered - (right - left + 8) * (bottom - top + 8))).toBeLessThan(40);
    });
  }
}

test('przytrzymane pole bierze miejsce sąsiadom, a puszczone oddaje', scene('siatka'), async (h) => {
  await h.wait(900);
  const rest = await fields(h);
  const [one, two] = rest;
  await h.page.mouse.move(one.x + 40, one.y + 90);
  await h.page.mouse.down();
  await h.wait(450);
  const held = await fields(h);
  expect(held[0].w).toBeGreaterThan(one.w + 12);
  expect(held[1].w).toBeLessThan(two.w - 12);
  expect(held.slice(0, 4).filter((a) => meet(a.text, a.thing)).map((a) => a.name)).toEqual([]);
  // The gap between them is the same all the time.
  expect(Math.abs(held[1].x - held[0].x - held[0].w - 8)).toBeLessThan(0.6);
  await h.page.mouse.move(one.x + 90, one.y + 90);
  await h.wait(300);
  expect((await fields(h))[0].w).toBeGreaterThan(held[0].w + 8);
  await h.page.mouse.up();
  await h.wait(1300);
  expect(round(await fields(h))).toEqual(round(rest));
  // A finger that has pulled was playing, not choosing.
  await expect(h.page.getByText('Przytrzymaj pole')).toBeVisible();
  await expect(h.page.locator('.kafel[data-live]')).toHaveCount(0);
});

test('stuknięcie i klawisz wybierają, okno wie, skąd ma wyrosnąć', scene('siatka'), async (h) => {
  await h.wait(700);
  await h.tap(h.page.getByRole('button', { name: /^Mlask Burgery/ }).or(h.page.getByRole('button', { name: /^MlaskBurgery/ })).first());
  await expect(h.page.getByText(/^Mlask: okno \d+ na \d+$/)).toBeVisible();
  await h.page.getByRole('button', { name: /Trzask/ }).focus();
  await h.page.keyboard.press('Enter');
  await expect(h.page.getByText(/^Trzask: okno/)).toBeVisible();
});

test('filtr i nowa kolejność: te same pola jadą na nowe miejsca, także w połowie drogi', scene('siatka'), async (h) => {
  await h.wait(900);
  const before = await fields(h);
  await h.page.evaluate(() => (document.querySelectorAll('.kafel')[4].dataset.znak = 'ten sam'));
  await h.page.getByRole('button', { name: 'Odwróć' }).click();
  await h.wait(90);
  // Caught half way and turned around.
  await h.page.getByRole('button', { name: 'Odwróć' }).click();
  await h.wait(1500);
  expect(round(await fields(h))).toEqual(round(before));
  await h.page.getByRole('button', { name: 'Otwarte' }).click();
  await h.wait(1500);
  const after = await fields(h);
  expect(after.length).toBe(before.length - 2);
  await expect(h.page.locator('.kafel[data-znak="ten sam"] .kafel-title')).toHaveText('Gałgan');
  // Copies that say goodbye have gone.
  await expect(h.page.locator('.siatka > .kafel')).toHaveCount(after.length);
});

test('przy ograniczonym ruchu pola stoją i od razu są na miejscu', scene('siatka', { reducedMotion: true }), async (h) => {
  await h.wait(500);
  const [one] = await fields(h);
  await h.page.mouse.move(one.x + 40, one.y + 90);
  await h.page.mouse.down();
  await h.wait(200);
  expect(round(await fields(h))[0]).toEqual(round([one])[0]);
  await h.page.mouse.up();
  await h.page.getByRole('button', { name: 'Odwróć' }).click();
  await h.wait(60);
  const now = round(await fields(h));
  await h.wait(600);
  expect(round(await fields(h))).toEqual(now);
});

test('okno otwiera się na całe pole i wraca tą samą drogą', scene('okno'), async (h) => {
  await h.wait(700);
  const shape = () => h.page.locator('.okno-pane').nth(8).evaluate((el) => el.style.clipPath);
  const closed = await shape();
  await h.page.getByRole('button', { name: 'Otwórz' }).click();
  await h.wait(1400);
  const box = await h.page.locator('.okno-pane').nth(8).evaluate((el) => [el.clientWidth, el.clientHeight]);
  expect(await shape()).toContain(`L ${box[0]} ${box[1]}`);
  await expect(h.page.getByRole('heading', { name: 'Mlask' })).toBeVisible();
  await h.page.getByRole('button', { name: 'Zamknij' }).click();
  await h.wait(1400);
  expect(await shape()).toBe(closed);
});

test('rzecz siedzi w oknie: na zrzucie nic nie wystaje dalej niż 6 % jego szerokości', scene('okno'), async (h) => {
  await h.wait(900);
  const boxes = await h.page.evaluate(() => [...document.querySelectorAll('.okno[style*=width]')].slice(0, 7).map((el) => (({ x, y, width, height }) => ({ x, y, w: width, h: height }))(el.getBoundingClientRect())));
  expect(boxes.length).toBe(7);
  const shot = (await h.page.screenshot()).toString('base64');
  // Counted along the rows and columns just beyond the allowed edge; the ground of the page is one colour.
  const beyond = await h.page.evaluate(
    async ([data, all]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const k = img.width / innerWidth;
      const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const at = canvas.getContext('2d', { willReadFrequently: true });
      at.drawImage(img, 0, 0);
      const ground = [...at.getImageData(2, Math.round((all[0].y + all[0].h) * k) + 40, 1, 1).data];
      const strange = (x, y) => {
        if (x < 0 || y < 0) return 0;
        const p = at.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data;
        return Math.abs(p[0] - ground[0]) + Math.abs(p[1] - ground[1]) + Math.abs(p[2] - ground[2]) > 24 ? 1 : 0;
      };
      return all.map(({ x, y, w, h: high }) => {
        const far = w * 0.06 + 1.5;
        let found = 0;
        for (let i = 0; i <= 40; i++) found += strange(x - far, y + (high * i) / 40) + strange(x + w + far, y + (high * i) / 40) + strange(x + (w * i) / 40, y - far) + strange(x + (w * i) / 40, y + high + far);
        return found;
      });
    },
    [shot, boxes],
  );
  expect(beyond).toEqual([0, 0, 0, 0, 0, 0, 0]);
});

test('zdjęcie bez wycinka oddycha tylko na widoku', scene('okno', { height: 640 }), async (h) => {
  const drift = () => h.page.locator('.demo-alive .okno-drift').evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationPlayState]);
  await h.wait(500);
  expect(await drift()).toEqual(['okno-drift', 'running']);
  await h.page.locator('.k-view').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await h.wait(300);
  expect(await drift()).toEqual(['okno-drift', 'paused']);
});

test('guma: rozciąga się za palcem, wraca i nic po niej nie zostaje', scene('okno'), async (h) => {
  await h.wait(500);
  const skin = h.page.locator('.demo-rubber > div');
  const size = () => skin.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  const rest = await size();
  const box = await skin.boundingBox();
  await h.page.mouse.move(box.x + 60, box.y + 36);
  await h.page.mouse.down();
  await h.page.mouse.move(box.x + 160, box.y + 36, { steps: 5 });
  await h.wait(250);
  expect(await size()).toBeGreaterThan(rest);
  await h.page.mouse.up();
  await h.wait(1400);
  expect(await size()).toBe(rest);
  expect(await skin.evaluate((el) => el.style.transform)).toBe('');
});
