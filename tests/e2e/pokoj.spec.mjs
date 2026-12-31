import { test } from './harness.mjs';
import { bubble, button, call, deed, dialog, expect, faults, field, holdBubble, phone, PHOTO, screenName, sendButton, show, signIn, top, words, write } from './rozmowa/lib.mjs';

const ROOM = { roomId: 'r-piatek' };
const part = async (h, name) => {
  await h.tap(top(h).locator(`[data-option=${name}]`));
  await h.wait(600);
};
const texts = (h) => words(h, ROOM.roomId);
const open = async (h) => {
  await signIn(h);
  await show(h, 'guest.room', ROOM);
};
const votes = async (h) => (await call(h, 'rooms.get', ROOM)).value.votes;

test('G-POKOJ-01 nie ma takiego wieczoru: zdanie i droga do znajomych', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.room', { roomId: 'r-nic' });
  await expect(top(h).getByText('Nie ma tej rozmowy')).toBeVisible();
  await h.tap(button(top(h), 'Do znajomych'));
  await expect.poll(() => screenName(h)).toBe('guest.crew');
});

test('G-POKOJ-02 zdjęcia są zaklejone do rana, potem same wyskakują', { ...phone, native: { 'photo.get': PHOTO } }, async (h) => {
  await signIn(h);
  const { value: { id: roomId } } = await call(h, 'rooms.create', { name: 'Urodziny', startsAt: '2027-01-14T18:00:00.000Z' });
  await show(h, 'guest.room', { roomId });
  await part(h, 'photos');
  await h.tap(button(top(h), 'Zrób zdjęcie'));
  await expect(top(h).getByText(/1\szaklejone zdjęcie/)).toBeVisible();
  await expect(top(h).locator('[data-sealed] img')).toHaveCount(0);
  expect((await call(h, 'rooms.photos', { roomId })).value.map(({ photo }) => photo)).toEqual([null]);
  await h.page.clock.setSystemTime(new Date('2027-01-15T08:59:58.000Z'));
  await h.wait(500);
  await expect(top(h).locator('[data-sealed]')).toBeVisible();
  await expect(top(h).locator('.album-photos .photo-by')).toHaveCount(1, { timeout: 15000 });
  await expect(top(h).locator('[data-sealed]')).toHaveCount(0);
});

test('G-POKOJ-02 G-POKOJ-06 wspomnienia są otwarte i mówią, kiedy znikną, a zdjęcie otwiera się na cały ekran', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.room', { roomId: 'r-spacer' });
  await part(h, 'photos');
  await expect(top(h).locator('.album-photos img').first()).toBeVisible();
  await expect(top(h).getByText(/Wieczór zniknie: \d/)).toBeVisible();
  await expect(top(h).locator('.album-lid')).toHaveCount(0, { timeout: 5000 });
  await h.tap(top(h).locator('.album-photos button').first());
  await expect(top(h).locator('.t-viewer')).toBeVisible();
  await h.emit('back', {});
  await expect(top(h).locator('.t-viewer')).toHaveCount(0);
  expect(await screenName(h)).toBe('guest.room');
});

test('G-POKOJ-03 pięć szybkich wiadomości dochodzi po kolei i bez kopii', phone, async (h) => {
  await open(h);
  const mine = ['jeden', 'dwa', 'trzy', 'cztery', 'pięć'];
  for (const text of mine) await write(h, text);
  await expect.poll(async () => (await texts(h)).slice(0, 5)).toEqual([...mine].reverse());
  await h.wait(3500);
  for (const text of mine) await expect(top(h).locator('.t-bubble', { hasText: new RegExp(`^${text}$`) })).toHaveCount(1);
});

test('G-POKOJ-03 bez sieci wiadomość czeka, a po powrocie dochodzi raz', phone, async (h) => {
  await open(h);
  await faults(h, { 'talks.send': { code: 'offline' } });
  await write(h, 'zaraz będę');
  await expect(top(h).getByText('Wysyłam')).toBeVisible();
  expect(await texts(h)).not.toContain('zaraz będę');
  await faults(h, {});
  await expect.poll(async () => (await texts(h)).filter((text) => text === 'zaraz będę').length, { timeout: 15000 }).toBe(1);
  await h.wait(3500);
  await expect(top(h).locator('.t-bubble', { hasText: 'zaraz będę' })).toHaveCount(1);
  await expect(top(h).getByText('Wysyłam')).toHaveCount(0);
});

test('G-POKOJ-03 odrzucona wiadomość ma „Ponów” i „Usuń”', phone, async (h) => {
  await open(h);
  await faults(h, { 'talks.send': { code: 'forbidden' } });
  await write(h, 'pierwsza');
  await expect(top(h).locator('.t-row[data-state=failed]', { hasText: 'pierwsza' })).toBeVisible();
  await faults(h, {});
  await h.tap(button(top(h).locator('.t-failed'), 'Ponów'));
  await expect.poll(async () => (await texts(h)).filter((text) => text === 'pierwsza').length).toBe(1);
  await faults(h, { 'talks.send': { code: 'forbidden' } });
  await write(h, 'druga');
  await h.tap(button(top(h).locator('.t-failed'), 'Usuń'));
  await expect(top(h).locator('.t-bubble', { hasText: 'druga' })).toHaveCount(0);
  expect(await texts(h)).not.toContain('druga');
});

test('G-POKOJ-03 tysiąc znaków się mieści, własną można usunąć', phone, async (h) => {
  await open(h);
  const long = 'długie słowo '.repeat(90).slice(0, 1000);
  await field(h).fill(long);
  await expect(field(h)).toHaveJSProperty('scrollLeft', 0);
  await h.tap(sendButton(h));
  await expect.poll(async () => (await texts(h))[0]?.length).toBeGreaterThan(990);
  await h.wait(700);
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const at = await bubble(h, 'długie słowo').boundingBox();
  await holdBubble(h, { x: at.x + at.width / 2, y: 420 });
  await deed(h, 'remove');
  expect((await texts(h))[0]?.length, 'jedno stuknięcie jeszcze nic nie usuwa').toBeGreaterThan(990);
  await deed(h, 'remove');
  await expect(top(h).getByText('Wiadomość usunięta')).toBeVisible();
});

test('G-POKOJ-03 nowe wiadomości nie wyrywają z czytania starszych', phone, async (h) => {
  await open(h);
  for (let i = 0; i < 14; i++) await call(h, 'talks.send', { talkId: ROOM.roomId, content: { type: 'text', text: `zdanie numer ${i}, trochę dłuższe` } });
  await h.wait(1500);
  const chat = top(h).locator('.t-scroll');
  await chat.evaluate((el) => { el.scrollTop = -400; });
  await h.wait(300);
  // The row under the eyes, in the middle of the glass. Friends of the sample city react to others meanwhile, and those grow.
  const key = await chat.evaluate((el) => [...el.querySelectorAll('.t-row')].findLast((one) => one.getBoundingClientRect().top <= el.clientHeight * 0.45).dataset.key);
  const row = chat.locator(`[data-key="${key}"]`);
  const before = (await row.boundingBox()).y;
  await call(h, 'talks.send', { talkId: ROOM.roomId, content: { type: 'text', text: 'coś nowego' } });
  await expect(chat.getByText('coś nowego')).toHaveCount(1, { timeout: 8000 });
  await h.wait(300);
  expect(Math.abs((await row.boundingBox()).y - before)).toBeLessThan(3);
  // Somebody else writes: the sample city answers with somebody of the evening.
  const down = top(h).locator('.t-down');
  await expect(down).toHaveAccessibleName(/^\d+ now/, { timeout: 20000 });
  expect(Math.abs((await row.boundingBox()).y - before)).toBeLessThan(3);
  await h.tap(down);
  await h.wait(900);
  expect(await chat.evaluate((el) => Math.abs(el.scrollTop))).toBeLessThan(4);
  await expect(down).toHaveAttribute('aria-hidden', 'true');
});

test('G-POKOJ-04 jeden głos na osobę, a miejsce z głosem rośnie', phone, async (h) => {
  await open(h);
  await part(h, 'where');
  const vote = (id) => top(h).locator(`[data-venue=${id}] .e-cover`);
  const [first, second] = (await votes(h)).map(({ venue }) => venue.id);
  const tall = async (id) => (await vote(id).boundingBox()).height;
  const before = await tall(second);
  await h.tap(vote(second));
  await expect.poll(async () => (await votes(h)).filter(({ mine }) => mine).map(({ venue }) => venue.id)).toEqual([second]);
  await h.wait(700);
  expect(await tall(second)).toBeGreaterThan(before + 10);
  await h.tap(vote(first));
  await expect.poll(async () => (await votes(h)).filter(({ mine }) => mine).map(({ venue }) => venue.id)).toEqual([first]);
  await h.tap(vote(first));
  await expect.poll(async () => (await votes(h)).filter(({ mine }) => mine).length).toBe(0);
});

test('G-POKOJ-05 cudzą wiadomość da się zgłosić i zablokować, własnego pokoju nie da się opuścić przypadkiem', phone, async (h) => {
  await open(h);
  await holdBubble(h, top(h).locator('.t-row:not([data-me], [data-info]) .t-bubble').last());
  await deed(h, 'more');
  await h.wait(600);
  await expect(button(dialog(h), 'Zgłoś')).toBeVisible();
  await expect(button(dialog(h), 'Zablokuj')).toBeVisible();
  await h.emit('back', {});
  await h.wait(600);
  await h.tap(top(h).locator('.t-title'));
  await expect.poll(() => screenName(h)).toBe('guest.talk-about');
  await h.wait(600);
  await h.tap(button(top(h), 'Wyjdź z wieczoru'));
  await h.wait(400);
  expect((await call(h, 'rooms.mine')).value.length).toBe(2);
  await h.tap(button(top(h), 'Tak, wychodzę'));
  await expect.poll(() => screenName(h)).toBe('guest.crew');
  expect((await call(h, 'rooms.get', ROOM)).code).toBe('not_found');
});
