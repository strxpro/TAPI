/** The strip of the map that unfolds (src/view/map/Piece.tsx), in a page that scrolls. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { answer } from '../fixtures/tiles/server.mjs';
import { expect, test } from './harness.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const folder = mkdtempSync(join(tmpdir(), 'tapi-pasek-'));
const view = join(folder, 'piece.html');
after(() => rmSync(folder, { recursive: true, force: true }));
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/fixtures/map/piece.tsx', `--out=${view}`], { cwd: ROOT, encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const network = (url) => (url.startsWith('https://tiles.openfreemap.org/') ? answer(url) : undefined);
const now = (h) => h.page.evaluate(() => ({ p: window.piece.handle().open.p, stage: document.querySelector('.tmap-piece').dataset.stage, scroll: document.getElementById('scroll').scrollTop }));
const seen = (h) => h.page.evaluate(() => {
  const el = document.querySelector('.tmap-piece-layer');
  const box = el.getBoundingClientRect();
  const [t = 0, , b = t] = getComputedStyle(el).clipPath.match(/inset\(([^)]*?)(?: round|\))/)?.[1].split(' ').map(parseFloat) ?? [0];
  return { top: box.top + t, bottom: box.bottom - b };
});
const stage = (h, name) => expect.poll(async () => (await now(h)).stage, { timeout: 5000 }).toBe(name);
/** An empty bit of the strip, away from pins and the button. */
const STRIP = { x: 90, y: 540 };
const TOP = 380;

for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  test(`pasek idzie za palcem, rozwija się i zwija: ${size.width}×${size.height}`, { view, network, ...size, path: '/' }, async (h) => {
    await h.wait(400);
    expect((await seen(h)).top).toBeCloseTo(TOP, 0);
    const finger = await h.finger(STRIP);
    await finger.move(0, -120, 200);
    // The upper edge is under the finger, a few pixels that decide apart.
    expect(Math.abs((await seen(h)).top - (TOP - 116))).toBeLessThan(4);
    await finger.move(0, -60, 100);
    await finger.up();
    await stage(h, 'full');
    await expect.poll(async () => Object.values(await seen(h)).map(Math.round)).toEqual([0, size.height]);
    expect((await now(h)).scroll).toBe(0);

    const grip = await h.finger(h.page.locator('#grip'));
    await grip.move(0, 100, 200);
    expect((await now(h)).stage).toBe('moving');
    await grip.move(0, 90, 100);
    await grip.up();
    await stage(h, 'shut');
    expect((await seen(h)).top).toBeCloseTo(TOP, 0);
  });
}

test('pasek złapany w połowie drogi zostaje pod palcem', { view, network, path: '/' }, async (h) => {
  await h.wait(400);
  await h.tap(STRIP);
  await expect.poll(async () => (await now(h)).p).toBeGreaterThan(0.2);
  const finger = await h.finger({ x: 90, y: 480 });
  const held = (await now(h)).p;
  await h.wait(250);
  expect(Math.abs((await now(h)).p - held)).toBeLessThan(0.02);
  await finger.move(0, 260, 250);
  await finger.up();
  await stage(h, 'shut');
});

test('mały ruch wraca, ruch w dół przewija stronę, a dotknięcie rozwija', { view, network, path: '/' }, async (h) => {
  await h.wait(400);
  await h.drag(STRIP, [0, -40], { ms: 260, rest: 160 });
  await stage(h, 'shut');
  await h.page.evaluate(() => (document.getElementById('scroll').scrollTop = 120));
  await h.drag({ x: 90, y: 400 }, [0, 90], { ms: 250, rest: 100 });
  await expect.poll(async () => (await now(h)).scroll).toBeLessThan(60);
  expect((await now(h)).stage).toBe('shut');
  await h.page.evaluate(() => (document.getElementById('scroll').scrollTop = 0));
  await h.tap(STRIP);
  await stage(h, 'full');
  await h.tap(h.page.getByRole('button', { name: 'Zwiń mapę' }));
  await stage(h, 'shut');
});

test('karuzela prowadzi mapę, a pinezka karuzelę', { view, network, path: '/' }, async (h) => {
  await h.wait(400);
  const place = () => h.page.evaluate(() => window.piece.handle().map.center());
  const before = await place();
  await h.tap(h.page.locator('#next'));
  await expect(h.page.locator('#name')).toHaveText('Lokal testowy 2');
  await h.wait(700);
  const now2 = await place();
  expect(Math.abs(now2.lat - before.lat - 0.0011)).toBeLessThan(1e-5);
  expect(Math.abs(now2.lng - before.lng - 0.0016)).toBeLessThan(1e-5);
  await h.tap(h.page.locator('[data-map-pin="p0"]'));
  await expect(h.page.locator('#name')).toHaveText('Lokal testowy 1');
  expect((await now(h)).stage).toBe('shut');
  await h.wait(700);
  expect(Math.abs((await place()).lat - before.lat)).toBeLessThan(1e-5);
});

test('bez sieci i przy ograniczonym ruchu działa tak samo', { view, offline: true, reducedMotion: true, path: '/?town=it-santa-teresa-gallura&theme=dark' }, async (h) => {
  await h.wait(400);
  await h.tap(h.page.getByRole('button', { name: 'Otwórz mapę' }));
  await stage(h, 'full');
  const before = await h.page.evaluate(() => window.piece.handle().map.center());
  await h.drag({ x: 100, y: 300 }, [80, 40], { ms: 250, rest: 100 });
  const after2 = await h.page.evaluate(() => window.piece.handle().map.center());
  expect(before.lng - after2.lng).toBeGreaterThan(0.0005);
  await h.tap(h.page.getByRole('button', { name: 'Zwiń mapę' }));
  await stage(h, 'shut');
});

test('bez ani jednego lokalu pasek nadal pokazuje miasto', { view, network, path: '/?pins=0' }, async (h) => {
  await h.wait(400);
  await expect(h.page.locator('.tmap-button')).toHaveCount(0);
  await h.tap(STRIP);
  await stage(h, 'full');
});

test('miękkie tło: małe i bez filtra, jedzie bez malowania, a rozwijane staje się ostre', { view, network, path: '/?soft=1' }, async (h) => {
  const pictures = () => h.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.tmap-still')].map((c, i) => [['far', 'near', 'soft'][i], { width: c.width, seen: !c.hidden, opacity: Number(c.style.opacity || 1), at: c.style.transform }])));
  await expect.poll(async () => (await pictures()).soft).toMatchObject({ seen: true, opacity: 1 });
  expect((await pictures()).near.seen).toBe(false);
  // The whole town lies in one small picture before long.
  await h.wait(1200);
  const before = (await pictures()).soft;
  expect(before.width).toBeLessThan(1200);
  await h.tap('#next');
  await h.wait(700);
  const after = (await pictures()).soft;
  expect(after.width).toBe(before.width);
  expect(after.at).not.toBe(before.at);
  expect(await h.page.evaluate(() => [...document.querySelectorAll('.tmap, .tmap-canvas, .tmap-still')].filter((el) => getComputedStyle(el).filter !== 'none').length)).toBe(0);

  const finger = await h.finger(STRIP);
  await finger.move(0, -60, 200);
  const half = await pictures();
  expect(half.near.seen).toBe(true);
  expect(half.soft.opacity).toBeLessThan(0.95);
  await finger.move(0, -140, 200);
  await finger.up();
  await stage(h, 'full');
  expect(await pictures()).toMatchObject({ near: { seen: true }, soft: { seen: false } });
  await h.tap('.tmap-piece-button');
  await stage(h, 'shut');
  expect(await pictures()).toMatchObject({ near: { seen: false }, far: { width: 0 }, soft: { seen: true, opacity: 1 } });
});
