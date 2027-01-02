/**
 * `glide()` of src/view/motion: does the phone really play the movement by itself? A page with nothing but the engine on it, filmed from
 * outside, because a page whose script is busy cannot watch itself.
 */
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { expect, test } from './harness.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { outputFiles } = await esbuild.build({ absWorkingDir: ROOT, entryPoints: ['src/view/motion/glide.ts'], bundle: true, write: false, format: 'iife', globalName: 'engine', target: ['safari16.4', 'chrome100'] });
const view = join(await mkdtemp(join(tmpdir(), 'tapi-glide-')), 'page.html');
// A black thing on white: the film finds its left edge. Another one under it, so that two things can be seen to go together.
await writeFile(view, `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff;overflow:hidden}i{position:absolute;left:0;top:100px;width:90px;height:90px;background:#000}#b{top:300px}</style><div id="root"></div><i id="a"></i><i id="b"></i><script>${outputFiles[0].text}</script>`);

/** Films what stands on the glass: [ms of the browser's clock, left edge of #a] of every picture that was sent out. */
async function film(h, act, ms) {
  const cdp = await h.context.newCDPSession(h.page);
  const pictures = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    pictures.push({ data, at: metadata.timestamp * 1000 });
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  const said = await act();
  await h.wait(ms);
  await cdp.send('Page.stopScreencast');
  const seen = await h.page.evaluate(async (all) => {
    const edges = [];
    for (const { data, at } of all) {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      const pen = canvas.getContext('2d');
      pen.drawImage(image, 0, 0);
      const row = pen.getImageData(0, Math.round((145 * image.width) / innerWidth), image.width, 1).data;
      let x = 0;
      while (x < image.width && row[x * 4] > 128) x += 1;
      edges.push([at, (x * innerWidth) / image.width]);
    }
    return edges;
  }, pictures);
  return { said, seen };
}

test('RUCH-01 skrypt zajęty przez 400 ms: rzecz jedzie dalej, a strona nic nie pisze', { view }, async (h) => {
  const { said, seen } = await film(h, () => h.page.evaluate(async () => {
    const thing = document.querySelector('#a');
    if (!(await engine.ready(thing))) throw new Error('not painted');
    const go = engine.glide(thing, { from: { x: 290 }, to: { x: 0 }, feel: { k: 60, c: 13 } });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    let writes = 0;
    new MutationObserver((all) => (writes += all.length)).observe(document, { attributes: true, subtree: true });
    const from = Date.now();
    const until = performance.now() + 400;
    while (performance.now() < until);
    const to = Date.now();
    await new Promise((done) => requestAnimationFrame(done));
    const during = writes;
    const there = go.at().place.x;
    const standing = new DOMMatrix(getComputedStyle(thing).transform).m41;
    const arrived = await go.finished;
    return { from, to, there, standing, during, arrived, transform: thing.style.transform, layer: thing.style.willChange, left: document.getAnimations().length };
  }), 300);
  const busy = seen.filter(([at]) => at > said.from && at < said.to).map(([, x]) => x);
  expect(new Set(busy.map(Math.round)).size, `obrazy w czasie zajętego skryptu: ${busy}`).toBeGreaterThan(4);
  for (let i = 1; i < busy.length; i++) expect(busy[i]).toBeLessThanOrEqual(busy[i - 1] + 0.5);
  expect(said.during).toBe(0);
  // The formula knows where it is without asking the page.
  expect(Math.abs(said.there - said.standing)).toBeLessThan(6);
  expect(said).toMatchObject({ arrived: true, transform: 'none', layer: '', left: 0 });
});

test('RUCH-02 przeglądarka oddaje cały ruch kompozytorowi, także przezroczystość i zawrócony w połowie', { view }, async (h) => {
  const browser = h.context.browser();
  const page = h.page;
  await browser.startTracing(page, { categories: ['blink.animations', 'devtools.timeline', 'benchmark', 'rail'] });
  const jump = await page.evaluate(async () => {
    const [a, b] = ['#a', '#b'].map((id) => document.querySelector(id));
    await engine.ready(a);
    // One that no browser can hand over, to know what a refusal looks like.
    document.querySelector('#root').animate([{ left: '0px' }, { left: '90px' }], 200);
    engine.glide(a, { from: { x: 290, scale: 0.8, rotate: 6 }, to: { x: 0, scale: 1, rotate: 0 }, opacity: [0, 1], feel: 'grow' });
    const first = engine.glide(b, { from: { x: 290 }, to: { x: 0 }, feel: 'page', delay: 40 });
    await new Promise((done) => setTimeout(done, 170));
    const asked = performance.now();
    const was = first.at();
    const back = engine.glide(b, { to: { x: 290 }, feel: 'page' });
    const now = back.at();
    const ms = performance.now() - asked;
    const ends = [await first.finished, await back.finished];
    return { ms, place: now.place.x - was.place.x, speed: now.speed.x - was.speed.x, moving: was.speed.x, ends, at: b.style.transform };
  });
  const trace = JSON.parse((await browser.stopTracing()).toString());
  expect(jump.moving).toBeLessThan(-100);
  // Time passes between the two questions, and no more than it can do is different. To the last digit: `glide.test.ts`.
  expect(Math.abs(jump.place), JSON.stringify(jump)).toBeLessThan(1 + 2.5 * (jump.ms + 1));
  expect(Math.abs(jump.speed), JSON.stringify(jump)).toBeLessThan(20 + 130 * (jump.ms + 1));
  expect(jump).toMatchObject({ ends: [false, true], at: 'translate(290px, 0px)' });
  const events = (trace.traceEvents ?? trace).filter((event) => event.name === 'Animation');
  const played = events.filter(({ ph }) => ph === 'b').map(({ id2, args }) => ({
    node: args.data.nodeName,
    refused: events.some((event) => event.id2?.local === id2?.local && Boolean(event.args?.data?.compositeFailed)),
  }));
  expect(played.filter(({ node }) => node.startsWith('I ')).map(({ refused }) => refused)).toEqual([false, false, false]);
  expect(played.find(({ node }) => node.startsWith('DIV'))).toMatchObject({ refused: true });
});

test('RUCH-03 palec łapie w locie i puszcza: bez skoku na ekranie', { view }, async (h) => {
  const { said, seen } = await film(h, () => h.page.evaluate(async () => {
    const thing = document.querySelector('#a');
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    await engine.ready(thing);
    const from = Date.now();
    const go = engine.glide(thing, { from: { x: 290 }, to: { x: 0 }, feel: { k: 60, c: 13 } });
    await new Promise((done) => setTimeout(done, 130));
    const { place, speed } = go.stop();
    for (let i = 1; i <= 8; i++) {
      await frame();
      thing.style.transform = `translate(${place.x + i * 3}px, 0px)`;
    }
    await engine.glide(thing, { to: { x: 0 }, velocity: { x: 180 }, feel: { k: 60, c: 13 } }).finished;
    return { from, caught: place.x, speed: speed.x };
  }), 200);
  expect(said.caught).toBeGreaterThan(20);
  expect(said.speed).toBeLessThan(-100);
  // Before the first picture of the glide it stood at home.
  const moved = seen.slice(seen.findIndex(([at, x]) => at > said.from && x > 200));
  expect(moved.length).toBeGreaterThan(10);
  // Never faster than the spring can go, whatever took it over.
  for (let i = 1; i < moved.length; i++) {
    const [[t0, x0], [t1, x1]] = [moved[i - 1], moved[i]];
    expect(Math.abs(x1 - x0), `${x0} → ${x1} w ${t1 - t0} ms`).toBeLessThan(24 + 1.3 * (t1 - t0));
  }
  expect(moved.at(-1)[1]).toBe(0);
});

test('RUCH-04 ograniczony ruch: od razu na miejscu, samo krycie', { view, reducedMotion: true }, async (h) => {
  const said = await h.page.evaluate(async () => {
    const thing = document.querySelector('#a');
    await engine.ready(thing);
    const go = engine.glide(thing, { from: { x: 290 }, to: { x: 0 }, opacity: [0, 1] });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const { transform, opacity } = getComputedStyle(thing);
    const plain = engine.glide(document.querySelector('#b'), { from: { x: 290 }, to: { x: 20 } });
    return { transform, opacity: Number(opacity), b: document.querySelector('#b').style.transform, playing: document.getAnimations().length, ends: [await plain.finished, await go.finished], last: getComputedStyle(thing).opacity };
  });
  expect(said).toMatchObject({ transform: 'none', b: 'translate(20px, 0px)', playing: 1, ends: [true, true], last: '1' });
  expect(said.opacity).toBeLessThan(1);
});

test('RUCH-05 ciężka praca dopiero po ruchu', { view }, async (h) => {
  const said = await h.page.evaluate(async () => {
    const thing = document.querySelector('#a');
    const order = [];
    engine.afterMotion(() => order.push('praca'));
    await engine.ready(thing);
    order.push('namalowane');
    await engine.glide(thing, { from: { x: 290 }, to: { x: 0 }, feel: 'tab' }).finished;
    order.push('stoi');
    await new Promise((done) => setTimeout(done, 60));
    return order;
  });
  expect(said).toEqual(['namalowane', 'stoi', 'praca']);
});
