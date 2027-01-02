/** The surprise of the day: a finger, a shake, a button; the same prize on another phone, a guest without an account, no network. */
import { test } from './harness.mjs';
import { card, expect, how, open, paint, phone, pixels, scratch } from './nagrody/lib.mjs';
import { call, faults, later, show, signIn } from './stuknij/lib.mjs';

const today = (h) => call(h, 'daily.get').then(({ value }) => value);
const balance = (h) => call(h, 'points.get').then(({ value }) => value.balance);

test('N-01 palec ściera farbę, od połowy odsłania się sama, a punkty przybywają raz', phone, async (h) => {
  await signIn(h);
  const before = await balance(h);
  await show(h, 'guest.surprise');
  expect(await pixels(h)).toBeLessThanOrEqual(360 * 360);
  // Nobody has touched it: the server has given nothing away, and nothing has been counted.
  expect((await today(h)).prize).toBeNull();
  const number = h.page.locator('.zd-balance');
  await expect(number).toContainText(String(before));
  await scratch(h);
  await open(h);
  const { prize, done } = await today(h);
  expect(done).toBe(1);
  await expect(card(h)).toContainText(prize.kind === 'points' ? `+${prize.points}` : prize.kind === 'double' ? '×2' : prize.claim.title.pl);
  expect(await balance(h)).toBe(before + (prize.kind === 'points' ? prize.points : 0));
  // They fly to the number above, and only then it grows.
  await expect(number).toContainText(String(await balance(h)));
  await expect(how(h)).toContainText('Jutro następna');
  await expect(how(h).getByRole('listitem')).toHaveCount(7);
  expect(await pixels(h)).toBe(0);
  await expect(h.page.locator('.zd-sky')).toHaveCount(0);
  // Once more on the same day: the same answer, not another prize.
  await call(h, 'daily.open');
  expect((await today(h)).prize).toEqual(prize);
  expect(await balance(h)).toBe(before + (prize.kind === 'points' ? prize.points : 0));
});

test('N-02 potrząśnięcie robi to samo, trzecie zawsze otwiera; telefon słucha tylko wtedy, gdy zdrapka jest na ekranie', phone, async (h) => {
  await signIn(h);
  expect(h.calls('motion.watch')).toHaveLength(0);
  await show(h, 'guest.surprise');
  await expect(how(h)).toContainText('Zdrap albo potrząśnij');
  expect(h.calls('motion.watch').at(-1).params).toEqual({ on: true });
  const still = await card(h).locator('.zd-bump').evaluate((one) => one.style.transform);
  await h.emit('shake', { force: 0.7 });
  await expect.poll(() => card(h).locator('.zd-bump').evaluate((one) => one.style.transform)).not.toBe(still);
  await h.wait(1200);
  for (let i = 0; i < 2 && (await paint(h).count()); i++) { await h.emit('shake', { force: 0.9 }); await h.wait(1200); }
  await open(h);
  expect(h.calls('motion.watch').at(-1).params).toEqual({ on: false });
});

test('N-03 w sekcji na „Odkrywaj” palec w górę przewija, a nie zdrapuje', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.test-section');
  await h.page.locator('.zd-section').evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.wait(500);
  const top = () => h.page.locator('.zd-section').evaluate((one) => one.getBoundingClientRect().top);
  const from = await top();
  await h.drag(paint(h), [0, -160], { ms: 220 });
  await h.wait(700);
  expect(await top()).toBeLessThan(from - 80);
  expect((await today(h)).prize).toBeNull();
  await scratch(h);
  await open(h);
  expect((await today(h)).prize).not.toBeNull();
  await h.tap(h.page.getByRole('button', { name: /^Sklep z nagrodami/ }));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('guest.shop');
});

test('N-04 mniej ruchu: zwykły guzik „Odsłoń”, bez lotu i bez okruchów', { ...phone, reducedMotion: true }, async (h) => {
  await signIn(h);
  await show(h, 'guest.surprise');
  await h.tap(how(h).getByRole('button', { name: 'Odsłoń', exact: true }));
  await open(h);
  await expect(card(h).locator('.zd-prize')).toBeVisible();
  await expect(h.page.locator('.zd-sky')).toHaveCount(0);
});

test('N-05 bez sieci farba schodzi, a nagroda poczeka i przyjdzie sama', { ...phone, allowErrors: true }, async (h) => {
  await signIn(h);
  await show(h, 'guest.surprise');
  await faults(h, { 'daily.open': { code: 'offline' } });
  await scratch(h);
  await expect(h.page.getByText('Brak internetu. Niespodzianka poczeka.')).toBeVisible();
  await expect(card(h).locator('.zd-prize')).toHaveCount(0);
  await faults(h, {});
  await expect(card(h).locator('.zd-prize')).toBeVisible({ timeout: 15_000 });
});

test('N-06 bez konta też się zdrapuje; punkty czekają na konto założone tego samego dnia', { ...phone, sample: false }, async (h) => {
  await show(h, 'guest.surprise');
  await expect(paint(h)).toBeVisible();
  await scratch(h);
  await open(h);
  const points = Number.parseInt((await card(h).locator('.zd-prize b').innerText()).slice(1), 10);
  expect(points).toBeGreaterThan(0);
  await expect(how(h).getByRole('button', { name: new RegExp(`^Załóż konto i weź ${points} punkt`) })).toBeVisible();
  await expect(how(h)).toContainText('do północy');
  await signIn(h);
  await expect.poll(() => balance(h)).toBe(points);
  expect((await today(h)).prize).toEqual({ kind: 'points', points });
});

test('N-07 po północy czeka nowa, a wczorajsza gościa już nie wraca', { ...phone, sample: false }, async (h) => {
  await show(h, 'guest.surprise');
  await scratch(h);
  await open(h);
  await later(h, 24 * 60);
  await signIn(h);
  await h.restart();
  await show(h, 'guest.surprise');
  await expect(paint(h)).toBeVisible();
  expect((await today(h)).prize).toBeNull();
  expect(await balance(h)).toBe(0);
});
