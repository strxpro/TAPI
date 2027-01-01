import { expect } from './harness.mjs';
import { ask, button, check, faults, press } from './biz-start/phone.mjs';

const V = { venueId: 'v-zorzyk' };
const open = (h) => h.page.getByRole('switch', { name: 'Lokal jest dziś otwarty' });
const today = async (h) => (await ask(h, 'biz.today.get', V)).value;

check('B-DZIS-01 liczba jest prawdziwa, a w czasie czekania nie ma zera', {}, async (h) => {
  const now = await today(h);
  await expect(h.page.getByRole('button', { name: new RegExp(`Zorzyk, ${now.taps.today} skan`) })).toBeVisible();
  await faults(h, { 'biz.today.get': { delayMs: 3000 } });
  await press(h, /Zmień lokal/);
  await press(h, /Ulep/);
  await expect(h.page.getByRole('button', { name: /, 0 skan|Czekamy/ })).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: /^Ulep, \d+ skan/ })).toBeVisible();
});

check('B-DZIS-01 bez skanów: „Czekamy na pierwszy skan”', { before: (_, demo) => demo.set('2027-01-14', '05:10') }, async (h) => {
  await expect(h.page.getByRole('button', { name: /Czekamy na pierwszy skan/ })).toBeVisible();
});

check('B-DZIS-03 B-DZIS-06 stuknięcie gościa wpada na żywo, jedna wibracja, bez imion', {}, async (h) => {
  const before = (await today(h)).taps.today;
  const answer = button(h, 'Przyjmij');
  const place = await answer.boundingBox();
  const felt = h.calls('feel').length;
  // The team's own taps do not count, so here somebody else's arrives with the next answer of the server.
  await h.page.evaluate(() => {
    const { engine } = globalThis.__shell.data;
    const call = engine.call.bind(engine);
    engine.call = async (method, ...rest) => {
      const answer = await call(method, ...rest);
      if (method !== 'biz.today.get') return answer;
      const at = new Date().toISOString();
      return { ...answer, taps: { ...answer.taps, today: answer.taps.today + 1 }, feed: [{ at, kind: 'first_tap' }, ...answer.feed] };
    };
  });
  await expect(h.page.getByRole('button', { name: new RegExp(`Zorzyk, ${before + 1} skan`) })).toBeVisible({ timeout: 20_000 });
  await h.wait(1200);
  expect(h.calls('feel').length - felt).toBe(1);
  expect(await answer.boundingBox()).toEqual(place);
  await expect(h.page.locator('.k-screen >> visible=true').last()).not.toContainText('Hanka');
});

check('B-DZIS-04 zamknięte dziś: rezerwacje zostają i ekran mówi ile', {}, async (h) => {
  const { bookings } = await today(h);
  await open(h).click();
  await expect(open(h)).toHaveAttribute('aria-checked', 'false');
  await expect(h.page.getByText('Zamknięte dziś')).toBeVisible();
  await expect(button(h, new RegExp(`Zostają? ${bookings.confirmed}|Zostaje ${bookings.confirmed}`))).toBeVisible();
  const after = await today(h);
  expect(after.closedToday).toBe(true);
  expect(after.bookings.confirmed).toBe(bookings.confirmed);
  await open(h).click();
  await expect.poll(async () => (await today(h)).closedToday).toBe(false);
});

check('B-DZIS-04 bez sieci przełącznik wraca i mówi dlaczego', { allowErrors: true }, async (h) => {
  await faults(h, { 'biz.hours.setToday': { code: 'offline' } });
  await open(h).click();
  await expect(h.page.locator('.k-say')).toContainText('Nie ma sieci');
  await expect(open(h)).toHaveAttribute('aria-checked', 'true');
  expect((await today(h)).closedToday).toBe(false);
});

check('B-DZIS-05 jedna podpowiedź prowadzi w dobre miejsce', { venue: 'v-ulep' }, async (h) => {
  const { hint } = await today(h).then(() => ask(h, 'biz.today.get', { venueId: 'v-ulep' })).then(({ value }) => value);
  await h.tap(h.page.locator('[data-morph="biz-hint"]').last());
  await h.wait(400);
  expect(await h.page.evaluate(() => globalThis.__shell.router.screen.name)).toBe(HINTS.find(([{ key }]) => key === hint.key)[1]);
});

check('B-DZIS-07 360×640: prośba o stolik i przełącznik bez przewijania', { width: 360, height: 640, safeArea: { top: 24, bottom: 0 } }, async (h) => {
  const nav = await h.page.locator('.nav').boundingBox();
  for (const target of [button(h, 'Przyjmij'), button(h, 'Odmów'), open(h)]) {
    const box = await target.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(nav.y + 8);
  }
  // The number of the day stays the biggest thing, also on a small phone.
  expect((await h.page.locator('.dz-number .k-word').first().boundingBox()).height).toBeGreaterThanOrEqual(80);
});

check('B-DZIS przyjęcie prosto z Dziś i odwołanie', {}, async (h) => {
  const [first] = (await ask(h, 'biz.bookings.list', { ...V, date: '2027-01-13' })).value.bookings.filter(({ status }) => status === 'pending');
  await press(h, 'Przyjmij');
  await expect(h.page.locator('.k-say')).toContainText(`Przyjęta, ${first.time}`);
  const status = async () => (await ask(h, 'biz.bookings.list', { ...V, date: '2027-01-13' })).value.bookings.find(({ id }) => id === first.id).status;
  expect(await status()).toBe('confirmed');
});

check('W-20 dwa lokale: zmiana po nazwie, każdy ma swoje liczby', {}, async (h) => {
  await press(h, /Zmień lokal, teraz: Zorzyk/);
  await press(h, /Ulep/);
  const ulep = (await ask(h, 'biz.today.get', { venueId: 'v-ulep' })).value;
  await expect(h.page.getByRole('button', { name: new RegExp(`^Ulep, ${ulep.taps.today} skan`) })).toBeVisible();
});

const SOON = '2027-01-20T21:00:00.000Z';
/** Every hint the server can give, and the place where it is done. */
const HINTS = [
  [{ key: 'finish_card' }, 'biz.start'], [{ key: 'waiting_for_tapi' }, 'biz.start'], [{ key: 'add_hours' }, 'biz.hours'], [{ key: 'add_photo' }, 'biz.photos'],
  [{ key: 'add_menu' }, 'biz.menu'], [{ key: 'add_offer' }, 'biz.offer-edit'], [{ key: 'order_stand' }, 'biz.stands'], [{ key: 'answer_bookings', count: 2 }, 'biz.bookings'],
  [{ key: 'answer_reviews', count: 3 }, 'biz.reviews'], [{ key: 'offer_ending', offerId: 'o-zorzyk-sernik', at: SOON }, 'biz.offer-edit'], [{ key: 'trial_ending', at: SOON, days: 7 }, 'biz.plan'],
  [{ key: 'plan_ending', at: SOON, days: 7 }, 'biz.plan'], [{ key: 'quiet', days: 9 }, 'biz.stands'],
];
check('B-DZIS-05 każda podpowiedź ma gotowe zdanie i prowadzi tam, gdzie się to robi', {}, async (h) => {
  await h.page.evaluate(() => {
    const { engine } = globalThis.__shell.data;
    const call = engine.call.bind(engine);
    engine.call = async (method, ...rest) => {
      const answer = await call(method, ...rest);
      // Nothing to answer on any day we can open: then the sentence itself leads to the bookings.
      if (method === 'biz.bookings.days') return answer.map((day) => ({ ...day, pending: 0 }));
      return method === 'biz.today.get' ? { ...answer, bookings: { ...answer.bookings, pending: 0, next: null }, hint: globalThis.__hint } : answer;
    };
  });
  for (const [hint, place] of HINTS) {
    await h.page.evaluate(async (given) => {
      globalThis.__hint = given;
      await globalThis.__shell.data.refreshAll();
    }, hint);
    const block = h.page.locator('[data-morph="biz-hint"]').last();
    await expect(block, hint.key).toBeVisible();
    await h.wait(400);
    expect(await block.innerText(), hint.key).not.toMatch(/[{}]|undefined|NaN/);
    // Letters that wait come first now, so on a phone the hint is a little lower.
    await block.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await h.wait(200);
    await h.tap(block);
    await h.wait(900);
    expect(await h.page.evaluate(() => globalThis.__shell.router.screen.name), hint.key).toBe(place);
    await h.page.evaluate(() => (globalThis.__shell.router.back(), globalThis.__shell.router.select('biz.today')));
    await h.wait(700);
  }
});

check('B-DZIS-02 piątek wieczorem: prośba na jutro stoi na Dziś, z dniem, i odpowiada się na nią jednym stuknięciem', { date: '2027-01-15', time: '19:40' }, async (h) => {
  const tomorrow = { ...V, date: '2027-01-16' };
  const waiting = async () => (await ask(h, 'biz.bookings.list', tomorrow)).value.bookings.filter(({ status }) => status === 'pending');
  const [first, second] = await waiting();
  await expect(h.page.locator('.rz-ask-day').last()).toHaveText('jutro');
  await press(h, 'Przyjmij');
  await expect.poll(async () => (await waiting()).map(({ id }) => id)).toEqual([second.id]);
  await expect(h.page.locator('.rz-ask').last()).toHaveAttribute('aria-label', new RegExp(`jutro, ${second.time}`));
  expect(first.id).not.toBe(second.id);
});

check('B-DZIS-08 pinezki dnia: pociągnięta pochyla się za palcem i wraca, stuknięta otwiera swoją liczbę', {}, async (h) => {
  const pin = h.page.locator('.dp > li').first();
  await pin.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(400);
  const lean = () => pin.evaluate((element) => Number(/rotate\((-?[\d.]+)deg/.exec(element.style.transform)?.[1] ?? 0));
  const box = await pin.boundingBox();
  const glass = await h.page.context().newCDPSession(h.page);
  const touch = (type, dx = 0) => glass.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2 + dx, y: box.y + 50 }] });
  await touch('touchStart');
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', i * 5);
    await h.wait(16);
  }
  await h.wait(100);
  expect(await lean()).toBeGreaterThan(8);
  await touch('touchEnd');
  await h.wait(1500);
  expect(Math.abs(await lean())).toBeLessThan(0.5);
  await expect(h.page.locator('.layer:not([data-away])').last()).toHaveAttribute('data-screen', 'biz.today');
  await h.tap(pin.getByRole('button', { name: /^Kupony odebrane/ }));
  await expect(h.page.locator('.layer:not([data-away])').last()).toHaveAttribute('data-screen', 'biz.offers');
});

check('B-DZIS-05 obsługa: plakietka planu mówi, co on daje i kto go zmienia; lista lokali ma plany, a inny lokal zaczyna się od góry', {}, async (h) => {
  const layer = h.page.locator('.layer[data-screen="biz.today"]');
  const scrolled = () => layer.evaluate((el) => Math.max(0, ...[...el.querySelectorAll('*')].map(({ scrollTop }) => scrollTop)));
  await layer.evaluate((el) => [...el.querySelectorAll('*')].find((one) => one.scrollHeight > one.clientHeight + 200 && getComputedStyle(one).overflowY !== 'visible')?.scrollTo(0, 400));
  await h.wait(300);
  expect(await scrolled()).toBeGreaterThan(200);
  await press(h, /Zmień lokal/);
  await h.wait(600);
  await expect(h.page.getByRole('button', { name: /Zorzyk.*PRO/ }).last()).toBeVisible();
  await press(h, /^Ulep/);
  await h.wait(900);
  expect(await scrolled()).toBe(0);
  await press(h, /^Plan BASE/);
  await h.wait(600);
  await expect(h.page.locator('.bp-tell')).toContainText('Plan zmienia właściciel.');
  await expect(h.page.locator('.bp-tell')).toContainText('Wizytówka i jedna oferta');
});
