/**
 * The map engine alone (src/view/map), on invented tiles: tests/fixtures/tiles.
 * `TAPI_MAP_SHOTS=1` also leaves pictures in .artifacts/mapa-*.png.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { answer } from '../fixtures/tiles/server.mjs';
import { expect, test } from './harness.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const folder = mkdtempSync(join(tmpdir(), 'tapi-mapa-'));
const view = join(folder, 'map.html');
after(() => rmSync(folder, { recursive: true, force: true }));
const both = join(folder, 'both.html');
for (const [entry, out] of [['main', view], ['both', both]]) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', `--entry=tests/fixtures/map/${entry}.tsx`, `--out=${out}`], { cwd: ROOT, encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}

const TILES = 'https://tiles.openfreemap.org/';
const network = (url) => (url.startsWith(TILES) ? answer(url) : undefined);
const MIDDLE = { x: 195, y: 422 };
const EMPTY = { x: 60, y: 250 };

const logged = (h, name) => h.page.evaluate((n) => window.lab.log.filter(([k]) => k === n).map(([, v]) => v), name);
const lab = (h, change) => h.page.evaluate((c) => window.lab.set(c), change);
const camera = (h) => h.page.evaluate(() => ({ ...window.lab.map().center(), zoom: window.lab.map().zoom() }));
const until = async (h, status) => {
  await expect.poll(async () => (await logged(h, 'status')).at(-1), { timeout: 15_000 }).toBe(status);
  // The live map comes out from behind the one kept in the app when it is whole.
  await expect(h.page.locator('.tmap[data-live]')).toHaveCount(1, { timeout: 15_000 });
  await h.wait(600);
};
const look = async (h, name) => process.env.TAPI_MAP_SHOTS && h.shot(`mapa-${name}`);

/** Average colour of a square of the screenshot. */
const colourAt = async (h, { x, y }, size = 12) => {
  const png = (await h.page.screenshot({ clip: { x: x - size / 2, y: y - size / 2, width: size, height: size } })).toString('base64');
  return h.page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pen = canvas.getContext('2d');
    pen.drawImage(image, 0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, png);
};
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

for (const theme of ['light', 'dark']) {
  test(`kafelki, lód i pinezki: ${theme}`, { view, network, scale: 2, path: `/?fog=1&pins=60&user=1&zoom=14.6&theme=${theme}` }, async (h) => {
    await until(h, 'tiles');
    expect(h.requests.every((url) => url.startsWith(`${TILES}planet`))).toBe(true);
    expect(await h.page.locator('.tmap-button').count()).toBeGreaterThan(5);
    await expect(h.page.locator('.tmap-credit')).toHaveText('OpenFreeMap© OpenMapTilesData from OpenStreetMap');
    await look(h, `kafelki-${theme}`);
  });

  test(`bez sieci mapa nie jest pusta: ${theme}`, { view, offline: true, scale: 2, path: `/?fog=1&pins=60&theme=${theme}` }, async (h) => {
    await until(h, 'sketch');
    await expect(h.page.getByRole('status')).toHaveText('Bez sieci: sam środek miasta');
    expect(await h.page.locator('.tmap-button').count()).toBeGreaterThan(5);
    await look(h, `szkic-${theme}`);
  });
}

const RIVER = { lat: 50.0475, lng: 19.9508 };
test('bez sieci: na żywej mapie leży prawdziwe miasto, z rzeką', { view, offline: true, path: '/?zoom=15' }, async (h) => {
  await until(h, 'sketch');
  await h.page.evaluate((at) => window.lab.map().flyTo(at, { zoom: 16, ms: 1 }), RIVER);
  await h.wait(500);
  const [r, , blue] = await colourAt(h, MIDDLE);
  expect(blue - r).toBeGreaterThan(80);
});

for (const [town, path] of Object.entries({ Skoczów: 'pl-skoczow', Cieszyn: 'pl-cieszyn', Pszczyna: 'pl-pszczyna', Kraków: 'pl-krakow', Bolonia: 'it-bologna', 'Santa Teresa Gallura': 'it-santa-teresa-gallura' })) {
  test(`mapa jest, zanim obudzi się żywa: ${town}`, { view, offline: true, path: `/?town=${path}&zoom=15&live=0&pins=3` }, async (h) => {
    await h.wait(400);
    // Streets, houses and gardens, not one empty field: many colours on one line across the screen.
    const colours = await h.page.evaluate(() => {
      const canvas = [...document.querySelectorAll('.tmap-still:not([hidden])')].at(-1);
      const { data } = canvas.getContext('2d').getImageData(0, Math.round(canvas.height / 2), canvas.width, 1);
      return new Set(Array.from({ length: canvas.width }, (_, i) => data.slice(i * 4, i * 4 + 3).join())).size;
    });
    expect(colours).toBeGreaterThan(12);
    await expect(h.page.locator('.tmap-credit')).toHaveText('© OpenStreetMap');
    await look(h, `w-aplikacji-${path}`);
  });
}

test('mapa w aplikacji słucha palców: przesunięcie, rozpęd, dwa palce, stuknięcie', { view, offline: true, path: '/?zoom=15&live=0&pins=60' }, async (h) => {
  await h.wait(300);
  const before = await camera(h);
  await h.drag(EMPTY, [0, 160], { ms: 300, rest: 200 });
  await h.wait(300);
  const moved = await camera(h);
  // 160 px of a map with 512 px tiles, less the few that decide it is a push.
  const metres = (160 * 40_075_017 * Math.cos((before.lat * Math.PI) / 180)) / (512 * 2 ** 15);
  expect(((moved.lat - before.lat) * 111_195) / metres).toBeGreaterThan(0.9);
  expect(((moved.lat - before.lat) * 111_195) / metres).toBeLessThan(1.02);
  expect((await logged(h, 'move')).at(-1).byHand).toBe(true);
  expect(await logged(h, 'tap')).toHaveLength(0);

  await h.drag(EMPTY, [0, 120], { ms: 90, rest: 0 });
  const thrown = await camera(h);
  await h.wait(500);
  expect((await camera(h)).lat).toBeGreaterThan(thrown.lat + 0.0001);

  const between = await h.page.evaluate(() => window.lab.map().point({ lat: 50.0535, lng: 19.9455 }));
  await h.pinch({ x: between.x, y: between.y }, 2.5);
  await h.wait(200);
  const now = await camera(h);
  expect(now.zoom).toBeGreaterThan(before.zoom + 1);
  const after = await h.page.evaluate(() => window.lab.map().point({ lat: 50.0535, lng: 19.9455 }));
  expect(Math.hypot(after.x - between.x, after.y - between.y)).toBeLessThan(6);
});

let up = false;
test('sieć wraca i mapa sama się dorysowuje', { view, network: (url) => (up ? network(url) : undefined), path: '/?zoom=15' }, async (h) => {
  await until(h, 'sketch');
  up = true;
  await h.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await until(h, 'tiles');
  await expect(h.page.getByRole('status')).toHaveCount(0);
});

let served = false;
const flaky = (url) => (/pbf$/.test(url) && !served ? undefined : answer(url));
test('serwer kafelków milczy, mapa pyta dalej i doczekuje się', { view, network: flaky, path: '/?zoom=15' }, async (h) => {
  await until(h, 'sketch');
  served = true;
  await until(h, 'tiles');
});

test('palec: stuknięcie, przytrzymanie, przesunięcie', { view, network, path: '/?zoom=15' }, async (h) => {
  await until(h, 'tiles');
  await h.tap(MIDDLE);
  await expect.poll(async () => (await logged(h, 'tap')).length).toBe(1);
  const [at] = await logged(h, 'tap');
  expect(Math.abs(at.lat - 50.0515)).toBeLessThan(0.0001);
  expect(Math.abs(at.lng - 19.9455)).toBeLessThan(0.0001);

  await h.hold(EMPTY, 700);
  expect(await logged(h, 'longPress')).toHaveLength(1);
  await h.wait(200);
  expect(await logged(h, 'tap')).toHaveLength(1);

  await h.drag(MIDDLE, [0, 160], { ms: 300, rest: 200 });
  await h.wait(300);
  expect((await camera(h)).lat).toBeGreaterThan(50.052);
  expect(await logged(h, 'longPress')).toHaveLength(1);
  expect(await logged(h, 'tap')).toHaveLength(1);
  expect((await logged(h, 'move')).at(-1).byHand).toBe(true);
});

test('pinezka: wybór, a przeciągnięcie od pinezki przesuwa mapę', { view, network, path: '/?zoom=15&pins=60' }, async (h) => {
  await until(h, 'tiles');
  // One that stands well inside the screen.
  const inside = await h.page.locator('.tmap-at:not([data-group]) > .tmap-button').evaluateAll((all) =>
    all.filter((e) => e.getBoundingClientRect().x > 60 && e.getBoundingClientRect().right < 330 && e.getBoundingClientRect().y > 150 && e.getBoundingClientRect().bottom < 650)
      .map((e) => e.dataset.mapPin));
  const pin = h.page.locator(`[data-map-pin="${inside[0]}"]`);
  const box = await pin.boundingBox();
  await h.drag({ x: box.x + 22, y: box.y + 22 }, [0, 90], { ms: 250, rest: 200 });
  await h.wait(200);
  expect((await pin.boundingBox()).y - box.y).toBeGreaterThan(60);
  expect(await logged(h, 'pin')).toHaveLength(0);
  await h.tap(pin);
  await expect.poll(async () => (await logged(h, 'pin')).length).toBe(1);
  expect(await logged(h, 'tap')).toHaveLength(0);
  await expect(h.page.locator('.tmap-button[aria-pressed="true"]')).toHaveCount(1);
});

test('grupa: rozchodzi się po stuknięciu, a jeden adres daje listę', { view, network, path: '/?zoom=13&pins=60&tower=1' }, async (h) => {
  await until(h, 'tiles');
  const boxes = await h.page.locator('.tmap-button').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2]));
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(44);

  const { zoom } = await camera(h);
  await h.tap(h.page.locator('.tmap-button[aria-label*="w tym miejscu"]').first());
  await expect.poll(async () => (await camera(h)).zoom, { timeout: 5000 }).toBeGreaterThan(zoom + 0.4);

  await h.page.evaluate(() => window.lab.map().flyTo({ lat: 50.0525, lng: 19.9465 }, { zoom: 18.9, ms: 1 }));
  await h.wait(600);
  await h.tap(h.page.getByRole('button', { name: '3 lokale w tym miejscu' }));
  await expect.poll(async () => (await logged(h, 'group')).length).toBe(1);
});

test('lot: palec przerywa, następny lot przejmuje', { view, network, path: '/?zoom=15' }, async (h) => {
  await until(h, 'tiles');
  await h.page.evaluate(() => void (window.first = window.lab.map().flyTo({ lat: 50.056, lng: 19.95 }, { ms: 1500 })));
  await h.wait(200);
  await h.page.evaluate(() => void (window.second = window.lab.map().flyTo({ lat: 50.049, lng: 19.94 }, { ms: 1500 })));
  expect(await h.page.evaluate(() => window.first)).toBe('interrupted');
  await h.wait(200);
  const finger = await h.finger(MIDDLE);
  await finger.move(30, 30, 100);
  await finger.up();
  expect(await h.page.evaluate(() => window.second)).toBe('interrupted');
  expect(await h.page.evaluate(() => window.lab.map().flyTo({ lat: 50.05, lng: 19.945 }, { ms: 200 }))).toBe('arrived');
  expect(Math.abs((await camera(h)).lat - 50.05)).toBeLessThan(1e-6);
});

test('arkusz od dołu: środek mapy zostaje w środku wolnego miejsca', { view, network, path: '/?zoom=15&selected=p1&pins=1' }, async (h) => {
  await until(h, 'tiles');
  const before = await camera(h);
  await lab(h, { sheet: 400 });
  await h.wait(900);
  const now = await camera(h);
  expect(Math.abs(now.lat - before.lat)).toBeLessThan(1e-6);
  await h.tap({ x: 195, y: (844 - 400) / 2 });
  await expect.poll(async () => (await logged(h, 'tap')).length).toBe(1);
  expect(Math.abs((await logged(h, 'tap'))[0].lat - before.lat)).toBeLessThan(0.0001);
});

test('lód: pęka od środka, spada i już nie wraca', { view, network, scale: 2, path: '/?fog=none&zoom=15' }, async (h) => {
  await until(h, 'tiles');
  const at = { lat: 50.0515, lng: 19.9455 };
  const EDGE = { x: 195, y: 330 };
  // Fully clear, to know what clear looks like.
  const frozen = [await colourAt(h, MIDDLE, 60), await colourAt(h, EDGE, 60)];
  await lab(h, { visited: [at], hold: at });
  await h.wait(300);
  expect(apart(await colourAt(h, MIDDLE, 60), frozen[0])).toBeLessThan(3);
  await h.page.evaluate((p) => void (window.shown = window.lab.map().reveal(p)), at);
  for (const ms of [120, 250, 400]) {
    await h.wait(ms);
    await look(h, `odslona-${ms}`);
  }
  await h.page.evaluate(() => window.shown);
  await h.wait(200);
  await look(h, 'odslona-koniec');
  expect(apart(await colourAt(h, MIDDLE, 60), frozen[0])).toBeGreaterThan(8);
  expect(apart(await colourAt(h, EDGE, 60), frozen[1])).toBeGreaterThan(8);
});

test('lód: krok dalej i pęka pod nogami, a ścieżka zostaje', { view, network, scale: 2, path: '/?fog=none&zoom=16' }, async (h) => {
  await until(h, 'tiles');
  const steps = [{ lat: 50.0509, lng: 19.9443 }, { lat: 50.0511, lng: 19.9447 }, { lat: 50.0513, lng: 19.9451 }, { lat: 50.0515, lng: 19.9455 }];
  const MIDDLE = await h.page.evaluate((at) => window.lab.map().point(at), steps.at(-1));
  await lab(h, { walked: steps.slice(0, 2) });
  await h.wait(1400);
  const covered = await colourAt(h, MIDDLE, 50);
  await lab(h, { walked: steps });
  await h.wait(200);
  await look(h, 'krok-peka');
  await h.wait(1500);
  await look(h, 'krok-koniec');
  expect(apart(await colourAt(h, MIDDLE, 50), covered)).toBeGreaterThan(8);
});

test('lód: mapa z telefonu i żywa mapa pokazują te same tafle', { view, offline: true, scale: 2, path: '/?fog=1&walk=1&zoom=15.4' }, async (h) => {
  const spots = [{ x: 60, y: 120 }, { x: 320, y: 200 }, { x: 195, y: 422 }, { x: 90, y: 640 }, { x: 330, y: 700 }];
  const read = async () => Promise.all(spots.map((spot) => colourAt(h, spot, 40)));
  // Painted a strip at a time, and seen when it is whole.
  await expect.poll(() => h.page.evaluate(() => [...document.querySelectorAll('.tmap-still')].some((it) => it.width > 0 && it.style.visibility !== 'hidden'))).toBe(true);
  const kept = await read();
  await h.page.waitForSelector('.tmap[data-live]', { timeout: 20_000 });
  await h.wait(900);
  const live = await read();
  spots.forEach((spot, i) => expect(apart(kept[i], live[i]), JSON.stringify(spot)).toBeLessThan(14));
});

test('ograniczony ruch: kamera skacze, lód tylko znika', { view, network, reducedMotion: true, path: '/?fog=none&zoom=15' }, async (h) => {
  await until(h, 'tiles');
  const took = await h.page.evaluate(async () => {
    const start = performance.now();
    await window.lab.map().flyTo({ lat: 50.055, lng: 19.95 });
    const flight = performance.now() - start;
    await window.lab.map().reveal({ lat: 50.055, lng: 19.95 });
    return [flight, performance.now() - start];
  });
  expect(took[0]).toBeLessThan(150);
  expect(took[1]).toBeLessThan(1500);
});

test('ustawianie pinezki: mapa jeździ pod nią, wynik to jej czubek', { view, network, path: '/?picker=1&sheet=300&zoom=16&pins=20&fog=1' }, async (h) => {
  await until(h, 'tiles');
  await expect(h.page.locator('.tmap-button')).toHaveCount(0);
  await h.drag(EMPTY, [70, 60], { ms: 250, rest: 250 });
  await h.wait(400);
  const tip = await h.page.locator('.tmap-picker').boundingBox();
  const picked = (await logged(h, 'pick')).at(-1);
  await h.tap({ x: tip.x, y: tip.y });
  await expect.poll(async () => (await logged(h, 'tap')).length).toBe(1);
  const [under] = await logged(h, 'tap');
  expect(Math.abs(under.lat - picked.lat)).toBeLessThan(0.00003);
  expect(Math.abs(under.lng - picked.lng)).toBeLessThan(0.00003);
  await look(h, 'ustawianie');
});

test('trasa mówi wprost, że to linia prosta', { view, network, scale: 2, path: '/?route=1&user=1&zoom=15.6' }, async (h) => {
  await until(h, 'tiles');
  await expect(h.page.locator('.tmap-route-label')).toHaveText('540 m w linii prostej');
  await h.wait(800);
  await look(h, 'trasa');
});

test('zmiana motywu i utrata pamięci grafiki: lód i mapa wracają', { view, network, path: '/?fog=1&pins=30&zoom=15' }, async (h) => {
  await until(h, 'tiles');
  const ICE = { x: 40, y: 90 };
  await h.wait(600);
  const light = await colourAt(h, ICE, 40);
  await lab(h, { dark: true });
  await h.wait(900);
  const dark = await colourAt(h, ICE, 40);
  // The same plate, at night: every part of its colour goes down.
  light.slice(0, 3).forEach((value, i) => expect(dark[i]).toBeLessThan(value - 30));
  await h.page.evaluate(() => {
    const gl = document.querySelector('.tmap-live canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    gl.loseContext();
    setTimeout(() => gl.restoreContext(), 300);
  });
  await h.wait(3000);
  await look(h, 'po-utracie');
  expect(apart(await colourAt(h, ICE, 40), dark)).toBeLessThan(6);
});

test('wybrana pinezka pokazuje całą nazwę, nawet długą', { view, network, path: '/?pins=2&long=1&selected=p1&zoom=15&fog=1' }, async (h) => {
  await until(h, 'tiles');
  const name = h.page.locator('.tmap-name');
  await expect(name).toHaveText('Restauracja i Winiarnia Pod Złotym Jeleniem nad Potokiem');
  const size = await name.evaluate((e) => ({ over: e.scrollWidth - e.clientWidth, width: e.offsetWidth }));
  expect(size.over).toBeLessThanOrEqual(0);
  expect(size.width).toBeLessThanOrEqual(328);
});

test('schowana mapa oddaje pamięć grafiki i wraca w to samo miejsce', { view, network, path: '/?fog=1&pins=20&zoom=15' }, async (h) => {
  await until(h, 'tiles');
  const canvases = h.page.locator('.tmap-live canvas');
  await h.page.evaluate(() => {
    window.old = document.querySelector('.tmap-live canvas').getContext('webgl2');
    return window.lab.map().flyTo({ lat: 50.0535, lng: 19.95 }, { ms: 1 });
  });
  const before = await camera(h);
  await lab(h, { shown: false });
  await expect(canvases).toHaveCount(0, { timeout: 8000 });
  expect(await h.page.evaluate(() => window.old.isContextLost())).toBe(true);
  // Asked for while there is no map: it waits and comes true.
  await h.page.evaluate(() => void window.lab.map().reveal({ lat: 50.0535, lng: 19.95 }).then(() => (window.revealed = true)));
  await lab(h, { shown: true });
  await expect(canvases).toHaveCount(1);
  await expect.poll(() => h.page.evaluate(() => window.revealed), { timeout: 8000 }).toBe(true);
  const now = await camera(h);
  expect(Math.abs(now.lat - before.lat) + Math.abs(now.lng - before.lng)).toBeLessThan(1e-6);

  await lab(h, { paused: true });
  await expect(canvases).toHaveCount(0);
  await lab(h, { paused: false });
  await expect(canvases).toHaveCount(1);
});

test('mapa i stojak: tylko jeden kontekst grafiki naraz', { view: both, network, path: '/' }, async (h) => {
  const map = h.page.locator('.tmap-live canvas');
  const stand = h.page.locator('.stand3d-canvas');
  await expect(map).toHaveCount(1);
  await h.tap(h.page.getByRole('button', { name: 'Stojak' }));
  await expect(h.page.locator('.stand3d[data-mode="scene"]')).toHaveCount(1, { timeout: 20_000 });
  await expect(map).toHaveCount(0);
  await expect(stand).toHaveCount(1);
  await h.tap(h.page.getByRole('button', { name: 'Stojak' }));
  await expect(stand).toHaveCount(0);
  await expect(map).toHaveCount(1);
});
