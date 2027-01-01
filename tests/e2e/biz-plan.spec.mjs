import { asStaff, at, faults, phoneOf, sideways, takeGalgan } from './biz-liczby/demo.mjs';
import { expect, test } from './harness.mjs';

const trial = { ...(await phoneOf()), ...at('biz_plan') };
const base = { ...(await phoneOf(takeGalgan)), ...at('biz_plan', 'v-galgan') };
const staff = { ...(await phoneOf(asStaff)), ...at('biz_plan') };
const screen = (h) => h.page.locator('body');
const fill = async (h, nip) => {
  await h.wait(500);
  await h.page.fill('[name=company]', 'Zorzyk sp. z o.o.');
  await h.page.fill('[name=nip]', nip);
  await h.page.fill('[name=address]', 'ul. Józefa 98, 31-056 Kraków');
};
const see = (h, plan) => h.tap(h.page.getByRole('radio', { name: new RegExp(`^${plan}`) }));
const send = (h) => h.tap('role=button[name="Wyślij prośbę"]');

test('[B-PLAN-01] trzy plany, prawdziwe ceny i liczba miejsc, żadnego „Kup” ani „Zapłać”', base, async (h) => {
  await expect(h.page.getByRole('group', { name: 'BASE' })).toContainText(/0\szł na zawsze/);
  await h.tap('role=button[name="Zobacz PRO"]');
  await expect(h.page.getByRole('group', { name: 'PRO' })).toContainText(/79\szł.*miesięcznie/);
  await expect(h.page.getByRole('group', { name: 'PRO' })).toContainText(/79\szł przez 12 miesięcy, potem 99\szł\. Został[yao]/);
  await see(h, 'VIP');
  await expect(h.page.getByRole('group', { name: 'VIP' })).toContainText(/199\szł\s*miesięcznie/);
  await expect(h.page.getByRole('group', { name: 'VIP' })).toContainText('Reklama');
  await expect(h.page.locator('.su').last()).not.toContainText(/\b(kup|zapłać|subskryb)/i);
});

test('[B-PLAN-01] po wybraniu roku cena, guzik i prośba mówią o roku', trial, async (h) => {
  const pro = h.page.getByRole('group', { name: 'PRO' });
  const price = pro.locator('.bp-mid > p');
  await expect(price).toContainText(/79\szł\s*miesięcznie/);
  await expect(h.page.getByRole('button', { name: /^Poproś o PRO, 79\szł$/ })).toBeVisible();
  const was = await price.boundingBox();
  await h.tap(h.page.getByRole('radio', { name: /^Rocznie/ }));
  await h.wait(500);
  await expect(price).toContainText(/990\szł\s*za rok\s*82,50\szł na miesiąc/);
  expect((await price.boundingBox()).height).toBe(was.height);
  await h.tap(h.page.getByRole('button', { name: /^Poproś o PRO, 990\szł$/ }));
  await expect(h.page.getByRole('heading', { name: /^PRO, 990\szł rocznie$/ })).toBeVisible();
});

test('[B-PLAN-03] każda data stoi pod swoją kreską, a dwie nigdy na sobie', trial, async (h) => {
  await h.wait(900);
  const spots = await h.page.locator('.bp-stops > button').evaluateAll((all) => all.filter((el) => el.style.visibility !== 'hidden').map((el) => {
    const line = el.closest('.bp-days').querySelector('.bp-line-days').getBoundingClientRect();
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return { id: el.dataset.id, left, right, top, bottom, tick: line.left + Number(el.dataset.part) * line.width };
  }));
  expect(spots.map(({ id }) => id)).toEqual(expect.arrayContaining(['now', 'warn', 'end']));
  for (const one of spots) expect(one.tick > one.left - 2 && one.tick < one.right + 2).toBe(true);
  for (const a of spots) for (const b of spots) if (a !== b) expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(false);
});

test('[B-PLAN-02] pomyłka w NIP zatrzymuje prośbę, dobra prośba dochodzi raz i można ją cofnąć', trial, async (h) => {
  await h.tap('role=button[name=/^Poproś o PRO/]');
  await fill(h, '525-244-57-61');
  await send(h);
  await expect(screen(h)).toContainText('Ten NIP ma pomyłkę w cyfrach');
  await expect(h.page.locator('[name=nip]')).toBeFocused();
  await expect(h.page.locator('input[autocomplete^="cc-"]')).toHaveCount(0);
  await h.page.fill('[name=nip]', '525-244-57-67');
  await send(h);
  await expect(screen(h)).toContainText('Prośba wysłana');
  await expect(screen(h)).toContainText('jagna@example.com');
  await h.restart();
  await expect(screen(h)).toContainText('Prośba wysłana');
  await expect(h.page.getByRole('button', { name: /^Poproś o PRO/ })).toHaveCount(0);
  await h.tap('role=button[name="Cofnij"]');
  await expect(h.page.getByRole('button', { name: /^Poproś o PRO/ })).toBeVisible();
});

test('[B-PLAN-02] odmowa serwera nie udaje sukcesu, a wpisane dane zostają', { ...trial, allowErrors: true }, async (h) => {
  await h.tap('role=button[name=/^Poproś o PRO/]');
  await fill(h, '5252445767');
  await faults(h, { 'biz.plan.request': { code: 'server' } });
  await send(h);
  await expect(h.page.getByRole('alert').last()).toBeVisible();
  await expect(screen(h)).not.toContainText('Prośba wysłana');
  await expect(h.page.locator('[name=company]')).toHaveValue('Zorzyk sp. z o.o.');
});

test('[B-PLAN-03] próba rusza dopiero po przytrzymaniu i ma dokładną datę końca', base, async (h) => {
  await see(h, 'PRO');
  const hand = h.page.getByRole('button', { name: /Zacznij 30 dni próby/ });
  await h.tap(hand);
  await h.wait(400);
  await expect(hand).toBeVisible();
  await h.hold(hand, 1600);
  const line = h.page.locator('.bp-days');
  await expect(line).toContainText('Jeszcze 30 dni');
  await expect(line).toContainText('14 lut');
  await h.restart();
  await expect(line).toContainText('14 lut');
  await h.tap(line.getByRole('button', { name: /^14 lut/ }));
  await expect(line.getByRole('status')).toContainText('zostaje BASE, nic nie znika');
});

test('[B-PLAN-04] zużycie jest prawdziwe: „2 z 10”', trial, async (h) => {
  const pro = h.page.getByRole('group', { name: 'PRO' });
  await expect(pro).toContainText(/Oferty naraz\s*2\sz\s10/);
  await expect(pro).toContainText(/Zespół\s*3\sz\s10/);
  await see(h, 'VIP');
  await expect(h.page.getByRole('group', { name: 'VIP' })).toContainText(/Oferty naraz\s*\+10\s*2\sz\s20/);
});

/** One finger on the glass: `to` is called with the point it went down on. */
const finger = async (h, target, path, { lift = true } = {}) => {
  const glass = await h.page.context().newCDPSession(h.page);
  const box = await h.page.locator(target).boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const touch = (type, dx = 0, dy = 0) => glass.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }] });
  await touch('touchStart');
  for (const [dx, dy] of path) {
    await touch('touchMove', dx, dy);
    await h.wait(16);
  }
  await h.wait(120);
  if (lift) await touch('touchEnd');
  return touch;
};
const steps = (dx, dy = 0) => Array.from({ length: 10 }, (_, i) => [(dx * (i + 1)) / 10, (dy * (i + 1)) / 10]);

test('[B-PLAN-05] kulka idzie za palcem, puszczona blisko wraca, puszczona dalej zostaje w nowym planie', trial, async (h) => {
  const on = () => h.page.locator('.bp-dial').getByRole('radio', { checked: true });
  await h.wait(900);
  const start = await h.page.locator('.bp-ball').boundingBox();
  const touch = await finger(h, '.bp-ball', steps(50, 8), { lift: false });
  const held = await h.page.locator('.bp-ball').boundingBox();
  expect(Math.abs(held.x - start.x - 50)).toBeLessThan(6);
  await touch('touchEnd');
  await h.wait(700);
  await expect(on()).toHaveAccessibleName(/^PRO/);
  expect(Math.abs((await h.page.locator('.bp-ball').boundingBox()).x - start.x)).toBeLessThan(2);
  await finger(h, '.bp-ball', steps(125, 50));
  await h.wait(900);
  await expect(on()).toHaveAccessibleName(/^VIP/);
  await expect(h.page.locator('.bp-flood')).toHaveCount(0);
  await on().press('ArrowLeft');
  await expect(on()).toHaveAccessibleName(/^PRO/);
});

test('[B-PLAN-06] plan stoi na górze każdego ekranu i otwiera się stamtąd; obsługa widzi samą nazwę', { ...(await phoneOf()), ...at('biz_today') }, async (h) => {
  const plate = h.page.getByRole('button', { name: /^Plan PRO, próba, zostało: 18 dni/ }).filter({ visible: true }).last();
  for (const tab of [/^Rezerwacje/, /^Odbierz/, /^Oferty/, /^Profil/, /^Pulpit/]) {
    await h.tap(h.page.getByRole('button', { name: tab }).last());
    await expect(plate).toBeVisible();
  }
  // The screens change places for a quarter of a second, and a finger that comes then is not for either of them.
  await h.wait(600);
  await h.tap(plate);
  await expect(h.page.getByRole('group', { name: 'PRO' })).toBeVisible();
  await expect(h.page.locator('.bp-days')).toContainText('Jeszcze 18 dni');
});

test('[B-PLAN-06] obsługa: słowo PRO bez dni, a stuknięcie mówi, co daje plan i kto go zmienia', { ...(await phoneOf(asStaff)), ...at('biz_today') }, async (h) => {
  await h.tap(h.page.getByRole('button', { name: 'Plan PRO', exact: true }));
  const sheet = h.page.getByRole('dialog').last();
  await expect(sheet).toContainText('Plan zmienia właściciel.');
  await expect(sheet).not.toContainText(/\d+ dni|zł/);
  await h.wait(500);
  await h.tap(sheet.getByRole('button', { name: 'Zamknij' }).last());
  await expect(h.page.getByText('Plan zmienia właściciel.')).toHaveCount(0);
  await expect(h.page.getByRole('group', { name: 'PRO' })).toHaveCount(0);
});

test('[B-PLAN-01] obsługa widzi, czyje to jest, a nie pusty ekran', staff, async (h) => {
  await expect(screen(h)).toContainText('To widzi właściciel lokalu');
});

for (const [width, locale] of [[320, 'it'], [390, 'en'], [430, 'pl']]) {
  test(`[W-10] Plan mieści się na ${width} px (${locale})`, { ...base, width, locale, reducedMotion: true }, async (h) => {
    await expect(h.page.getByRole('group', { name: 'BASE' })).toBeVisible();
    expect(await sideways(h)).toBeLessThanOrEqual(0);
  });
}
