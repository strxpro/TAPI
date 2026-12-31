import { mkdirSync, readFileSync } from 'node:fs';
import { test } from './harness.mjs';
import { call, expect, phone, signIn, top, venue } from './lokal/lib.mjs';

/** TAPI_SHOTS=<folder>: pictures to look at. */
const SHOTS = process.env.TAPI_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const picture = async (h, name) => { if (SHOTS) await h.page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const tile = (h) => top(h).locator('[data-part=google] button');
const REAL = 'v-zamkowa';

const small = { width: 360, height: 640 };
for (const [name, options] of [['jasno', {}], ['ciemno-360', { theme: 'dark', ...small }], ['wlosko-duze', { locale: 'it', ...small }], ['spokojnie', { reducedMotion: true }]]) {
  test(`G-GOOGLE-01 guzik na prawdziwym lokalu otwiera jego wizytówkę (${name})`, { ...phone, ...options }, async (h) => {
    await venue(h, REAL);
    if (name === 'wlosko-duze') await h.page.addStyleTag({ content: ':root { font-size: 130% !important }' });
    await expect(tile(h)).toHaveCount(1);
    await tile(h).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await h.wait(180);
    await picture(h, `1-${name}-w-ruchu`);
    await h.wait(900);
    await picture(h, `1-${name}`);
    await h.tap(tile(h));
    await expect.poll(() => h.calls('open.url').length).toBe(1);
    const url = new URL(h.calls('open.url')[0].params.url);
    expect([url.origin + url.pathname, url.searchParams.get('api')]).toEqual(['https://www.google.com/maps/search/', '1']);
    expect(url.searchParams.get('query')).toMatch(/Zamkowa.*Skoczów/);
  });
}

test('G-GOOGLE-02 zmyślony lokal z pokazu nie udaje, że jest w Google', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect(top(h).locator('[data-part=address]')).toHaveCount(1);
  await expect(tile(h)).toHaveCount(0);
});

/* ── the page where Google draws: assets/google/, with a stand-in for the script of Google ── */

const file = (name) => ({ status: 200, contentType: name.endsWith('.js') ? 'text/javascript' : 'text/html', body: readFileSync(new URL(`../../assets/google/${name}`, import.meta.url)) });
/** Draws grey boxes with the name of each part: no numbers, so nobody takes the picture for a real rating. */
const standIn = (body) => `
  window.google = { maps: { importLibrary: () => Promise.resolve() } };
  customElements.define('gmp-place-details', class extends HTMLElement { connectedCallback() { ${body} } });
  tapiReady();`;
const DRAWS = `for (const el of this.children) { if (el.localName.endsWith('request')) continue; el.style.cssText = 'display:grid;place-items:center;height:110px;margin:8px;border:2px dashed gray;font:16px sans-serif'; el.textContent = 'tu Google rysuje: ' + el.localName; }
  this.dispatchEvent(new Event('gmp-load'));`;
const outside = (script, asked = []) => (url) => {
  asked.push(url);
  if (url.startsWith('https://tapi-pokaz.vercel.app/google/')) return file(new URL(url).pathname.split('/').pop());
  return url.startsWith('https://maps.googleapis.com/') && script ? { status: 200, contentType: 'text/javascript', body: standIn(script) } : undefined;
};
const talk = (h, message) => h.page.evaluate((note) => new Promise((done) => {
  const frame = Object.assign(document.createElement('iframe'), { src: 'https://tapi-pokaz.vercel.app/google/index.html' });
  const heard = [];
  addEventListener('message', ({ data, source }) => { if (source === frame.contentWindow) heard.push(data); });
  frame.onload = () => { frame.contentWindow.postMessage(note, 'https://tapi-pokaz.vercel.app'); setTimeout(() => done(heard), 700); };
  document.body.append(frame);
}), message);
const NOTE = { 'tapi-google': 'show', key: 'AIza_test_key_0001', placeId: 'ChIJ_test-place_0001', locale: 'pl', dark: false };

const drawn = [];
test('G-GOOGLE-03 strona Google rysuje kartę tego miejsca, o które prosi aplikacja', { ...phone, network: outside(DRAWS, drawn) }, async (h) => {
  const heard = await talk(h, NOTE);
  expect(heard[0]).toEqual({ 'tapi-google': 'ready' });
  expect(heard.some((note) => note['tapi-google'] === 'shown' && note.height > 300)).toBe(true);
  const script = new URL(drawn.find((url) => url.startsWith('https://maps.googleapis.com/')));
  expect([script.searchParams.get('key'), script.searchParams.get('language')]).toEqual([NOTE.key, 'pl']);
  const place = h.page.frames().find((frame) => frame.url().includes('/google/')).locator('gmp-place-details-place-request');
  expect(await place.getAttribute('place')).toBe(NOTE.placeId);
});

for (const [name, change] of [['numer', { placeId: '"><img src=x onerror=alert(1)>' }], ['klucz', { key: 'a&callback=alert' }], ['język', { locale: 'xx' }], ['brak klucza', { key: undefined }]]) {
  const asked = [];
  test(`G-GOOGLE-04 śmieć w wiadomości nie dochodzi do Google (${name})`, { ...phone, network: outside(DRAWS, asked) }, async (h) => {
    expect((await talk(h, { ...NOTE, ...change })).at(-1)).toEqual({ 'tapi-google': 'failed' });
    expect(asked.filter((url) => url.includes('googleapis'))).toEqual([]);
  });
}

test('G-GOOGLE-05 zły klucz: strona mówi, że się nie udało', { ...phone, network: outside(`this.dispatchEvent(new Event('gmp-error'));`) }, async (h) => {
  expect((await talk(h, NOTE)).at(-1)).toEqual({ 'tapi-google': 'failed' });
});

test('G-GOOGLE-06 włączone, a Google nic nie daje: zostaje droga do Google Maps i nic się nie psuje', phone, async (h) => {
  await signIn(h, 'szefowa@example.org', 'Szefowa');
  const flag = await call(h, 'admin.flags.set', { key: 'google', on: true });
  expect(flag.code).toBe(undefined);
  await venue(h, REAL);
  await expect(tile(h)).toContainText('Pokazuje Google');
  await h.tap(tile(h));
  const paper = h.page.locator('.l-googlesheet');
  await expect(paper).toContainText('Google teraz milczy', { timeout: 11_000 });
  await h.wait(700);
  await picture(h, '3-google-milczy');
  await h.tap(paper.getByRole('button', { name: /Otwórz Google/ }));
  await expect.poll(() => h.calls('open.url').length).toBe(1);
});
