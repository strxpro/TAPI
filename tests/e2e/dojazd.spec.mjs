/** „Jak tam dotrzesz?” and the guide: what is thrown where, what is said without the place of the phone, and the way with it. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, test } from './harness.mjs';

const view = process.env.TAPI_DOJAZD_VIEW ?? join(ARTIFACTS, `dojazd-${process.pid}.html`);
if (!process.env.TAPI_DOJAZD_VIEW) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/dojazd/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}
process.env.TAPI_LOKAL_VIEW = view;
const { call, expect, phone, screenName, sheet, signIn, show, top, venue } = await import('./lokal/lib.mjs');

const ZORZYK = { lat: 50.05093, lng: 19.94655, name: 'Zorzyk', distanceM: null };
const way = (h) => h.page.locator('[data-sheet=way]');
const thing = (h, name) => way(h).getByRole('radio', { name });
const button = (h, name) => h.page.getByRole('button', { name, exact: true }).last();
const guide = (h) => top(h).locator('.gd');
const at = async (h) => Number(await guide(h).getByRole('slider').getAttribute('aria-valuenow'));
/** A phone that is where the test puts it. */
const walker = (lat, lng) => {
  const place = { lat, lng };
  return { place, native: { 'location.permission': 'granted', 'location.get': () => ({ status: 'ok', ...place, accuracyM: 8, at: new Date().toISOString() }) } };
};

test('Trasa z lokalu: cztery rzeczy na drodze, minuty tylko tam, gdzie je liczymy', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).getByRole('button', { name: 'Trasa' }));
  await expect(way(h).getByRole('heading', { name: 'Jak tam dotrzesz?' })).toBeVisible();
  await expect(way(h).getByRole('radio')).toHaveCount(4);
  await expect(thing(h, /^Pieszo, ok\. 1[0-9] min/)).toBeVisible();
  await expect(thing(h, /^Rower, ok\. [3-6] min/)).toBeVisible();
  // Nobody knows where the phone is, and that is said.
  await expect(way(h)).toContainText(/od\sśrodka\smiasta/);
  for (const name of ['Auto', 'Tramwaj']) {
    await h.tap(thing(h, new RegExp(`^${name}, w mapach`)));
    await expect(way(h).getByRole('button', { name: 'Prowadź w TAPI' })).toHaveCount(0);
    await expect(way(h).locator('.dj-say')).toContainText('znają mapy');
  }
  await h.tap(thing(h, /^Rower/));
  await expect(way(h).getByRole('button', { name: 'Prowadź w TAPI' })).toBeVisible();
});

test('rzecz puszczona w pół drogi wraca, a rzucona w pole prowadzi', phone, async (h) => {
  await sheet(h, 'way', ZORZYK);
  await h.wait(900);
  const hole = await way(h).getByRole('button', { name: 'Prowadź w TAPI' }).boundingBox();
  const bike = await thing(h, /^Rower/).boundingBox();
  const from = { x: bike.x + bike.width / 2, y: bike.y + 40 };
  const short = await h.finger(from);
  await short.move(10, 40, 200);
  await short.up();
  await h.wait(700);
  await expect(way(h)).toBeVisible();
  await expect(thing(h, /^Rower/)).toHaveAttribute('aria-checked', 'true');
  const shoe = await h.finger(from);
  await shoe.move(hole.x + hole.width / 2 - from.x, hole.y + hole.height / 2 - from.y, 320);
  await expect(way(h).locator('[data-takes]')).toHaveCount(1);
  await shoe.up();
  await expect.poll(() => screenName(h)).toBe('guest.guide');
  await expect(guide(h).getByRole('radio', { name: 'Prowadź rowerem' })).toHaveAttribute('aria-checked', 'true');
});

test('inne mapy: wybór, adres opisany przez twórcę i pamięć ostatniego', phone, async (h) => {
  await sheet(h, 'way', ZORZYK);
  await h.wait(600);
  await h.tap(way(h).getByRole('button', { name: 'Otwórz w mapach' }));
  await expect(way(h).getByRole('button', { name: 'Otwórz w Mapach Apple' })).toBeVisible();
  // Waze leads cars only.
  await expect(way(h).getByRole('button', { name: 'Otwórz w Waze' })).toHaveCount(0);
  await h.tap(way(h).getByRole('button', { name: 'Otwórz w Mapach Google' }));
  await expect.poll(() => h.calls('open.url').length).toBe(1);
  expect(h.calls('open.url')[0].params.url).toBe('https://www.google.com/maps/dir/?api=1&destination=50.050930%2C19.946550&travelmode=walking');
  await expect(way(h)).toHaveCount(0);
  await sheet(h, 'way', ZORZYK);
  await expect(way(h).getByRole('button', { name: 'Otwórz w Mapach Google' })).toBeVisible();
  await h.tap(way(h).getByRole('button', { name: 'Inne mapy' }));
  await expect(way(h).getByRole('button', { name: 'Otwórz w Mapach Apple' })).toBeVisible();
});

test('mapy, które się nie otworzą, mówią to i arkusz zostaje', { ...phone, native: { 'open.url': () => { throw new Error('nie'); } } }, async (h) => {
  await sheet(h, 'way', ZORZYK);
  await h.wait(600);
  await h.tap(thing(h, /^Rower/));
  await h.wait(300);
  await h.tap(way(h).getByRole('button', { name: 'Otwórz w Mapach Google' }));
  await expect(h.page.getByText('Mapy się nie otworzyły. Spróbuj jeszcze raz.')).toBeVisible();
  await expect(way(h)).toBeVisible();
});

test('bez lokalizacji to podgląd: palec ciągnie miasto, pasek przenosi, na końcu jest cel', phone, async (h) => {
  await show(h, 'guest.guide', { ...ZORZYK, mode: 'walk' });
  await expect(guide(h).locator('.gd-scene[data-in]')).toHaveCount(1);
  // Nobody knows where the guest is: no hour and no turns to follow, one button that changes it.
  await expect(guide(h).locator('.gd-words')).toContainText(/Podgląd trasy\s*od środka miasta/);
  await expect(guide(h)).not.toContainText(/w\s(lewo|prawo)|\d:\d\d/);
  await expect(button(h, 'Licz ode mnie')).toBeVisible();
  await h.wait(1600);
  const before = await at(h);
  const finger = await h.finger({ x: 200, y: 440 });
  await finger.move(0, 180, 300);
  await finger.move(0, 0, 200);
  await expect.poll(() => at(h)).toBeGreaterThan(before + 3);
  await finger.up();
  const road = await guide(h).getByRole('slider').boundingBox();
  await h.page.touchscreen.tap(road.x + road.width - 8, road.y + road.height / 2);
  await expect(guide(h).getByText('To tutaj')).toBeVisible();
  await h.tap(button(h, 'Jeszcze raz'));
  await expect.poll(() => at(h)).toBeLessThan(5);
  await h.tap(button(h, 'Zakończ'));
  await expect.poll(() => screenName(h)).toBe('guest.city');
});

const me = walker(50.0565, 19.9415);
test('z lokalizacją: idzie razem ze mną, liczy nową trasę i kończy się pod drzwiami', { ...phone, native: me.native }, async (h) => {
  await show(h, 'guest.guide', { ...ZORZYK, mode: 'walk', venueId: 'v-zorzyk' });
  await expect(guide(h).getByRole('button', { name: 'Prowadź mnie' })).toHaveCount(0);
  await expect(guide(h).locator('.gd-facts b')).toHaveText(/1[0-9]\s?min/);
  Object.assign(me.place, { lat: 50.0543, lng: 19.943 });
  await expect.poll(() => at(h), { timeout: 9000 }).toBeGreaterThan(20);
  // Far beside the ribbon: another way, from here.
  Object.assign(me.place, { lat: 50.0531, lng: 19.945 });
  await expect(guide(h)).toContainText('Nowa trasa', { timeout: 9000 });
  Object.assign(me.place, { lat: 50.05105, lng: 19.9465 });
  await expect(guide(h).getByText('Jesteś!')).toBeVisible({ timeout: 9000 });
  await h.tap(button(h, 'Stuknij w stojak'));
  await expect.poll(() => screenName(h)).toBe('guest.tap');
});

test('do znajomego: jego twarz w pinezce i „Daj znać” jednym ruchem', phone, async (h) => {
  await signIn(h);
  const { value } = await call(h, 'friends.here');
  const [one] = value.friends;
  await sheet(h, 'way', { lat: one.lat, lng: one.lng, name: one.venue?.name ?? 'Na mapie', distanceM: null, person: { id: one.person.id, name: one.person.name } });
  await h.wait(700);
  await expect(way(h).locator('.dj-goal .k-person')).toBeVisible();
  await h.tap(way(h).getByRole('button', { name: /^Daj znać: będę o \d+:\d\d$/ }));
  await expect(way(h).getByRole('status')).toContainText(new RegExp(`^${one.person.name} wie: \\d+:\\d\\d$`));
});

test('mały telefon, duże litery i mniej ruchu: oba pola pod palcem', { ...phone, width: 360, height: 640, locale: 'it', reducedMotion: true, safeArea: { top: 24, bottom: 0 } }, async (h) => {
  await h.page.addStyleTag({ content: ':root { font-size: 130% !important }' });
  await sheet(h, 'way', { ...ZORZYK, name: 'Restauracja pod Bardzo Długą Nazwą na Kazimierzu' });
  await h.wait(500);
  await expect(way(h).getByRole('button', { name: 'Apri nelle mappe' })).toBeInViewport({ ratio: 0.9 });
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await h.tap(way(h).getByRole('button', { name: 'Guidami in TAPI' }));
  // Asked once, before the way begins.
  await h.tap(button(h, 'Più tardi'));
  await expect.poll(() => screenName(h)).toBe('guest.guide');
  await expect(guide(h).locator('.gd-words')).toContainText('Anteprima');
});
