/**
 * Opens the built view the way the phone does: 390×844, touch, the app's origin,
 * a notch, and a fake phone behind the bridge that answers every call and writes it down.
 *
 *   import { expect, test } from './harness.mjs';
 *
 *   test('gość otwiera lokal', { theme: 'dark' }, async (h) => {
 *     await h.tap('text=Miasto');
 *     await expect(h.page.getByRole('heading')).toHaveText('Miasto');
 *     expect(h.calls('feel.play').length).toBeGreaterThan(0);
 *   });
 *
 * A test fails on its own when the page throws or logs an error; it then leaves a
 * screenshot in tests/e2e/.artifacts. Every option is described at `open()`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { after, test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const HERE = dirname(fileURLToPath(import.meta.url));
const ORIGIN = 'https://tapi.local';
export const VIEW = resolve(process.env.TAPI_VIEW ?? join(HERE, '../../assets/app.html'));
export const ARTIFACTS = resolve(process.env.TAPI_ARTIFACTS ?? join(HERE, '.artifacts'));

const { chromium, expect } = (() => {
  const require = createRequire(import.meta.url);
  try {
    return { ...require('playwright'), expect: require('playwright/test').expect };
  } catch {
    throw new Error(
      'Testy e2e potrzebują Playwrighta: npm install --no-save playwright && npx playwright install chromium',
    );
  }
})();
export { expect };

let browser;
async function sharedBrowser() {
  browser ??= chromium.launch();
  return browser;
}

/** A busy computer is not a slow phone: no test turns lighter by itself (`motion/lzej.ts`). `{ 'tapi.lzej': '' }` measures. */
const QUICK = { 'tapi.lzej': 'off' };

/**
 * The fake phone: everything allowed, nothing chosen, a memory that survives a restart.
 * Methods and shapes: src/bridge/protocol.ts.
 */
function phone({ locale, theme, location, safeArea, storage, boot: changes }) {
  const boot = {
    platform: 'ios',
    appVersion: '1.0.0',
    expoGo: true,
    start: 'cold',
    insets: { left: 0, right: 0, ...safeArea },
    locale,
    region: 'PL',
    uses24h: true,
    timeZone: 'Europe/Warsaw',
    theme: 'system',
    scheme: theme,
    feel: { haptics: true, sounds: true },
    opened: null,
    ...changes,
    can: { push: 'yes', reminders: true, nfc: 'none', haptics: true, camera: true, voice: true, ...changes.can },
  };
  const memory = { storage: { ...QUICK, ...storage, ...changes.storage }, vault: {} };
  const keep = (where) => ({ key, value }) => {
    if (value === null) delete memory[where][key];
    else memory[where][key] = value;
    return null;
  };
  const known = [
    'app.ready', 'app.chrome', 'app.theme', 'app.locale', 'app.leave', 'app.restart', 'feel.play', 'feel.stop', 'camera.close', 'voice.stop', 'voice.cancel',
    'notify.cancel', 'notify.badge', 'notify.clear', 'share.file', 'share.image', 'share.pdf', 'clipboard.set', 'open.url', 'open.maps', 'open.settings', 'screen.hold',
  ];
  const answers = {
    ...Object.fromEntries(known.map((method) => [method, null])),
    'app.locale': (params) => (Object.assign(boot, params), null),
    'app.theme': ({ theme: chosen }) => (Object.assign(boot, { theme: chosen, scheme: chosen === 'system' ? theme : chosen }), null),
    'feel.settings': (change) => Object.assign(boot.feel, change),
    'storage.set': keep('storage'),
    'vault.set': keep('vault'),
    'vault.get': ({ key }) => memory.vault[key] ?? null,
    'camera.scan': { status: 'cancelled' },
    'camera.permission': 'granted',
    'photo.get': { status: 'cancelled' },
    'film.get': { status: 'cancelled' },
    'film.drop': null,
    'voice.permission': 'granted',
    'voice.start': { status: 'recording' },
    'voice.result': { status: 'cancelled' },
    'location.permission': location ? 'granted' : 'denied',
    'location.get': () =>
      location
        ? { status: 'ok', lat: location.latitude, lng: location.longitude, accuracyM: 12, at: new Date().toISOString() }
        : { status: 'denied', permission: 'denied' },
    'notify.permission': 'granted',
    'notify.ask': 'granted',
    'notify.token': { token: 'ExponentPushToken[test]', platform: 'ios' },
    'notify.schedule': { status: 'scheduled' },
    'share.text': { shared: true },
    'review.ask': { asked: true },
    // Shake it with h.emit('shake', { force: 0.8 }); cover the view with h.emit('covered', { covered: true }).
    'motion.watch': 'granted',
    'app.probe': { startMs: 900, scans: [], phoneMb: 6144, scriptMb: 20, model: 'iPhone', system: 'iOS 20' },
  };
  return {
    boot,
    memory,
    answers,
    /** The same block the app puts in: `withBoot` in src/bridge/protocol.ts. */
    withBoot: (html) =>
      html.replace('<div id="root">', () => {
        const json = JSON.stringify({ ...boot, storage: memory.storage }).replace(/</g, '\\u003c');
        return `<script type="application/json" id="tapi-boot">${json}</script>\n<div id="root">`;
      }),
  };
}

/**
 * @param {object} [options]
 * @param {string}  [options.view]          HTML file to open (default: assets/app.html)
 * @param {'pl'|'en'|'it'} [options.locale] language of the phone (default pl)
 * @param {'light'|'dark'} [options.theme]  theme of the phone (default light)
 * @param {boolean} [options.reducedMotion]
 * @param {boolean} [options.offline]       no network from the first frame
 * @param {number}  [options.cpu]           CPU slowdown, e.g. 4 for a cheap Android
 * @param {number}  [options.width]         default 390
 * @param {number}  [options.height]        default 844
 * @param {number}  [options.scale]         deviceScaleFactor (default 1)
 * @param {{top:number,bottom:number}} [options.safeArea] default: iPhone with a notch
 * @param {string}  [options.now]           ISO time at which the phone's clock starts
 * @param {{latitude:number,longitude:number}} [options.location]
 * @param {Record<string, unknown>} [options.storage]  what the phone remembers from before
 *                                          (demo state goes here); objects are JSON-encoded
 * @param {false | Record<string, unknown>} [options.native]  answers other than the usual ones
 *                                          (see `phone()`; types in src/bridge/protocol.ts):
 *                                          { 'camera.scan': { status: 'code', text: 'X' } } or a
 *                                          function of params, a throw becomes an error whose `code`
 *                                          is error.code or 'failed'; false = plain browser
 * @param {object}  [options.boot]          start data to change, e.g. { platform: 'android' } or
 *                                          { opened: { from: 'link', url: 'tapi://s/BR7K2XQM' } }
 * @param {string}  [options.path]          start address after the origin, default '/'
 * @param {boolean | ((url: string) => unknown)} [options.network]  requests to the outside are
 *                                          blocked and listed in h.requests; true lets them through,
 *                                          a function returns a Playwright `fulfill` object or undefined
 * @param {boolean} [options.sample]        the first account on the phone gets the sample history (default true);
 *                                          false = as for a person: a new account starts from nothing
 */
export async function open(options = {}) {
  const {
    view = VIEW,
    locale = 'pl',
    theme = 'light',
    reducedMotion = false,
    offline = false,
    cpu = 1,
    width = 390,
    height = 844,
    scale = 1,
    safeArea = { top: 47, bottom: 34 },
    now,
    location,
    storage = {},
    native = {},
    boot = {},
    path = '/',
    network = false,
    sample = true,
  } = options;
  if (!existsSync(view)) throw new Error(`Nie ma ${view}. Złóż widok: npm run view`);
  const html = readFileSync(view, 'utf8');
  // The door of the very first start is behind this person. A test of the door asks for `storage: { 'shell.siemka': null }`.
  // The same with the first picture: here it is the brisk one, `'shell.intro': null` brings the whole.
  // Around the new year the ice of the first screen breaks once: `'tapi.newyear': null` lets it.
  const memory = Object.fromEntries(Object.entries({ 'shell.siemka': '1', 'shell.intro': '1', 'tapi.newyear': '9999', ...storage }).filter(([, v]) => v !== null).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  const fake = phone({ locale, theme, location, safeArea, storage: memory, boot });

  const context = await (await sharedBrowser()).newContext({
    viewport: { width, height },
    screen: { width, height },
    deviceScaleFactor: scale,
    isMobile: true,
    hasTouch: true,
    locale: { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' }[locale] ?? locale,
    timezoneId: 'Europe/Warsaw',
    colorScheme: theme,
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
    ...(location ? { geolocation: location, permissions: ['geolocation'] } : {}),
  });

  const errors = [];
  const requests = [];
  const bridge = [];

  await context.route(/^https?:/, async (route) => {
    const url = route.request().url();
    if (new URL(url).origin === ORIGIN) {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: native === false ? html : fake.withBoot(html) });
    }
    requests.push(url);
    if (offline) return route.abort('internetdisconnected');
    if (network === true) return route.continue();
    const answer = typeof network === 'function' ? await network(url) : undefined;
    return answer ? route.fulfill(answer) : route.abort('blockedbyclient');
  });

  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => errors.push(error.stack ?? String(error)));
  page.on('console', (message) => {
    // Requests blocked by the harness itself are in h.requests, not a defect of the page.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(message.text());
    }
  });
  if (now) await page.clock.setSystemTime(new Date(now));
  if (sample) await page.addInitScript(() => void (globalThis.__tapiSample = true));

  await page.addInitScript((entries) => {
    if (sessionStorage.getItem('__harness')) return;
    sessionStorage.setItem('__harness', '1');
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, Object.entries(memory).filter(([key]) => native === false || key !== 'shell.welcome'));

  // The wire format: { type:'tapi/call', id?, method, params } out, __tapiReply / __tapiEmit back.
  // A message without an id expects no answer.
  const reply = (id, ok, data) =>
    page.evaluate(([i, o, d]) => window.__tapiReply?.(i, o, d), [id, ok, data]).catch(() => {});
  if (native !== false) {
    await page.exposeFunction('__harnessNative', async (raw) => {
      const message = JSON.parse(raw);
      bridge.push({ method: message.method ?? message.type, params: message.params, at: Date.now() });
      const answer = message.method in native ? native[message.method] : fake.answers[message.method];
      if (answer === undefined) errors.push(`Telefon nie zna: ${message.method}`);
      let ok = true;
      let data;
      try {
        data = typeof answer === 'function' ? await answer(message.params) : answer;
      } catch (error) {
        ok = false;
        data = { code: error.code ?? 'failed', message: error.message };
      }
      if (message.id !== undefined) await reply(message.id, ok, data ?? null);
      if (message.method === 'app.theme') await showTheme(message.params.theme);
      if (message.method === 'app.restart') await restart('restarted');
    });
    await page.addInitScript(() => {
      window.ReactNativeWebView = { postMessage: (raw) => void window.__harnessNative(raw) };
    });
  }

  const emit = (name, payload) => page.evaluate(([n, p]) => window.__tapiEmit?.(n, p), [name, payload]);
  async function showTheme(chosen) {
    const scheme = chosen === 'system' ? theme : chosen;
    await page.emulateMedia({ colorScheme: scheme });
    await emit('scheme', { scheme });
  }
  async function restart(start = 'recovered') {
    fake.boot.start = start;
    fake.boot.opened = null;
    await page.reload({ waitUntil: 'load' });
  }

  const cdp = await context.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 0, right: 0, ...safeArea } });

  await page.goto(ORIGIN + path, { waitUntil: 'load' });
  if (offline) await context.setOffline(true);

  /* ── fingers ── */

  const wait = (ms) => page.waitForTimeout(ms);
  const locate = (target) => (typeof target === 'string' ? page.locator(target).first() : target);

  async function pointOf(target) {
    if (typeof target === 'object' && 'x' in target) return target;
    const locator = locate(target);
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Nie widać: ${target}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /** The middle of an element a finger can really hit, or an error saying what is in the way. */
  async function reachable(locator) {
    const deadline = Date.now() + 5000;
    for (;;) {
      const at = await pointOf(locator);
      const obstacle = await locator.evaluate((element, { x, y }) => {
        if (element.matches(':disabled, [aria-disabled="true"]')) return 'jest wyłączony';
        const hit = document.elementFromPoint(x, y);
        if (hit && (element.contains(hit) || hit.contains(element) || hit.closest('label')?.control === element)) return null;
        return hit ? `zasłania go <${hit.tagName.toLowerCase()} class="${hit.getAttribute('class') ?? ''}">` : 'leży poza ekranem';
      }, at);
      if (!obstacle) return at;
      if (Date.now() > deadline) throw new Error(`Nie da się stuknąć w ${locator}: ${obstacle}`);
      await wait(50);
    }
  }

  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 })),
    });

  // Right after a swipe Chromium takes the next touch for "stop the fling" and sends no click.
  // Nobody taps that fast; a script does.
  let moved = 0;
  const settle = () => wait(Math.max(0, moved + 350 - Date.now()));

  /** Moves fingers from `a` to `b` in real time, one event per frame. */
  async function glide(a, b, ms) {
    const start = performance.now();
    for (let t = 0; t < 1; ) {
      await wait(ms ? 8 : 0);
      t = ms ? Math.min(1, (performance.now() - start) / ms) : 1;
      await touch('touchMove', a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, y: p.y + (b[i].y - p.y) * t })));
    }
    moved = Date.now();
  }

  /** Puts a finger down and leaves it there: check the screen mid-gesture, then `up()`. */
  async function finger(target) {
    let at = await pointOf(target);
    await touch('touchStart', [at]);
    return {
      async move(dx, dy, ms = 200) {
        const to = { x: at.x + dx, y: at.y + dy };
        await glide([at], [to], ms);
        at = to;
      },
      up: () => {
        if (moved) moved = Date.now();
        return touch('touchEnd', []);
      },
      cancel: () => touch('touchCancel', []),
    };
  }

  return {
    page,
    context,
    /** Page errors and console errors so far. */
    errors,
    /** Addresses outside the app that the page asked for. */
    requests,
    /** Bridge calls whose method starts with `prefix`: { method, params, at }. */
    calls: (prefix = '') => bridge.filter((c) => c.method.startsWith(prefix)),
    /** Sends an event from the phone: emit('keyboard', { height: 336, ms: 250 }), emit('back', {}). */
    emit,
    /** The system kills the view in the background and the phone starts it again. */
    restart,
    /** What the phone has saved: `storage` and `vault`. */
    memory: fake.memory,
    wait,
    finger,

    /** A real tap. Fails when the target is hidden, moving, disabled or covered. */
    async tap(target) {
      const at = 'x' in Object(target) ? target : await reachable(locate(target));
      await settle();
      await touch('touchStart', [at]);
      await wait(40);
      await touch('touchEnd', []);
    },

    /** Press and hold, e.g. hold-to-confirm. */
    async hold(target, ms = 1000) {
      const f = await finger(target);
      await wait(ms);
      await f.up();
    },

    /**
     * Drags from the target by (dx, dy) or to another target. A short `ms` is a flick;
     * `rest` keeps the finger still before release, so the gesture ends without speed.
     */
    async drag(target, to, { ms = 250, rest = 0 } = {}) {
      const from = await pointOf(target);
      const end = Array.isArray(to) ? { x: from.x + to[0], y: from.y + to[1] } : await pointOf(to);
      const f = await finger(from);
      await f.move(end.x - from.x, end.y - from.y, ms);
      if (rest) await wait(rest);
      await f.up();
    },

    /** Two fingers around the target; `factor` 2 zooms in twice, 0.5 zooms out. */
    async pinch(target, factor, { ms = 300, gap = 80 } = {}) {
      const c = await pointOf(target);
      const pair = (d) => [{ x: c.x - d / 2, y: c.y }, { x: c.x + d / 2, y: c.y }];
      await touch('touchStart', pair(gap));
      await glide(pair(gap), pair(gap * factor), ms);
      await touch('touchEnd', []);
    },

    /** Saves a screenshot and returns its path. */
    async shot(name) {
      const file = join(ARTIFACTS, `${name.replace(/[^\p{L}\p{N}._-]+/gu, '-')}.png`);
      await mkdir(dirname(file), { recursive: true });
      await page.screenshot({ path: file });
      return file;
    },

    close: () => context.close(),
  };
}

/** Closes the browser. Only scripts that call `open()` outside `test()` need it. */
export async function closeBrowser() {
  await (await browser)?.close();
  browser = undefined;
}

let registered = false;

/**
 * A test on a fresh phone. `options` go to `open()`; `allowErrors: true` is for tests that
 * provoke an error on purpose.
 */
export function test(name, options, body) {
  if (typeof options === 'function') [options, body] = [{}, options];
  if (!registered) {
    registered = true;
    after(closeBrowser);
  }
  const { allowErrors = false, timeout = 60_000, ...phone } = options;
  return nodeTest(name, { timeout }, async () => {
    const h = await open(phone);
    try {
      await body(h);
      if (!allowErrors && h.errors.length) throw new Error(`Strona zgłosiła błędy:\n${h.errors.join('\n')}`);
    } catch (error) {
      const shot = await h.shot(`BLAD-${name}`).catch(() => 'brak');
      const last = h.calls().slice(-5).map((c) => c.method).join(', ') || 'brak';
      const failure = new Error(
        `${stripVTControlCharacters(error.message)}\n\n  zrzut: ${shot}\n  błędy strony: ${h.errors.join('\n    ') || 'brak'}\n  ostatnio na moście: ${last}`,
      );
      // Only the lines of the spec itself: the rest is Playwright's inside.
      const lines = String(error.stack).split('\n').filter((l) => l.includes('.spec.mjs'));
      failure.stack = [failure.message, ...lines].join('\n');
      throw failure;
    } finally {
      await h.close();
    }
  });
}
