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
const number = (text) => Number((text.match(/(\d[\d\s\u00a0]*)\s?(?:zł|€)/)?.[1] ?? '0').replace(/\D/g, ''));
/** Everything about money on the screen says the same: the knob, what is spent, what is left, the bar and the cards. */
const adds = async (h) => {
  // The number runs to its place.
  await h.wait(1400);
  const screen = top(h);
  const [knob, spent, left] = [await screen.locator('.od-knob').innerText(), await screen.locator('.pl-spent').innerText(), await screen.locator('.pl-rest').innerText()].map(number);
  const bar = (await screen.locator('.pl-bar').getAttribute('aria-label')).split(', ').filter((part) => part.includes(': '));
  expect(bar.reduce((all, part) => all + number(part), 0), 'the bar').toBe(spent);
  expect((await screen.locator('.plan-price').allInnerTexts()).reduce((all, one) => all + number(one), 0), 'the cards').toBe(spent);
  expect(spent + left, 'the knob').toBe(knob);
  return { spent, left };
};
test('G-PLAN-07 kwota na pokrętle od razu przestawia plan, a pasek się zgadza', phone, async (h) => {
  await build(h, 'dziś cały dzień, do 50 zł');
  const before = await stops(h);
  expect((await adds(h)).spent).toBeLessThanOrEqual(50);
  await turn(h, [0.85, 0.7]);
  await expect.poll(() => stops(h)).not.toEqual(before);
  await adds(h);
  // More would not make it better, and the screen says so. What nobody knows is said too.
  await expect(top(h).locator('[data-plenty]')).toBeVisible();
  const unknown = await top(h).locator('.plan-price', { hasText: 'cena na miejscu' }).count();
  await expect(top(h).locator('[data-unknown]')).toHaveCount(unknown ? 1 : 0);
  // Back to the first sum, back to the first plan.
  await turn(h, [0.09, 0.53]);
  await expect(top(h).locator('.od-knob')).toContainText('50 zł');
  await expect.poll(() => stops(h)).toEqual(before);
  await expect(top(h).locator('[data-plenty]')).toHaveCount(0);
});

const PSZCZYNA = { id: 'pl-pszczyna', name: { pl: 'Pszczyna', en: '', it: '' }, country: 'PL', region: { pl: 'śląskie', en: 'Silesia', it: 'Slesia' }, lat: 49.98, lng: 18.95, timezone: 'Europe/Warsaw', people: 27000 };
test('G-PLAN-07 małe miasto: gdy lepszego planu nie ma, ekran mówi to jednym zdaniem, a „razem” liczy wszystko za wszystkich', { ...phone, storage: { 'api.town.demo': { town: PSZCZYNA, source: 'typed', recent: [] } } }, async (h) => {
  await build(h, 'dziś cały dzień, do 400 zł');
  const best = await stops(h);
  const plenty = top(h).locator('[data-plenty]');
  await expect(plenty).toHaveText('Więcej nie trzeba, reszta zostaje w kieszeni.');
  await turn(h, [0.85, 0.7]);
  await expect(top(h).locator('.od-knob')).toContainText('5000');
  const { spent } = await adds(h);
  expect(await stops(h)).toEqual(best);
  await expect(plenty).toBeVisible();
  await h.tap(button(top(h), 'razem'));
  expect((await adds(h)).spent).toBe(spent * 2);
  // Moved by hand it is nobody’s best any more.
  await h.tap(top(h).locator('.plan-card').first());
  // On a busy computer the sheet is still coming up, and the finger would miss.
  await h.wait(700);
  await h.tap(button(dialog(h), 'Usuń z planu'));
  await expect(top(h).locator('[data-stop]')).toHaveCount(best.length - 1);
  await expect(plenty).toHaveCount(0);
  // The sheet has to be gone from over the knob.
  await h.wait(700);
  await turn(h, [0.2, 0.86]);
  // For nothing there are the parks and the square.
  await expect.poll(async () => number(await top(h).locator('.pl-spent').innerText())).toBe(0);
  const prices = await top(h).locator('.plan-price').allInnerTexts();
  expect(prices.length).toBeGreaterThan(2);
  expect(prices.map(number).filter(Boolean)).toEqual([]);
  await turn(h, [0.85, 0.7]);
  await expect.poll(() => stops(h)).toEqual(best);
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
