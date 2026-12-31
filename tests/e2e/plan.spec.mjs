import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, show, signIn, top } from './ekipa/lib.mjs';

const dialog = (h) => h.page.locator('[role=dialog]').last();
const button = (at, name) => at.getByRole('button', { name, exact: true });
const stops = (h) => top(h).locator('[data-stop]').evaluateAll((all) => all.map((el) => el.getAttribute('data-stop')));
const plans = async (h) => (await call(h, 'plans.mine')).value.items;
const words = (h) => top(h).locator('.pl-say textarea');
/** The sentence that says everything at once. The kitchen of the tests is open on a Wednesday evening. */
const say = async (h, text) => {
  await show(h, 'guest.planner');
  await h.tap(words(h));
  await h.page.keyboard.type(text);
  await h.wait(300);
};
const build = async (h, text = 'dziś wieczorem we dwoje, 5 godzin, romantycznie, do 150 zł') => {
  await say(h, text);
  await h.tap(top(h).locator('[data-build]'));
  await expect.poll(() => screenName(h)).toBe('guest.draft');
  await expect(top(h).locator('[data-stop]').first()).toBeVisible();
  await h.wait(700);
};
const height = async (h, i) => (await top(h).locator('[data-stop]').nth(i).boundingBox()).height;

test('G-PLAN-01 jedno zdanie i plan z uczciwym „ok.”', phone, async (h) => {
  await build(h);
  expect((await stops(h)).length).toBeGreaterThan(1);
  const seen = await top(h).innerText();
  expect(seen).toMatch(/ok\. \d+[\s\d,]*m|ok\. [\d,]+\skm/);
  expect(seen).toMatch(/ok\. \d+\szł/);
  expect(seen).toMatch(/bez AI/);
});

test('G-PLAN-01 G-PLAN-06 nic nie pasuje: zdanie i zmiana pory', phone, async (h) => {
  await signIn(h);
  await say(h, 'spokojny wieczór');
  // An honest empty answer of the server, without inventing one in the app.
  await h.page.evaluate(() => {
    const { engine } = window.data;
    const own = engine.call.bind(engine);
    engine.call = (method, args) => (method === 'plans.generate' ? Promise.resolve({ request: args, stops: [], costGrosze: 0, walkM: 0 }) : own(method, args));
  });
  await h.tap(top(h).locator('[data-build]'));
  await expect(top(h).getByText(/Nic, co pasuje/)).toBeVisible();
  await h.tap(button(top(h), 'Zmień porę'));
  await expect(top(h).locator('[data-tab=when]')).toHaveAttribute('aria-selected', 'true');
  await expect(words(h)).toHaveValue('spokojny wieczór');
});

/** The dash between two stops is held for a moment, then pulled. */
const pull = async (h, dash, by) => {
  const finger = await h.finger(dash);
  await h.wait(260);
  await finger.move(0, by, 250);
  await h.wait(80);
  await finger.up();
};

test('G-PLAN-04 przewijanie palcem po pasku między przystankami niczego w planie nie zmienia', phone, async (h) => {
  await build(h);
  const times = () => top(h).locator('.plan-time').allInnerTexts();
  const before = await times();
  const scroller = top(h).locator('.k-view').first();
  for (const x of [14, 60, 195, 300]) {
    const { y } = await top(h).locator('.plan-edge').first().boundingBox().then(async (box) => {
      if (box && box.y > 420) return box;
      await scroller.evaluate((el) => { el.scrollTop = 0; });
      await h.wait(200);
      return top(h).locator('.plan-edge').first().boundingBox();
    });
    const from = await scroller.evaluate((el) => el.scrollTop);
    const finger = await h.finger({ x, y: y + 20 });
    await finger.move(0, -160, 180);
    await finger.up();
    await h.wait(500);
    expect(await scroller.evaluate((el) => el.scrollTop), `palec od x = ${x}`).toBeGreaterThan(from + 60);
    expect(await times()).toEqual(before);
    await scroller.evaluate((el) => { el.scrollTop = 0; });
    await h.wait(200);
  }
});

test('G-PLAN-04 rozciągnięty przystanek rośnie, następne się kurczą', phone, async (h) => {
  await build(h);
  const before = await height(h, 0);
  const long = top(h).locator('[data-stop]').nth(1).locator('.plan-time small');
  const was = await long.innerText();
  await pull(h, top(h).locator('[data-edge]').first(), 90);
  await h.wait(700);
  expect(await height(h, 0)).toBeGreaterThan(before + 5);
  expect(await long.innerText()).not.toBe(was);
  expect(h.calls('haptic').length + h.calls('feel').length).toBeGreaterThan(0);
  await h.tap(h.page.getByRole('button', { name: 'Cofnij' }).last());
  await expect.poll(() => long.innerText()).toBe(was);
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
  // An account that exists already: a new one would be asked for its name first.
  await signIn(h);
  await h.page.evaluate(() => window.data.engine.auth.signOut());
  await h.wait(1200);
  await build(h);
  const order = await stops(h);
  await h.tap(top(h).locator('[data-save]'));
  await h.wait(600);
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'sign-in');
  // Signed in elsewhere in the meantime: the sheet closes and the save goes through by itself.
  await signIn(h);
  await expect.poll(() => screenName(h), { timeout: 8000 }).toBe('guest.plan');
  const [saved] = (await plans(h)).filter(({ name }) => name === 'Środa we dwoje');
  expect(saved.stops).toBe(order.length);
  const count = (await plans(h)).length;
  await h.wait(600);
  await h.drag(top(h).locator('[data-stop]').nth(1), [-230, 0], { ms: 200 });
  await h.tap(button(top(h), 'Zapisz zmiany'));
  await expect(button(top(h), 'Wyślij')).toBeVisible();
  expect((await plans(h)).length).toBe(count);
  await h.restart('cold');
  await show(h, 'guest.plans');
  await expect(top(h).getByText('Środa we dwoje').first()).toBeVisible();
});

test('G-PLAN-02 G-PLAN-03 dłuższy postój zapisuje się w planie, nie tylko w telefonie', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.plan', { planId: 'pl-sobota' });
  await h.tap(top(h).locator('[data-stop]').first());
  await h.wait(700);
  await h.tap(dialog(h).getByRole('button', { name: /Więcej|Dłużej|Zwiększ/ }).first());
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
  await expect(top(h).getByText(/układa Ola/)).toBeVisible();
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
  await pull(h, top(h).locator('[data-edge]').first(), -60);
  await h.wait(500);
  await h.emit('back', {});
  await expect(top(h).getByText('Zapisać zmiany?')).toBeVisible();
  await h.tap(button(top(h), 'Nie zapisuj'));
  await expect.poll(() => screenName(h)).not.toBe('guest.plan');
});

/** The knob is turned like a finger does it: a touch on the ring brings the grip there. */
const turn = async (h, at) => {
  const { x, y, width, height } = await top(h).locator('.od-knob').boundingBox();
  await h.page.touchscreen.tap(x + width * at[0], y + height * at[1]);
};
test('G-PLAN-07 kwota na pokrętle od razu przestawia plan, a pasek się zgadza', phone, async (h) => {
  await build(h, 'dziś cały dzień, do 50 zł');
  const before = await stops(h);
  await turn(h, [0.85, 0.7]);
  await expect.poll(() => stops(h)).not.toEqual(before);
  // The number runs to its place.
  await h.wait(1200);
  const spent = await top(h).locator('.pl-spent').innerText();
  const { value } = await h.page.evaluate(() => ({ value: [...document.querySelectorAll('.pl-bar')].at(-1).getAttribute('aria-label') }));
  const sum = [...value.matchAll(/: ([\d\s\u00a0]+)\u00a0?zł/g)].reduce((all, [, n]) => all + Number(n.replace(/\D/g, '')), 0);
  expect(sum).toBe(Number(spent.replace(/\D/g, '')));
});

test('G-PLAN-07 zdanie ustawia kwotę, ludzi i dzień, a to, czego nie sprawdzimy, mówimy', phone, async (h) => {
  await say(h, 'Kolacja jutro dla 4 osób, 80 zł na osobę, bez mięsa');
  const tab = (id) => top(h).locator(`[data-tab=${id}]`);
  await expect(tab('money')).toContainText('80');
  await expect(tab('who')).toContainText('4 osoby');
  await expect(tab('when')).toContainText('czw.');
  await expect(top(h).getByText(/roślinna/i)).toBeVisible();
  await h.tap(button(top(h), 'Wyczyść'));
  await expect(words(h)).toHaveValue('');
});

test('G-PLAN-08 trzy dni: zakładki z datą i kwotą, dzień więcej, dzień mniej z „Cofnij”', phone, async (h) => {
  await build(h, 'trzy dni we dwoje, 400 zł na osobę');
  const days = top(h).locator('[data-day]');
  await expect(days).toHaveCount(3);
  await h.tap(button(top(h), 'Dodaj dzień'));
  await expect(days).toHaveCount(4);
  await expect(top(h).getByText('Wolny dzień')).toBeVisible();
  await h.tap(button(top(h), 'Usuń dzień'));
  await expect(days).toHaveCount(3);
  await h.tap(h.page.getByRole('button', { name: 'Cofnij' }));
  await expect(days).toHaveCount(4);
});

test('G-PLAN-09 „co tu jeszcze?” dokłada miejsce do planu', phone, async (h) => {
  await build(h);
  const before = await stops(h);
  await h.tap(top(h).locator('[data-add]'));
  await h.wait(800);
  await h.tap(dialog(h).locator('.wiersz').first());
  await expect.poll(async () => (await stops(h)).length).toBe(before.length + 1);
});

test('G-PLAN-10 „Idziemy teraz”: jedno miejsce na ekranie, odhaczenie zostaje po zamknięciu', phone, async (h) => {
  await signIn(h);
  await build(h, 'teraz we dwoje na 4 godziny');
  await h.tap(top(h).locator('[data-save]'));
  await expect.poll(() => screenName(h), { timeout: 8000 }).toBe('guest.plan');
  await h.wait(500);
  await h.tap(top(h).locator('[data-go]'));
  await h.wait(500);
  const first = await top(h).locator('.pl-now h1').innerText();
  await h.tap(top(h).locator('[data-tick]'));
  await expect.poll(() => top(h).locator('.pl-now h1').innerText()).not.toBe(first);
  await h.emit('back', {});
  await h.wait(400);
  await h.tap(top(h).locator('[data-go]'));
  await h.wait(500);
  expect(await top(h).locator('.pl-now h1').innerText()).not.toBe(first);
});

test('G-PLAN-05 plan idzie wprost do rozmowy', phone, async (h) => {
  await signIn(h);
  const [{ id }] = await plans(h);
  await show(h, 'guest.plan', { planId: id });
  await h.tap(button(top(h), 'Wyślij'));
  await h.wait(900);
  await h.tap(dialog(h).locator('.wiersz').first());
  await expect(h.page.getByText(/Plan\sjest\sw\srozmowie/)).toBeVisible();
});
