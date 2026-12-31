/** The owner of Zorzyk (staff in Ulep) with the phone in hand, already in the business world. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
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
  const folder = mkdtempSync(join(tmpdir(), 'tapi-venue-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'app.html');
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
  const by = { name, exact: typeof name === 'string' };
  const one = h.page.getByRole('button', by).or(h.page.getByRole('radio', by)).or(h.page.getByRole('checkbox', by)).last();
  // Out from under the head and the foot of the screen, as a thumb would pull it.
  await one.evaluate((el) => { const { top, bottom } = el.getBoundingClientRect(); if ((top < 130 || bottom > innerHeight - 230) && !el.closest('.k-head, .k-footer, .nav')) el.scrollIntoView({ block: 'center' }); });
  await h.tap(one);
  await h.wait(wait);
};

export const faults = (h, given) => h.page.evaluate((all) => { globalThis.__tapiFaults = all; }, given);
/** A small real JPEG, as the camera gives it. */
export const PHOTO = { status: 'photo', mime: 'image/jpeg', width: 8, height: 8, base64: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=' };

/** What to touch in Profil to get to a part of the venue, in the three languages. */
const WAY = {
  'biz-card': /^(Edytuj|Edit|Modifica|Zobacz całość)$/, 'biz-photos': /^(Zdjęcia|Photos|Foto)$/, 'biz-menu': /^(Menu|Menù|Dodaj menu|Add a menu|Aggiungi il menù)(:|$)/,
  'biz-hours': /^(Godziny otwarcia|Opening hours|Orari di apertura)/, 'biz-reviews': /^(Opinie gości|Guest reviews|Recensioni)/, 'biz-stands': /^(Kod QR i stojak|QR code and stand|Codice QR)/,
  'biz-plan': /^(Pakiet i płatności|Plan and billing|Piano)/, 'biz-team': /^(Zespół|Team)/, 'biz-results': /^(Wyniki|Results|Risultati)/, 'biz-settings': /^(Ustawienia|Settings|Impostazioni)/,
};
/** Opens a part of a tab, wherever it stands on the page. The other tabs wait ready beside it, inert, and can have the same tile. */
export async function part(h, id) {
  const way = WAY[id] ? h.page.locator('.su').getByRole('button', { name: WAY[id] }).last() : h.page.locator(`:not([inert] *)[data-morph="${id}"]`).last();
  await way.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(150);
  await h.tap(way);
  await h.wait(900);
}
/** Writes into the letters or a field by its name, and lets it go. */
export async function write(h, label, text) {
  const field = h.page.getByLabel(label, { exact: true }).last();
  await field.fill(text);
  await field.blur();
  await h.wait(250);
}
export const slider = (h, name) => h.page.getByRole('slider', { name }).last();
/** What a guest reads on the page of the venue, drawn by the guest's own screen. */
export async function guestSees(h) {
  await h.page.getByText('Podgląd', { exact: true }).last().evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.tap(h.page.getByText('Podgląd', { exact: true }).last());
  await h.wait(1300);
  const text = await h.page.locator('.b-preview-room').innerText();
  await back(h);
  return text.replace(/\s+/g, ' ');
}
