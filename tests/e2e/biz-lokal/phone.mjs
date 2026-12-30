/** The owner of Zorzyk (staff in Ulep) with the phone in hand, already in the business world. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { at, phoneOf } from '../biz-liczby/demo.mjs';
import { open } from '../harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
let view = process.env.TAPI_VENUE_VIEW;
/** Our own page: the real app with only our five folders in it. */
function venueView() {
  if (view) return view;
  const file = join(mkdtempSync(join(tmpdir(), 'tapi-venue-')), 'app.html');
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/biz-lokal/page.tsx', `--out=${file}`], { cwd: ROOT, encoding: 'utf8' });
  if (built.status !== 0) throw new Error(built.stdout + built.stderr);
  return (view = file);
}

const ready = new Map();
/** @param options as in `open()`, and `to`: a business link, `venue`, `prepare(bench)` run before the app starts. */
export async function phone({ to = 'biz_venue', venue = 'v-zorzyk', prepare, name = 'Jagna', storage = {}, boot, ...options } = {}) {
  const key = `${name}`;
  const own = prepare ? await phoneOf(prepare, { name }) : ready.get(key) ?? (await phoneOf(undefined, { name }));
  if (!prepare) ready.set(key, own);
  const h = await open({ view: venueView(), now: own.now, ...options, storage: { ...own.storage, ...storage }, ...at(to, venue, boot) });
  await h.wait(900);
  return h;
}
/** Goes to one of the tabs of the business world. */
export async function tab(h, name) {
  await h.tap(h.page.locator('.nav').getByText(name, { exact: true }));
  await h.wait(700);
}
export const back = async (h) => {
  await h.emit('back', {});
  await h.wait(800);
};
/** The screen on top: the ones below stay in the tree. */
export const press = async (h, name, wait = 800) => {
  await h.tap(h.page.getByRole('button', { name }).or(h.page.getByRole('radio', { name })).or(h.page.getByRole('checkbox', { name })).last());
  await h.wait(wait);
};

export const faults = (h, given) => h.page.evaluate((all) => { globalThis.__tapiFaults = all; }, given);
/** A small real JPEG, as the camera gives it. */
export const PHOTO = { status: 'photo', mime: 'image/jpeg', width: 8, height: 8, base64: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=' };
