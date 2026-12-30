import { expect } from './harness.mjs';
import { ask, button, check, faults, press } from './biz-start/phone.mjs';

const V = { venueId: 'v-zorzyk' };
const today = async (h) => (await ask(h, 'biz.today.get', V)).value;

check('B-DZIS-01 liczba jest prawdziwa, a w czasie czekania nie ma zera', {}, async (h) => {
  const now = await today(h);
  await expect(h.page.getByRole('button', { name: new RegExp(`Zorzyk, ${now.taps.today} stuknię`) })).toBeVisible();
  await faults(h, { 'biz.today.get': { delayMs: 3000 } });
  await press(h, /Zmień lokal/);
  await press(h, /Ulep/);
  await expect(h.page.getByRole('button', { name: /, 0 stuknię|Czekamy/ })).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: /^Ulep, \d+ stuknię/ })).toBeVisible();
});

check('B-DZIS-01 bez stuknięć: „Czekamy na pierwsze stuknięcie”', { before: (_, demo) => demo.set('2027-01-14', '05:10') }, async (h) => {
  await expect(h.page.getByRole('button', { name: /Czekamy na pierwsze stuknięcie/ })).toBeVisible();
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
  await expect(h.page.getByRole('button', { name: new RegExp(`Zorzyk, ${before + 1} stuknię`) })).toBeVisible({ timeout: 20_000 });
  await h.wait(1200);
  expect(h.calls('feel').length - felt).toBe(1);
  expect(await answer.boundingBox()).toEqual(place);
  await expect(h.page.locator('.k-screen >> visible=true').last()).not.toContainText('Hanka');
});

check('B-DZIS-04 zamknięte dziś: rezerwacje zostają i ekran mówi ile', {}, async (h) => {
  const { bookings } = await today(h);
  await h.page.getByRole('radio', { name: 'Zamknij' }).click();
  await expect(h.page.getByRole('radio', { name: 'Zamknięte dziś' })).toHaveAttribute('aria-checked', 'true');
  await expect(button(h, new RegExp(`Zostają? ${bookings.confirmed}|Zostaje ${bookings.confirmed}`))).toBeVisible();
  const after = await today(h);
  expect(after.closedToday).toBe(true);
  expect(after.bookings.confirmed).toBe(bookings.confirmed);
  await h.page.getByRole('radio', { name: 'Otwórz' }).click();
  await expect.poll(async () => (await today(h)).closedToday).toBe(false);
});

check('B-DZIS-04 bez sieci przełącznik wraca i mówi dlaczego', { allowErrors: true }, async (h) => {
  await faults(h, { 'biz.hours.setToday': { code: 'offline' } });
  await h.page.getByRole('radio', { name: 'Zamknij' }).click();
  await expect(h.page.locator('.k-say')).toContainText('Nie ma sieci');
  await expect(h.page.getByRole('radio', { name: 'Zamknij' })).toHaveAttribute('aria-checked', 'false');
  expect((await today(h)).closedToday).toBe(false);
});

check('B-DZIS-05 jedna podpowiedź prowadzi w dobre miejsce', { venue: 'v-ulep' }, async (h) => {
  const { hint } = await today(h).then(() => ask(h, 'biz.today.get', { venueId: 'v-ulep' })).then(({ value }) => value);
  expect(hint.key).toBe('answer_reviews');
  await press(h, /Opinie bez odpowiedzi/);
  await h.wait(400);
  expect(await h.page.evaluate(() => globalThis.__shell.router.screen.name)).toBe('biz.reviews');
});

check('B-DZIS-07 360×640: liczba, prośba i przełącznik bez przewijania', { width: 360, height: 640, safeArea: { top: 24, bottom: 0 } }, async (h) => {
  const nav = await h.page.locator('.nav').boundingBox();
  for (const target of [button(h, 'Przyjmij'), button(h, 'Odmów'), h.page.getByRole('radio', { name: 'Zamknij' })]) {
    const box = await target.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(nav.y + 8);
  }
  expect((await h.page.locator('.k-count').first().boundingBox()).height).toBeGreaterThanOrEqual(56);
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
  await expect(h.page.getByRole('button', { name: new RegExp(`^Ulep, ${ulep.taps.today} stuknię`) })).toBeVisible();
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
