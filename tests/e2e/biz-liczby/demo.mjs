/**
 * What the phone of a sample person remembers, made by the demo itself: `storage` for the harness.
 *
 *   const phone = await phoneOf(async (b) => { await b.api.call('biz.plan.cancelRequest', …) });
 *   const h = await open({ ...phone, ...at('biz_plan') });
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
/** Friday, a quarter past seven in the evening in Kraków. */
export const DATE = '2027-01-15';
export const TIME = '19:15';
export const NOW = '2027-01-15T18:15:00.000Z';

let loading;
async function tools() {
  loading ??= (async () => {
    const out = await mkdtemp(join(ROOT, 'node_modules/.tapi-demo-'));
    const outfile = join(out, 'bench.mjs');
    await esbuild.build({
      absWorkingDir: ROOT, outfile, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'error',
      stdin: { contents: "export * from './src/view/api/demo/testing';", resolveDir: ROOT, loader: 'ts' },
      loader: { '.webp': 'empty', '.jpg': 'empty', '.css': 'empty', '.woff2': 'empty', '.png': 'empty', '.avif': 'empty' },
    });
    const module = await import(pathToFileURL(outfile).href);
    await rm(out, { recursive: true, force: true });
    return module;
  })();
  return loading;
}

/** `prepare` gets the bench with the owner of Zorzyk already in. */
export async function phoneOf(prepare, { name = 'Jagna', date = DATE, time = TIME } = {}) {
  const { bench } = await tools();
  const b = await bench(date, time);
  await b.enter(name);
  await prepare?.(b);
  // The state is written after the answer, not before it.
  await new Promise((done) => setTimeout(done, 20));
  return { now: new Date(b.now()).toISOString(), storage: Object.fromEntries(b.storage) };
}

/** Opened by a notification of the venue: the shortest way to one screen. */
export const at = (to, venueId = 'v-zorzyk', boot = {}) => ({ boot: { opened: { from: 'notification', link: { to, venueId } }, ...boot } });

/** `prepare`: the phone changes hands. Bruno is on the staff of Zorzyk and nothing more: the first person of the demo is an admin too. */
export async function asStaff(b) {
  const { code } = await b.api.call('biz.team.invite', { venueId: 'v-zorzyk', role: 'staff' });
  await b.enter('Bruno');
  await b.api.call('biz.team.join', { code });
}

/** `prepare`: Gałgan, a venue nobody ran, belongs to the person now. It is on BASE and never had a trial. */
export async function takeGalgan(b) {
  const { terms } = await b.api.call('session.get');
  await b.api.call('biz.venues.claim', { venueId: 'v-galgan', termsVersion: terms.biz, phone: '+48 601 202 303', message: 'To mój lokal.' });
  const { items } = await b.api.call('admin.queue.list', { kinds: ['venue_claim'] });
  const mine = items.findLast((item) => item.venue?.id === 'v-galgan'); // the sample claim of the seed came first
  await b.api.call('admin.queue.decide', { itemId: mine.id, approve: true });
}

export const faults = (h, given) => h.page.evaluate((all) => { globalThis.__tapiFaults = all; }, given);
/** The same faults, there before the first read. */
export const faultsFromStart = async (h, given) => {
  await h.page.addInitScript((all) => { globalThis.__tapiFaults = all; }, given);
  await h.page.reload();
};
/** No letter over the edge and nothing to scroll sideways. */
export const sideways = (h) => h.page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('.k-view')].map((el) => el.scrollWidth - el.clientWidth)));
