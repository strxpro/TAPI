/**
 * Proves the stand works, in a real browser:   node src/view/stand/dev/check.mjs [folder for screenshots]
 * The codes are read by two independent decoders from screenshots, not from the drawing.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import decodeQR from 'qr/decode.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = resolve(process.argv[2] ?? mkdtempSync(join(tmpdir(), 'tapi-stand-')));
mkdirSync(OUT, { recursive: true });

const build = (entry) => {
  const file = join(OUT, `${entry}.html`);
  const run = spawnSync(process.execPath, [join(ROOT, 'tools/build-view.mjs'), `--entry=src/view/stand/dev/${entry}.tsx`, `--out=${file}`], { cwd: ROOT });
  assert.equal(run.status, 0, String(run.stderr));
  return pathToFileURL(file).href;
};
const PREVIEW = build('preview');
const SHOT = build('shot');

const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader').catch(() => ({}));
if (prepareZXingModule) {
  const wasm = readFileSync(join(ROOT, 'node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'));
  prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) } });
}

const PAYLOAD = 'https://tapi.app/s/BR7K2XQM';
const GPU = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'];
const browser = await chromium.launch({ args: GPU });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const check = async (name, run) => {
  try {
    const note = await run();
    console.log(`  ok    ${name}${note ? `  (${note})` : ''}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${String(error?.message ?? error).split('\n').slice(0, 6).join('\n        ')}`);
  }
};

async function open(props = {}, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type()) && !message.text().includes('GPU stall')) errors.push(message.text());
  });
  await page.goto(PREVIEW);
  await page.evaluate((next) => window.preview.set(next), props);
  return { page, errors, close: () => context.close(), log: () => page.evaluate(() => window.preview.log), stats: () => page.evaluate(() => window.preview.stand.current?.stats() ?? null) };
}
const ready = (page, mode) => page.waitForSelector(`.stand3d[data-mode=${mode}]`, { state: 'attached', timeout: 30_000 });
const shoot = async (page, name) => {
  const png = await page.locator('.stand3d').screenshot({ path: join(OUT, `${name}.png`) });
  return png;
};
/** Reads the code from a screenshot with both decoders. */
async function read(page, png) {
  const image = await page.evaluate(async (base64) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${base64}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    const pen = canvas.getContext('2d');
    pen.drawImage(picture, 0, 0);
    return { width: canvas.width, height: canvas.height, data: Array.from(pen.getImageData(0, 0, canvas.width, canvas.height).data) };
  }, png.toString('base64'));
  const found = [];
  try {
    found.push(decodeQR({ ...image, data: Uint8ClampedArray.from(image.data) }));
  } catch (error) {
    found.push(`qr: ${error.message}`);
  }
  if (readBarcodes) found.push((await readBarcodes(new Uint8Array(png), { formats: ['QRCode'] }))[0]?.text ?? 'zxing: nothing');
  return found;
}
const scans = async (page, name) => {
  const found = await read(page, await shoot(page, name));
  assert.deepEqual(found, found.map(() => PAYLOAD));
  return `${found.length} dekodery`;
};

for (const dark of [false, true]) {
  for (const color of ['black', 'white']) {
    const name = `${color}-${dark ? 'dark' : 'light'}`;
    await check(`kod czyta się z ekranu: ${name}, od frontu i w pozycji startowej`, async () => {
      const view = await open({ dark, color, autoplay: false });
      await ready(view.page, 'scene');
      await wait(300);
      await scans(view.page, `${name}-home`);
      await view.page.evaluate(() => window.preview.stand.current.faceFront());
      await wait(1800);
      const note = await scans(view.page, `${name}-front`);
      assert.deepEqual(view.errors, []);
      await view.close();
      return note;
    });
    await check(`zdjęcie bez WebGL: ${name}`, async () => {
      const view = await open({ dark, color, quality: 'still' });
      await ready(view.page, 'still');
      await view.page.waitForSelector('.stand3d-still');
      await wait(200);
      const note = await scans(view.page, `${name}-still`);
      assert.equal(await view.page.locator('canvas').count(), 0);
      assert.deepEqual(await view.log(), ['ready:still']);
      await view.close();
      return note;
    });
  }
}

await check('długie i krótkie nazwy, inne kolory, brak kodu', async () => {
  const cases = [
    ['Pod', '#ffd400', 'pl'],
    ['Restauracja i Winiarnia Pod Złotym Jeleniem nad Potokiem w Skoczowie', '#1746ff', 'en'],
    ['Najdłuższanazwalokalubezspacji', '#0c0c0e', 'it'],
    ['Żółć & Gęśla Jaźń', 'oklch(0.7 0.2 150)', 'pl'],
  ];
  for (const [i, [venue, accent, lang]] of cases.entries()) {
    const view = await open({ venue, accent, lang, color: i % 2 ? 'white' : 'black', autoplay: false, caption: 'Zostaw nam dobre słowo!!' });
    await ready(view.page, 'scene');
    await view.page.evaluate(() => window.preview.stand.current.faceFront());
    await wait(1700);
    await scans(view.page, `case-${i + 1}`);
    await view.close();
  }
  const view = await open({ payload: '', autoplay: false });
  await ready(view.page, 'scene');
  const [found] = await read(view.page, await shoot(view.page, 'no-code'));
  assert.notEqual(found, PAYLOAD);
  assert.deepEqual(view.errors, []);
  await view.close();
});

await check('samo się obraca, poza ekranem i w tle stoi', async () => {
  const view = await open();
  await ready(view.page, 'scene');
  await wait(900);
  assert.ok((await view.stats()).running, 'powinno się obracać');
  await view.page.evaluate(() => scrollTo(0, 1200));
  await wait(300);
  const before = await view.stats();
  await wait(500);
  const after = await view.stats();
  assert.equal(after.running, false);
  assert.equal(after.frames, before.frames);
  await view.page.evaluate(() => scrollTo(0, 0));
  await wait(400);
  assert.ok((await view.stats()).running, 'po powrocie rusza dalej');
  await view.page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(200);
  assert.equal((await view.stats()).running, false);
  await view.close();
});

await check('schowany na dłużej oddaje pamięć grafiki, po powrocie wraca', async () => {
  const view = await open();
  await ready(view.page, 'scene');
  await view.page.evaluate(() => {
    window.old = document.querySelector('.stand3d-canvas').getContext('webgl2');
    scrollTo(0, 1200);
  });
  await ready(view.page, 'waiting');
  assert.equal(await view.page.evaluate(() => window.old.isContextLost()), true);
  assert.equal(await view.page.locator('canvas').count(), 0);
  assert.equal(await view.page.locator('.stand3d-still').count(), 1);
  await view.page.evaluate(() => scrollTo(0, 0));
  await ready(view.page, 'scene');
  assert.deepEqual(view.errors, []);
  await view.close();
});

await check('ograniczony ruch: nic się nie kręci samo', async () => {
  const view = await open({}, { reducedMotion: 'reduce' });
  await ready(view.page, 'scene');
  await wait(600);
  assert.equal((await view.stats()).running, false);
  await view.close();
});

await check('palec kręci, dwa stuknięcia ustawiają przodem', async () => {
  const view = await open({ autoplay: false });
  await ready(view.page, 'scene');
  const still = await shoot(view.page, 'drag-0');
  const box = await view.page.locator('.stand3d').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await view.page.mouse.move(x - 60, y);
  await view.page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await view.page.mouse.move(x - 60 + i * 14, y + i * 2);
    await wait(16);
  }
  await view.page.mouse.up();
  await wait(60);
  assert.ok(!still.equals(await shoot(view.page, 'drag-1')), 'palec powinien obrócić');
  await wait(1500);
  assert.equal((await view.stats()).running, false, 'pętla ma zasnąć');
  for (let i = 0; i < 2; i++) {
    await view.page.touchscreen.tap(x, y);
    await wait(60);
  }
  await wait(1900);
  await scans(view.page, 'double-tap');
  assert.deepEqual(view.errors, []);
  await view.close();
});

await check('stuknięcie telefonem', async () => {
  const view = await open({ dark: true });
  await ready(view.page, 'scene');
  const done = view.page.evaluate(() => window.preview.stand.current.tap());
  for (let i = 0; !(await view.log()).includes('touch'); i++) {
    assert.ok(i < 400, 'telefon nie dotknął stojaka');
    await wait(20);
  }
  await wait(120);
  await shoot(view.page, 'tap-1');
  await wait(250);
  await shoot(view.page, 'tap-2');
  assert.equal(await done, true);
  assert.deepEqual((await view.log()).filter((entry) => entry === 'touch'), ['touch']);
  assert.deepEqual(view.errors, []);
  await view.close();
});

await check('zabrany kontekst graficzny: scena wraca, po trzecim razie zostaje zdjęcie', async () => {
  const view = await open({ autoplay: false });
  for (const next of ['scene', 'scene', 'still']) {
    await ready(view.page, 'scene');
    await view.page.evaluate(() => document.querySelector('.stand3d-canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await wait(200);
    await ready(view.page, next);
  }
  assert.ok(await view.page.locator('.stand3d-still').isVisible());
  await view.close();
});

await check('20 razy włożone i wyjęte: pamięć wraca', async () => {
  const view = await open();
  await ready(view.page, 'scene');
  const cdp = await view.page.context().newCDPSession(view.page);
  const heap = async () => {
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576;
  };
  const cycle = async () => {
    await view.page.evaluate(() => window.preview.set({ shown: false }));
    await view.page.waitForSelector('.stand3d', { state: 'detached' });
    await view.page.evaluate(() => window.preview.set({ shown: true }));
    await ready(view.page, 'scene');
  };
  await cycle();
  await cycle();
  const first = await heap();
  const { geometries, textures } = await view.stats();
  for (let i = 0; i < 20; i++) await cycle();
  const last = await heap();
  const now = await view.stats();
  assert.deepEqual([now.geometries, now.textures], [geometries, textures]);
  assert.equal(await view.page.locator('canvas').count(), 1);
  assert.ok(last - first < 1.5, `sterta urosła z ${first.toFixed(1)} do ${last.toFixed(1)} MB`);
  assert.deepEqual(view.errors, []);
  await view.close();
  return `sterta ${first.toFixed(1)} → ${last.toFixed(1)} MB, ${textures} tekstur, ${geometries} siatek`;
});

await check('pilnowanie płynności (same liczby)', async () => {
  const page = await browser.newPage();
  await page.goto(SHOT);
  const result = await page.evaluate(() => {
    const { Governor, Spin } = window.stand;
    const play = (msAt, frames = 400) => {
      const governor = new Governor();
      for (let i = 0; i < frames; i++) governor.push(msAt(governor.scale));
      return [governor.scale, governor.exhausted];
    };
    const spin = new Spin();
    spin.autoplay = false;
    spin.grab(0);
    for (let i = 0; i < 40; i++) spin.drag(40, 60, i * 16);
    const pulled = spin.pitch;
    spin.release(40 * 16);
    for (let i = 0; i < 600; i++) spin.step(1 / 60);
    // Drawn by the processor, frames here are too slow for a real flick; its numbers are not.
    const flick = (pause) => {
      const thrown = new Spin();
      thrown.autoplay = false;
      thrown.grab(0);
      for (let i = 1; i <= 6; i++) thrown.drag(12, 0, i * 16);
      const from = thrown.yaw;
      thrown.release(96 + pause);
      for (let i = 0; i < 300; i++) thrown.step(1 / 60);
      return thrown.yaw - from;
    };
    return {
      thrown: flick(8),
      stopped: flick(200),
      fast: play(() => 16.7),
      slowPixels: play((scale) => 4 + 26 * scale * scale),
      batterySaver: play(() => 33.3),
      hopeless: play(() => 90),
      pulled,
      settled: spin.pitch,
      asleep: spin.step(1 / 60) === false,
    };
  });
  await page.close();
  assert.ok(result.thrown > 0.5, `rzut: ${result.thrown}`);
  assert.equal(result.stopped, 0);
  assert.deepEqual(result.fast, [1, false]);
  assert.deepEqual(result.slowPixels, [0.64, false]);
  assert.deepEqual(result.batterySaver, [1, false]);
  assert.deepEqual(result.hopeless, [0.5, true]);
  assert.ok(result.pulled < 0.75 + 0.16 && result.settled <= 0.7505 && result.asleep, JSON.stringify(result));
});

await check('praca procesora na klatkę przy 4x wolniejszym procesorze', async () => {
  const view = await open();
  await ready(view.page, 'scene');
  const cdp = await view.page.context().newCDPSession(view.page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await wait(500);
  // The graphics here are drawn by the processor, so the time between frames says nothing about
  // a phone. What can be measured is the script: three.js, the motion, the calls to the driver.
  const cost = await view.page.evaluate(async () => {
    const times = [];
    const ask = window.requestAnimationFrame;
    window.requestAnimationFrame = (run) =>
      ask((now) => {
        const start = performance.now();
        run(now);
        times.push(performance.now() - start);
      });
    await new Promise((done) => setTimeout(done, 3000));
    window.requestAnimationFrame = ask;
    times.sort((a, b) => a - b);
    return { frames: times.length, median: times[times.length >> 1], p95: times[Math.floor(times.length * 0.95)] };
  });
  const stats = await view.stats();
  await view.close();
  writeFileSync(join(OUT, 'speed.json'), JSON.stringify({ cost, stats }, null, 1));
  assert.ok(cost.median < 12, JSON.stringify(cost));
  return `skrypt ${cost.median.toFixed(1)} ms (p95 ${cost.p95.toFixed(1)}), ${cost.frames} klatek w 3 s na SwiftShader, skala ${stats?.scale}, ${stats?.calls} wywołań, ${stats?.triangles} trójkątów`;
});

await browser.close();
console.log(`\n  Zrzuty: ${OUT}`);
process.exit(failed ? 1 : 0);
