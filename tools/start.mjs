/**
 * How the app starts on a slow phone: what holds the main thread for longer than 50 ms.
 *
 *   node tools/start.mjs                                assets/app.html, processor 4 times slower, 5 starts
 *   node tools/start.mjs old.html new.html --cpu=6 --runs=3
 *
 * The promise: after the first script nothing holds the finger up for more than 100 ms. Files are measured in turn,
 * so a busy computer spoils all of them alike; compare them with each other, not with yesterday.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// As in tests/e2e/harness.mjs: from the project or installed for the whole computer.
const { chromium } = createRequire(import.meta.url)('playwright');

const option = (name, value) => Number(process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1] ?? value);
const cpu = option('cpu', 4);
const runs = option('runs', 5);
const files = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (!files.length) files.push('assets/app.html');
const LONG = 100;

const browser = await chromium.launch();

async function start(html) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
  await context.route(/^https?:/, (route) => (new URL(route.request().url()).host === 'tapi.local' ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : route.abort()));
  const page = await context.newPage();
  // Straight to the first screen: no opening and no welcome.
  await page.addInitScript(() => {
    localStorage.setItem('shell.welcome', '1');
    sessionStorage.setItem('tapi.intro', '1');
    const look = () => (document.querySelector('.layer h1, .layer h2') ? (window.__content = performance.now()) : requestAnimationFrame(look));
    requestAnimationFrame(look);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const events = [];
  cdp.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'toplevel'] } });
  await page.goto('https://tapi.local/', { waitUntil: 'load' });
  await page.waitForTimeout(6_000);
  const content = await page.evaluate(() => window.__content);
  const done = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  await done;
  await context.close();

  const main = new Set(events.filter((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map((e) => `${e.pid}:${e.tid}`));
  const work = events.filter((e) => e.ph === 'X' && main.has(`${e.pid}:${e.tid}`)).sort((a, b) => a.ts - b.ts);
  const first = work.find((e) => e.name === 'EvaluateScript' && e.dur > 20_000);
  if (!first) throw new Error('nie widać pierwszego skryptu');
  const tasks = work.filter((e) => /RunTask$/.test(e.name) && e.dur > 5_000);
  const script = tasks.find((e) => e.ts <= first.ts && e.ts + e.dur >= first.ts + first.dur) ?? first;
  // The time of the thread itself: a computer busy with something else does not count.
  const ms = (e) => Math.round((e.tdur ?? e.dur) / 1_000);
  return { script: ms(script), after: tasks.filter((e) => e.ts > script.ts && ms(e) > 50).map(ms), content: Math.round(content) };
}

const all = new Map(files.map((file) => [file, { html: readFileSync(file, 'utf8'), starts: [] }]));
for (let i = 0; i < runs; i++) for (const it of all.values()) it.starts.push(await start(it.html));
await browser.close();

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
for (const [file, { starts }] of all) {
  const worst = starts.map(({ after }) => Math.max(0, ...after));
  console.log(`\n  ${file}   (procesor ${cpu}× wolniejszy, starty: ${runs})`);
  console.log(`    pierwszy skrypt             ${middle(starts.map((s) => s.script))} ms   [${starts.map((s) => s.script).join(' ')}]`);
  console.log(`    potem najdłuższe zadanie    ${middle(worst)} ms   [${worst.join(' ')}]`);
  console.log(`    zadań dłuższych niż ${LONG} ms  ${middle(starts.map(({ after }) => after.filter((t) => t > LONG).length))}   [${starts.map(({ after }) => after.filter((t) => t > LONG).length).join(' ')}]`);
  console.log(`    treść na ekranie            ${middle(starts.map((s) => s.content))} ms   [${starts.map((s) => s.content).join(' ')}]`);
}
