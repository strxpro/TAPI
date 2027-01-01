/** A film in a story: from the phone of the venue to the screen of a guest. */
import { readFileSync } from 'node:fs';
import { faults, part, phone, press, tab, write } from './biz-lokal/phone.mjs';
import { expect, test } from './harness.mjs';

/** 24 s, standing, with sound: longer than a story takes. */
export const FILM = readFileSync(new URL('../media/film.mp4', import.meta.url));
const shots = process.env.TAPI_FILM_SHOTS;
export const shot = async (h, name) => { if (shots) await h.page.screenshot({ path: `${shots}/${name}.png` }); };

/** The phone hands the film over in pieces, as src/native/film.ts does. */
export const withFilm = (bytes = FILM) => ({
  'film.get': { status: 'film', id: 'film-1', bytes: bytes.length, mime: 'video/mp4' },
  'film.part': ({ at, length }) => ({ base64: bytes.subarray(at, at + length).toString('base64') }),
  'film.drop': null,
});
const time = (h, at = 'video') => h.page.locator(at).last().evaluate((it) => it.currentTime);
const pull = async (h, name, dx) => {
  const finger = await h.finger(h.page.getByRole('slider', { name }));
  await finger.move(dx, 0, 260);
  await shot(h, `ciecie-${dx}`);
  await finger.up();
  await h.wait(300);
};
async function chosen(options) {
  const h = await phone(options);
  await tab(h, 'Oferty');
  await part(h, 'story-new');
  await press(h, 'Z galerii', 1800);
  return h;
}

test('[B-RELACJE-06] firma wybiera film, przycina, wysyła, przerywa, ponawia, a po publikacji go ogląda', async () => {
  const h = await chosen({ native: withFilm() });
  const slider = (name) => h.page.getByRole('slider', { name });
  await expect(slider('Koniec filmu')).toHaveAttribute('aria-valuenow', '15');
  await expect(h.page.getByText('z 24 s')).toBeVisible();
  expect(await time(h)).toBeGreaterThan(0);
  await shot(h, 'firma-przycinanie');
  await pull(h, 'Początek filmu', 60);
  const from = Number(await slider('Początek filmu').getAttribute('aria-valuenow'));
  expect(from).toBeGreaterThan(2);
  await expect(slider('Koniec filmu')).toHaveAttribute('aria-valuenow', '15');
  // The part never gets longer than a story: the other edge holds it.
  await pull(h, 'Koniec filmu', 200);
  expect(Number(await slider('Koniec filmu').getAttribute('aria-valuenow'))).toBeCloseTo(from + 15, 0);
  await write(h, 'Jedno zdanie', 'Kapela już się stroi');

  await faults(h, { 'media.upload': { code: 'offline', times: 1 } });
  await press(h, 'Opublikuj relację', 100);
  await expect(h.page.getByRole('button', { name: /^Przerwij, \d+%$/ })).toBeVisible();
  await expect(h.page.getByRole('alert')).toContainText('Film nie doszedł', { timeout: 20_000 });
  await shot(h, 'firma-brak-sieci');
  await press(h, 'Spróbuj ponownie', 100);
  await expect(h.page.getByRole('heading', { name: 'Goście już ją widzą' })).toBeVisible({ timeout: 20_000 });
  await h.wait(900);
  await expect.poll(() => time(h)).toBeGreaterThan(0.2);
  await shot(h, 'firma-poszlo');
  const seconds = await h.page.locator('video').last().evaluate((it) => it.duration);
  expect(seconds).toBeGreaterThan(14.5);
  expect(seconds).toBeLessThan(15.6);
  // Megabytes do not go into the notes of the phone.
  expect(Math.max(0, ...h.calls('storage.set').map(({ params }) => (params.value ?? '').length))).toBeLessThan(400_000);
  expect(h.calls('film.drop').length).toBe(1);
  await h.close();
});

test('[B-RELACJE-06] przerwane wysyłanie zostawia film na miejscu', async () => {
  const h = await chosen({ native: withFilm() });
  await faults(h, { 'media.upload': { delayMs: 6_000 } });
  await press(h, 'Opublikuj relację', 700);
  await expect(h.page.getByRole('progressbar', { name: 'Wysyłam' })).toBeVisible();
  await shot(h, 'firma-procenty');
  await h.tap(h.page.getByRole('button', { name: /^Przerwij/ }));
  await expect(h.page.getByRole('button', { name: 'Opublikuj relację' })).toBeVisible();
  await expect(h.page.getByRole('slider', { name: 'Koniec filmu' })).toBeVisible();
  await expect(h.page.getByRole('alert')).toHaveCount(0);
  await h.close();
});

test('[B-RELACJE-06] film za długi, nie do otwarcia i brak zgody na aparat mówią, co dalej', async () => {
  const native = withFilm();
  const h = await chosen({ native: { ...native, 'film.get': { status: 'too_long' } } });
  await expect(h.page.getByRole('alert')).toContainText('do 90 s');
  await h.close();
  const bad = await chosen({ native: withFilm(Buffer.from('to nie jest film')) });
  await expect(bad.page.getByRole('alert')).toContainText('Tego filmu nie otworzymy');
  await bad.close();
  const shut = await phone({ native: { ...native, 'film.get': { status: 'denied', permission: 'blocked' } } });
  await tab(shut, 'Oferty');
  await part(shut, 'story-new');
  await press(shut, 'Nagraj film, do 15 s');
  await press(shut, 'Otwórz ustawienia');
  await shut.close();
});

/* ── the guest ── */

const asset = (name) => readFileSync(new URL(`../../assets/foto/film/${name}`, import.meta.url));
/** A Tuesday, 14:00 in Kraków: two of the sample stories are films. */
const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const films = (url) => {
  const name = /\/foto\/film\/([\w-]+\.mp4)$/.exec(url)?.[1];
  return name && { contentType: 'video/mp4', headers: { 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' }, body: asset(name) };
};
const bar = (h) => h.page.locator('.s-bars b').first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
const who = (h) => h.page.locator('.s-who b');
async function watch(h, venue) {
  const one = h.page.locator('#stories .or-one', { hasText: venue }).first();
  await expect(one).toBeVisible();
  await h.wait(1500);
  await one.evaluate((el) => el.scrollIntoView({ inline: 'center', block: 'nearest' }));
  await h.wait(300);
  await h.tap(one);
  await expect(who(h)).toHaveText(venue);
}
const LOUD = 'Łomot';
const playing = (h) => expect.poll(() => time(h, '.s-film')).toBeGreaterThan(0.4);

test('[G-RELACJE-07] film: rusza po cichu, pasek idzie z filmem, palec go zatrzymuje, guzik włącza dźwięk', { ...city, network: films }, async (h) => {
  await watch(h, LOUD);
  await playing(h);
  const film = h.page.locator('.s-film');
  expect(await film.evaluate((it) => it.muted)).toBe(true);
  // One moment, asked together: the bar is the film.
  const both = await h.page.evaluate(() => {
    const it = document.querySelector('.s-film');
    return [it.currentTime / it.duration, new DOMMatrix(getComputedStyle(document.querySelector('.s-bars b')).transform).a];
  });
  expect(Math.abs(both[0] - both[1])).toBeLessThan(0.06);
  await shot(h, 'gosc-film');
  const finger = await h.finger({ x: 195, y: 380 });
  await h.wait(450);
  const held = await time(h, '.s-film');
  await h.wait(500);
  expect(Math.abs((await time(h, '.s-film')) - held)).toBeLessThan(0.05);
  await finger.up();
  await expect.poll(() => time(h, '.s-film')).toBeGreaterThan(held + 0.1);
  await h.tap(h.page.getByRole('button', { name: 'Włącz dźwięk' }));
  await expect(h.page.getByRole('button', { name: 'Wycisz' })).toBeVisible();
  expect(await film.evaluate((it) => it.muted)).toBe(false);
  await shot(h, 'gosc-dzwiek');
  await h.tap(h.page.getByRole('button', { name: 'Zatrzymaj' }));
  await expect.poll(() => film.evaluate((it) => it.paused)).toBe(true);
});

test('[G-RELACJE-07] bez sieci film jest zdjęciem i relacja idzie dalej', city, async (h) => {
  await watch(h, LOUD);
  await expect.poll(() => bar(h), { timeout: 9_000 }).toBeGreaterThan(0.05);
  await expect(h.page.locator('.s-film')).toHaveCount(0);
  await expect(h.page.locator('.s-pane[data-at=now] .k-photo')).toBeVisible();
  await expect(h.page.getByRole('button', { name: 'Włącz dźwięk' })).toHaveCount(0);
});
