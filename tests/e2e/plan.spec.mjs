import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, show, signIn, top } from './ekipa/lib.mjs';

const dialog = (h) => h.page.locator('[role=dialog]').last();
const button = (at, name) => at.getByRole('button', { name, exact: true });
const stops = (h) => top(h).locator('[data-stop]').evaluateAll((all) => all.map((el) => el.getAttribute('data-stop')));
const plans = async (h) => (await call(h, 'plans.mine')).value.items;
/** One question on a screen: when, how much, what. */
const answer = async (h, part, mood) => {
  await show(h, 'guest.planner');
  await h.tap(button(top(h), 'Zaczynamy'));
  await h.wait(500);
  await h.tap(top(h).locator(`[data-part=${part}]`));
  await h.tap(button(top(h), 'Dalej'));
  await h.wait(500);
  await h.tap(button(top(h), 'Dalej'));
  await h.wait(500);
  await h.tap(top(h).locator(`[data-mood=${mood}]`));
};
const build = async (h, part = 'evening', mood = 'romantic') => {
  await answer(h, part, mood);
  await h.tap(top(h).locator('[data-build]'));
  await expect.poll(() => screenName(h)).toBe('guest.draft');
  await expect(top(h).locator('[data-stop]').first()).toBeVisible();
  await h.wait(700);
};
const height = async (h, i) => (await top(h).locator('[data-stop]').nth(i).boundingBox()).height;

test('G-PLAN-01 kilka dotknięć i plan z uczciwym „ok.”', phone, async (h) => {
  await build(h);
  expect((await stops(h)).length).toBeGreaterThan(1);
  const seen = await top(h).innerText();
  expect(seen).toMatch(/ok\. \d+[\s\d,]*m|ok\. [\d,]+\skm/);
  expect(seen).toMatch(/ok\. \d+\szł za osobę|cen nie znamy/);
});

test('G-PLAN-01 G-PLAN-06 nic nie pasuje: zdanie i zmiana pory', phone, async (h) => {
  await signIn(h);
  await answer(h, 'evening', 'calm');
  // An honest empty answer of the server, without inventing one in the app.
  await h.page.evaluate(() => {
    const { engine } = window.data;
    const own = engine.call.bind(engine);
    engine.call = (method, args) => (method === 'plans.generate' ? Promise.resolve({ request: args, stops: [], costGrosze: 0, walkM: 0 }) : own(method, args));
  });
  await h.tap(top(h).locator('[data-build]'));
  await expect(top(h).getByText(/Nic, co pasuje/)).toBeVisible();
  await h.tap(button(top(h), 'Zmień porę'));
  await expect(top(h).locator('[data-part=evening]')).toBeVisible();
});

test('G-PLAN-04 rozciągnięty przystanek rośnie, następne się kurczą', phone, async (h) => {
  await build(h);
  const before = [await height(h, 0), await height(h, 1)];
  await h.drag(top(h).locator('[data-edge]').first(), [0, 90], { rest: 80 });
  await h.wait(700);
  expect(await height(h, 0)).toBeGreaterThan(before[0] + 20);
  expect(await height(h, 1)).toBeLessThan(before[1]);
  expect(h.calls('haptic').length + h.calls('feel').length).toBeGreaterThan(0);
});

test('G-PLAN-04 przytrzymanie i przeciągnięcie zmienia kolejność, godziny liczą się raz', phone, async (h) => {
  await build(h);
  const before = await stops(h);
  const finger = await h.finger(top(h).locator('[data-stop]').first());
  await h.wait(420);
  await finger.move(0, 170, 300);
  await finger.up();
  await expect.poll(() => stops(h)).toEqual([before[1], before[0], ...before.slice(2)]);
  const first = await top(h).locator('[data-stop]').first().innerText();
  expect(first).toContain('18:00');
});

test('G-PLAN-04 to samo przyciskami: później, dłużej, usuń i cofnij', phone, async (h) => {
  await build(h);
  const before = await stops(h);
  await h.tap(top(h).locator('[data-stop]').first());
  await h.wait(700);
  await h.tap(button(dialog(h), 'Później'));
  await expect.poll(() => stops(h)).toEqual([before[1], before[0], ...before.slice(2)]);
  await h.tap(button(dialog(h), 'Usuń z planu'));
  await expect.poll(() => stops(h)).toEqual([before[1], ...before.slice(2)]);
  await h.tap(h.page.getByRole('button', { name: 'Cofnij' }));
  await expect.poll(() => stops(h)).toEqual([before[1], before[0], ...before.slice(2)]);
});

test('G-PLAN-01 przesunięcie w bok wymienia miejsce na inne', phone, async (h) => {
  await build(h);
  const before = await stops(h);
  await h.drag(top(h).locator('[data-stop]').nth(1), [-230, 0], { ms: 200 });
  await expect.poll(async () => (await stops(h))[1]).not.toBe(before[1]);
  const after = await stops(h);
  expect(after.length).toBe(before.length);
  expect(new Set(after).size).toBe(after.length);
});

test('G-PLAN-03 zapis z logowaniem po drodze, zmiana nie robi kopii, zostaje po restarcie', phone, async (h) => {
  await build(h);
  const order = await stops(h);
  await h.tap(top(h).locator('[data-save]'));
  await h.wait(600);
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'sign-in');
  // Signed in elsewhere in the meantime: the sheet closes and the save goes through by itself.
  await signIn(h);
  await expect.poll(() => screenName(h), { timeout: 8000 }).toBe('guest.plan');
  const [saved] = (await plans(h)).filter(({ name }) => name === 'Środa: we dwoje');
  expect(saved.stops).toBe(order.length);
  const count = (await plans(h)).length;
  await h.wait(600);
  await h.drag(top(h).locator('[data-stop]').nth(1), [-230, 0], { ms: 200 });
  await h.tap(button(top(h), 'Zapisz zmiany'));
  await expect(button(top(h), 'Wyślij')).toBeVisible();
  expect((await plans(h)).length).toBe(count);
  await h.restart('cold');
  await show(h, 'guest.plans');
  await expect(top(h).getByText('Środa:').first()).toBeVisible();
});

test('G-PLAN-02 G-PLAN-03 dłuższy postój zapisuje się w planie, nie tylko w telefonie', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.plan', { planId: 'pl-sobota' });
  await h.tap(top(h).locator('[data-stop]').first());
  await h.wait(700);
  await h.tap(button(dialog(h), 'Więcej'));
  await h.wait(400);
  await h.emit('back', {});
  await h.wait(500);
  await h.tap(button(top(h), 'Zapisz zmiany'));
  await expect(button(top(h), 'Wyślij')).toBeVisible();
  const { value } = await call(h, 'plans.get', { planId: 'pl-sobota' });
  expect(value.draft.stops[0].place.stayMin).toBeGreaterThan(0);
});

test('G-PLAN-03 W-02 nieudany zapis nie mówi, że zapisano', phone, async (h) => {
  await signIn(h);
  await build(h);
  await faults(h, { 'plans.save': { code: 'offline' } });
  await h.tap(top(h).locator('[data-save]'));
  await expect(top(h).getByRole('alert')).toBeVisible();
  await expect(h.page.getByText(/Plan zapisany/)).toHaveCount(0);
  expect(await screenName(h)).toBe('guest.draft');
});

test('G-PLAN-05 link działa, pokazuje imię bez nazwiska, a wyłączony mówi dlaczego', phone, async (h) => {
  await signIn(h, 'ola@example.org', 'Ola Nowakowska');
  const [{ id }] = await plans(h);
  await show(h, 'guest.plan', { planId: id });
  await h.tap(button(top(h), 'Wyślij'));
  await h.wait(700);
  await h.tap(button(dialog(h), 'Wyślij link'));
  await expect.poll(() => h.calls('share.text').length).toBe(1);
  const shareCode = h.calls('share.text')[0].params.url.split('/').at(-1);
  await signIn(h, 'druga@example.org', 'Kasia');
  await h.page.evaluate(() => window.sheets.close());
  await show(h, 'guest.plan', { shareCode });
  await expect(top(h).getByText('Układa: Ola')).toBeVisible();
  await expect(top(h).getByText(/Nowakowska/)).toHaveCount(0);
  await expect(button(top(h), 'Zapisz u siebie')).toBeVisible();
  await signIn(h, 'ola@example.org', 'Ola');
  await call(h, 'plans.share', { planId: id, on: false });
  await show(h, 'guest.plan', { shareCode: `${shareCode.slice(0, -1)}0` });
  await expect(top(h).getByText(/Ten link już nie działa/)).toBeVisible();
});

test('G-PLAN W-01 wyjście z niezapisanych zmian pyta', phone, async (h) => {
  await signIn(h);
  const [{ id }] = await plans(h);
  await show(h, 'guest.plan', { planId: id });
  await h.drag(top(h).locator('[data-edge]').first(), [0, -60], { rest: 80 });
  await h.wait(500);
  await h.emit('back', {});
  await expect(top(h).getByText('Zapisać zmiany?')).toBeVisible();
  await h.tap(button(top(h), 'Nie zapisuj'));
  await expect.poll(() => screenName(h)).not.toBe('guest.plan');
});
