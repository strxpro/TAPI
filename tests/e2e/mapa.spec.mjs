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

test('W-05 brak odpowiedzi: jest „Jeszcze raz” i wraca', { ...phone, allowErrors: true }, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  await faults(h, { 'venues.pins': { code: 'server' } });
  await show(h, 'guest.map');
  await expect(button(h, 'Jeszcze raz')).toBeVisible({ timeout: 15_000 });
  await faults(h, {});
  await h.tap(button(h, 'Jeszcze raz'));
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
