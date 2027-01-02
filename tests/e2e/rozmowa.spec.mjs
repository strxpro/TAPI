/** One conversation, by touch: everything that can be said, answered, changed and taken back. */
import { test } from './harness.mjs';
import { bubble, button, call, deed, dialog, expect, faults, field, holdBubble, phone, PHOTO, said, screenName, sendButton, sheet, show, signIn, top, words, write } from './rozmowa/lib.mjs';

const CREW = 't-ekipa';
const ZOSIA = 't-zosia';
const open = async (h, talkId = CREW) => {
  await signIn(h);
  await show(h, 'guest.talk', { talkId });
  await expect(top(h).locator('.t-row').last()).toBeVisible();
  // The screen still travels on a busy machine: measure and touch only when it stands.
  await expect.poll(async () => (await top(h).locator('.t-screen').boundingBox()).width).toBe(h.page.viewportSize().width);
};
const last = async (h, talkId = CREW) => (await said(h, talkId)).find(({ me, content }) => me && content.type !== 'info');
/** Three of them stand over the keyboard, six under the plus, and the rest under „Więcej”. */
const CHIPS = { eta: 'Będę za…', here: 'Jestem tu', draw: 'Losuj' };
const plus = async (h, step) => {
  if (CHIPS[step]) {
    await h.tap(button(top(h).locator('.t-quick'), CHIPS[step]));
    await h.wait(300);
    if (step === 'eta') await h.tap(button(top(h).locator('.t-quick'), 'Inna godzina'));
    return h.wait(500);
  }
  await h.tap(top(h).locator('.t-side'));
  await h.wait(500);
  if (['event', 'offer', 'booking'].includes(step)) await h.tap(button(dialog(h), 'Więcej'));
  await h.tap(dialog(h).locator(`[data-step=${step}]`));
  await h.wait(500);
};
const wide = (h) => h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('ROZMOWA-01 pisanie: pole rośnie, wiadomość jest od razu, szkic czeka po powrocie', phone, async (h) => {
  await open(h);
  const one = (await field(h).boundingBox()).height;
  await field(h).fill('pierwszy wiersz\ndrugi wiersz\ntrzeci wiersz');
  await expect.poll(async () => (await field(h).boundingBox()).height).toBeGreaterThan(one + 30);
  await h.tap(sendButton(h));
  await expect(bubble(h, 'trzeci wiersz')).toBeVisible();
  await expect.poll(async () => (await field(h).boundingBox()).height).toBe(one);
  await expect.poll(async () => (await words(h, CREW))[0]).toBe('pierwszy wiersz\ndrugi wiersz\ntrzeci wiersz');
  await field(h).fill('jeszcze nie skończ');
  await h.wait(500);
  await h.emit('back', {});
  await h.wait(600);
  await show(h, 'guest.talk', { talkId: CREW });
  await expect(field(h)).toHaveValue('jeszcze nie skończ');
});

test('ROZMOWA-02 przeciągnięcie dymka odpowiada z cytatem, a cytat prowadzi do oryginału', phone, async (h) => {
  await open(h);
  const row = top(h).locator('.t-row:not([data-me], [data-info]) .t-bubble[data-type=text]').last();
  const quoted = (await row.locator('p').last().innerText()).slice(0, 18);
  await h.drag(row, [96, 2], { ms: 260, rest: 60 });
  await expect(top(h).locator('.t-strip')).toContainText('Odpowiadasz');
  await write(h, 'odpowiadam na to');
  await expect(bubble(h, 'odpowiadam na to').locator('.t-quote')).toContainText(quoted);
  await expect.poll(async () => (await last(h))?.reply?.id ?? null).not.toBeNull();
  await h.tap(bubble(h, 'odpowiadam na to').locator('.t-quote'));
  await expect(top(h).locator('.t-row[data-lit]')).toContainText(quoted);
  // A pull that is too short answers nothing.
  await h.wait(1800);
  await h.drag(top(h).locator('.t-row:not([data-me], [data-info]) .t-bubble[data-type=text]').last(), [30, 0], { rest: 60 });
  await expect(top(h).locator('.t-strip')).toHaveCount(0);
});

test('ROZMOWA-03 przytrzymanie daje reakcje: dotknięciem albo tym samym palcem', phone, async (h) => {
  await open(h);
  await write(h, 'to da się polubić');
  await expect.poll(async () => (await words(h, CREW))[0]).toBe('to da się polubić');
  const it = bubble(h, 'to da się polubić');
  await holdBubble(h, it);
  await expect(top(h).locator('.k-fan button')).toHaveCount(8);
  const boxes = await top(h).locator('.k-fan button').evaluateAll((all) => all.map((one) => { const { left, right, top: up, bottom } = one.getBoundingClientRect(); return { left, right, up, bottom }; }));
  for (const { left, right, up, bottom } of boxes) expect(left >= 0 && right <= 390 && up >= 0 && bottom <= 844).toBe(true);
  await h.tap(top(h).locator('.k-fan button').first());
  const mine = async () => (await last(h)).reactions.filter(({ me }) => me).map(({ key }) => key);
  await expect.poll(mine).toHaveLength(1);
  const [first] = await mine();
  // Without letting go: the finger slides from the bubble on to a reaction.
  const finger = await h.finger(it);
  await h.wait(650);
  const from = await it.boundingBox();
  const goal = await top(h).locator('.k-fan button').nth(3).boundingBox();
  await finger.move(goal.x + goal.width / 2 - (from.x + from.width / 2), goal.y + goal.height / 2 - (from.y + from.height / 2), 260);
  await finger.up();
  await expect.poll(async () => (await mine())[0] !== first && (await mine()).length === 1).toBe(true);
  await expect(top(h).locator('.t-ring')).toHaveCount(0);
  await expect(top(h).locator('.t-row', { hasText: 'to da się polubić' }).locator('.t-reacts [data-mine]')).toHaveCount(1);
  // The same finger, but down, over the deeds: letting go there chooses nothing, a deed waits for a tap of its own.
  const low = await h.finger(it);
  await h.wait(650);
  const now = await it.boundingBox();
  const copy = await top(h).locator('[data-deed=copy]').boundingBox();
  await low.move(copy.x + copy.width / 2 - (now.x + now.width / 2), copy.y + copy.height / 2 - (now.y + now.height / 2), 260);
  await low.up();
  await h.wait(400);
  await expect(top(h).locator('.t-ring')).toHaveCount(1);
  await expect(h.page.getByText('Skopiowane')).toHaveCount(0);
  await h.tap(top(h).locator('[data-deed=copy]'));
  await expect(top(h).locator('.t-ring')).toHaveCount(0);
  await expect(h.page.getByText('Skopiowane').first()).toBeVisible();
});

for (const [name, options] of [['', {}], [' (ograniczony ruch, mały ekran)', { reducedMotion: true, width: 360, height: 640 }]]) test(`ROZMOWA-20 jeden ruch palca po reakcjach: rosną pod palcem, puszczenie obok chowa wszystko, ekran i tekst stoją${name}`, { ...phone, ...options }, async (h) => {
  await open(h);
  const it = top(h).locator('.t-row:not([data-me], [data-info]) .t-bubble[data-type=text]').last();
  const from = await it.boundingBox();
  const middle = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const scroller = top(h).locator('.t-scroll');
  const list = top(h).locator('.t-list');
  const at = async () => [await scroller.evaluate((one) => one.scrollTop), await list.evaluate((one) => getComputedStyle(one).transform)];
  const before = await at();
  const sizes = () => top(h).locator('.k-fan button').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().width));
  const reactions = async () => (await said(h, CREW)).map(({ reactions: all }) => all.length).join();
  const had = await reactions();
  let finger = await h.finger(it);
  await expect(top(h).locator('.k-fan button')).toHaveCount(8);
  await h.wait(450);
  // Over every reaction in one movement: the one under the finger is the biggest, its name stands above, each gives a short tick.
  const spots = await top(h).locator('.k-fan button').evaluateAll((all) => all.map((one) => { const box = one.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2, name: one.getAttribute('aria-label') }; }));
  let here = middle;
  const ticks = h.calls('feel.play').length;
  for (const [i, spot] of spots.entries()) {
    await finger.move(spot.x - here.x, spot.y - here.y, 120);
    here = spot;
    await expect(top(h).locator('.k-fan > b')).toHaveText(spot.name);
    await h.wait(200);
    const now = await sizes();
    expect(now.indexOf(Math.max(...now))).toBe(i);
    expect(now[i]).toBeGreaterThan(70);
  }
  expect(h.calls('feel.play').length - ticks).toBeGreaterThanOrEqual(8);
  expect(await at()).toEqual(before);
  expect(await h.page.evaluate(() => String(getSelection()))).toBe('');
  // Far below, beside everything: it goes away and nothing is chosen.
  await finger.move(200 - here.x, h.page.viewportSize().height - 60 - here.y, 200);
  await expect(top(h).locator('.k-fan > b')).toHaveCount(0);
  await finger.up();
  await expect(top(h).locator('.t-ring')).toHaveCount(0);
  await h.wait(300);
  expect(await reactions()).toBe(had);
  expect(await at()).toEqual(before);
  await expect(dialog(h)).toHaveCount(0);
  // The old way: hold, let go in place, everything waits for a tap; a tap beside closes it.
  finger = await h.finger(it);
  await h.wait(600);
  await finger.move(5, 4, 60);
  await finger.up();
  await h.wait(400);
  await expect(top(h).locator('.k-fan button')).toHaveCount(8);
  await h.tap({ x: 348, y: 70 });
  await expect(top(h).locator('.t-ring')).toHaveCount(0);
  expect(await reactions()).toBe(had);
});

test('ROZMOWA-03 przytrzymany lokal w dymku to nadal wiadomość: jeden wybór wokół palca, nie dwa', phone, async (h) => {
  await signIn(h);
  const { value } = await call(h, 'talks.list');
  const talkId = value.items.find(({ kind }) => kind === 'pair')?.id ?? value.items[0].id;
  const { value: found } = await call(h, 'venues.list', {});
  await call(h, 'talks.send', { talkId, content: { type: 'venue', venueId: found.items[0].id } });
  await show(h, 'guest.talk', { talkId });
  await holdBubble(h, top(h).locator('.t-bubble:has([data-morph^="venue-"])').last());
  await expect(h.page.locator('.k-fan')).toHaveCount(1);
  await expect(h.page.locator('.quick')).toHaveCount(0);
});

test('ROZMOWA-04 swoją wiadomość da się poprawić i usunąć, usuwanie pyta drugi raz', phone, async (h) => {
  await open(h);
  await write(h, 'spotkajmy się o szustej');
  await expect.poll(async () => (await words(h, CREW))[0]).toBe('spotkajmy się o szustej');
  await holdBubble(h, bubble(h, 'o szustej'));
  await deed(h, 'edit');
  await expect(field(h)).toHaveValue('spotkajmy się o szustej');
  await field(h).fill('spotkajmy się o szóstej');
  await h.tap(button(top(h), 'Zapisz poprawkę'));
  await expect.poll(async () => (await words(h, CREW))[0]).toBe('spotkajmy się o szóstej');
  await expect(top(h).locator('.t-row', { hasText: 'o szóstej' })).toContainText('poprawiona');
  await holdBubble(h, bubble(h, 'o szóstej'));
  await deed(h, 'remove');
  expect((await words(h, CREW))[0]).toBe('spotkajmy się o szóstej');
  await deed(h, 'remove');
  await expect(top(h).getByText('Wiadomość usunięta')).toBeVisible();
  await expect.poll(async () => (await words(h, CREW)).includes('spotkajmy się o szóstej')).toBe(false);
});

test('ROZMOWA-05 zdjęcie z podpisem idzie do rozmowy, otwiera się na cały ekran i jest w galerii', { ...phone, native: { 'photo.get': PHOTO } }, async (h) => {
  await open(h);
  await plus(h, 'library');
  await dialog(h).locator('textarea, input[type=text], input:not([type])').last().fill('kolacja');
  await h.tap(button(dialog(h), 'Wyślij zdjęcie'));
  await expect.poll(async () => (await last(h))?.content).toMatchObject({ type: 'photo', text: 'kolacja' });
  await h.tap(top(h).locator('.t-photo > button').last());
  await expect(top(h).locator('.t-viewer')).toBeVisible();
  await expect(top(h).locator('.t-viewer footer')).toContainText('kolacja');
  await h.wait(500);
  // A pull down puts it back.
  await h.drag({ x: 195, y: 380 }, [0, 220], { ms: 200, rest: 60 });
  await expect(top(h).locator('.t-viewer')).toHaveCount(0);
  // The touched photo is gone from the page: Chromium now and then makes no click of a touch that comes right after it.
  await h.wait(500);
  await h.tap(top(h).locator('.t-title'));
  await h.wait(700);
  await h.tap(top(h).locator('[data-tool=gallery]'));
  await expect.poll(() => screenName(h)).toBe('guest.talk-photos');
  await expect(top(h).locator('.t-month button')).toHaveCount(2);
  await h.wait(500);
  await h.tap(top(h).locator('.t-month button').last());
  await h.wait(500);
  await h.tap(button(top(h), 'Pokaż w rozmowie'));
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  await expect(top(h).locator('.t-row[data-lit]')).toBeVisible();
});

/** The first bytes of an m4a, enough to be recognised. */
const M4A = Buffer.from([0, 0, 0, 28, ...Buffer.from('ftypM4A '), 0, 0, 0, 0]).toString('base64');
const recorder = () => {
  let end = () => {};
  return {
    'voice.start': { status: 'recording' },
    'voice.result': () => new Promise((resolve) => (end = resolve)),
    'voice.stop': () => (end({ status: 'recorded', base64: M4A, mime: 'audio/mp4', ms: 2400, ending: 'stopped' }), null),
    'voice.cancel': () => (end({ status: 'cancelled' }), null),
  };
};
test('ROZMOWA-06 głosówka: trzymasz i mówisz, puszczenie wysyła, przesunięcie w lewo kasuje', { ...phone, native: recorder() }, async (h) => {
  await open(h);
  const mic = top(h).locator('.t-main');
  const speak = async (n) => { for (let i = 1; i <= n; i++) await h.emit('voice', { level: 20 + (i % 9) * 8, seconds: i * 0.08 }); };
  let finger = await h.finger(mic);
  await expect(top(h).locator('.t-live')).toBeVisible();
  await speak(20);
  await finger.move(-170, 0, 220);
  await expect(top(h).locator('[data-far]')).toHaveCount(1);
  await finger.up();
  await expect(top(h).locator('.t-live')).toHaveCount(0);
  await h.wait(500);
  expect((await said(h, CREW)).some(({ content, me }) => me && content.type === 'voice')).toBe(false);
  finger = await h.finger(mic);
  await expect(top(h).locator('.t-live')).toBeVisible();
  await speak(30);
  await h.wait(700);
  await finger.up();
  await expect.poll(async () => (await last(h))?.content.type).toBe('voice');
  await expect(top(h).locator('.t-row[data-me] .t-voice')).toHaveCount(1);
  await expect(top(h).locator('.t-live')).toHaveCount(0);
});

test('ROZMOWA-07 ankieta o miejsce: głos rośnie w oknie, autor ją zamyka', phone, async (h) => {
  await open(h);
  await plus(h, 'poll');
  for (let i = 0; i < 2; i++) {
    await h.tap(button(dialog(h), 'Dodaj miejsce'));
    await h.wait(500);
    await h.tap(dialog(h).locator('.t-pick').nth(i));
    await h.wait(500);
  }
  await h.tap(dialog(h).locator('.sheet-foot button').last());
  await expect.poll(async () => (await last(h))?.content.type).toBe('poll');
  const card = top(h).locator('.t-row[data-me] .t-poll').last();
  await h.wait(600);
  await h.tap(card.locator('button[aria-pressed]').first());
  await expect.poll(async () => (await last(h)).content.poll.options.map(({ mine }) => mine)).toEqual([true, false]);
  await h.tap(card.getByRole('button', { name: 'Zakończ ankietę' }));
  await expect.poll(async () => Boolean((await last(h)).content.poll.closedAt)).toBe(true);
  await expect(card).toContainText('Wygrywa');
});

test('ROZMOWA-08 los wybiera osobę, wszyscy widzą to samo, co wylosował serwer', phone, async (h) => {
  await open(h);
  await plus(h, 'draw');
  await h.tap(dialog(h).locator('[data-option=people], [data-option=person]').first());
  await h.wait(400);
  await h.tap(dialog(h).locator('.sheet-foot button').last());
  await expect.poll(async () => (await last(h))?.content.type).toBe('draw');
  const { content: { draw } } = await last(h);
  const winner = draw.pool.find(({ id }) => id === draw.winner);
  await expect(top(h).locator('.t-row[data-me] .t-draw').last()).toContainText(winner.name.split(' ')[0], { timeout: 9000 });
});

test('ROZMOWA-09 „będę za”: chip pyta o minuty, da się przesunąć i powiedzieć „Jestem”', phone, async (h) => {
  await open(h);
  await h.tap(top(h).locator('.t-quick button').first());
  await h.wait(400);
  await h.tap(top(h).locator('.t-quick button', { hasText: '15' }).first());
  await expect.poll(async () => (await last(h))?.content.type).toBe('eta');
  const planned = (await last(h)).content.eta.arriveAt;
  const card = top(h).locator('.t-row[data-me] .t-eta').last();
  await expect(card).toContainText('14:15');
  await h.wait(500);
  await h.tap(card.locator('.t-do button').first());
  await expect.poll(async () => Date.parse((await last(h)).content.eta.arriveAt) - Date.parse(planned)).toBeGreaterThan(0);
  await h.tap(card.getByRole('button', { name: 'Jestem' }));
  await expect.poll(async () => Boolean((await last(h)).content.eta.arrivedAt)).toBe(true);
});

test('ROZMOWA-10 lokal, plan, wydarzenie, oferta, naklejka i „tu jestem” idą z plusa jako kafle', phone, async (h) => {
  await open(h);
  for (const [step, type, pick] of [['place', 'venue', '.t-pick'], ['plan', 'plan', '.t-pick'], ['event', 'event', '.t-pick'], ['offer', 'offer', '.t-pick'], ['stickers', 'sticker', '.t-stickers button']]) {
    await plus(h, step);
    await h.tap(dialog(h).locator(pick).first());
    await expect.poll(async () => (await last(h))?.content.type, { message: step }).toBe(type);
    await h.wait(700);
  }
  await plus(h, 'here');
  await expect(button(dialog(h), 'Wyślij ten punkt')).toBeDisabled();
  await h.drag(dialog(h).locator('.t-mappick'), [-60, -40], { ms: 260, rest: 80 });
  await h.tap(button(dialog(h), 'Wyślij ten punkt'));
  await expect.poll(async () => (await last(h))?.content.type).toBe('here');
  expect(await wide(h)).toBe(true);
});

test('ROZMOWA-11 wzmianka podpowiada imiona, efekt z przytrzymania idzie z wiadomością', phone, async (h) => {
  await open(h);
  await field(h).fill('hej @zo');
  await h.tap(top(h).locator('.t-quick button', { hasText: 'Zosia' }));
  await expect(field(h)).toHaveValue(/^hej @Zosia /);
  await h.hold(sendButton(h), 550);
  await expect(top(h).locator('[data-effect-key]')).toHaveCount(5);
  await h.wait(300);
  await h.tap(top(h).locator('[data-effect-key=confetti]'));
  await expect.poll(async () => (await last(h))?.effect ?? null).toBe('confetti');
  expect((await last(h)).mentions?.length ?? 0).toBe(1);
  await expect(bubble(h, 'hej @Zosia').locator('.t-at')).toHaveText(/@Zosia/);
});

test('ROZMOWA-12 szukanie prowadzi do miejsca, przypięta wiadomość stoi u góry', phone, async (h) => {
  await open(h);
  await h.tap(top(h).locator('.t-title'));
  await h.wait(600);
  await h.tap(top(h).locator('[data-tool=search]'));
  await h.wait(500);
  await dialog(h).locator('input').fill('nic takiego tu nie pada');
  await expect(dialog(h).locator('.t-found')).toHaveCount(0);
  await dialog(h).locator('input').fill('hamulec');
  await h.tap(dialog(h).locator('.t-found').first());
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  await expect(top(h).locator('.t-row[data-lit]')).toContainText('hamulec');
  await h.wait(1200);
  await holdBubble(h, top(h).locator('.t-row', { hasText: 'Naprawiłem hamulec' }).first().locator('.t-bubble'));
  await deed(h, 'pin');
  await expect(top(h).locator('.t-pinned')).toContainText('Naprawiłem hamulec');
  await expect.poll(async () => (await call(h, 'talks.get', { talkId: CREW })).value.pin?.content.text ?? '').toContain('hamulec');
});

test('ROZMOWA-13 przekazanie dalej: do kilku rozmów naraz, każda dostaje raz', phone, async (h) => {
  await open(h);
  await write(h, 'przekaż to dalej');
  await expect.poll(async () => (await words(h, CREW))[0]).toBe('przekaż to dalej');
  await holdBubble(h, bubble(h, 'przekaż to dalej'));
  await deed(h, 'forward');
  await h.wait(500);
  await h.tap(dialog(h).locator('.t-pick', { hasText: 'Zosia' }));
  await h.tap(dialog(h).locator('.t-pick', { hasText: 'Hania' }));
  await h.tap(button(dialog(h), 'Wyślij do 2 rozmów'));
  for (const to of [ZOSIA, 't-ola']) await expect.poll(async () => (await words(h, to)).filter((text) => text === 'przekaż to dalej').length).toBe(1);
  await expect(h.page.getByText('Poszło do 2 rozmów')).toBeVisible();
});

test('ROZMOWA-14 grupa: nazwa, kolor, znak, wyciszenie, nowy link, wyjście po pytaniu', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'talk-new', {});
  await h.tap(dialog(h).locator('.sheet-foot button').last());
  await expect(dialog(h).locator('[data-wrong]')).toBeVisible();
  await dialog(h).locator('input').first().fill('Pierogarze');
  await h.tap(dialog(h).locator('.t-heads button').first());
  await h.tap(dialog(h).locator('.sheet-foot button').last());
  const crew = async () => (await call(h, 'talks.list')).value.items.find(({ name }) => /^Pieroga/.test(name));
  await expect.poll(async () => (await crew())?.members).toBe(2);
  const { id } = await crew();
  await show(h, 'guest.talk-about', { talkId: id });
  const about = async () => (await call(h, 'talks.get', { talkId: id })).value;
  await top(h).locator('input').first().fill('Pierogarze z Podgórza');
  await top(h).locator('input').first().blur();
  await expect.poll(async () => (await about()).name).toBe('Pierogarze z Podgórza');
  const before = await about();
  await h.tap(top(h).locator('.t-colours button[aria-checked=false]').first());
  await expect.poll(async () => (await about()).theme !== before.theme).toBe(true);
  await h.tap(top(h).locator('.t-signs button[aria-checked=false]').first());
  await expect.poll(async () => (await about()).sign !== before.sign).toBe(true);
  await h.tap(top(h).locator('[data-tool=mute]'));
  await h.wait(400);
  await h.tap(button(top(h), 'Na godzinę'));
  await expect.poll(async () => Boolean((await about()).muted)).toBe(true);
  await expect(top(h).locator('.t-about')).toContainText('Cicho do');
  await h.tap(button(top(h), 'Wyjdź z grupy'));
  await h.wait(300);
  expect((await about()).id).toBe(id);
  await h.tap(button(top(h), 'Tak, wychodzę'));
  await expect.poll(async () => (await call(h, 'talks.get', { talkId: id })).code).toBe('not_found');
});

test('ROZMOWA-15 pusta rozmowa zachęca, „Pomachaj” wysyła naklejkę', phone, async (h) => {
  await signIn(h);
  const { value } = await call(h, 'talks.create', { name: 'Nowi', theme: 'sky', sign: 'dice', personIds: [] });
  await show(h, 'guest.talk', { talkId: value.id });
  await expect(top(h).locator('.t-start[data-empty]')).toContainText('Nowi');
  await h.tap(button(top(h), 'Pomachaj'));
  await expect.poll(async () => (await last(h, value.id))?.content.type).toBe('sticker');
});

// The queue that survives a closed app is written down only with a real server: src/view/api/talks.test.ts.
test('ROZMOWA-16 bez sieci: wiadomość czeka także po wyjściu z rozmowy, błąd ładowania ma „ponów”', phone, async (h) => {
  await open(h);
  await faults(h, { 'talks.send': { code: 'offline' } });
  await write(h, 'z tunelu');
  await expect(top(h).locator('.t-row[data-state=waiting]')).toContainText('z tunelu');
  await h.wait(600);
  await h.emit('back', {});
  await h.wait(600);
  await show(h, 'guest.talk', { talkId: CREW });
  await expect(top(h).locator('.t-row[data-state=waiting]')).toContainText('z tunelu');
  await faults(h, {});
  await expect.poll(async () => (await words(h, CREW)).filter((text) => text === 'z tunelu').length, { timeout: 15000 }).toBe(1);
  await faults(h, { 'talks.sync': { code: 'server' }, 'talks.messages': { code: 'server' }, 'talks.get': { code: 'server' } });
  await show(h, 'guest.talk', { talkId: 't-ola' });
  await expect(top(h).locator('.t-alone button')).toBeVisible({ timeout: 15000 });
  await faults(h, {});
  await h.tap(top(h).locator('.t-alone button').first());
  await expect(top(h).locator('.t-row').first()).toBeVisible();
});

test('ROZMOWA-17 klawiatura podnosi dół i nic nie buduje się od nowa', phone, async (h) => {
  await open(h);
  await top(h).locator('.t-list').evaluate((el) => { window.rows = [...el.children]; window.builds = 0; new MutationObserver((all) => { window.builds += all.filter(({ type }) => type === 'childList').length; }).observe(el, { childList: true, subtree: true }); });
  const low = (await top(h).locator('.t-write').boundingBox()).y;
  await h.emit('keyboard', { height: 336, ms: 250 });
  await h.wait(500);
  const box = await top(h).locator('.t-write').boundingBox();
  expect(box.y).toBeLessThan(low - 150);
  expect(box.y + box.height).toBeLessThanOrEqual(844 - 336);
  expect(await top(h).locator('.t-list').evaluate((el) => window.builds === 0 && window.rows.every((row) => row.isConnected))).toBe(true);
  await expect(top(h).locator('.t-row .t-bubble').last()).toBeInViewport();
  await h.emit('keyboard', { height: 0, ms: 250 });
  await h.wait(500);
  expect(Math.abs((await top(h).locator('.t-write').boundingBox()).y - low)).toBeLessThan(1);
});

test('ROZMOWA-18 wejście z linku: kto zaprasza, „Dołącz”, zły link mówi prawdę', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.talk-join', { code: 'NIEMATAKIEGO' });
  await expect(top(h)).toContainText(/nie/i);
  await expect(button(top(h), 'Dołącz')).toHaveCount(0);
  const { value: { code } } = await call(h, 'talks.get', { talkId: CREW });
  await show(h, 'guest.talk-join', { code });
  await expect(top(h).locator('.t-door')).toContainText('Zawsze głodni');
  await h.tap(top(h).locator('.t-join button').last());
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  // The same from outside: a link somebody sent, and a notification about a message.
  await h.emit('opened', { from: 'link', url: `https://tapi.app/c/${code}` });
  await expect.poll(() => screenName(h)).toBe('guest.talk-join');
  await expect(top(h).locator('.t-door')).toContainText('Zawsze głodni');
  await h.emit('opened', { from: 'notification', link: { to: 'talk', talkId: ZOSIA } });
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  await expect(top(h).locator('.t-title')).toContainText('Zosia');
});

for (const [name, options] of [['ograniczony ruch, ciemno', { reducedMotion: true, theme: 'dark' }], ['mały ekran', { width: 360, height: 640 }]]) {
  test(`ROZMOWA-19 ${name}: nic nie wychodzi poza ekran, cele mają 44 px`, { ...phone, ...options }, async (h) => {
    await open(h);
    expect(await wide(h)).toBe(true);
    const small = await top(h).locator('.t-foot button, .t-top-bar button').evaluateAll((all) => all.map((one) => { const { width, height } = one.getBoundingClientRect(); return [one.getAttribute('aria-label') ?? one.textContent, Math.round(width), Math.round(height)]; }).filter(([, w, hi]) => w < 44 || hi < 44));
    expect(small).toEqual([]);
    await write(h, 'BardzoDługieSłowoBezŻadnejSpacjiKtóreNieMieściSięWJednymWierszuNaTelefonie');
    await h.wait(500);
    expect(await wide(h)).toBe(true);
    const box = await bubble(h, 'BardzoDługieSłowo').boundingBox();
    expect(box.x >= 0 && box.x + box.width <= (options.width ?? 390)).toBe(true);
  });
}
