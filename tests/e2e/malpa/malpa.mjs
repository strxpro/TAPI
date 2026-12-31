/**
 * The monkey: a finger that knows nothing about the app. It taps, pulls, holds, types and goes back in random places,
 * but the same ones for the same seed, and says what a person would complain about: see eye.mjs, and also
 * errors of the page and buttons after which nothing happens.
 *
 *   node tests/e2e/malpa/malpa.mjs --seed=7 --world=biz --lang=it --seconds=60
 *   …--width=360 --height=640 --theme=dark --zoom=130 --calm      a small dark phone, big letters, less motion
 *   …--faults=0.1                                                  every tenth method answers "no network"
 *   …--places [--only=guest.map,way] [--all]                        no monkey: opens every place once and only looks;
 *                                                                  `--all` keeps a picture of each
 *   …--view=FILE --out=FOLDER                                      a page built before, and where the pictures go
 *
 * `TAPI_BIZ_VIEW` saves the building. Ends with 1 when it has found something.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { install } from './eye.mjs';

const contract = readFileSync(new URL('../../../src/view/api/contract.ts', import.meta.url), 'utf8');
const METHODS = [...contract.slice(contract.indexOf('export const METHODS')).matchAll(/^  '([\w.]+)': \{ auth/gm)].map(([, name]) => name);

const TABS = {
  guest: ['guest.city', 'guest.map', 'guest.tap', 'guest.crew', 'guest.me'],
  biz: ['biz.today', 'biz.bookings', 'biz.redeem', 'biz.offers', 'biz.venue'],
  admin: ['admin.queue', 'admin.venues', 'admin.send', 'admin.people', 'admin.business'],
};
/** Doors out of the app: the account is gone or somebody else holds the phone, and the rest of the minute is lost. */
const LEAVES = /wyloguj|usuń konto|usuwam|zacznij od nowa|od zera|zmień osobę|sign out|log out|delete (my )?account|start over|esci|elimina (l’|il )?account|ricomincia/i;
/** What the phone does, not the page: a picture, a share sheet, a map. Its answer is on the bridge. */
const QUIET = /^feel\./;
const WORDS = ['a', 'Zażółć gęślą jaźń', '600700800', 'ł'.repeat(60), '   ', '<b>kot</b>', '12', 'ania@example.com'];

/** Small, and the same everywhere: mulberry32. */
export function dice(seed) {
  let at = seed >>> 0;
  const next = () => {
    at = (at + 0x6d2b79f5) >>> 0;
    let t = Math.imul(at ^ (at >>> 15), 1 | at);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, among: (list) => list[Math.floor(next() * list.length)], between: (a, b) => a + (b - a) * next() };
}

const settled = (h, ms = 2500) => h.page.waitForFunction(() => !globalThis.__shell?.router.snapshot().transition && !document.querySelector('.sheet-room[data-leaving]'), null, { timeout: ms, polling: 60 }).catch(() => {});
const where = (h) => h.page.evaluate(() => {
  const { router } = globalThis.__shell;
  return { world: router.world, place: router.screen.name, sheet: router.nav.sheets.at(-1)?.sheet ?? null };
});
const pulse = (h) => h.page.evaluate(() => globalThis.__eye.pulse());
const loud = (h) => h.calls('').filter(({ method }) => !QUIET.test(method)).length;

/** Looks once, and again a moment later: what was only on its way does not count. */
export async function look(h) {
  await settled(h);
  const first = await h.page.evaluate(() => globalThis.__eye.problems());
  if (!first.length) return [];
  await h.wait(900);
  await settled(h);
  const same = new Set(first.map(({ what, where: at }) => `${what} ${at}`));
  return (await h.page.evaluate(() => globalThis.__eye.problems())).filter(({ what, where: at }) => same.has(`${what} ${at}`));
}

/**
 * One minute of the monkey on an open phone. Returns `{ steps, found }`; every find says how it came to it.
 * @param {{ seed: number, world?: string, ms?: number, faults?: number, picture?: (name: string) => Promise<string | null> }} options
 */
export async function play(h, { seed, world = 'guest', ms = 60_000, faults = 0, picture = async () => null }) {
  const { next, among, between } = dice(seed);
  const found = new Map();
  const steps = [];
  let errors = h.errors.length;
  const report = async (one, place) => {
    const key = `${one.what}|${place.place}|${place.sheet}|${one.where}`;
    if (found.has(key)) return;
    found.set(key, { ...one, ...place, step: steps.length, after: steps.slice(-6), shot: await picture(`${one.what}-${place.sheet ?? place.place}-${steps.length}`) });
  };
  const watch = async () => {
    const place = await where(h);
    for (const text of h.errors.slice(errors)) await report({ what: 'wyjątek', where: text.split('\n')[0].slice(0, 200), detail: text.slice(0, 900) }, place);
    errors = h.errors.length;
    for (const one of await look(h)) await report(one, place);
    return place;
  };
  const enter = async (to) => {
    await h.page.evaluate((name) => void globalThis.__shell.worlds.enter(name), to);
    await h.wait(900);
    await settled(h);
  };

  await h.page.evaluate(install);
  await enter(world);
  // After the first screen: the way in belongs to the tests of the start.
  if (faults) await h.page.evaluate((all) => { globalThis.__tapiFaults = all; }, Object.fromEntries(METHODS.filter((name) => name !== 'session.get' && next() < faults).map((name) => [name, { code: 'offline' }])));
  const end = Date.now() + ms;
  let since = 0;
  while (Date.now() < end) {
    let place = await watch();
    if (place.world !== world && ++since > 6) {
      await enter(world);
      since = 0;
      place = await where(h);
    }
    const hands = await h.page.evaluate(() => globalThis.__eye.hands());
    const open = hands.filter(({ free, off, name }) => free && !off && !LEAVES.test(name));
    const roll = next();
    const { width, height } = h.page.viewportSize();
    if (roll < 0.1) {
      steps.push('wstecz');
      await h.emit('back', {});
      await h.wait(250);
    } else if (roll < 0.17) {
      const tab = among(TABS[place.world] ?? TABS.guest);
      steps.push(`zakładka ${tab}`);
      await h.page.evaluate((name) => void globalThis.__shell.router.select(name), tab);
      await h.wait(400);
    } else if (roll < 0.34 || !open.length) {
      const from = { x: between(20, width - 20), y: between(height * 0.2, height * 0.8) };
      const by = next() < 0.75 ? [between(-20, 20), between(-height * 0.6, height * 0.45)] : [between(-width * 0.7, width * 0.7), between(-15, 15)];
      steps.push(`palec z ${from.x.toFixed()},${from.y.toFixed()} o ${by.map((v) => v.toFixed()).join(',')}`);
      await h.drag(from, by, { ms: between(90, 420) });
      await h.wait(250);
    } else if (roll < 0.39) {
      const one = among(open);
      steps.push(`przytrzymane „${one.name}”`);
      await h.hold({ x: one.x, y: one.y }, between(500, 1300));
      await h.wait(300);
    } else {
      const one = among(open);
      if (one.kind === 'field') {
        const words = among(WORDS);
        steps.push(`wpisane „${words.slice(0, 20)}” w „${one.name}”`);
        await h.tap({ x: one.x, y: one.y });
        await h.wait(120);
        if (await h.page.evaluate(() => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? ''))) await h.page.keyboard.insertText(words);
        await h.wait(200);
        continue;
      }
      steps.push(`„${one.name}” (${one.at})`);
      const resting = await pulse(h);
      await h.wait(160);
      const before = await pulse(h);
      const calls = loud(h);
      const quiet = before.changes === resting.changes && before.paints === resting.paints;
      await h.tap({ x: one.x, y: one.y });
      const answered = async () => {
        const after = await pulse(h);
        return after.changes !== before.changes || after.scrolls !== before.scrolls || after.paints !== before.paints || loud(h) !== calls;
      };
      let done = false;
      for (let i = 0; i < 8 && !done; i++) {
        await h.wait(90);
        done = await answered();
      }
      // What is already chosen has nothing more to do.
      if (!done && quiet && !one.on) await report({ what: 'guzik bez skutku', where: one.at, detail: `„${one.name}”` }, place);
    }
  }
  await watch();
  return { steps, found: [...found.values()] };
}

/** No monkey: every screen and sheet of one world, opened once and looked at, at the top and at the end of the page. */
export async function tour(h, { world, picture = async () => null, only = null }) {
  const { DOORS, OVER, paramsOf, real, ROUTES, SHEETS, worldOf } = await import('../journeys/places.mjs');
  const params = paramsOf(await real(h));
  await h.page.evaluate(install);
  await h.page.evaluate((name) => void globalThis.__shell.worlds.enter(name), world);
  await h.wait(1000);
  const found = [];
  const steps = [];
  const check = async (name) => {
    steps.push(name);
    let errors = h.errors.splice(0).map((text) => ({ what: 'wyjątek', where: text.split('\n')[0].slice(0, 200), detail: text.slice(0, 900) }));
    await h.wait(700);
    for (const end of [false, true]) {
      if (end) {
        const moved = await h.page.evaluate(() => {
          const stage = [...document.querySelectorAll('.sheet-room:not([data-leaving]) .sheet, .layer:not([data-away])')].at(-1);
          const box = [stage, ...stage.querySelectorAll('*')].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 4).sort((a, b) => b.clientHeight - a.clientHeight)[0];
          if (!box) return false;
          box.scrollTop = box.scrollHeight;
          return true;
        });
        if (!moved) break;
        await h.wait(500);
      }
      const seen = [...errors, ...(await look(h))].filter((one) => !found.some((old) => old.place === name && old.what === one.what && old.where === one.where));
      errors = [];
      if (seen.length) {
        const shot = await picture(`${name}${end ? '-koniec' : ''}`);
        found.push(...seen.map((one) => ({ ...one, place: name, sheet: null, step: steps.length, after: [], shot })));
      }
    }
    if (has('all')) await picture(`${name}-wszystko`);
  };
  const wanted = (name) => !only || only.some((word) => name.includes(word));
  for (const name of Object.keys(ROUTES).filter((one) => one.startsWith(`${world}.`) && params[one] !== null && wanted(one))) {
    await h.page.evaluate(([to, given]) => void globalThis.__shell.router.open({ name: to, params: given }), [name, params[name] ?? {}]);
    await h.wait(400);
    await check(name);
  }
  await h.page.evaluate((tab) => void globalThis.__shell.router.select(tab), TABS[world][0]);
  for (const name of Object.keys(SHEETS).filter((one) => !DOORS.includes(one) && params[one] !== null && (worldOf(one) ?? 'guest') === world && wanted(one))) {
    if (OVER[name]) {
      await h.page.evaluate(([to, given]) => void globalThis.__shell.router.open({ name: to, params: given }), [OVER[name], params[OVER[name]]]);
      await h.wait(1200);
    }
    const key = await h.page.evaluate(([to, given]) => globalThis.__shell.sheets.open(to, given), [name, params[name] ?? {}]);
    await h.wait(400);
    await check(name);
    await h.page.evaluate((it) => globalThis.__shell.sheets.close(it), key);
    await h.wait(350);
  }
  return { steps, found };
}

/* ─────────────────────────────────────────────────────────── by hand ── */

const given = (name) => process.argv.find((one) => one.startsWith(`--${name}=`))?.slice(name.length + 3);
const has = (name) => process.argv.includes(`--${name}`);

async function main() {
  if (given('view')) process.env.TAPI_BIZ_VIEW = resolve(given('view'));
  const { phone } = await import('../biz-start/phone.mjs');
  await import('../journeys/lib.mjs');
  const { closeBrowser } = await import('../harness.mjs');
  const [seed, world, locale] = [Number(given('seed') ?? 1), given('world') ?? 'guest', given('lang') ?? 'pl'];
  const out = resolve(given('out') ?? 'tests/e2e/.artifacts/malpa');
  mkdirSync(out, { recursive: true });
  const name = `${world}-${locale}-${seed}`;
  let bad = 1;
  try {
    const h = await phone({
      world, locale, theme: given('theme') ?? 'light', reducedMotion: has('calm'),
      width: Number(given('width') ?? 390), height: Number(given('height') ?? 844),
      location: { latitude: 50.0514, longitude: 19.9449 },
    });
    if (given('zoom') && !(given('zoom') >= 50)) throw new Error('--zoom to procenty: 130, nie 1.3');
    if (given('zoom')) await h.page.addStyleTag({ content: `html{font-size:${given('zoom')}%}` });
    const picture = async (what) => {
      const file = join(out, `${name}-${what.replace(/[^\p{L}\p{N}.-]+/gu, '-')}.png`);
      await h.page.screenshot({ path: file, timeout: 5000 }).catch(() => {});
      return file;
    };
    const { steps, found } = has('places') ? await tour(h, { world, picture, only: given('only')?.split(',') ?? null }) : await play(h, { seed, world, ms: Number(given('seconds') ?? 60) * 1000, faults: Number(given('faults') ?? 0), picture });
    console.log(`${name}: ${steps.length} ruchów, ${found.length} znalezisk`);
    for (const { what, where: at, detail, place, sheet, step, after, shot } of found) console.log(`\n[${what}] ${place}${sheet ? ` / ${sheet}` : ''} (ruch ${step})\n  ${at}\n  ${detail}\n  przedtem: ${after.join(' → ')}\n  ${shot ?? ''}`);
    writeFileSync(join(out, `${name}.json`), JSON.stringify({ steps, found }, null, 1));
    bad = found.length ? 1 : 0;
    await h.close();
  } finally {
    await closeBrowser();
  }
  process.exit(bad);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
