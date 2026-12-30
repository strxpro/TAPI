import { at, faults, faultsFromStart, phoneOf, sideways, takeGalgan } from './biz-liczby/demo.mjs';
import { expect, test } from './harness.mjs';

const owner = { ...(await phoneOf()), ...at('biz_results') };
const base = { ...(await phoneOf(takeGalgan)), ...at('biz_results', 'v-galgan') };
const columns = (h) => h.page.locator('[data-own-drag]').first().locator('[data-column]');
test('[B-WYNIKI-01] jedna wielka odpowiedź i siedem dni, które odpowiadają pod palcem', owner, async (h) => {
  await expect(columns(h)).toHaveCount(7);
  await expect(h.page.locator('body')).not.toContainText('poniedziałek, 11 stycznia');
  await h.tap(columns(h).nth(2));
  await h.wait(500);
  await expect(columns(h).nth(2)).toHaveAttribute('aria-pressed', 'true');
  expect(await columns(h).evaluateAll((all) => all.filter((one) => one.getAttribute('aria-pressed') === 'true').length)).toBe(1);
  // The touched bar takes a colour that no other bar has.
  const colours = await columns(h).locator('i').evaluateAll((all) => all.map((one) => getComputedStyle(one).backgroundColor));
  expect(colours.filter((one) => one === colours[2])).toHaveLength(1);
  await expect(h.page.locator('body')).toContainText('poniedziałek, 11 stycznia');
  // The same day once more: back to the whole week.
  await h.tap(columns(h).nth(2));
  await h.wait(500);
  await expect(h.page.locator('body')).not.toContainText('poniedziałek, 11 stycznia');
});

test('[B-WYNIKI-01] palec sunie przez dni i każdy się odzywa', owner, async (h) => {
  await expect(columns(h)).toHaveCount(7);
  await h.wait(600);
  const before = h.calls().length;
  const box = await columns(h).first().boundingBox();
  await h.page.mouse.move(box.x + 20, box.y + box.height - 20);
  await h.page.mouse.down();
  for (let x = box.x + 20; x < 370; x += 12) await h.page.mouse.move(x, box.y + box.height - 20);
  await h.page.mouse.up();
  expect(h.calls().slice(before).filter(({ method }) => method.startsWith('feel')).length).toBeGreaterThan(3);
});

test('[B-WYNIKI-02] miesiąc na BASE: uczciwie, co jest w planie, i droga do planu', base, async (h) => {
  await h.tap('role=radio[name=/Miesiąc/]');
  await expect(h.page.locator('body')).toContainText(/PRO/);
  await expect(columns(h)).toHaveCount(0);
});

test('[B-WYNIKI-03] przerwa po stronie serwera: zdanie i jeszcze raz, bez zmyślonych zer', { ...owner, allowErrors: true }, async (h) => {
  await faultsFromStart(h, { 'biz.results.get': { code: 'server' } });
  await expect(h.page.getByRole('button', { name: /Jeszcze raz|Spróbuj/ }).last()).toBeVisible();
  await expect(columns(h)).toHaveCount(0);
  await faults(h, {});
  await h.tap(h.page.getByRole('button', { name: /Jeszcze raz|Spróbuj/ }).last());
  await expect(columns(h)).toHaveCount(7);
});

for (const [width, locale] of [[320, 'it'], [390, 'en'], [430, 'pl']]) {
  test(`[W-10] Wyniki mieszczą się na ${width} px (${locale})`, { ...owner, width, locale, reducedMotion: true }, async (h) => {
    await expect(columns(h)).toHaveCount(7);
    expect(await sideways(h)).toBeLessThanOrEqual(0);
  });
}
