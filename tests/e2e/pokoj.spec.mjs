import { test } from './harness.mjs';
import { call, expect, faults, phone, show, signIn, top } from './ekipa/lib.mjs';

const ROOM = { roomId: 'r-piatek' };
const dialog = (h) => h.page.locator('[role=dialog]').last();
const button = (at, name) => at.getByRole('button', { name, exact: true });
const part = async (h, name) => {
  await h.tap(top(h).locator(`[data-option=${name}]`));
  await h.wait(600);
};
const write = async (h, text) => {
  await top(h).locator('textarea').fill(text);
  await button(top(h), 'Wyślij').click();
};
const texts = async (h) => (await call(h, 'rooms.messages', ROOM)).value.items.filter(({ content }) => content.type === 'text').map(({ content }) => content.text);
const open = async (h) => {
  await signIn(h);
  await show(h, 'guest.room', ROOM);
};
const votes = async (h) => (await call(h, 'rooms.get', ROOM)).value.votes;

test('G-POKOJ-01 nie ma takiego wieczoru: zdanie i droga do ekipy', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.room', { roomId: 'r-nic' });
  await h.tap(button(top(h), 'Do ekipy'));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('guest.crew');
});

/** A real, tiny JPEG. */
const PHOTO = { status: 'photo', base64: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAMABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCAACw//9k=', mime: 'image/jpeg', width: 16, height: 12 };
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

test('G-POKOJ-02 G-POKOJ-06 wspomnienia są otwarte i mówią, kiedy znikną', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.room', { roomId: 'r-spacer' });
  await expect(top(h).locator('.album-photos img').first()).toBeVisible();
  await expect(top(h).getByText(/Wieczór zniknie: \d/)).toBeVisible();
  await expect(top(h).locator('.album-lid')).toHaveCount(0, { timeout: 5000 });
});

test('G-POKOJ-03 pięć szybkich wiadomości dochodzi po kolei i bez kopii', phone, async (h) => {
  await open(h);
  const mine = ['jeden', 'dwa', 'trzy', 'cztery', 'pięć'];
  for (const text of mine) await write(h, text);
  await expect.poll(async () => (await texts(h)).slice(0, 5)).toEqual([...mine].reverse());
  await h.wait(3500);
  for (const text of mine) await expect(top(h).locator('.chat-bubble', { hasText: new RegExp(`^${text}$`) })).toHaveCount(1);
});

test('G-POKOJ-03 bez sieci wiadomość czeka z „Ponów”, a po powrocie dochodzi raz', phone, async (h) => {
  await open(h);
  await faults(h, { 'rooms.send': { code: 'offline' } });
  await write(h, 'zaraz będę');
  await expect(top(h).getByText('Nie poszło')).toBeVisible();
  expect(await texts(h)).not.toContain('zaraz będę');
  await faults(h, {});
  await h.tap(button(top(h), 'Ponów'));
  await expect.poll(async () => (await texts(h)).filter((text) => text === 'zaraz będę').length).toBe(1);
  await h.wait(3500);
  await expect(top(h).locator('.chat-bubble', { hasText: 'zaraz będę' })).toHaveCount(1);
});

test('G-POKOJ-03 tysiąc znaków się mieści, własną można usunąć', phone, async (h) => {
  await open(h);
  const long = 'długie słowo '.repeat(90);
  await top(h).locator('textarea').fill(long.slice(0, 1000));
  await expect(top(h).locator('textarea')).toHaveJSProperty('scrollLeft', 0);
  await button(top(h), 'Wyślij').click();
  await expect.poll(async () => (await texts(h))[0]?.length).toBeGreaterThan(990);
  await h.wait(3400);
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await top(h).locator('.chat-row[data-me] button.chat-bubble').first().click({ position: { x: 40, y: 60 } });
  await h.wait(600);
  await h.tap(button(dialog(h), 'Usuń'));
  await expect(top(h).getByText('Wiadomość usunięta')).toBeVisible();
});

test('G-POKOJ-03 nowe wiadomości nie wyrywają z czytania starszych', phone, async (h) => {
  await open(h);
  for (let i = 0; i < 14; i++) await call(h, 'rooms.send', { ...ROOM, content: { type: 'text', text: `zdanie numer ${i}, trochę dłuższe` } });
  await h.wait(3500);
  const chat = top(h).locator('.chat');
  await chat.evaluate((el) => { el.scrollTop = -400; });
  await h.wait(300);
  const row = chat.locator('.chat-row', { hasText: 'zdanie numer 4,' });
  const before = (await row.boundingBox()).y;
  await call(h, 'rooms.send', { ...ROOM, content: { type: 'text', text: 'coś nowego' } });
  await expect(chat.getByText('coś nowego')).toHaveCount(1, { timeout: 8000 });
  await h.wait(300);
  expect(Math.abs((await row.boundingBox()).y - before)).toBeLessThan(3);
  // Somebody else writes: the sample city has nobody to do it, so the answer of the server gets one more message.
  await h.page.evaluate(() => {
    const { engine } = window.data;
    const own = engine.call.bind(engine);
    engine.call = async (method, args) => {
      const answer = await own(method, args);
      if (method !== 'rooms.messages') return answer;
      return { ...answer, items: [{ id: 'cudza', at: new Date().toISOString(), author: { id: 'p-x', name: 'Zosia Kredka', avatar: null }, me: false, key: null, content: { type: 'text', text: 'już jadę' } }, ...answer.items] };
    };
  });
  await expect(button(top(h), '1 nowa')).toBeVisible({ timeout: 8000 });
  expect(Math.abs((await row.boundingBox()).y - before)).toBeLessThan(3);
  await h.tap(button(top(h), '1 nowa'));
  await expect(chat.getByText('już jadę')).toBeInViewport();
  await expect(button(top(h), '1 nowa')).toHaveCount(0);
});

test('G-POKOJ-04 jeden głos na osobę, a miejsce z głosem rośnie', phone, async (h) => {
  await open(h);
  await part(h, 'where');
  const box = (id) => top(h).locator(`[data-venue=${id}]`);
  const [first, second] = (await votes(h)).map(({ venue }) => venue.id);
  const tall = async (id) => (await box(id).boundingBox()).height;
  const before = await tall(second);
  await h.tap(box(second));
  await expect.poll(async () => (await votes(h)).filter(({ mine }) => mine).map(({ venue }) => venue.id)).toEqual([second]);
  await h.wait(700);
  expect(await tall(second)).toBeGreaterThan(before + 10);
  await h.tap(box(first));
  await expect.poll(async () => (await votes(h)).filter(({ mine }) => mine).map(({ venue }) => venue.id)).toEqual([first]);
  await h.tap(box(first));
  await expect.poll(async () => (await votes(h)).filter(({ mine }) => mine).length).toBe(0);
});

test('G-POKOJ-05 cudzą wiadomość da się zgłosić i zablokować, własnego pokoju nie da się opuścić przypadkiem', phone, async (h) => {
  await open(h);
  await top(h).locator('.chat-row:not([data-me]) button.chat-bubble').first().click();
  await h.wait(600);
  await expect(button(dialog(h), 'Zgłoś')).toBeVisible();
  await expect(button(dialog(h), 'Zablokuj')).toBeVisible();
  await h.emit('back', {});
  await h.wait(600);
  await h.tap(top(h).getByText(/4\sosoby/));
  await h.wait(600);
  await h.tap(button(dialog(h), 'Wyjdź z wieczoru'));
  await h.wait(400);
  expect((await call(h, 'rooms.mine')).value.length ?? (await call(h, 'rooms.mine')).value.items.length).toBe(2);
  await h.tap(button(dialog(h), 'Wyjdź'));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('guest.crew');
  expect((await call(h, 'rooms.get', ROOM)).code).toBe('not_found');
});
