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
  await expect(front(h).locator('.pz-count b')).toHaveText(String(last.length));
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
  const { value: talks } = await call(h, 'talks.list', {});
  const { value: page } = await call(h, 'talks.messages', { talkId: talks.items.find((one) => one.name === name).id });
  const sent = page.items.map(({ content }) => content).find(({ type }) => type === 'photo');
  expect(sent.text).toBe('Chodź jutro ze mną');
  expect(sent.photo.height / sent.photo.width).toBeCloseTo(1.4, 2);
});

test('pocztówka: do relacji wchodzi z obrazem na cały ekran i zdaniem', phone, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  await write(h, 'Trzy miejsca, jeden dzień');
  await h.page.keyboard.press('Enter');
  await h.tap(button(top(h), 'Do relacji'));
  await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.moment-new');
  await expect(top(h).locator('.re-shot')).toBeVisible();
  await expect(top(h).locator('textarea')).toHaveValue('Trzy miejsca, jeden dzień');
  await h.wait(500);
  await h.shot('pocztowka-relacja');
  await h.tap(button(top(h), 'Dodaj relację'));
  await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.moment');
});

test('pocztówka: na małym telefonie też wchodzi do relacji, a guzik nie chowa się pod menu', { ...phone, width: 360, height: 640, safeArea: { top: 24, bottom: 0 } }, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  await write(h, 'Zaczęło się od croissanta, a skończyło na lodach w mrozie.');
  await h.page.keyboard.press('Enter');
  await h.tap(button(top(h), 'Do relacji'));
  await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.moment-new');
  await h.wait(500);
  await h.tap(button(top(h), 'Dodaj relację'));
  await expect.poll(() => screenName(h), { timeout: 15_000 }).toBe('guest.moment');
});

/** The sheet has stopped: its rows are where the finger will come down. */
const settled = async (h) => { await expect(dialog(h)).toBeVisible(); await h.wait(500); };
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

test('pocztówka: zapisany obraz to cała kartka', phone, async (h) => {
  await signIn(h);
  await open(h);
  await done(h);
  await h.tap(button(top(h), 'Zapisz obraz'));
  await expect.poll(() => h.calls('share.image').length, { timeout: 15_000 }).toBe(1);
  const [{ params }] = h.calls('share.image');
  expect(params.mime).toBe('image/jpeg');
  expect(params.name).toBe('tapi-pl-krakow-2027-01-12');
  expect(sizeOf(params.base64)).toEqual([1080, 1512]);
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

for (const [width, height, locale] of [[390, 844, 'pl'], [360, 640, 'pl'], [320, 640, 'it']]) {
  test(`pocztówka: w panelu data i miasto stoją całe nad „Nagrodami” (${width}×${height}, ${locale})`, { ...phone, width, height, locale }, async (h) => {
    await become(h, 0);
    const peek = panel(h).locator('.pz-peek');
    await expect(peek).toBeVisible();
    await h.wait(900);
    // All of the letters can be seen, and a finger on them means the card.
    const [low, top, free] = await panel(h).evaluate((page) => {
      const boxes = [...page.querySelectorAll('.pz-peek .nazwa, .pz-peek small')].map((el) => el.getBoundingClientRect());
      const free = boxes.every(({ x, y, width, height }) => [0.04, 0.5, 0.96].every((part) => document.elementFromPoint(x + width * part, y + height * 0.7)?.closest('.pz-peek')));
      return [Math.max(...boxes.map(({ bottom }) => bottom)), page.querySelector('[data-cell=rewards] > *').getBoundingClientRect().top, free];
    });
    expect(low).toBeLessThanOrEqual(top + 2);
    expect(free).toBe(true);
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
