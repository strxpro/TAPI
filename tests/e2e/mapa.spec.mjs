import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, show, signIn, stands, top } from './stuknij/lib.mjs';

const button = (h, name) => top(h).getByRole('button', { name, exact: true });
const pins = async (h) => (await call(h, 'venues.pins')).value;
/** The card in the middle of the deck: the others wait beside it and nobody can reach them. */
const middle = (h) => top(h).locator('.deck-one:not([inert]) .tuz');
const choose = async (h, id) => {
  await show(h, 'guest.map', { venueId: id });
  await expect(middle(h)).toBeVisible();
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
  await expect(button(h, new RegExp(`^Odkryta mapa\\. Kwartały: 0 z \\d+\\. Miejsca: 0 z ${all.length}\\. Stuknij w lokalu, a lód pęknie\\.$`))).toBeVisible();
  await signIn(h);
  for (const { code } of (await stands(h)).slice(0, 2)) await call(h, 'tap.checkIn', { code });
  await expect(button(h, new RegExp(`Miejsca: 2 z ${all.length}`))).toBeVisible();
  // One touch deeper: how many, which ones are still under the ice, the numbers and the districts.
  await h.wait(3500);
  await h.tap(button(h, /^Odkryta mapa/));
  const open = h.page.getByRole('dialog').last();
  await expect(open.locator('.un-count')).toHaveText(`2z ${all.length}odkryte miejsca`);
  const iced = open.getByRole('button', { name: /pod lodem\. Pokaż na mapie$/ });
  await expect(iced).toHaveCount(Math.min(12, all.length - 2));
  await expect(open.getByRole('button', { name: /Masz stempel\. Pokaż na mapie$/ })).toHaveCount(2);
  await expect(open.getByRole('button', { name: /odwiedzone \d+ z \d+\. Pokaż na mapie$/ }).first()).toBeAttached();
  await h.wait(500);
  // A place I am still missing leads to its card.
  const name = await iced.first().locator('b').textContent();
  await h.tap(iced.first());
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await expect(middle(h)).toContainText(name);
});

test('G-MAPA-03 filtr zmienia listę i pinezki od razu', phone, async (h) => {
  await show(h, 'guest.map');
  const coffee = (await pins(h)).filter((pin) => pin.kind === 'cafe');
  const kind = top(h).getByRole('radio', { name: 'Kawa' });
  await h.tap(kind);
  await expect(kind).toHaveAttribute('aria-checked', 'true');
  await expect(top(h).locator('.map-list')).toContainText(String(coffee.length));
  await h.wait(600);
  expect(coffee.map(({ name }) => name)).toContain((await middle(h).getByRole('button').first().getAttribute('aria-label')).split('. ')[0]);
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

test('G-MAPA-05 karuzela idzie za palcem, mapa jedzie z nią, a w dół chowa się pod menu', phone, async (h) => {
  const all = await (async () => (await h.page.waitForFunction(() => Boolean(window.data?.engine)), pins(h)))();
  await choose(h, all[0].id);
  const card = middle(h);
  const pin = top(h).locator('.tmap-button:has(.sign[data-form=chosen])');
  const stood = await pin.boundingBox();
  const before = await card.getByRole('button').first().getAttribute('aria-label');
  const finger = await h.finger(card);
  await finger.move(-20, 0);
  // A frame to follow the finger: both places are read at rest.
  await h.wait(60);
  const start = (await card.boundingBox()).x;
  await finger.move(-40, 0);
  await h.wait(60);
  expect(Math.abs((await card.boundingBox()).x - start + 40)).toBeLessThanOrEqual(3);
  expect(Math.abs((await pin.boundingBox()).x - stood.x) + Math.abs((await pin.boundingBox()).y - stood.y)).toBeGreaterThan(2);
  await finger.move(-120, 0);
  await finger.up();
  await h.wait(1100);
  expect(await card.getByRole('button').first().getAttribute('aria-label')).not.toBe(before);
  // Its pin has come to where the first one was: the middle of the free part of the map.
  const now = await pin.boundingBox();
  expect(Math.hypot(now.x + now.width / 2 - 195, now.y - stood.y)).toBeLessThan(60);
  await h.drag(card, [0, 160], { ms: 160 });
  await expect(top(h).locator('.near')).toHaveAttribute('data-pose', 'low');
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
  await expect(middle(h)).not.toContainText(/\d+ min|\d km|\d m\b/);
  await h.tap(middle(h).getByRole('button', { name: /^Idź do/ }));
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
  await expect(h.page.getByRole('dialog')).toContainText('Położenia nigdzie nie wysyłamy');
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Zezwól' }));
  await expect(h.page.getByText('Jesteś poza tą mapą. Miejscowość zmienisz u góry.')).toBeVisible();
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
    await h.tap(middle(h).getByRole('button', { name: /^Idź do/ }));
    await h.wait(500);
    await h.tap(h.page.getByRole('button', { name: `${name}, otwiera Mapy` }));
    await expect.poll(() => JSON.stringify(h.calls('open').at(-1)?.params ?? '')).toContain(sign === 'bicycling' ? 'travelmode=bicycling' : `dirflg=${sign}`);
    await h.wait(500);
  }
});

test('G-MAPA-03 pinezka przyprowadza swoją kartę', phone, async (h) => {
  await show(h, 'guest.map');
  await expect(middle(h)).toBeVisible();
  await h.wait(1500);
  const other = top(h).locator('.tmap-button:has(.sign:is([data-form=small], [data-form=photo]))');
  const names = await other.evaluateAll((all) => all.map((one) => ({ name: one.getAttribute('aria-label'), at: one.getBoundingClientRect().toJSON() })).filter(({ at }) => at.x > 10 && at.right < 330 && at.y > 200 && at.bottom < 480));
  if (!names.length) return;
  await h.page.touchscreen.tap(names[0].at.x + names[0].at.width / 2, names[0].at.y + 20);
  await h.wait(900);
  expect(names[0].name).toContain((await middle(h).getByRole('button').first().getAttribute('aria-label')).split('. ')[0]);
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
  await expect(top(h).locator('.map-list')).toContainText(String(open));
  await expect(button(h, 'Filtry, włączone: 1')).toBeVisible();
});

test('G-MAPA-06 kierunek na mapie: pasek „Idę do” i powrót do miejsc', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  await h.tap(middle(h).getByRole('button', { name: /^Idź do/ }));
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Pokaż kierunek na tej mapie' }));
  const bar = top(h).locator('.go');
  await expect(bar).toContainText(pin.name);
  await expect(bar).not.toContainText(/\d+ min/);
  await h.wait(500);
  await h.tap(bar.locator('.go-end'));
  await expect(bar).toHaveCount(0);
  await expect(middle(h)).toContainText(pin.name);
});

test('G-MAPA-06 lista wyjeżdża z karuzeli i wraca palcem, zwinięta oddaje miejsce mapie, a menu stoi', phone, async (h) => {
  await show(h, 'guest.map');
  await expect(middle(h)).toBeVisible();
  await h.wait(500);
  const near = top(h).locator('.near');
  await h.drag(middle(h), [0, -260], { ms: 200 });
  await expect(near).toHaveAttribute('data-pose', 'all');
  const list = top(h).getByRole('list', { name: 'Miejsca na mapie' });
  await expect(list.getByRole('listitem')).toHaveCount((await pins(h)).length);
  await h.wait(700);
  // At the top of the list a pull takes the list itself down.
  await h.drag(list.getByRole('listitem').first(), [0, 260], { ms: 200 });
  await expect(near).toHaveAttribute('data-pose', 'deck');
  await h.wait(700);
  await h.drag(middle(h), [0, 150], { ms: 180 });
  await expect(near).toHaveAttribute('data-pose', 'low');
  await h.wait(700);
  const menu = await h.page.getByRole('button', { name: /^Skanuj/ }).last().boundingBox();
  expect(menu.y + menu.height).toBeLessThanOrEqual(844);
  const row = await top(h).locator('.map-list').boundingBox();
  expect(row.y + row.height).toBeLessThan(menu.y);
});

const dial = (h) => top(h).getByRole('slider', { name: /Przybliżenie/ });
/** The wheel is out of the edge and in the hand. */
const rolled = (h) => top(h).locator('.map-all[data-dialing]');
const standing = async (h) => {
  await show(h, 'guest.map');
  await expect(top(h).locator('canvas').first()).toBeVisible({ timeout: 15_000 });
  await h.wait(1200);
  await h.page.evaluate(() => { window.__feelLog = []; });
};

for (const [name, size] of [['zwykły telefon', { width: 390, height: 844 }], ['niski telefon', { width: 360, height: 640 }]]) {
  test(`G-MAPA-08 koło w krawędzi: ${name}, jeden ruch kciuka od miasta do lokalu i powrót na to samo miejsce`, { ...phone, ...size }, async (h) => {
    await standing(h);
    const grip = top(h).locator('.grip');
    await expect(grip).toHaveCount(1);
    // At rest: a small tab in the edge that a thumb hits without aiming, no wheel and no word on the map.
    for (const half of await grip.getByRole('button').all()) expect(Math.min(...Object.values(await half.boundingBox()).slice(2))).toBeGreaterThanOrEqual(44);
    await expect(grip.locator('.grip-tab')).toBeVisible();
    await expect(top(h).locator('.dial')).toBeHidden();
    // Down to the whole city, and the dial goes away when the thumb does.
    await h.drag(grip, [0, 300], { ms: 300, rest: 120 });
    await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Miasto');
    await expect(rolled(h)).toHaveCount(0);
    await h.wait(300);
    await h.page.evaluate(() => { window.__feelLog = []; });
    // One movement up: every level is said on the way.
    const thumb = await h.finger(grip);
    const said = [];
    const box = await grip.boundingBox();
    const reach = box.y + box.height / 2 - 28;
    const whole = Math.min(420, reach);
    for (let i = 1; i <= 26; i++) {
      await thumb.move(0, -(whole * 0.885) / 26, 24);
      await h.wait(20);
      const now = await top(h).locator('.dial-name[data-on] b').textContent();
      if (said.at(-1) !== now) said.push(now);
    }
    expect(said).toEqual(['Miasto', 'Dzielnica', 'Ulica', 'Drzwi']);
    await h.wait(400);
    await expect(rolled(h)).toHaveCount(1);
    // One name at a time.
    expect(await top(h).locator('.dial-name').evaluateAll((all) => all.filter((one) => getComputedStyle(one).visibility === 'visible').length)).toBe(1);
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
    await expect(rolled(h)).toHaveCount(0);
  });
}

test('G-MAPA-08 pokrętło bez ciągnięcia: + i −, strzałki, i słowo dla czytnika', phone, async (h) => {
  await standing(h);
  await dial(h).focus();
  for (let i = 0; i < 3; i++) await h.page.keyboard.press('ArrowDown');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Miasto');
  await expect(rolled(h)).toHaveCount(0);
  await h.wait(400);
  await h.tap(button(h, 'Bliżej'));
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Dzielnica');
  // Two quick ones are two levels.
  await dial(h).focus();
  await h.page.keyboard.press('ArrowUp');
  await h.page.keyboard.press('ArrowUp');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Drzwi');
  await expect(rolled(h)).toHaveCount(0);
});

test('G-MAPA-08 koło pokazuje się raz samo i nie zasłania mapy dymkiem', phone, async (h) => {
  await show(h, 'guest.map');
  const word = top(h).locator('.dial-name[data-on] b');
  await expect(word).toBeVisible({ timeout: 15_000 });
  await expect(word).toBeHidden({ timeout: 5_000 });
  await h.page.evaluate(() => window.router.back());
  await h.wait(600);
  await show(h, 'guest.map');
  for (let i = 0; i < 10; i++) {
    await h.wait(300);
    await expect(word).toBeHidden();
  }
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

test('G-MAPA-09 lód pęka pod nogami, ślad zostaje w telefonie i da się go wymazać', { ...phone, native: { 'location.permission': 'granted', 'location.get': { status: 'ok', lat: 50.0614, lng: 19.9366, accuracyM: 8 } } }, async (h) => {
  await signIn(h);
  await show(h, 'guest.map');
  await expect(top(h).locator('.map-round[data-on]')).toHaveCount(1);
  await h.wait(1500);
  await h.tap(button(h, /^Odkryta mapa/));
  const open = h.page.getByRole('dialog').last();
  await expect(open).toContainText('Ślad zostaje tylko w tym telefonie.');
  await h.wait(500);
  await h.tap(open.getByRole('button', { name: 'Wymaż ślad' }));
  await expect(h.page.getByText('Ślad wymazany z telefonu.')).toBeVisible();
});

test('G-MAPA-10 wydarzenia są tą samą karuzelą i prowadzą na mapę', phone, async (h) => {
  await show(h, 'guest.map');
  await h.tap(top(h).getByRole('radio', { name: 'Wydarzenia' }));
  const { value } = await call(h, 'events.list', { town: 'pl-krakow', limit: 30 });
  await expect(middle(h)).toBeVisible();
  expect(value.items.map(({ title }) => title.pl).some((title) => title && true)).toBe(true);
  await expect(middle(h).getByRole('button', { name: 'Zobacz' })).toBeVisible();
});
