/**
 * Opens every page of the built site like a visitor does. First: npm run build.
 *   node tests/check.mjs [folder for pictures]
 * Needs Playwright with Chromium (not in package.json, see the README of the repository).
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFakeDatabase } from './fake-database.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv[2] ? resolve(process.argv[2]) : null;
if (shots) mkdirSync(shots, { recursive: true });

let failed = 0;
let passed = 0;
async function test(name, run) {
  try {
    await run();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`  ZLE  ${name}\n       ${String(error.message).split('\n').slice(0, 6).join('\n       ')}`);
  }
}

async function site(port, env) {
  const child = spawn(process.execPath, [join(web, 'node_modules/next/dist/bin/next'), 'start', '-p', String(port)], {
    cwd: web, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', TAPI_SITE_URL: `http://localhost:${port}`, ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${url}/robots.txt`).then((r) => r.ok, () => false)) return { url, output: () => output, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`next start did not answer:\n${output}`);
}

const browser = await chromium.launch();
const PAGES = ['/', '/dla-lokali', '/pobierz', '/pomoc', '/regulamin', '/prywatnosc', '/umowa-dla-lokali', '/usun-konto', '/kontakt'];
const LOCALES = [['pl', ''], ['en', '/en'], ['it', '/it']];

async function visit(context, url, { status = 200, shot } = {}) {
  const page = await context.newPage();
  const noise = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/status of (404|500)/.test(m.text()) && noise.push(m.text()));
  page.on('pageerror', (e) => noise.push(e.message));
  page.on('request', (r) => !r.url().startsWith(new URL(url).origin) && !r.url().startsWith('data:') && noise.push(`outside: ${r.url()}`));
  const response = await page.goto(url, { waitUntil: 'networkidle' });
  assert.equal(response.status(), status, `status of ${url}`);
  assert.deepEqual(noise, [], `console of ${url}`);
  if (shot && shots) await page.screenshot({ path: join(shots, `${shot}.png`), fullPage: true });
  return page;
}

/** What a hurried reviewer checks by hand. */
async function basics(page) {
  const found = await page.evaluate(() => {
    const problems = [];
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    for (const id of new Set(ids)) if (ids.filter((i) => i === id).length > 1) problems.push(`id twice: ${id}`);
    if (document.querySelectorAll('h1').length !== 1) problems.push(`h1: ${document.querySelectorAll('h1').length}`);
    let before = 0;
    for (const h of document.querySelectorAll('h1,h2,h3,h4')) {
      const level = Number(h.tagName[1]);
      if (level > before + 1) problems.push(`heading jumps: ${h.textContent}`);
      before = level;
    }
    if (!document.title) problems.push('no title');
    if (!document.querySelector('meta[name="description"]') && !/noindex/.test(document.querySelector('meta[name="robots"]')?.content ?? '')) problems.push('no description');
    for (const img of document.images) if (!img.hasAttribute('alt')) problems.push(`no alt: ${img.src}`);
    for (const input of document.querySelectorAll('input:not([type=hidden]),select,textarea')) if (!input.labels?.length) problems.push(`no label: ${input.name}`);
    for (const a of document.querySelectorAll('a,button,summary')) {
      if (!a.textContent.trim() && !a.getAttribute('aria-label')) problems.push('empty link');
      const box = a.getBoundingClientRect();
      if (a.matches('nav a, button, summary, [class*=button]') && !a.closest('[class*=tight]') && box.height > 0 && box.height < 44) problems.push(`small target ${Math.round(box.height)}: ${a.textContent}`);
    }
    if (document.documentElement.scrollWidth > innerWidth) problems.push(`scrolls sideways: ${document.documentElement.scrollWidth}`);
    if (document.cookie) problems.push(`cookie: ${document.cookie}`);
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) JSON.parse(s.textContent);
    return problems;
  });
  assert.deepEqual(found, []);
}
const phone = (locale = 'pl-PL', more = {}) => browser.newContext({ locale, viewport: { width: 375, height: 740 }, ...more });
const json = async (page) => JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());

/* ── without a database ── */
console.log('\nBez bazy');
const demo = await site(3310, { TAPI_SUPABASE_URL: '', TAPI_SUPABASE_KEY: '' });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
try {
  await test('before the stores an iPhone and a computer are never sent to an app that is not there', async () => {
    for (const agent of [IPHONE, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15'])
      for (const path of ['/v/zorzyk', '/s/ZRZYK222', '/k/abc', '/it/v/zorzyk']) {
        const html = await (await fetch(`${demo.url}${path}`, { headers: { 'user-agent': agent } })).text();
        assert.doesNotMatch(html, /href="(?:tapi|intent):/, path);
        assert.match(html, path.startsWith('/it') ? /href="\/it\/pobierz"/ : /href="\/pobierz"/, path);
        assert.ok(!html.includes('Mam aplikację'), path);
      }
  });
  await test('„Zacznij” of a venue ends with a button that leads somewhere, in three languages', async () => {
    const context = await phone();
    for (const [, prefix] of LOCALES) {
      const page = await visit(context, `${demo.url}${prefix}/dla-lokali`);
      const button = page.locator('section[aria-labelledby="start"] a');
      assert.equal(await button.count(), 1, prefix);
      const href = await button.getAttribute('href');
      if (href.startsWith('#')) assert.equal(await page.locator(href).count(), 1, href);
      else assert.equal((await fetch(new URL(href, demo.url))).status, 200, href);
      assert.ok((await button.boundingBox()).height >= 44);
      await page.close();
    }
    await context.close();
  });
  await test('the words beside the phone keep their tails off the sentence below', async () => {
    for (const width of [390, 1280]) for (const [, prefix] of LOCALES) {
      const context = await phone('pl-PL', { viewport: { width, height: 844 } });
      const page = await visit(context, `${demo.url}${prefix}/`);
      const gaps = await page.evaluate(() => [...document.querySelectorAll('button[aria-pressed] b')].filter((b) => b.offsetParent && b.nextElementSibling).map((b) => {
        const style = getComputedStyle(b);
        const pen = document.createElement('canvas').getContext('2d');
        pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const ink = pen.measureText(b.textContent);
        const line = parseFloat(style.lineHeight);
        // Where the ink of the last line ends: half of the leading is above the letters, half below.
        const below = (line - ink.fontBoundingBoxAscent - ink.fontBoundingBoxDescent) / 2 + ink.fontBoundingBoxDescent - ink.actualBoundingBoxDescent;
        return below + parseFloat(style.paddingBottom);
      }));
      assert.ok(gaps.length, `${width}${prefix}`);
      assert.ok(Math.min(...gaps) >= 0, `${width}${prefix}: ${gaps}`);
      await context.close();
    }
  });
  const contexts = { pl: await phone(), en: await phone('en-GB'), it: await phone('it-IT') };
  for (const [locale, prefix] of LOCALES) {
    for (const path of PAGES) {
      await test(`${prefix}${path}`, async () => {
        const page = await visit(contexts[locale], `${demo.url}${prefix}${path === '/' && prefix ? '' : path}`, { shot: locale === 'pl' || path === '/dla-lokali' ? `demo-${locale}${path.replace(/\//g, '-')}` : undefined });
        assert.equal(await page.getAttribute('html', 'lang'), locale);
        await basics(page);
        assert.match(await page.getAttribute('meta[name="robots"]', 'content'), /noindex/);
        assert.equal(await page.locator('link[rel="alternate"][hreflang]').count(), 4);
        await page.close();
      });
    }
  }
  await test('sample venue: marked, noindex, JSON-LD, preview picture', async () => {
    const page = await visit(contexts.pl, `${demo.url}/v/zorzyk`, { shot: 'demo-v' });
    await basics(page);
    assert.equal(await page.locator('[data-sample]').count(), 1);
    assert.match(await page.getAttribute('meta[name="robots"]', 'content'), /noindex/);
    const data = await json(page);
    assert.equal(data['@type'], 'CafeOrCoffeeShop');
    assert.equal(data.openingHoursSpecification.length, 7);
    assert.equal(data.hasMenu.hasMenuSection[0].hasMenuItem[0].offers.price, '11.00');
    for (const picture of await page.locator('main img').all()) await picture.scrollIntoViewIfNeeded();
    // Pictures further down load when they come near: a missing one never becomes whole and stops the test here.
    await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5_000 });
    await page.close();
  });
  await test('pictures for chats are 1200 × 630', async () => {
    for (const path of ['v/zorzyk', 'v/ksiegarnia-pod-zaczytanym-wielorybem', 'strona/tapi', 'strona/tapi']) {
      const response = await fetch(`${demo.url}/og/${path}?l=it`);
      assert.equal(response.headers.get('content-type'), 'image/png');
      const png = Buffer.from(await response.arrayBuffer());
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
      if (shots) (await import('node:fs')).writeFileSync(join(shots, `og-${path.replace('/', '-')}.png`), png);
    }
    assert.equal((await fetch(`${demo.url}/og/v/nie-ma`)).status, 404);
  });
  await test('a stand shows the menu first and answers in the language of the phone', async () => {
    const page = await visit(contexts.it, `${demo.url}/S/zrzyk222`, { shot: 'demo-s-it' });
    assert.equal(await page.getAttribute('html', 'lang'), 'it');
    await basics(page);
    const order = await page.locator('h1, h2').allTextContents();
    assert.deepEqual(order.slice(0, 3), ['Zorzyk', 'Offerte', 'Menu']);
    assert.ok(order.some((words) => /100 punti/.test(words)));
    await page.click('nav a:text-is("PL")');
    await page.waitForURL(/\/s\/ZRZYK222|\/s\/zrzyk222/i);
    assert.equal(await page.getAttribute('html', 'lang'), 'pl');
    await page.close();
  });
  await test('arriving from outside: /v/ moves to the language, links inside the site do not', async () => {
    const page = await visit(contexts.en, `${demo.url}/v/zarko`);
    assert.equal(new URL(page.url()).pathname, '/en/v/zarko');
    await page.click('nav a:text-is("PL")');
    await page.waitForURL(`${demo.url}/v/zarko`);
    assert.equal(await page.getAttribute('html', 'lang'), 'pl');
    await page.close();
    const bot = await fetch(`${demo.url}/v/zarko`, { redirect: 'manual', headers: { 'accept-language': '' } });
    assert.equal(bot.status, 200);
    assert.equal((await fetch(`${demo.url}/pl/pomoc`, { redirect: 'manual' })).headers.get('location'), '/pomoc');
  });
  await test('home: nothing jumps, nothing waits at the end, little JavaScript', async () => {
    // An empty cache, or the scripts would weigh nothing.
    const fresh = await phone();
    const page = await fresh.newPage();
    let bytes = 0;
    const cdp = await fresh.newCDPSession(page);
    const scripts = new Set();
    cdp.on('Network.requestWillBeSent', (e) => /\.js(\?|$)/.test(e.request.url) && scripts.add(e.requestId));
    cdp.on('Network.loadingFinished', (e) => scripts.has(e.requestId) && (bytes += e.encodedDataLength));
    await cdp.send('Network.enable');
    await page.addInitScript(() => {
      window.jumps = 0;
      new PerformanceObserver((list) => list.getEntries().forEach((e) => (window.jumps += e.value))).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(demo.url, { waitUntil: 'networkidle' });
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += 300) { await page.mouse.wheel(0, 300); await page.waitForTimeout(40); }
    await page.waitForTimeout(1_500);
    assert.equal(await page.locator('[data-in]:not([data-seen])').count(), 0, 'nothing waits at the end of the page');
    assert.ok((await page.evaluate(() => window.jumps)) < 0.02, 'layout shift');
    assert.ok(bytes > 0 && bytes < 200_000, `scripts: ${bytes} B`);
    console.log(`       skrypty ${Math.round(bytes / 1000)} kB`);
    await fresh.close();
  });
  await test('home: a name floods the page with its paint, and a push of the window brings the next place', async () => {
    const finger = await phone('pl-PL', { hasTouch: true, isMobile: true });
    const page = await visit(finger, demo.url);
    const [names, chosen] = [page.locator('[role=tablist][aria-orientation] [role=tab]'), page.locator('[role=tab][aria-selected=true]').first()];
    const door = () => page.locator('main section').first().locator('a[href*="/v/"]:not([aria-hidden=true])').first().getAttribute('href');
    const first = await door();
    await names.nth(2).tap();
    assert.equal(await chosen.textContent(), await names.nth(2).textContent());
    assert.notEqual(await door(), first);
    // Three taps in a row: no waiting for the flood before.
    for (const i of [3, 1, 4]) await names.nth(i).tap();
    assert.equal(await chosen.textContent(), await names.nth(4).textContent());
    const box = await page.locator('main section').first().locator('a[href*="/v/"]:not([aria-hidden=true])').first().boundingBox();
    const [x, y] = [box.x + box.width * 0.8, box.y + box.height / 2];
    const cdp = await finger.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 14, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
    assert.equal(await chosen.textContent(), await names.nth(0).textContent(), 'after the last comes the first');
    assert.equal(new URL(page.url()).pathname, '/', 'a push is not a tap');
    await page.locator('main section').first().locator('a[href*="/v/"]:not([aria-hidden=true])').first().tap();
    await page.waitForURL(/\/v\//);
    await finger.close();
  });
  await test('home: the phone opens a place, its ice cracks and the stand gives points from the rules', async () => {
    const finger = await phone('pl-PL', { hasTouch: true, isMobile: true });
    const page = await visit(finger, demo.url);
    const demoPhone = page.locator('#pokaz-aplikacji');
    const tabs = demoPhone.locator('[role=tab]');
    await tabs.nth(0).scrollIntoViewIfNeeded();
    await demoPhone.locator('button[aria-label*="Menu"]').tap();
    assert.ok(await demoPhone.locator('li').first().isVisible());
    await demoPhone.locator('button[aria-label="Wróć"]').tap();
    await tabs.nth(1).tap();
    const ice = demoPhone.locator('polygon:not([data-broken])');
    const before = await ice.count();
    const map = await demoPhone.locator('[class*=map]').first().boundingBox();
    for (const [x, y] of [[0.6, 0.3], [0.7, 0.25], [0.75, 0.3], [0.7, 0.2]]) await page.touchscreen.tap(map.x + map.width * x, map.y + map.height * y);
    assert.ok(await ice.count() < before, 'the ice cracks');
    await demoPhone.getByRole('button', { name: 'Zamroź' }).tap();
    assert.equal(await demoPhone.locator('polygon[data-broken]').count(), 0);
    await tabs.nth(2).tap();
    await demoPhone.getByRole('button', { name: 'Stuknij w stojak' }).tap();
    await demoPhone.getByText('+100').waitFor();
    await finger.close();
  });
  await test('home: twelve places behind six papers, with the keyboard too', async () => {
    const page = await contexts.pl.newPage();
    await page.goto(demo.url, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#miejsca li a').count(), 12);
    await page.locator('#miejsca input').first().focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(700);
    await page.keyboard.press('Tab');
    const here = await page.evaluate(() => { const e = document.activeElement; const b = e.getBoundingClientRect(); return { href: e.getAttribute('href'), seen: e.checkVisibility({ visibilityProperty: true }), y: b.y, h: b.height }; });
    assert.ok(/\/v\//.test(here.href ?? '') && here.seen && here.h > 80 && here.y > -5 && here.y < 740, JSON.stringify(here));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/v\//);
    await page.close();
  });
  await test('less motion, and no script at all: every word and picture visible', async () => {
    for (const more of [{ reducedMotion: 'reduce' }, { javaScriptEnabled: false }]) {
      const calm = await phone('pl-PL', more);
      for (const path of ['/', '/dla-lokali']) {
        const page = await calm.newPage();
        await page.goto(`${demo.url}${path}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(more.reducedMotion ? 100 : 2_500);
        // A browser stops the clock of an animation that is off the screen: go past all of them like a reader does.
        for (let y = 0, end = await page.evaluate(() => document.documentElement.scrollHeight); y < end; y += 600) { await page.mouse.wheel(0, 600); await page.waitForTimeout(60); }
        await page.screenshot();
        const hidden = await page.evaluate(() => [...document.querySelectorAll('main h1, main h1 span, main h2, main h2 span, main p, main li, #miejsca [class*=spot] > span, [data-rise], [data-pop], [data-drop]')]
          // The screens of the phone lie on each other: only the last one is meant to be seen. A pale line of a drawing says so itself,
          // and the drawing behind the first screen is for wide screens only.
          .filter((e) => !e.closest('[class*=under], [class*=scan]') && !e.hasAttribute('opacity') && e.closest('svg')?.getClientRects().length !== 0 && Number(getComputedStyle(e).opacity) < 0.6).map((e) => e.textContent.slice(0, 40)));
        assert.deepEqual(hidden, [], path);
        if (shots && more.reducedMotion) await page.screenshot({ path: join(shots, `demo-calm${path.replace('/', '-')}.png`), fullPage: true });
        await page.close();
      }
      await calm.close();
    }
  });
  await test('404 in every language', async () => {
    for (const [locale, prefix] of LOCALES) {
      const page = await visit(contexts[locale], `${demo.url}${prefix}/czegos/takiego`, { status: 404, shot: `demo-404-${locale}` });
      assert.equal(await page.getAttribute('html', 'lang'), locale);
      await basics(page);
      await page.close();
    }
    for (const path of ['/v/nie-ma', '/w/nie-ma']) assert.equal((await fetch(`${demo.url}${path}`)).status, 404);
  });
  await test('unknown stand and old invitations explain themselves', async () => {
    for (const path of ['/s/ZZZZZZZZ', '/z/ZZZZZZZZ', '/p/ZZZZZZZZ', '/t/ZZZZZZZZ', '/c/ZZZZZZZZ', '/d/abc', '/k/abc']) {
      const page = await visit(contexts.pl, `${demo.url}${path}`);
      await basics(page);
      assert.match(await page.getAttribute('meta[name="robots"]', 'content'), /noindex/);
      await page.close();
    }
    assert.equal((await fetch(`${demo.url}/r/ABC`, { redirect: 'manual' })).headers.get('location'), '/p/ABC');
    assert.equal((await fetch(`${demo.url}/en/r/ABC`, { redirect: 'manual' })).headers.get('location'), '/en/p/ABC');
  });
  await test('no false address, no false file, no cookie, headers in place', async () => {
    for (const file of ['apple-app-site-association', 'assetlinks.json']) assert.equal((await fetch(`${demo.url}/.well-known/${file}`)).status, 404);
    const response = await fetch(`${demo.url}/`);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
    for (const name of ['strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy']) assert.ok(response.headers.get(name), name);
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.doesNotMatch(await (await fetch(`${demo.url}/sitemap.xml`)).text(), /<url>/);
    const html = await (await fetch(`${demo.url}/kontakt`)).text();
    assert.doesNotMatch(html, /mailto:/);
  });
  for (const context of Object.values(contexts)) await context.close();
} finally {
  demo.stop();
}

/* ── the public demo: no database, the app runs in a browser, another address than the printed one ── */
console.log('\nPokaz z aplikacja w przegladarce');
const APP = 'https://app.example.com';
const HERE = 'https://demo.example.com';
const shown = await site(3312, { TAPI_SUPABASE_URL: '', TAPI_SUPABASE_KEY: '', TAPI_SITE_URL: HERE, NEXT_PUBLIC_APP_URL: APP });
try {
  const context = await phone();
  await test('canonical, languages and previews follow the address of the site, robots stay out', async () => {
    for (const path of ['/', '/dla-lokali', '/pobierz']) {
      const response = await fetch(`${shown.url}${path}`);
      assert.match(response.headers.get('x-robots-tag'), /noindex/);
      const html = await response.text();
      assert.match(html, /<meta name="robots" content="noindex/);
      const own = [...html.matchAll(/<(?:link rel="(?:canonical|alternate)"|meta property="og:(?:url|image)")[^>]*(?:href|content)="([^"]+)"/g)].map((m) => m[1]);
      assert.ok(own.length >= 6, String(own.length));
      assert.deepEqual(own.filter((url) => !url.startsWith(HERE)), []);
    }
  });
  await test('the first screen of a phone says what to do, and it works', async () => {
    const page = await context.newPage();
    for (const [path, words, href] of [['/', 'Spróbuj w przeglądarce', APP], ['/pobierz', 'Spróbuj w przeglądarce', APP], ['/dla-lokali', 'Zacznij za 0', '#start']]) {
      await page.goto(`${shown.url}${path}`, { waitUntil: 'networkidle' });
      const button = page.locator(`main a:has-text("${words}")`).first();
      assert.equal(await button.getAttribute('href'), href);
      const box = await button.boundingBox();
      assert.ok(box.y + box.height < 740, `${path}: ${box.y + box.height}`);
    }
    assert.equal(await page.getAttribute('a:has-text("Otwórz pokaz")', 'href'), `${APP}/#/firma`);
    await page.close();
  });
  await test('no button asks for an app nobody can install', async () => {
    for (const path of ['/v/zorzyk', '/s/ZRZYK222', '/k/abc', '/dla-lokali', '/']) {
      const html = await (await fetch(`${shown.url}${path}`)).text();
      assert.doesNotMatch(html, /href="(?:tapi|intent):/, path);
    }
    assert.match(await (await fetch(`${shown.url}/s/ZRZYK222`)).text(), /href="https:\/\/app\.example\.com\/#\/s\/ZRZYK222"/);
  });
  await test('after a tap the offer and the beginning of the menu are on the first screen', async () => {
    const page = await context.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${shown.url}/s/ZRZYK222`, { waitUntil: 'networkidle' });
    const y = async (selector) => { const box = await page.locator(selector).first().boundingBox(); return box.y + box.height; };
    assert.ok((await y('#oferta')) < 400);
    assert.ok((await y('#menu')) < 760, `menu ends at ${await y('#menu')}`);
    await page.click('summary');
    assert.ok(await page.locator('details[open]').innerText().then((text) => /Kupon bierzesz/.test(text) && /Zgłoś/.test(text)));
    await page.close();
  });
  await context.close();
} finally {
  shown.stop();
}

/* ── with a database and an app in the stores ── */
console.log('\nZ baza (atrapa)');
const base = await startFakeDatabase(3398);
const live = await site(3311, {
  TAPI_SUPABASE_URL: 'http://127.0.0.1:3398', TAPI_SUPABASE_KEY: 'sb_publishable_test', TAPI_APPLE_TEAM_ID: 'ABCDE12345',
  TAPI_ANDROID_SHA256: Array(32).fill('AB').join(':'), TAPI_APP_STORE_ID: '1234567890', TAPI_PLAY_PUBLISHED: '1',
});
try {
  const context = await phone('pl-PL', { userAgent: IPHONE });
  await test('venue: everything the owner gave, dangerous name harmless', async () => {
    const page = await visit(context, `${live.url}/v/testowa`, { shot: 'live-v' });
    await basics(page);
    assert.equal(await page.locator('[data-sample]').count(), 0);
    const data = await json(page);
    assert.equal(data.name, 'Kawiarnia "Pod </script> Dachem" & Syn');
    assert.equal(data.address.streetAddress, 'ul. Długa 1');
    assert.equal(data.aggregateRating.ratingValue, 4.5);
    assert.equal(data.specialOpeningHoursSpecification[0].closes, '00:00');
    const text = await page.innerText('main');
    for (const words of ['Otwarte całą dobę', 'Reklama', '12,50\u00a0zł', 'zwykle 18\u00a0zł', 'najniższa cena z 30 dni przed obniżką: 15\u00a0zł', 'zapytaj o cenę', 'Alergeny: zapytaj obsługę', '17:00–03:00', 'Odpowiedź lokalu', 'dziś niedostępne'])
      assert.ok(text.includes(words), words);
    assert.equal(await page.getAttribute('a:has-text("Zarezerwuj")', 'href'), 'tapi://v/testowa');
    assert.match(await page.getAttribute('meta[name="apple-itunes-app"]', 'content'), /app-id=1234567890/);
    await page.close();
  });
  await test('an id leads to the address with the name', async () => {
    const response = await fetch(`${live.url}/v/11111111-1111-4111-8111-111111111111`, { redirect: 'manual' });
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), '/v/testowa');
  });
  await test('a computer goes to the stores, not to an address it cannot open', async () => {
    const html = await (await fetch(`${live.url}/v/testowa`)).text();
    assert.doesNotMatch(html, /href="tapi:/);
    assert.match(html, /href="\/pobierz"/);
  });
  await test('Android gets a button that also works without the app', async () => {
    const android = await phone('pl-PL', { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36' });
    const page = await visit(android, `${live.url}/s/BR7K2XQM`, { shot: 'live-s' });
    const href = await page.getAttribute('a:has-text("Mam aplikację")', 'href');
    assert.match(href, /^intent:\/\/s\/BR7K2XQM#Intent;scheme=tapi;package=app\.tapi\.mobile;S\.browser_fallback_url=https%3A%2F%2Fplay\.google\.com/);
    await android.close();
  });
  await test('stand switched off, too many attempts, broken database', async () => {
    for (const [path, words, status = 200] of [['/s/WYLACZNY', 'nie przyjmuje teraz'], ['/s/LIMITLIM', 'Za dużo prób'], ['/v/awaria', 'zacięło', 500]]) {
      const page = await context.newPage();
      const response = await page.goto(`${live.url}${path}`, { waitUntil: 'networkidle' });
      assert.equal(response.status(), status, path);
      assert.ok((await page.innerText('main')).includes(words), path);
      assert.doesNotMatch(await page.innerText('body'), /Zorzyk/);
      await page.close();
    }
  });
  await test('invitations: friend, evening, team, crew, day plan, event', async () => {
    for (const [path, words, button] of [['/z/ekpa2345', 'Ola zaprasza Cię do ekipy', 'tapi://z/EKPA2345'], ['/p/EKPA2345', 'Ola zaprasza na wieczór', 'tapi://p/EKPA2345'], ['/t/EKPA2345', 'Zaproszenie do zespołu', 'tapi://t/EKPA2345'], ['/c/ekpa2345', 'Ola zaprasza Cię do ekipy „Czwartkowi”', 'tapi://c/EKPA2345'], ['/d/plan-Jeden_1', 'Plan dnia: Sobota', 'tapi://d/plan-Jeden_1'], ['/w/33333333-3333-4333-8333-333333333333', 'Koncert', 'tapi://w/33333333-3333-4333-8333-333333333333']]) {
      const page = await visit(context, `${live.url}${path}`, { shot: `live${path.slice(0, 2).replace('/', '-')}` });
      await basics(page);
      assert.ok((await page.innerText('h1')).includes(words), path);
      assert.equal(await page.getAttribute('a:has-text("Otwórz w TAPI")', 'href'), button);
      await page.close();
    }
  });
  await test('report: mistakes are explained, then it reaches the database once', async () => {
    const page = await visit(context, `${live.url}/kontakt`, { shot: 'live-kontakt' });
    await basics(page);
    await page.click('button:has-text("Wyślij zgłoszenie")');
    await page.waitForSelector('[aria-invalid="true"]');
    assert.equal(await page.locator('[aria-invalid="true"]').count(), 5);
    assert.equal(await page.evaluate(() => document.activeElement.name), 'link');
    if (shots) await page.screenshot({ path: join(shots, 'live-kontakt-bledy.png'), fullPage: true });
    await page.fill('[name=link]', `localhost/en/v/testowa`);
    await page.selectOption('[name=reason]', 'fake');
    await page.fill('[name=message]', 'To nieprawda.');
    await page.check('[name=honest]');
    await page.fill('[name=email]', 'limit@example.com');
    await page.click('button:has-text("Wyślij zgłoszenie")');
    await page.waitForSelector('text=Za dużo zgłoszeń');
    assert.equal(await page.inputValue('[name=message]'), 'To nieprawda.');
    assert.equal(await page.inputValue('[name=reason]'), 'fake');
    assert.equal(await page.isChecked('[name=honest]'), true);
    await page.fill('[name=email]', 'gosc@example.com');
    await page.click('button:has-text("Wyślij zgłoszenie")');
    await page.waitForSelector('text=Zgłoszenie przyjęte');
    const sent = base.log.filter((c) => c.path.endsWith('api_reports_create')).at(-1).body.p;
    assert.deepEqual({ ...sent, onceKey: 0 }, { target: 'venue', targetId: '11111111-1111-4111-8111-111111111111', reason: 'fake', message: 'To nieprawda.', email: 'gosc@example.com', onceKey: 0 });
    assert.match(sent.onceKey, /^[0-9a-f-]{36}$/);
    await page.close();
  });
  await test('a lost connection: what was typed stays, the form says so and works again', async () => {
    const finger = await phone('pl-PL', { hasTouch: true, isMobile: true });
    const page = await visit(finger, `${live.url}/kontakt`);
    const words = 'Zerwało połączenie';
    await page.fill('[name=link]', 'localhost/v/testowa');
    await page.selectOption('[name=reason]', 'fake');
    await page.fill('[name=message]', 'Bez sieci.');
    await page.check('[name=honest]');
    await page.fill('[name=email]', 'gosc@example.com');
    const before = base.log.filter((c) => c.path.endsWith('api_reports_create')).length;
    await finger.setOffline(true);
    await page.getByRole('button', { name: 'Wyślij zgłoszenie' }).tap();
    await page.getByText(words).waitFor();
    assert.deepEqual([await page.inputValue('[name=message]'), await page.inputValue('[name=reason]'), await page.isChecked('[name=honest]')], ['Bez sieci.', 'fake', true]);
    if (shots) await page.screenshot({ path: join(shots, 'live-kontakt-bez-sieci.png') });
    await finger.setOffline(false);
    await page.getByRole('button', { name: 'Wyślij zgłoszenie' }).tap();
    await page.getByText('Zgłoszenie przyjęte').waitFor();
    assert.equal(base.log.filter((c) => c.path.endsWith('api_reports_create')).length, before + 1);
    await page.goto(`${live.url}/usun-konto`, { waitUntil: 'networkidle' });
    await page.fill('main [name=email]', 'gosc@example.com');
    await finger.setOffline(true);
    await page.locator('main form button').first().tap();
    await page.getByText(words).waitFor();
    assert.equal(await page.inputValue('main [name=email]'), 'gosc@example.com');
    await finger.close();
  });
  await test('report beside an offer knows what it is about', async () => {
    const page = await visit(context, `${live.url}/v/testowa`);
    await page.click('#oferta ~ ul a:has-text("Zgłoś")');
    await page.waitForSelector('text=Zgłaszasz: oferta, Ciastko tańsze');
    assert.equal(await page.locator('[name=link]').count(), 0);
    await page.close();
  });
  await test('deleting an account: wrong code, confirmation, done, owner waits', async () => {
    const page = await visit(context, `${live.url}/usun-konto`, { shot: 'live-usun' });
    const ask = async (email) => {
      await page.fill('[name=email]', email);
      await page.click('button:has-text("Wyślij kod")');
    };
    await ask('zly adres');
    await page.waitForSelector('text=Sprawdź adres e-mail.');
    await ask('nikt@example.com');
    await page.waitForSelector('text=Jeśli konto z tym adresem istnieje');
    if (shots) await page.screenshot({ path: join(shots, 'live-usun-kod.png'), fullPage: true });
    await page.click('button:has-text("Wpisz inny e-mail")');
    await page.waitForSelector('button:has-text("Wyślij kod")');
    await ask('gosc@example.com');
    await page.fill('[name=code]', '000000');
    await page.check('[name=confirm]');
    await page.click('button:has-text("Usuń konto na zawsze")');
    await page.waitForSelector('text=Kod się nie zgadza');
    await page.fill('[name=code]', '123 456');
    await page.click('button:has-text("Usuń konto na zawsze")');
    await page.waitForSelector('text=Zaznacz, że rozumiesz');
    assert.equal(base.log.filter((c) => c.path.endsWith('api_account_delete')).length, 0);
    await page.fill('[name=code]', '123456');
    await page.check('[name=confirm]');
    await page.click('button:has-text("Usuń konto na zawsze")');
    await page.waitForSelector('text=Konto usunięte');
    await page.goto(`${live.url}/usun-konto`);
    await ask('owner@example.com');
    await page.fill('[name=code]', '123456');
    await page.check('[name=confirm]');
    await page.click('button:has-text("Usuń konto na zawsze")');
    await page.waitForSelector('text=29 stycznia 2027');
    assert.deepEqual(await context.cookies(), []);
    await page.close();
  });
  await test('forms work without JavaScript', async () => {
    const plain = await phone('pl-PL', { javaScriptEnabled: false });
    const page = await plain.newPage();
    await page.goto(`${live.url}/kontakt?co=venue&id=11111111-1111-4111-8111-111111111111&lokal=testowa`);
    await page.selectOption('[name=reason]', 'spam');
    await page.fill('[name=message]', 'Bez skryptów.');
    await page.fill('[name=email]', 'stary@example.com');
    await page.check('[name=honest]');
    await page.click('button:has-text("Wyślij zgłoszenie")');
    await page.waitForSelector('text=Zgłoszenie przyjęte');
    await plain.close();
  });
  await test('files that join the app with the site', async () => {
    const apple = await (await fetch(`${live.url}/.well-known/apple-app-site-association`)).json();
    assert.deepEqual(apple.applinks.details[0].appIDs, ['ABCDE12345.app.tapi.mobile']);
    assert.deepEqual(apple.applinks.details[0].components.map((c) => c['/']), ['/v/*', '/w/*', '/s/*', '/k/*', '/z/*', '/p/*', '/d/*', '/t/*', '/c/*']);
    const android = await (await fetch(`${live.url}/.well-known/assetlinks.json`)).json();
    assert.equal(android[0].target.package_name, 'app.tapi.mobile');
  });
  await test('download page with both stores', async () => {
    const page = await visit(context, `${live.url}/pobierz`, { shot: 'live-pobierz' });
    assert.match(await page.getAttribute('a:has-text("App Store")', 'href'), /id1234567890/);
    await page.close();
  });
  await test('only the publishable key, nothing secret in the browser', async () => {
    assert.ok(base.log.every((c) => c.key === 'sb_publishable_test'));
    assert.doesNotMatch(await (await fetch(`${live.url}/v/testowa`)).text(), /sb_publishable|127\.0\.0\.1:3398/);
  });
  await context.close();
} finally {
  live.stop();
  base.close();
  await browser.close();
}
console.log(`\n${passed} dobrze, ${failed} zle\n`);
process.exit(failed ? 1 : 0);
