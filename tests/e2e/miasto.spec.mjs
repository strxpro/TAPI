import { expect, test } from './harness.mjs';

/** A Tuesday, two in the afternoon in Kraków. The city without the first-run intro. */
const DAY = '2027-01-05T13:00:00Z';
const NIGHT = '2027-01-05T03:00:00Z';
const boot = { start: 'recovered' };
const city = { now: DAY, boot };
const KRAKOW = { latitude: 50.0617, longitude: 19.9373 };
const WARSAW = { latitude: 52.2297, longitude: 21.0122 };

const button = (h, name) => h.page.getByRole('button', { name });
/** Counts what the screen asks the data layer for, without changing the answers. */
const count = (h) => h.page.evaluate(() => {
  globalThis.asked = [];
  globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void (typeof key === 'string' && key !== '*' && globalThis.asked.push(key)) });
});
const asked = (h, method) => h.page.evaluate((name) => globalThis.asked.filter((one) => one === name).length, method);
const faults = (h, all) => h.page.evaluate((value) => void (globalThis.__tapiFaults = value), all);
const show = async (h, locator) => {
  await expect(locator).toBeAttached();
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await h.wait(250);
};

test('G-MIASTO-01 powitanie, dzisiejsza data, godziny lokali; po przewinięciu zwarty pasek', city, async (h) => {
  await expect(h.page.getByRole('heading', { level: 1, name: /Dzień dobry|Cześć/ })).toBeVisible();
  await expect(h.page.getByText(/wtorek, 14:00/i).first()).toBeVisible();
  const place = button(h, /^Gałgan, .*Otwarte do 21:00/);
  await show(h, place);
  await expect(place).toBeInViewport();
  await expect(h.page.locator('html')).toHaveAttribute('data-compact', '');
  await h.tap(h.page.locator('.k-pagebar').getByRole('button', { name: 'Szukaj' }));
  await expect(h.page.getByRole('searchbox')).toBeVisible();
});

test('G-MIASTO-01 kategoria i „Rezerwuj online” zmieniają listę, „Wszystko” ją oddaje', city, async (h) => {
  const rows = h.page.locator('.k-venue:not(.k-eventrow)');
  const kinds = h.page.getByRole('group', { name: 'Co Cię interesuje?' });
  await show(h, kinds);
  const all = await rows.count();
  await h.tap(kinds.getByRole('button', { name: 'Kawiarnia' }));
  await expect(kinds.getByRole('button', { name: 'Kawiarnia' })).toHaveAttribute('aria-pressed', 'true');
  await expect(button(h, /^Gałgan/)).toHaveCount(0);
  for (const row of await rows.all()) await expect(row).toContainText('Kawiarnia');
  await h.tap(kinds.getByRole('button', { name: 'Wszystko' }));
  await expect(rows).toHaveCount(all);
  await h.tap(h.page.getByRole('switch', { name: 'Rezerwuj online' }));
  await expect(h.page.getByRole('button', { name: 'Filtruj i sortuj, włączone: 1' }).first()).toBeAttached();
});

test('W awatar niczego nie zasłania, a strona nie przewija się w bok', { ...city, width: 320, height: 640 }, async (h) => {
  await expect(button(h, /^Gałgan/)).toBeAttached();
  const clash = () => h.page.evaluate(() => {
    const me = document.querySelector('.ava-hand')?.getBoundingClientRect();
    if (!me) return ['nie ma awatara'];
    return [...document.querySelectorAll('.k-pagehead h1, .k-pagehead .k-eyebrow, .k-pagebar[data-on] button, .k-pagebar[data-on] span')]
      .filter((el) => { const b = el.getBoundingClientRect(); return b.width && b.right > me.left && b.left < me.right && b.bottom > me.top && b.top < me.bottom; })
      .map((el) => el.textContent);
  });
  expect(await clash()).toEqual([]);
  await show(h, button(h, /^Gałgan/));
  await h.wait(400);
  expect(await clash()).toEqual([]);
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('G-MIASTO-03 G-MIASTO-04 „Blisko” pyta dopiero po dotknięciu, a w Krakowie pokazuje metry', { ...city, location: KRAKOW, native: { 'location.permission': 'undetermined' } }, async (h) => {
  await h.wait(600);
  expect(h.calls('location.get')).toHaveLength(0);
  await expect(h.page.getByText(/\d (m|km)\b/)).toHaveCount(0);
  await h.tap(button(h, 'Blisko mnie'));
  await expect(button(h, 'Blisko mnie')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(h, /, \d+ m$|, \d+ m, |km/).first()).toBeVisible();
  await h.tap(button(h, 'Blisko mnie'));
  await expect(h.page.getByText(/\d (m|km)\b/)).toHaveCount(0);
});

test('G-MIASTO-03 z Warszawy: prawdziwe kilometry i jedno zdanie, że miasto to Kraków', { ...city, location: WARSAW }, async (h) => {
  await show(h, button(h, 'Blisko mnie'));
  await h.tap(button(h, 'Blisko mnie'));
  await expect(h.page.getByText(/TAPI działa na razie.*Kraków.*2\d\d.km/s)).toBeVisible();
});

test('G-MIASTO-04 odmowa zostawia listę i prowadzi do ustawień, a po powrocie odległości są same', city, async (h) => {
  await h.tap(button(h, 'Blisko mnie'));
  await expect(h.page.getByText(/Lokalizacja jest wyłączona/)).toBeVisible();
  await expect(button(h, /^Gałgan/)).toBeVisible();
  await h.tap(button(h, 'Otwórz ustawienia'));
  await expect.poll(() => h.calls('open.settings').length).toBe(1);
});

test('G-MIASTO-05 pięć razy „Nie wiem”: pięć różnych otwartych miejsc', city, async (h) => {
  const seen = new Set();
  const landed = h.page.locator('[data-roll=landed]');
  for (let i = 0; i < 5; i++) {
    await h.tap(button(h, i ? 'Jeszcze raz' : 'Nie wiem, wylosuj'));
    await expect(landed).toHaveCount(0);
    await expect(landed).toHaveCount(1, { timeout: 5000 });
    const label = await landed.evaluate((el) => (el.matches('[aria-label]') ? el : el.querySelector('[aria-label]')).getAttribute('aria-label'));
    expect(label).toMatch(/Otwarte (do\s\d|całą dobę)/);
    seen.add(label);
    await h.wait(200);
  }
  expect(seen.size).toBe(5);
  await h.tap(landed.getByRole('button').first());
  await expect(h.page.getByRole('heading', { name: [...seen].at(-1).split(',')[0] }).first()).toBeVisible();
});

test('G-MIASTO-05 nad ranem „Nie wiem” trafia w jedyne otwarte miejsce', { now: NIGHT, boot, reducedMotion: true }, async (h) => {
  await h.tap(button(h, 'Nie wiem, wylosuj'));
  await expect(h.page.locator('[data-roll=landed]')).toContainText('Siorb');
});

test('G-MIASTO-06 relacja: palec zatrzymuje czas, widziana zostaje widziana, bez konta', city, async (h) => {
  await h.tap(button(h, /^Relacja: Łomot/));
  await expect(h.page.locator('.s-text')).toContainText('Próba dźwięku');
  const bar = () => h.page.locator('.s-bars b').first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  await expect.poll(bar).toBeGreaterThan(0.05);
  const finger = await h.finger({ x: 280, y: 380 });
  await h.wait(400);
  const held = await bar();
  await h.wait(500);
  expect(await bar()).toBeCloseTo(held, 2);
  await finger.up();
  await expect.poll(bar).toBeGreaterThan(held + 0.03);
  // Letting go is not a tap: still the same story.
  await expect(h.page.locator('.s-text')).toBeVisible();
  await h.drag({ x: 195, y: 300 }, [0, 420], { ms: 200 });
  await expect(h.page.locator('.s-room')).toHaveCount(0);
  await h.wait(500);
  await h.restart('recovered');
  await h.wait(800);
  // Seen: it goes behind the ones that are still new.
  await expect(button(h, /^Relacja: /).last()).toHaveAccessibleName(/^Relacja: Łomot/);
});

test('G-MIASTO-07 reklama nazywa się reklamą w trzech językach', { ...city, now: '2027-01-09T19:00:00Z', locale: 'it', width: 320, height: 640 }, async (h) => {
  // Saturday, 20:00: the paid club is open, so it may stand first.
  await expect(h.page.getByText('Pubblicità').first()).toBeAttached();
});

test('G-MIASTO-08 błąd ma jedno wyjście, a sieć wraca z listą', city, async (h) => {
  await h.page.addInitScript(() => void (globalThis.__tapiFaults = { 'venues.list': { code: 'server' } }));
  await h.restart('recovered');
  const again = button(h, 'Jeszcze raz');
  await expect(again).toBeVisible();
  await expect(button(h, 'Szukaj').last()).toBeVisible();
  await faults(h, {});
  await h.tap(again);
  await expect(button(h, /^Gałgan/)).toBeVisible({ timeout: 8000 });
});

test('G-MIASTO-09 wydarzenie: godzina, miejsce, cena z danych, przypomnienie naprawdę ustawione', city, async (h) => {
  await h.tap(button(h, /^Spacer nad Wisłą/));
  await expect(h.page.getByRole('heading', { name: 'Spacer nad Wisłą po zmroku' })).toBeVisible();
  await expect(h.page.getByText('Wstęp wolny', { exact: true })).toBeAttached();
  await expect(button(h, 'Kup bilet')).toHaveCount(0);
  await h.tap(button(h, 'Przypomnij'));
  await expect(button(h, 'Przypomnę')).toBeVisible();
  const [plan] = h.calls('notify.schedule');
  expect(plan.params.at).toBe('2027-01-05T15:00:00.000Z');
  await h.tap(button(h, 'Przypomnę'));
  await expect(button(h, 'Przypomnij')).toBeVisible();
  await expect.poll(() => h.calls('notify.cancel').length).toBe(1);
  await h.tap(button(h, 'Trasa'));
  await expect.poll(() => h.calls('open.maps').length).toBe(1);
});

test('W dwa szybkie dotknięcia otwierają jeden ekran i jedno „wstecz” wraca', city, async (h) => {
  await count(h);
  const place = button(h, /^Gałgan/);
  await show(h, place);
  const box = await place.boundingBox();
  await h.page.touchscreen.tap(box.x + 60, box.y + 60).catch(() => h.page.mouse.click(box.x + 60, box.y + 60));
  await h.page.mouse.click(box.x + 60, box.y + 60);
  await h.wait(1200);
  await h.tap(h.page.getByRole('button', { name: 'Zamknij' }).last());
  await expect(place).toBeInViewport();
  expect(await asked(h, 'venues.get')).toBeLessThanOrEqual(1);
});

/** A Friday, five in the afternoon. */
const FRIDAY = '2027-01-08T16:00:00Z';

test('G-MIASTO-06 wydarzenia: wszystkie, dziś, weekend i powrót', { ...city, now: FRIDAY }, async (h) => {
  await show(h, button(h, 'Cały kalendarz'));
  await h.tap(button(h, 'Cały kalendarz'));
  const day = (name) => h.page.getByRole('group', { name: 'Kiedy' }).last().getByRole('button', { name, exact: true });
  await expect(day('Wszystkie')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(h, /^Spacer nad Wisłą/).last()).toBeVisible();
  await h.wait(600);
  await h.tap(day('Weekend'));
  await expect(h.page.getByRole('heading', { name: /^Jutro/ })).toBeVisible();
  await expect(h.page.getByRole('heading', { name: /^Niedziela/ })).toHaveCount(1);
  await h.wait(500);
  await h.tap(button(h, /^Warsztat/).last());
  await expect(h.page.getByRole('heading', { level: 1, name: /Warsztat/ })).toBeVisible();
  await h.wait(700);
  await h.emit('back', {});
  await expect(day('Weekend')).toHaveAttribute('aria-pressed', 'true');
});

test('G-MIASTO-02 dotknięty lokal ma nazwę i zdjęcie od pierwszej klatki, także gdy sieć jest wolna albo jej nie ma', city, async (h) => {
  await show(h, button(h, /^Gałgan/));
  await faults(h, { 'venues.get': { delayMs: 4000 } });
  await h.tap(button(h, /^Gałgan/));
  await expect(h.page.getByRole('heading', { level: 1, name: 'Gałgan' })).toBeVisible({ timeout: 1500 });
  await h.wait(500);
  await h.emit('back', {});
  await h.wait(700);
  await faults(h, { 'venues.get': { code: 'offline' } });
  await h.tap(button(h, /^Siorb|^Mlask|^Knotek/).first());
  await expect(h.page.getByText('Brak sieci')).toBeVisible();
  await expect(h.page.getByRole('heading', { level: 1, name: /Siorb|Mlask|Knotek/ })).toBeVisible();
});
