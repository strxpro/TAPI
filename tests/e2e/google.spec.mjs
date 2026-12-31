import { mkdirSync } from 'node:fs';
import { test } from './harness.mjs';
import { expect, phone, top, venue } from './lokal/lib.mjs';

/** TAPI_SHOTS=<folder>: pictures to look at. */
const SHOTS = process.env.TAPI_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const picture = async (h, name) => { if (SHOTS) await h.page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const tile = (h) => top(h).locator('[data-part=google] button');
const REAL = 'v-zamkowa';

const small = { width: 360, height: 640 };
for (const [name, options, id] of [['jasno', {}, REAL], ['ciemno-360', { theme: 'dark', ...small }, REAL], ['wlosko-duze', { locale: 'it', storage: { __big: '1' } }, REAL], ['spokojnie', { reducedMotion: true }, REAL]]) {
  test(`G-GOOGLE-01 guzik na prawdziwym lokalu otwiera jego wizytówkę (${name})`, { ...phone, ...options }, async (h) => {
    await venue(h, id);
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
