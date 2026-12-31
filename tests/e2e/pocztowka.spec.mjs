/** The postcard of the day with a finger: it puts itself together from real visits, turns over, and goes out in four ways. */
import { test } from './harness.mjs';
import { call, expect, phone, screenName, show, signIn, top } from './pocztowka/lib.mjs';
import { become, panel } from './ja/konto.mjs';

const button = (at, name) => at.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (h) => h.page.locator('[role=dialog]').last();
const card = (h) => top(h).locator('.pz');
const front = (h) => card(h).locator('.pz-front');
const ways = (h) => top(h).locator('.pz-out[data-in]');
const feels = (h) => h.page.evaluate(() => window.__feelLog);
async function open(h, params = {}) {
  await h.page.evaluate(() => { window.__feelLog = []; });
  await show(h, 'guest.postcard', params);
  await expect(card(h)).toBeVisible();
}
/** Everything in its place, without waiting for the ice. */
async function done(h) {
  await h.tap(card(h));
  await expect(ways(h)).toBeVisible();
  await h.wait(500);
}
async function write(h, text) {
  await h.tap(button(top(h), 'Odwróć kartkę'));
  await expect(card(h)).toHaveAttribute('data-side', 'back');
  await h.wait(500);
  // It sways a little until somebody writes on it.
  const at = await card(h).locator('textarea').boundingBox();
  await h.tap({ x: at.x + at.width / 2, y: at.y + 60 });
  await expect(card(h).locator('textarea')).toBeFocused();
  await h.page.keyboard.type(text);
  await expect(card(h).locator('textarea')).toHaveValue(text);
}
/** The sheet has stopped: its rows are where the finger will come down. */
const settled = async (h) => { await expect(dialog(h)).toBeVisible(); await h.wait(500); };
/** Another day than the one of the sample person: `place hour points`, whoever is signed in. */
const day = (h, rows) => h.page.evaluate(async (rows) => {
  const { engine } = window.data;
  const real = engine.call.bind(engine);
  const [visits, places] = [[], []];
  for (const row of rows) {
    const [venueId, hour, earned] = row.split(' ');
    const venue = await real('venues.get', { venueId });
    const at = new Date(`2027-01-13T${hour}:00+01:00`).toISOString();
    visits.unshift({ id: `visit-${venueId}`, at, venue, earned: Number(earned), visitNo: 1 });
    places.push({ venueId, lat: venue.lat, lng: venue.lng, visits: 1, lastAt: at });
  }
  engine.call = async (method, ...more) => (method === 'tap.history' ? { items: visits, next: null } : method === 'tap.fog' ? { cells: [], places, total: 9 } : real(method, ...more));
  window.data.clear();
}, rows);
/** Width and height written in a JPEG. */
function sizeOf(base64) {
  const bytes = Buffer.from(base64, 'base64');
  for (let at = 2; at < bytes.length; ) {
    const [kind, long] = [bytes[at + 1], bytes.readUInt16BE(at + 2)];
    if (kind >= 0xc0 && kind <= 0xc3) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
    at += 2 + long;
  }
  return null;
}

test('pocztówka: składa się sama z tego, co naprawdę było', phone, async (h) => {
  await signIn(h);
  const { value: history } = await call(h, 'tap.history', { limit: 50 });
  const last = history.items.filter(({ at }) => at.slice(0, 10) === history.items[0].at.slice(0, 10)).reverse();
  await open(h);
  await expect(front(h)).toHaveAttribute('aria-label', new RegExp(`Kraków.*${last.map(({ venue }) => venue.name).join(', ')}.*${last.reduce((sum, { earned }) => sum + earned, 0)}`));
  // It says it is a sample, also in the picture that leaves the app.
  await expect(front(h).locator('.pz-date')).toHaveText('Pokaz · wtorek, 12 stycznia');
  await expect(ways(h)).toBeVisible({ timeout: 6000 });
  await expect(front(h).locator('.pz-thing[data-in]')).toHaveCount(last.length);
  await expect(front(h).locator('.pz-count [data-big]')).toHaveText(String(last.length));
  const felt = await feels(h);
  expect(felt.filter((one) => one === 'lod')).toHaveLength(last.length);
  expect(felt.filter((one) => one === 'rysa')).toHaveLength(last.length - 1);
  expect(felt.at(-1)).toBe('stempel');
  // The second time nobody has to wait for the ice.
  await h.tap(button(top(h), 'Zamknij'));
  await expect.poll(() => screenName(h)).not.toBe('guest.postcard');
  await open(h);
  await expect(ways(h)).toBeVisible({ timeout: 1500 });
  expect(await feels(h)).not.toContain('lod');
});

test('pocztówka: dotyk w trakcie kończy składanie, potem obraca; palec prowadzi kartkę w bok', phone, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  await expect(card(h)).toHaveAttribute('data-side', 'front');
  await h.tap(card(h));
  await expect(card(h)).toHaveAttribute('data-side', 'back');
  await h.wait(600);
  await expect(card(h).locator('.pz-hours li')).toHaveCount(3);
  // A little way and back: it stays on the side it was.
  await h.drag(card(h), [60, 4], { ms: 300, rest: 200 });
  await h.wait(600);
  await expect(card(h)).toHaveAttribute('data-side', 'back');
  await h.drag(card(h), [-230, 6], { ms: 260 });
  await expect(card(h)).toHaveAttribute('data-side', 'front');
  // Writing does not turn it, and the sentence waits for whoever comes back.
  await h.wait(600);
  await write(h, 'Croissant wygrał');
  await expect(card(h)).toHaveAttribute('data-side', 'back');
  await h.page.keyboard.press('Enter');
  await h.tap(button(top(h), 'Zamknij'));
  await expect.poll(() => screenName(h)).not.toBe('guest.postcard');
  await open(h);
  await expect(card(h).locator('textarea')).toHaveValue('Croissant wygrał');
});

test('pocztówka: przechylona kartka słucha palca na całej szerokości', phone, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  const box = await card(h).boundingBox();
  const side = (part) => h.page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.pz-front, .pz-back')?.className ?? null, [box.x + box.width * part, box.y + box.height * 0.3]);
  for (const part of [0.92, 0.08]) {
    // It leans towards the finger, so the other half goes back in space.
    const held = await h.finger({ x: box.x + box.width * part, y: box.y + box.height * 0.5 });
    await h.wait(400);
    expect([await side(0.1), await side(0.9)]).toEqual(['pz-front', 'pz-front']);
    // Drawn away before it lets go: a long touch is a tap on one phone and nothing on another.
    await held.move(part > 0.5 ? -24 : 24, 0);
    await held.up();
    await h.wait(900);
    await expect(card(h)).toHaveAttribute('data-side', 'front');
  }
});

test('pocztówka: idzie w rozmowę ze zdjęciem i zdaniem', phone, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  await write(h, 'Chodź jutro ze mną');
  await h.page.keyboard.press('Enter');
  await h.tap(button(top(h), 'Wyślij znajomemu'));
  const first = dialog(h).locator('.t-pick').first();
  await expect(first).toBeVisible({ timeout: 15_000 });
  await h.wait(500);
  const name = await first.locator('.t-pick-main').innerText();
  await h.tap(first);
  await h.tap(button(dialog(h), 'Wyślij'));
  await expect(top(h).getByText('Kartka poszła')).toBeVisible();
  // The button has said it; nobody says it a second time.
  await expect(h.page.getByText(/^Poszło/)).toHaveCount(0);
  const { value: talks } = await call(h, 'talks.list', {});
  const { value: page } = await call(h, 'talks.messages', { talkId: talks.items.find((one) => one.name === name).id });
  const sent = page.items.map(({ content }) => content).find(({ type }) => type === 'photo');
  expect(sent.text).toBe('Chodź jutro ze mną');
  expect(sent.photo.height / sent.photo.width).toBeCloseTo(1.4, 2);
});

const LONG = 'Najpierw croissant, potem książki pod wielorybem, na koniec lody w mrozie i spacer nad Wisłą. Jutro ty też idziesz, jasne?'.slice(0, 120);
for (const [width, height] of [[390, 844], [360, 640]]) {
  test(`pocztówka: do relacji wchodzi cała, a zdanie leży pod kartką, nie na niej (${width}×${height})`, { ...phone, width, height, ...(height < 700 && { safeArea: { top: 24, bottom: 0 } }) }, async (h) => {
    await signIn(h);
    await open(h);
    await done(h);
    await write(h, LONG);
    await h.page.keyboard.press('Enter');
    await h.tap(button(top(h), 'Do relacji'));
    await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.moment-new');
    const picture = top(h).locator('.re-card img');
    await expect(picture).toBeVisible();
    // The sentence is in the picture: there is no field over it.
    await expect(top(h).locator('textarea')).toHaveCount(0);
    await h.wait(500);
    const [box, head, tools] = [await picture.boundingBox(), await top(h).locator('.re-top').boundingBox(), await top(h).locator('.re-tools').boundingBox()];
    expect(box.y + (box.height * 346) / 1920).toBeGreaterThanOrEqual(head.y + head.height - 2);
    expect(box.y + (box.height * 1350) / 1920).toBeLessThanOrEqual(tools.y + 2);
    await h.shot(`pocztowka-relacja-${width}`);
    await h.tap(button(top(h), 'Dodaj relację'));
    await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.moment');
    await expect(top(h).locator('.s-text')).toHaveCount(0);
  });
}

test('pocztówka: wpada do kapsuły, a kto zawróci, zabiera ją ze sobą', phone, async (h) => {
  await signIn(h);
  const opensOn = await h.page.evaluate(() => new Date(window.data.serverNow() + 40 * 86_400_000).toISOString().slice(0, 10));
  const { value: made } = await call(h, 'capsules.create', { name: 'Na potem', theme: 'rose', opensOn });
  await open(h);
  await done(h);
  await h.tap(button(top(h), 'Do kapsuły'));
  await settled(h);
  await h.tap(button(dialog(h), /Nowa kapsuła/));
  await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.capsule-new');
  await h.emit('back', {});
  await expect.poll(() => screenName(h)).toBe('guest.postcard');
  await h.wait(500);
  await show(h, 'guest.capsule', { capsuleId: made.id });
  await h.wait(900);
  expect((await call(h, 'capsules.get', { capsuleId: made.id })).value.people[0].added).toBe(false);
  await h.emit('back', {});
  await expect.poll(() => screenName(h)).toBe('guest.postcard');
  await h.wait(500);
  await h.tap(button(top(h), 'Do kapsuły'));
  await settled(h);
  await h.tap(button(dialog(h), /Na potem/));
  await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.capsule');
  await expect.poll(async () => (await call(h, 'capsules.get', { capsuleId: made.id })).value.people[0].added, { timeout: 10_000 }).toBe(true);
});

test('pocztówka: „Udostępnij” daje całą kartkę, a ze zdaniem obie strony', phone, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  await h.tap(button(top(h), 'Udostępnij'));
  await expect.poll(() => h.calls('share.image').length, { timeout: 15_000 }).toBe(1);
  const [{ params }] = h.calls('share.image');
  expect(params.mime).toBe('image/jpeg');
  expect(params.name).toBe('tapi-pl-krakow-2027-01-12');
  expect(sizeOf(params.base64)).toEqual([1080, 1512]);
  await h.wait(500);
  await write(h, 'Croissant wygrał');
  await h.page.keyboard.press('Enter');
  await h.tap(button(top(h), 'Udostępnij'));
  await expect.poll(() => h.calls('share.image').length, { timeout: 15_000 }).toBe(2);
  expect(sizeOf(h.calls('share.image')[1].params.base64)).toEqual([1080, 1620]);
});

test('pocztówka: kto nie ma tu jeszcze rozmów, wysyła poza TAPI albo zakłada ekipę', phone, async (h) => {
  await signIn(h);
  await signIn(h, 'nowa@example.org', 'Nowa');
  await day(h, ['v-karma 10:00 100']);
  await open(h);
  await done(h);
  await h.tap(button(top(h), 'Wyślij znajomemu'));
  await settled(h);
  await expect(dialog(h).locator('button:disabled')).toHaveCount(0);
  await h.shot('pocztowka-bez-rozmow');
  await h.tap(button(dialog(h), 'Wyślij poza TAPI'));
  await expect.poll(() => h.calls('share.image').length, { timeout: 15_000 }).toBe(1);
  // It went to the phone's own sheet; where it went from there nobody here knows.
  await expect(top(h).getByText('Kartka poszła')).toHaveCount(0);
  await expect(button(top(h), 'Wyślij znajomemu')).toBeEnabled();
  await h.wait(500);
  await h.tap(button(top(h), 'Wyślij znajomemu'));
  await settled(h);
  await h.tap(button(dialog(h), 'Załóż ekipę'));
  await expect(dialog(h).getByText('Nowa ekipa')).toBeVisible();
});

test('pocztówka: zdanie jest tylko tej osoby, która je napisała', phone, async (h) => {
  await signIn(h);
  await day(h, ['v-karma 10:00 100']);
  await open(h);
  await done(h);
  await write(h, 'Tylko dla Oli');
  await h.page.keyboard.press('Enter');
  await h.tap(button(top(h), 'Zamknij'));
  await expect.poll(() => screenName(h)).not.toBe('guest.postcard');
  await signIn(h, 'nowa@example.org', 'Nowa');
  await open(h);
  await expect(card(h).locator('textarea')).toHaveValue('');
  await h.tap(button(top(h), 'Zamknij'));
  await expect.poll(() => screenName(h)).not.toBe('guest.postcard');
  await signIn(h);
  await open(h);
  await expect(card(h).locator('textarea')).toHaveValue('');
});

const EIGHT = ['v-karma 10:00 100', 'v-wieloryb 11:20 100', 'v-hortensja 12:00 120', 'v-ulep 12:30 100', 'v-kino-pod-baranami 13:00 100', 'v-cukiernia-cichowscy 13:20 100', 'v-kromus 13:30 100', 'v-harris-piano-jazz-bar 13:40 100'];
for (const [width, height] of [[390, 844], [360, 640]]) {
  test(`pocztówka: osiem miejsc: przód mówi, ilu nie widać, a tył przewija się do ostatniego (${width}×${height})`, { ...phone, width, height, ...(height < 700 && { safeArea: { top: 24, bottom: 0 } }) }, async (h) => {
    await signIn(h);
    await day(h, EIGHT);
    await open(h);
    await done(h);
    const things = await front(h).locator('.pz-thing').count();
    await expect(front(h).locator('.pz-rest')).toHaveText(`i jeszcze ${8 - things}`);
    // All of every name, in letters one can read, and none of them on the number or on the price.
    const { small, cut, over } = await front(h).evaluate((el) => {
      const box = (one) => one.getBoundingClientRect();
      const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const tags = [...el.querySelectorAll('.pz-tag > b')];
      // A line of text is higher than its letters: a quarter of it above them is air.
      const words = [...el.querySelectorAll('.pz-count text')].map(box).map(({ left, right, top, bottom }) => ({ left, right, top: top + (bottom - top) * 0.25, bottom }));
      // The price is round and lies askew, so its box is bigger than it is.
      const seal = el.querySelector('.pz-seal');
      const price = box(seal);
      const onPrice = ({ left, right, top, bottom }) => {
        const [x, y] = [price.left + price.width / 2, price.top + price.height / 2];
        return Math.hypot(x - Math.max(left, Math.min(x, right)), y - Math.max(top, Math.min(y, bottom))) < seal.offsetWidth / 2 - 1;
      };
      return {
        small: Math.min(...tags.map((one) => parseFloat(getComputedStyle(one).fontSize))),
        cut: tags.filter((one) => one.scrollWidth > one.clientWidth + 1 || one.textContent.includes('…')).length,
        over: tags.filter((one) => onPrice(box(one)) || words.some((word) => meet(box(one), word))).length,
      };
    });
    expect(small).toBeGreaterThanOrEqual(12.5);
    expect([cut, over]).toEqual([0, 0]);
    await h.tap(button(top(h), 'Odwróć kartkę'));
    await h.wait(700);
    const last = card(h).locator('.pz-hours li').last();
    const list = card(h).locator('.pz-hours ol');
    const seen = async () => { const [row, all] = [await last.boundingBox(), await list.boundingBox()]; return row.y + row.height <= all.y + all.height + 4; };
    expect(await seen()).toBe(false);
    for (let i = 0; i < 3 && !(await seen()); i++) {
      const more = await card(h).locator('.pz-more').boundingBox();
      await h.tap({ x: more.x + more.width / 2, y: more.y + more.height / 2 });
      await h.wait(600);
    }
    expect(await seen()).toBe(true);
    await expect(card(h)).toHaveAttribute('data-side', 'back');
    await expect(card(h).locator('.pz-more')).toHaveText('Od początku');
  });
}

test('pocztówka: dzień w dwóch miastach to dwie kartki', phone, async (h) => {
  await signIn(h);
  await day(h, ['v-karma 08:30 100', 'v-zamkowa 12:10 120', 'v-cukiernia-bajka 13:40 100']);
  await open(h);
  await done(h);
  await expect(front(h)).toHaveAttribute('aria-label', /Skoczów.*2 miejsca/);
  await h.tap(top(h).locator('.pz-others button'));
  await expect(front(h)).toHaveAttribute('aria-label', /Kraków.*1 miejsce: Karma/);
  await expect(top(h).locator('.pz-others button')).toHaveAttribute('aria-label', 'Skoczów, 2 miejsca');
});

test('pocztówka: próba własnego stojaka nie robi kartki', phone, async (h) => {
  await signIn(h);
  await day(h, ['v-zorzyk 12:00 0']);
  await show(h, 'guest.postcard');
  await expect(top(h).getByText('Dziś jeszcze nic')).toBeVisible();
  await expect(card(h)).toHaveCount(0);
});

test('pocztówka: pusty dzień to brak kartki', phone, async (h) => {
  // The first person of the sample city has a history; the second one has just come.
  await signIn(h);
  await signIn(h, 'nowa@example.org', 'Nowa');
  await show(h, 'guest.postcard');
  await expect(top(h).getByText('Dziś jeszcze nic')).toBeVisible();
  await expect(card(h)).toHaveCount(0);
  await h.tap(button(top(h), 'Stuknij'));
  await expect.poll(() => screenName(h)).toBe('guest.tap');
});

test('pocztówka: przy ograniczonym ruchu wszystko stoi od razu i nic nie pęka', { ...phone, reducedMotion: true }, async (h) => {
  await signIn(h);
  await open(h);
  await expect(ways(h)).toBeVisible({ timeout: 1500 });
  await expect(front(h).locator('.pz-thing[data-in]')).toHaveCount(3);
  expect(await feels(h)).not.toContain('lod');
  await h.tap(card(h));
  await expect(card(h)).toHaveAttribute('data-side', 'back', { timeout: 300 });
});

test('pocztówka: wystaje z panelu profilu i wchodzi pod palcem; kto nigdzie nie był, ma sam panel', phone, async (h) => {
  await become(h, 0);
  const peek = panel(h).locator('.pz-peek');
  await expect(peek).toHaveAttribute('aria-label', /Kraków, wtorek, 12 stycznia/);
  await h.wait(900);
  // The whole board still stands on one glass of an ordinary phone.
  const [plans, foot] = [await panel(h).locator('[data-room=plans]').boundingBox(), await panel(h).locator('.ty-foot').boundingBox()];
  expect(plans.y + plans.height).toBeLessThanOrEqual(foot.y + 1);
  await h.tap(peek);
  await expect.poll(() => screenName(h)).toBe('guest.postcard');
  await expect(ways(h)).toBeVisible({ timeout: 6000 });
  await h.emit('back', {});
  await expect.poll(() => screenName(h)).not.toBe('guest.postcard');
});

for (const [width, height, locale, name] of [[390, 844, 'pl', 'Kartka z dnia'], [360, 640, 'pl', 'Kartka z dnia'], [320, 640, 'it', 'Cartolina']]) {
  test(`pocztówka: w panelu mówi, czym jest, a „Nagrody” i to, co pod nimi, stoi tam, gdzie bez niej (${width}×${height}, ${locale})`, { ...phone, width, height, locale }, async (h) => {
    await become(h, 0);
    const peek = panel(h).locator('.pz-peek');
    await expect(peek).toBeVisible();
    await h.wait(900);
    await expect(peek.locator('small')).toHaveText(name);
    // All of the letters can be seen, and a finger on them means the card.
    const { low, first, free, high } = await panel(h).evaluate((page) => {
      const box = page.querySelector('.pz-peek small').getBoundingClientRect();
      return {
        low: box.bottom, first: page.querySelector('[data-cell=rewards] > *').getBoundingClientRect().top,
        free: [0.04, 0.5, 0.96].every((x) => [0.2, 0.8].every((y) => document.elementFromPoint(box.x + box.width * x, box.y + box.height * y)?.closest('.pz-peek'))),
        high: page.querySelector('.ty-page').scrollHeight,
      };
    });
    expect(low).toBeLessThanOrEqual(first + 3);
    expect(free).toBe(true);
    const without = await panel(h).evaluate((page) => { page.querySelector('.pz-peek').remove(); return page.querySelector('.ty-page').scrollHeight; });
    expect(Math.abs(high - without)).toBeLessThanOrEqual(3);
  });
}

test('pocztówka: po zeskanowaniu czeka obok „Dalej”, z miejscem, w którym się właśnie jest', phone, async (h) => {
  await signIn(h);
  await signIn(h, 'nowa@example.org', 'Nowa');
  await show(h, 'guest.tap');
  await h.tap(top(h).getByRole('button', { name: /Stuknij w/ }).first());
  await expect(button(top(h), 'Dalej')).toBeVisible();
  const before = await button(top(h), 'Dalej').boundingBox();
  const peek = top(h).locator('button.pz-peek');
  await expect(peek).toBeVisible();
  expect((await button(top(h), 'Dalej').boundingBox()).width).toBe(before.width);
  await h.wait(700);
  await h.tap(peek);
  await expect.poll(() => screenName(h)).toBe('guest.postcard');
  await expect(front(h).locator('.pz-date')).toHaveText('Pokaz · środa, 13 stycznia');
  await expect(ways(h)).toBeVisible({ timeout: 6000 });
  await expect(front(h).locator('.pz-thing[data-in]')).toHaveCount(1);
});
