import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, show, signIn, stands, top } from './stuknij/lib.mjs';

const button = (h, name) => top(h).getByRole('button', { name, exact: true });
const pins = async (h) => (await call(h, 'venues.pins')).value;
const choose = async (h, id) => {
  await show(h, 'guest.map', { venueId: id });
  await expect(top(h).locator('.map-card')).toBeVisible();
  await h.wait(900);
};

test('G-MAPA-01 mapa stoi bez sieci zewnętrznej i podpisuje źródło', { ...phone, width: 360, height: 740 }, async (h) => {
  await show(h, 'guest.map');
  await expect(top(h).getByText(/OpenStreetMap/).first()).toBeVisible({ timeout: 15_000 });
  await expect(top(h).locator('canvas').first()).toBeVisible();
});

test('G-MAPA-02 postęp równa się prawdziwym wizytom, a bez wizyt ekran mówi, co zrobić', phone, async (h) => {
  await show(h, 'guest.map');
  const all = await pins(h);
  await expect(button(h, new RegExp(`^Odkryta mapa\\. Kwartały: 0 z \\d+\\. Miejsca: 0 z ${all.length}\\. Stuknij w lokalu, a mgła zejdzie\\.$`))).toBeVisible();
  await signIn(h);
  for (const { code } of (await stands(h)).slice(0, 2)) await call(h, 'tap.checkIn', { code });
  await expect(button(h, new RegExp(`Miejsca: 2 z ${all.length}`))).toBeVisible();
  // One touch deeper: the ring, the numbers and the districts, and a district leads back to the map.
  await h.tap(button(h, /^Odkryta mapa/));
  const open = h.page.getByRole('dialog').last();
  await expect(open.getByText(`2/${all.length}`)).toBeVisible();
  await h.wait(500);
  await h.tap(open.getByRole('button', { name: /Pokaż na mapie/ }).first());
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
});

test('G-MAPA-03 filtr zmienia listę i pinezki od razu', phone, async (h) => {
  await show(h, 'guest.map');
  const coffee = (await pins(h)).filter((pin) => ['cafe', 'sweets'].includes(pin.kind));
  await h.tap(top(h).getByRole('button', { name: 'Kawa' }));
  await h.tap(button(h, 'Lista'));
  const list = top(h).getByRole('list', { name: 'Miejsca na mapie' });
  await expect(list.getByRole('listitem')).toHaveCount(coffee.length);
  for (const pin of coffee) await expect(list).toContainText(pin.name);
});

test('G-MAPA-04 zły lokal jest pominięty, reszta stoi', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const all = await pins(h);
  await h.page.evaluate(() => {
    const { data } = window;
    const real = data.engine.call.bind(data.engine);
    data.engine.call = async (method, args, more) => {
      const value = await real(method, args, more);
      return method === 'venues.pins' ? [{ ...value[0], id: 'v-x', lat: Number.NaN }, { ...value[0], id: 'v-y', lat: 0, lng: -30 }, ...value] : value;
    };
  });
  await show(h, 'guest.map');
  await expect(button(h, new RegExp(`Miejsca: 0 z ${all.length}\\.`))).toBeVisible();
});

test('G-MAPA-05 karta idzie za palcem, wraca, chowa się w dół i zmienia sąsiada', phone, async (h) => {
  const all = await (async () => (await h.page.waitForFunction(() => Boolean(window.data?.engine)), pins(h)))();
  await choose(h, all[0].id);
  const card = top(h).locator('.map-card');
  const at = await card.boundingBox();
  const finger = await h.finger(card);
  await finger.move(0, 20);
  // A frame to follow the finger: both places are read at rest.
  await h.wait(60);
  const start = (await card.boundingBox()).y;
  await finger.move(0, 30);
  await h.wait(60);
  expect(Math.abs((await card.boundingBox()).y - start - 30)).toBeLessThanOrEqual(2);
  await finger.up();
  await h.wait(700);
  expect(Math.abs((await card.boundingBox()).y - at.y)).toBeLessThanOrEqual(1);
  const before = await card.textContent();
  await h.drag(card, [-220, 0], { ms: 160 });
  await h.wait(900);
  expect(await card.textContent()).not.toBe(before);
  await h.drag(card, [0, 160], { ms: 160 });
  await expect(card).toHaveCount(0);
  expect(await screenName(h)).toBe('guest.map');
});

test('G-MAPA-05 karta otwiera wizytówkę', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  const opened = h.page.evaluate(() => new Promise((resolve) => { const { push } = window.router; window.router.push = (name, params) => (resolve([name, params]), void push); }));
  await h.wait(50);
  await h.tap(button(h, new RegExp(`^${pin.name}\\. `)));
  expect(await opened).toEqual(['guest.venue', { venueId: pin.id }]);
});

test('G-MAPA-06 „Idź” otwiera Mapy z miejscem lokalu, bez zmyślonych minut', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  await expect(top(h).locator('.map-card')).not.toContainText(/min|km|\bm\b/);
  await h.tap(button(h, /^Idź do/));
  await expect(h.page.getByRole('dialog')).not.toContainText(/\d+ min/);
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Pieszo, otwiera Mapy' }));
  await expect.poll(() => h.calls('open').length).toBe(1);
  expect(JSON.stringify(h.calls('open')[0].params)).toContain(String(pin.lat).slice(0, 6));
});

test('G-MAPA-07 powód przed pytaniem, a daleko od miasta zdanie', { ...phone, native: { 'location.permission': 'undetermined', 'location.get': { status: 'ok', lat: 52.23, lng: 21.01, accuracyM: 20 } } }, async (h) => {
  await show(h, 'guest.map');
  await h.tap(button(h, 'Pokaż mnie'));
  expect(h.calls('location.get')).toHaveLength(0);
  await expect(h.page.getByRole('dialog')).toContainText('Położenia nie zapisujemy');
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Zezwól' }));
  await expect(h.page.getByText('Jesteś poza Krakowem')).toBeVisible();
});

test('W-05 brak odpowiedzi: jest „Spróbuj ponownie” i wraca', { ...phone, allowErrors: true }, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  await faults(h, { 'venues.pins': { code: 'server' } });
  await show(h, 'guest.map');
  await expect(button(h, 'Spróbuj ponownie')).toBeVisible({ timeout: 15_000 });
  await faults(h, {});
  await h.tap(button(h, 'Spróbuj ponownie'));
  await expect(button(h, /Miejsca: 0 z 1/)).toBeVisible();
});

test('G-MAPA-06 każdy środek transportu otwiera swoją trasę', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  for (const [name, sign] of [['Auto', 'd'], ['Rower', 'bicycling'], ['Tramwaj', 'r']]) {
    await h.tap(button(h, /^Idź do/));
    await h.wait(500);
    await h.tap(h.page.getByRole('button', { name: `${name}, otwiera Mapy` }));
    await expect.poll(() => JSON.stringify(h.calls('open').at(-1)?.params ?? '')).toContain(sign === 'bicycling' ? 'travelmode=bicycling' : `dirflg=${sign}`);
    await h.wait(500);
  }
});

test('G-MAPA-03 szukanie na mapie: bez ogonków, dotyk prowadzi do miejsca', phone, async (h) => {
  await show(h, 'guest.map');
  const [pin] = await pins(h);
  await h.tap(top(h).getByRole('searchbox'));
  await h.page.keyboard.type(pin.name.slice(0, 4).toLowerCase());
  await h.tap(top(h).getByRole('listitem').filter({ hasText: pin.name }).first());
  await expect(top(h).locator('.map-card')).toContainText(pin.name);
  await expect(top(h).getByRole('searchbox')).toHaveValue('');
});

test('G-MAPA-03 filtry z arkusza liczą się od razu i można je zdjąć jednym dotykiem', phone, async (h) => {
  await show(h, 'guest.map');
  const all = await pins(h);
  const open = all.filter((pin) => pin.open).length;
  await h.tap(button(h, 'Filtry'));
  const sheet = h.page.getByRole('dialog').last();
  await h.wait(500);
  await h.tap(sheet.getByRole('button', { name: /^Otwarte teraz/ }));
  await h.tap(sheet.getByRole('button', { name: new RegExp(`^Pokaż ${open} `) }));
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await expect(top(h).getByRole('heading', { name: `Wyniki · ${open}` })).toBeVisible();
  await expect(button(h, 'Filtry, włączone: 1')).toBeVisible();
});

test('G-MAPA-06 kierunek na mapie: pasek „Idę do” i powrót do miejsc', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  await h.tap(button(h, /^Idź do/));
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Pokaż kierunek na tej mapie' }));
  const bar = top(h).locator('.go');
  await expect(bar).toContainText(pin.name);
  await expect(bar).not.toContainText(/\d+ min/);
  await h.wait(500);
  await h.tap(bar.locator('.go-end'));
  await expect(bar).toHaveCount(0);
  await expect(top(h).getByRole('heading', { name: 'W tej okolicy' })).toBeVisible();
});

test('G-MAPA-06 zwinięty panel oddaje miejsce mapie, a menu stoi', phone, async (h) => {
  await show(h, 'guest.map');
  const head = top(h).locator('.near-head');
  await h.wait(500);
  const before = (await head.boundingBox()).y;
  await h.drag(head, [0, 130], { ms: 180 });
  await h.wait(900);
  expect((await head.boundingBox()).y - before).toBeGreaterThan(100);
  const menu = await h.page.getByRole('button', { name: /^Skanuj/ }).last().boundingBox();
  expect(menu.y + menu.height).toBeLessThanOrEqual(844);
  await h.tap(button(h, 'Rozwiń panel'));
  await h.wait(900);
  expect(Math.abs((await head.boundingBox()).y - before)).toBeLessThanOrEqual(2);
});

const dial = (h) => top(h).getByRole('slider', { name: /Przybliżenie/ });
const standing = async (h) => {
  await show(h, 'guest.map');
  await expect(top(h).locator('canvas').first()).toBeVisible({ timeout: 15_000 });
  await h.wait(1200);
  await h.page.evaluate(() => { window.__feelLog = []; });
};

for (const [name, size, side] of [['prawa krawędź', { width: 390, height: 844 }, 'right'], ['lewa krawędź, niski telefon', { width: 360, height: 640 }, 'left']]) {
  test(`G-MAPA-08 pokrętło: ${name}, jeden ruch kciuka od miasta do lokalu i powrót na to samo miejsce`, { ...phone, ...size }, async (h) => {
    await standing(h);
    const grip = top(h).locator(`.grip[data-side=${side}]`);
    expect((await grip.boundingBox()).width).toBeGreaterThanOrEqual(44);
    // Down to the whole city, and the dial goes away when the thumb does.
    await h.drag(grip, [0, 300], { ms: 300, rest: 120 });
    await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Miasto');
    await expect(top(h).locator('.dial-wheel')).toBeHidden();
    await h.wait(300);
    await h.page.evaluate(() => { window.__feelLog = []; });
    // One movement up: every level is said on the way.
    const thumb = await h.finger(grip);
    const said = [];
    const reach = (await grip.boundingBox()).y + 74 - 28;
    const whole = Math.min(420, reach);
    for (let i = 1; i <= 26; i++) {
      await thumb.move(0, -(whole * 0.885) / 26, 24);
      await h.wait(20);
      const now = await top(h).locator('.dial-name[data-on] b').textContent();
      if (said.at(-1) !== now) said.push(now);
    }
    expect(said).toEqual(['Miasto', 'Dzielnica', 'Ulica', 'Drzwi']);
    await h.wait(400);
    await expect(top(h).locator('.dial-wheel')).toBeVisible();
    const felt = await h.page.evaluate(() => window.__feelLog.map((one) => one.name ?? one));
    expect(felt.filter((one) => one === 'przeskok').length).toBeGreaterThan(10);
    expect(felt.filter((one) => one === 'klocek').length).toBeGreaterThanOrEqual(2);
    expect(await screenName(h)).toBe('guest.map');
    // This page has no venue card: another screen stands in for it.
    // Through the door: the resistance first, then the venue.
    await h.page.evaluate(() => { const push = window.router.push.bind(window.router); window.went = null; window.router.push = (to, params) => { window.went = [to, params]; return push('guest.inbox', {}); }; });
    for (let i = 0; i < 8; i++) {
      await thumb.move(0, -(whole * 0.115 + 6) / 8, 24);
      await h.wait(20);
    }
    await expect.poll(() => h.page.evaluate(() => window.went?.[0])).toBe('guest.venue');
    expect(await h.page.evaluate(() => window.__feelLog.map((one) => one.name ?? one))).toContain('opor');
    await thumb.up();
    await h.wait(900);
    await h.page.evaluate(() => window.router.back());
    await h.wait(900);
    expect(await screenName(h)).toBe('guest.map');
    await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Drzwi');
    await expect(top(h).locator('.dial-wheel')).toBeHidden();
  });
}

test('G-MAPA-08 pokrętło bez ciągnięcia: + i −, strzałki, i słowo dla czytnika', phone, async (h) => {
  await standing(h);
  await dial(h).focus();
  for (let i = 0; i < 3; i++) await h.page.keyboard.press('ArrowDown');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Miasto');
  await expect(top(h).locator('.dial-wheel')).toBeHidden();
  await h.wait(400);
  await h.tap(button(h, 'Bliżej'));
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Dzielnica');
  // Two quick ones are two levels.
  await dial(h).focus();
  await h.page.keyboard.press('ArrowUp');
  await h.page.keyboard.press('ArrowUp');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Drzwi');
  await expect(top(h).locator('.dial-wheel')).toBeHidden();
});

test('G-MAPA-08 podpowiedź o pokrętle jest raz', phone, async (h) => {
  await show(h, 'guest.map');
  const hint = top(h).locator('.dial-hint');
  await expect(hint).toBeVisible({ timeout: 15_000 });
  await h.drag(top(h).locator('.grip[data-side=right]'), [0, -60], { rest: 100 });
  await expect(hint).toHaveCount(0);
  await h.page.evaluate(() => window.router.back());
  await h.wait(600);
  await show(h, 'guest.map');
  await h.wait(3000);
  await expect(hint).toHaveCount(0);
});

test('G-MAPA-05 dzwonek na karcie: najpierw powód, potem prawdziwy przełącznik', { ...phone, native: { 'location.permission': 'undetermined', 'location.get': { status: 'ok', lat: 50.0614, lng: 19.9366, accuracyM: 15 } } }, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  const bell = button(h, new RegExp(`^(Powiadom|Nie powiadamiaj), gdy będę blisko: ${pin.name}$`));
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  await h.tap(bell);
  expect(h.calls('location.get')).toHaveLength(0);
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Zezwól' }));
  await expect(bell).toHaveAttribute('aria-pressed', 'true');
  await expect(h.page.getByText('Działa, gdy TAPI jest otwarte.')).toBeVisible();
  await h.wait(500);
  await h.tap(bell);
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
});
