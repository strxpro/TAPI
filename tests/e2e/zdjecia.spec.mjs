/** The photographs of the places on our list: one lives in the app, the others come from the net and are signed. */
import { existsSync, readFileSync } from 'node:fs';
import { check, expect, go, place, top } from './journeys/lib.mjs';

const FOTO = 'https://tapi-pokaz.vercel.app/foto/';
const file = (url) => new URL(`../../assets/foto/${url.slice(FOTO.length)}`, import.meta.url);
const net = (url) => (url.startsWith(FOTO) && existsSync(file(url)) ? { body: readFileSync(file(url)), contentType: 'image/avif' } : undefined);
const calm = { world: 'guest', reducedMotion: 'reduce' };

const venueOf = (h, slug) => h.page.evaluate((one) => globalThis.__shell.data.call('venues.get', { slug: one }), slug);
/** The bytes of a photograph have come and the browser could read them. */
const drawn = (images) => images.evaluateAll((all) => all.map((one) => one.complete && one.naturalWidth > 0));

check('galeria: pierwsze zdjęcie jest w aplikacji, następne z sieci, przy każdym autor i licencja', { ...calm, network: net }, async (h) => {
  const venue = await venueOf(h, 'kino-pod-baranami');
  await go(h, 'guest.photos', { venueId: venue.id });
  const at = top(h).locator('.l-at');
  await expect(at).toContainText(/Zdjęcie\s1\sz\s4/);
  await expect(at.locator('a')).toContainText(/^fot\. .+, CC BY/);
  await expect(at.locator('a')).toHaveAttribute('href', /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  await h.drag(top(h).locator('.l-reel'), [-190, 0], { ms: 120 });
  await expect(at).toContainText(/Zdjęcie\s2\sz\s4/);
  // A browser may take a tap right after a flick for the end of the flick.
  await h.wait(700);
  await h.tap(top(h).locator('.l-pips button').last());
  await expect(at).toContainText('zdjęcie poglądowe');
  // Only this one and its neighbours are in the memory of the phone.
  await expect.poll(async () => (await drawn(top(h).locator('.l-reel img'))).filter(Boolean).length).toBe(2);
  expect(await top(h).locator('.l-reel img').count()).toBe(2);
  expect(new Set(h.requests.filter((url) => url.startsWith(FOTO))).size).toBe(3);
  await h.tap(at.locator('a'));
  await expect.poll(() => h.calls('open.url').at(-1)?.params?.url ?? h.calls('open.url').at(-1)?.url).toMatch(/^https:\/\/www\.pexels\.com\//);
  expect(await place(h)).toBe('guest.photos');
});

for (const [name, options] of [['bez sieci', { offline: true }], ['gdy adres ze zdjęciami nie odpowiada', {}]]) {
  check(`galeria ${name}: zostaje zdjęcie główne, a danie ma swoją wyciętą rzecz`, { ...calm, ...options }, async (h) => {
    const venue = await venueOf(h, 'da-gianni');
    expect(venue.photos.length).toBeGreaterThan(3);
    await go(h, 'guest.menu', { venueId: venue.id });
    await h.wait(1_200);
    await expect(top(h).locator(`img[src^="${FOTO}"]`)).toHaveCount(0);
    expect(await top(h).locator('img, svg').count()).toBeGreaterThan(5);
    await go(h, 'guest.photos', { venueId: venue.id });
    await expect(top(h).locator('.l-reel > div')).toHaveCount(1);
    expect(await drawn(top(h).locator('.l-reel img'))).toContain(true);
    await expect(top(h).locator('.l-at a')).toContainText('fot.');
  });
}
