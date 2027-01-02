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
/** People and the ice stand at the end of the row of kinds. */
const mode = (h, name) => top(h).getByRole('radiogroup', { name: 'Co pokazać' }).getByRole('radio', { name });
const pick = async (h, name) => {
  const one = mode(h, name);
  await one.evaluate((el) => el.scrollIntoView({ inline: 'center', block: 'nearest' }));
  await h.wait(350);
  await h.tap(one);
};
const ring = (h) => top(h).getByRole('slider', { name: 'Krąg minut pieszo' });
const range = async (h) => {
  await h.tap(button(h, 'Zasięg'));
  await expect(ring(h)).toBeVisible();
  await h.wait(900);
};
/** The ring as wide as the town: every place is in the deck. */
const whole = async (h) => {
  await range(h);
  const more = button(h, 'Dalej, większy krąg');
  for (let i = 0; i < 6 && await more.isEnabled(); i++) await h.tap(more), await h.wait(350);
  await expect(ring(h)).toHaveAttribute('aria-valuetext', /^Całe miasto/);
  await h.tap(button(h, 'Gotowe'));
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
  // A place from our list has no stand yet: there is nothing to touch, so it is not counted.
  const all = (await pins(h)).filter((pin) => !pin.listed);
  await pick(h, /^Odkryte/);
  await expect(button(h, new RegExp(`^Odkryte miejsca: 0 z ${all.length}\\. Odwiedź lokal i zbliż telefon`))).toBeVisible();
  await signIn(h);
  for (const { code } of (await stands(h)).slice(0, 2)) await call(h, 'tap.checkIn', { code });
  await expect(button(h, new RegExp(`^Odkryte miejsca: 2 z ${all.length}\\.`))).toBeVisible();
  // One touch deeper: how many, which ones are still under the ice, and the districts.
  await h.wait(3500);
  await h.tap(button(h, /^Odkryte miejsca/));
  const open = h.page.getByRole('dialog').last();
  await expect(open.locator('.un-count')).toHaveText(`2z ${all.length} odkrytych`);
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
  await whole(h);
  const kind = top(h).getByRole('radio', { name: 'Kawa' });
  await h.tap(kind);
  await expect(kind).toHaveAttribute('aria-checked', 'true');
  const open = coffee.filter((pin) => pin.open).length;
  await expect(top(h).locator('.map-list')).toContainText(open ? `${open} otwart` : `${coffee.length} miejsc`);
  await h.wait(600);
  expect(coffee.map(({ name }) => name)).toContain((await middle(h).getByRole('button').first().getAttribute('aria-label')).split('. ')[0]);
  await h.tap(top(h).locator('.map-list'));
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
  await pick(h, /^Odkryte/);
  await expect(button(h, new RegExp(`^Odkryte miejsca: 0 z ${all.length}\\.`))).toBeVisible();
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

// The sheet of the way and the maps of the phone have their own tests: dojazd.spec.mjs.
test('G-MAPA-06 „Trasa” na karcie otwiera drogę do tego lokalu', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  await expect(middle(h)).not.toContainText(/\d+ min|\d km|\d m\b/);
  await h.tap(middle(h).getByRole('button', { name: /^Idź do/ }));
  await expect(h.page.getByRole('dialog')).toContainText(pin.name);
  await expect(h.page.getByRole('button', { name: 'Prowadź w TAPI' })).toBeVisible();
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
  // The answer is there again the moment the finger goes down, not sooner: the screen also asks by itself.
  await h.page.evaluate(() => window.addEventListener('pointerdown', () => { globalThis.__tapiFaults = {}; }, { capture: true, once: true }));
  await h.tap(button(h, 'Spróbuj ponownie'));
  await expect(middle(h)).toBeVisible();
  await expect(button(h, 'Zasięg')).toBeVisible();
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
  await whole(h);
  await h.tap(top(h).locator('.map-list'));
  await h.wait(700);
  await h.tap(button(h, 'Filtry'));
  const sheet = h.page.getByRole('dialog').last();
  await h.wait(500);
  await h.tap(sheet.getByRole('button', { name: /^Otwarte teraz/ }));
  await h.tap(sheet.getByRole('button', { name: new RegExp(`^Pokaż ${open} `) }));
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await expect(top(h).locator('.map-list')).toContainText(String(open));
  // The sieve stands in the head of the list, and over the map only while something is in it.
  await expect(button(h, 'Filtry, włączone: 1').first()).toBeVisible();
});

test('G-MAPA-06 kierunek na mapie: pasek „W drodze” i powrót do miejsc', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  const [pin] = await pins(h);
  await choose(h, pin.id);
  await h.tap(middle(h).getByRole('button', { name: /^Idź do/ }));
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Prowadź w TAPI' }));
  // Leading begins with knowing where from; a no leads from the middle of the town.
  await h.tap(h.page.getByRole('button', { name: 'Później' }));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('guest.guide');
  await h.wait(900);
  // Out of the guide without ending the way: the map keeps it.
  await h.page.evaluate(() => window.router.back());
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
/** A phone that has already seen the edges lean out. */
const KNOWS = { ...phone, storage: { ...phone.storage, 'tapi.map.edges': '1' } };
const standing = async (h) => {
  await show(h, 'guest.map');
  await expect(top(h).locator('canvas').first()).toBeVisible({ timeout: 15_000 });
  await expect(middle(h)).toBeVisible();
  await h.wait(1200);
  await h.page.evaluate(() => { window.__feelLog = []; });
};
const felt = (h) => h.page.evaluate(() => window.__feelLog.map((one) => one.name ?? one));
/** A thumb laid on an edge, in the middle of the free map. */
const edge = async (h, side, y = 0.38) => {
  const { width, height } = h.page.viewportSize();
  return { x: side === 'left' ? 6 : width - 6, y: Math.round(height * y) };
};

for (const [name, size, side] of [['zwykły telefon, prawa krawędź', { width: 390, height: 844 }, 'right'], ['niski telefon, lewa krawędź', { width: 360, height: 640 }, 'left']]) {
  test(`G-MAPA-08 koło za krawędzią: ${name}, jeden ruch kciuka od miasta do lokalu i powrót na to samo miejsce`, { ...KNOWS, ...size }, async (h) => {
    await standing(h);
    const at = await edge(h, side);
    // At rest nothing of it is seen on either side.
    await expect(top(h).locator('.dial-wheel')).toBeHidden();
    // Down to the whole city, and the wheel goes away when the thumb does.
    await h.drag(at, [0, 300], { ms: 300, rest: 120 });
    await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Miasto');
    await expect(rolled(h)).toHaveCount(0);
    await expect(top(h).locator('.dial-wheel')).toBeHidden();
    await h.page.evaluate(() => { window.__feelLog = []; });
    // One movement up: every level is said on the way.
    const low = { x: at.x, y: Math.round(size.height * 0.55) };
    const thumb = await h.finger(low);
    const said = [];
    const whole = Math.min(420, low.y - 28);
    for (let i = 1; i <= 26; i++) {
      await thumb.move(0, -(whole * 0.885) / 26, 24);
      await h.wait(20);
      if (i === 2) {
        // It comes out as far as the thumb has pulled it, on the side of the thumb.
        await expect(top(h).locator('.dial-wheel')).toBeVisible();
        await expect(top(h).locator('.dial')).toHaveAttribute('data-side', side);
      }
      const now = await top(h).locator('.dial-name[data-on] b').textContent();
      if (said.at(-1) !== now) said.push(now);
    }
    expect(said).toEqual(['Miasto', 'Dzielnica', 'Ulica', 'Drzwi']);
    await h.wait(400);
    await expect(rolled(h)).toHaveCount(1);
    // One name at a time, and on the side of the map.
    const names = await top(h).locator('.dial-name').evaluateAll((all) => all.filter((one) => getComputedStyle(one).visibility === 'visible').map((one) => one.getBoundingClientRect().toJSON()));
    expect(names.length).toBe(1);
    expect(names[0].left).toBeGreaterThanOrEqual(0);
    expect(names[0].right).toBeLessThanOrEqual(size.width);
    const said2 = await felt(h);
    expect(said2.filter((one) => one === 'przeskok').length).toBeGreaterThan(10);
    expect(said2.filter((one) => one === 'klocek').length).toBeGreaterThanOrEqual(2);
    expect(await screenName(h)).toBe('guest.map');
    // This page has no venue card: another screen stands in for it.
    // Through the door: the resistance first, then the venue.
    await h.page.evaluate(() => { const push = window.router.push.bind(window.router); window.went = null; window.router.push = (to, params) => { window.went = [to, params]; return push('guest.inbox', {}); }; });
    for (let i = 0; i < 8; i++) {
      await thumb.move(0, -(whole * 0.115 + 6) / 8, 24);
      await h.wait(20);
    }
    await expect.poll(() => h.page.evaluate(() => window.went?.[0])).toBe('guest.venue');
    expect(await felt(h)).toContain('kres');
    await thumb.up();
    await h.wait(900);
    await h.page.evaluate(() => window.router.back());
    await h.wait(900);
    expect(await screenName(h)).toBe('guest.map');
    await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Drzwi');
    await expect(rolled(h)).toHaveCount(0);
  });
}

test('G-MAPA-08 krawędź należy do mapy: dotknięcie, przesunięcie w bok, dwa palce i dwuklik', KNOWS, async (h) => {
  await standing(h);
  const at = await edge(h, 'right');
  const pose = () => top(h).locator('.near').getAttribute('data-pose');
  // A touch at the very edge is a touch of the map: the deck steps aside, and comes back.
  await h.tap(at);
  await expect.poll(pose).toBe('low');
  await h.tap(await edge(h, 'left'));
  await expect.poll(pose).toBe('deck');
  // Sideways from either edge the map goes with the finger and no wheel comes.
  const pin = top(h).locator('.tmap-button:has(.sign[data-form=chosen])');
  for (const [side, dx] of [['right', -60], ['left', 60]]) {
    const before = (await pin.boundingBox()).x;
    const finger = await h.finger(await edge(h, side));
    await finger.move(dx, 0, 160);
    await h.wait(60);
    await expect(rolled(h)).toHaveCount(0);
    expect(((await pin.boundingBox()).x - before) / dx).toBeGreaterThan(0.6);
    await finger.up();
    await h.wait(700);
  }
  expect(await screenName(h)).toBe('guest.map');
  // Two fingers and two quick touches bring the map closer as ever.
  const spread = () => dial(h).getAttribute('aria-valuetext');
  const levels = ['Miasto', 'Dzielnica', 'Ulica', 'Drzwi'];
  const start = levels.indexOf(await spread());
  await h.pinch({ x: 195, y: 300 }, 3.4, { ms: 300, gap: 80 });
  await expect.poll(async () => levels.indexOf(await spread())).toBeGreaterThan(start);
  await h.pinch({ x: 195, y: 300 }, 0.25, { ms: 300, gap: 300 });
  await expect.poll(async () => levels.indexOf(await spread())).toBeLessThanOrEqual(start);
  await h.wait(500);
  const loose = levels.indexOf(await spread());
  const quick = async () => { for (let i = 0; i < 2; i++) { await h.page.touchscreen.tap(195, 260); await h.wait(60); } await h.wait(700); };
  await quick();
  await quick();
  await expect.poll(async () => levels.indexOf(await spread())).toBeGreaterThan(loose);
  // A slide over the edge does not leave a finger in the map: the next one moves it as if nothing had been.
  await h.drag(await edge(h, 'left'), [0, 60], { ms: 200, rest: 100 });
  await expect(top(h).locator('.dial-wheel')).toBeHidden();
  // The level is told when the map has come to rest; a busy machine takes longer.
  await h.wait(1400);
  const was = levels.indexOf(await spread());
  await h.drag({ x: 220, y: 300 }, [-50, 0], { ms: 160, rest: 100 });
  await h.wait(300);
  expect(levels.indexOf(await spread())).toBe(was);
});

test('G-MAPA-08 bez ciągnięcia: Przybliż i Oddal, strzałki, i słowo dla czytnika', KNOWS, async (h) => {
  await standing(h);
  await dial(h).focus();
  for (let i = 0; i < 3; i++) await h.page.keyboard.press('ArrowDown');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Miasto');
  await expect(rolled(h)).toHaveCount(0);
  await h.wait(400);
  await button(h, 'Przybliż').focus();
  await h.page.keyboard.press('Enter');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Dzielnica');
  // Two quick ones are two levels.
  await dial(h).focus();
  await h.page.keyboard.press('ArrowUp');
  await h.page.keyboard.press('ArrowUp');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Drzwi');
  await button(h, 'Oddal').focus();
  await h.page.keyboard.press('Enter');
  await expect(dial(h)).toHaveAttribute('aria-valuetext', 'Ulica');
  await expect(rolled(h)).toHaveCount(0);
});

test('G-MAPA-08 raz na telefon obie krawędzie wychylają się same, bez słów, i wracają', phone, async (h) => {
  await show(h, 'guest.map');
  const wheels = top(h).locator('.dial');
  const face = top(h).locator('.dial-wheel');
  await expect(wheels).toHaveCount(2, { timeout: 15_000 });
  await h.wait(350);
  expect((await wheels.evaluateAll((all) => all.map((one) => [one.dataset.side, getComputedStyle(one).visibility]))).sort()).toEqual([['left', 'visible'], ['right', 'visible']]);
  await expect(top(h).locator('.dial-name[data-on] b')).toBeHidden();
  await expect(wheels).toHaveCount(1, { timeout: 5_000 });
  await expect(face).toBeHidden();
  await h.page.evaluate(() => window.router.back());
  await h.wait(600);
  await show(h, 'guest.map');
  for (let i = 0; i < 10; i++) {
    await h.wait(300);
    await expect(face).toHaveCount(1);
    await expect(face).toBeHidden();
  }
});

test('G-MAPA-09 lód pęka pod nogami, ślad zostaje w telefonie i da się go wymazać', { ...phone, native: { 'location.permission': 'granted', 'location.get': { status: 'ok', lat: 50.0614, lng: 19.9366, accuracyM: 8 } } }, async (h) => {
  await signIn(h);
  await show(h, 'guest.map');
  await expect(top(h).locator('.map-round[data-on]')).toHaveCount(1);
  await h.wait(900);
  await pick(h, /^Odkryte/);
  await h.wait(1500);
  await h.tap(button(h, /^Odkryte miejsca/));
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

/** Where the ball stands, once it stands still: on a slow machine the spring of the last touch is still running. */
const ball = async (h) => {
  const where = () => top(h).locator('.krag-ball').boundingBox();
  let box = await where();
  for (let i = 0; i < 20; i++) {
    await h.wait(120);
    const now = await where();
    if (Math.hypot(now.x - box.x, now.y - box.y) < 0.5) break;
    box = now;
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const minutes = async (h) => Number(await top(h).locator('.krag-ball > b').textContent());

for (const [name, size] of [['zwykły telefon', { width: 390, height: 844 }], ['mały telefon', { width: 360, height: 640 }]]) {
  test(`G-MAPA-11 „Zasięg”: ${name}, kulka pod palcem, miejsca wchodzą i wychodzą, a „Gotowe” oddaje kartę`, { ...phone, ...size }, async (h) => {
    await standing(h);
    // The ring is not there until it is asked for, and the card makes room for it.
    await expect(top(h).locator('.krag-ball')).toBeHidden();
    await range(h);
    await expect(top(h).locator('.near')).toHaveAttribute('data-pose', 'low');
    const first = await minutes(h);
    expect([5, 10, 15, 20, 30]).toContain(first);
    const at = await ball(h);
    expect(at.x).toBeLessThan(size.width - 20);
    // Outwards, on the line from the middle of the ring to the ball.
    const finger = await h.finger(at);
    await finger.move(24, 18, 200);
    await finger.move(26, 20, 200);
    await h.wait(120);
    await expect(top(h).locator('.map-all[data-pulling]')).toHaveCount(1);
    expect(await minutes(h)).toBeGreaterThan(first);
    expect(await felt(h)).toContain('przeskok');
    await finger.up();
    await expect(top(h).locator('.map-all[data-pulling]')).toHaveCount(0);
    await h.wait(700);
    const now = await ring(h).getAttribute('aria-valuetext');
    expect(now).not.toMatch(new RegExp(`^${first} min`));
    await h.tap(button(h, 'Gotowe'));
    await expect(top(h).locator('.near')).toHaveAttribute('data-pose', 'deck');
    await expect(top(h).locator('.krag-ball')).toBeHidden();
    expect(await screenName(h)).toBe('guest.map');
  });
}

test('G-MAPA-11 „Zasięg” na małym telefonie: krąg staje między rodzajami a guzikami, także gdy ktoś stuka, zanim mapa dojedzie', { ...phone, width: 360, height: 640 }, async (h) => {
  await standing(h);
  await h.tap(button(h, 'Zasięg'));
  const more = button(h, 'Dalej, większy krąg');
  const less = button(h, 'Bliżej, mniejszy krąg');
  // At once, while the map is still making room for the ring.
  await h.tap(more);
  await h.tap(more);
  const hurried = await ball(h);
  const shown = await minutes(h);
  await h.tap(less);
  await h.wait(900);
  await h.tap(more);
  await h.wait(900);
  const calm = await ball(h);
  expect(await minutes(h)).toBe(shown);
  expect(Math.abs(hurried.y - calm.y)).toBeLessThan(6);
  const bar = await top(h).locator('.map-reach').boundingBox();
  expect(calm.y + 33).toBeLessThan(bar.y);
});

test('G-MAPA-11 krąg guzikami i z klawiatury: mniejszy, większy, całe miasto', phone, async (h) => {
  await standing(h);
  const open = (await pins(h)).filter((pin) => pin.open).length;
  await whole(h);
  await expect(top(h).locator('.map-list')).toContainText(new RegExp(`${open}\\sotwart\\S*\\sw\\smieście`));
  await range(h);
  await expect(button(h, 'Dalej, większy krąg')).toBeDisabled();
  await h.tap(button(h, 'Bliżej, mniejszy krąg'));
  await expect(ring(h)).toHaveAttribute('aria-valuetext', /^30 minut/);
  await ring(h).focus();
  for (let i = 0; i < 6; i++) await h.page.keyboard.press('ArrowDown');
  await expect(ring(h)).toHaveAttribute('aria-valuetext', /^5 minut/);
  await expect(button(h, 'Bliżej, mniejszy krąg')).toBeDisabled();
  await h.wait(900);
  // A touch of the ball itself is the next ring.
  await h.tap(await ball(h));
  await expect(ring(h)).toHaveAttribute('aria-valuetext', /^10 minut.*(otwart|miejsc)/);
});

test('G-MAPA-12 ludzie i lód stoją w rzędzie rodzajów, a dotknięty lód mówi, który lokal go rozbije', phone, async (h) => {
  await standing(h);
  await expect(mode(h, 'Wszystko')).toHaveAttribute('aria-checked', 'true');
  // A guest without an account has no people here.
  await expect(mode(h, /^Ludzie/)).toHaveCount(0);
  await signIn(h);
  await pick(h, /^Ludzie/);
  await expect(mode(h, /^Ludzie/)).toHaveAttribute('aria-checked', 'true');
  await expect(mode(h, 'Wszystko')).toHaveAttribute('aria-checked', 'false');
  // Nobody has said where they are: a word, a way to be the first one, and the way to friends.
  await expect(button(h, 'Jestem tu')).toBeVisible();
  await expect(button(h, 'Wszyscy znajomi')).toBeVisible();
  await pick(h, /^Odkryte/);
  await expect(button(h, /^Odkryte miejsca/)).toBeVisible();
  await h.wait(1600);
  await h.tap({ x: 215, y: 420 });
  await expect(middle(h)).toBeVisible();
  await h.wait(500);
  await h.tap({ x: 215, y: 420 });
  await expect(button(h, /^Odkryte miejsca/)).toBeVisible();
  await pick(h, 'Wszystko');
  await expect(middle(h)).toBeVisible();
});

test('G-MAPA-13 „Ja” stoi na wierzchu jako duża kulka, a guzik przywozi mnie na wolny środek', { ...phone, native: { 'location.permission': 'granted', 'location.get': { status: 'ok', lat: 50.0614, lng: 19.9366, accuracyM: 8 } } }, async (h) => {
  await show(h, 'guest.map');
  const me = top(h).locator('.tmap-me');
  await expect(me).toBeVisible();
  await expect(middle(h)).toBeVisible();
  await h.wait(1200);
  await h.drag({ x: 200, y: 400 }, [120, -120], { ms: 200 });
  await h.wait(400);
  await h.tap(button(h, 'Pokaż mnie'));
  await h.wait(1600);
  const { x, y, width, height } = await me.boundingBox();
  expect(Math.abs(x + width / 2 - 195)).toBeLessThan(12);
  const row = await top(h).locator('.map-list').boundingBox();
  expect(y + height).toBeLessThan(row.y);
  expect(width).toBeGreaterThanOrEqual(38);
});
