import { at, faults, faultsFromStart, phoneOf, takeGalgan } from './biz-liczby/demo.mjs';
import { expect, test } from './harness.mjs';

const owner = { ...(await phoneOf()), ...at('biz_results') };
const base = { ...(await phoneOf(takeGalgan)), ...at('biz_results', 'v-galgan') };
const columns = (h) => h.page.getByRole('radiogroup', { name: 'Skany dzień po dniu' }).getByRole('radio');
const box = (h) => h.page.locator('[data-own-drag].su-cols').first();
test('[B-WYNIKI-01] jedna wielka liczba i siedem dni, które odpowiadają pod palcem', owner, async (h) => {
  await expect(columns(h)).toHaveCount(7);
  await expect(h.page.locator('body')).not.toContainText('poniedziałek, 11 stycznia');
  await h.tap(columns(h).nth(2));
  await h.wait(400);
  await expect(columns(h).nth(2)).toHaveAttribute('aria-checked', 'true');
  await expect(h.page.locator('body')).toContainText('poniedziałek, 11 stycznia');
  // The same day once more: back to the whole week.
  await h.tap(columns(h).nth(2));
  await h.wait(400);
  await expect(h.page.locator('body')).not.toContainText('poniedziałek, 11 stycznia');
});

test('[B-WYNIKI-01] palec sunie przez dni i każdy się odzywa', owner, async (h) => {
  await expect(columns(h)).toHaveCount(7);
  await h.wait(600);
  const before = h.calls().length;
  const at = await box(h).boundingBox();
  await h.page.mouse.move(at.x + 20, at.y + at.height - 40);
  await h.page.mouse.down();
  for (let x = at.x + 20; x < 370; x += 12) await h.page.mouse.move(x, at.y + at.height - 40);
  await h.page.mouse.up();
  expect(h.calls().slice(before).filter(({ method }) => method.startsWith('feel')).length).toBeGreaterThan(3);
});

test('[B-WYNIKI-04] tabela i raport wychodzą z telefonu jako pliki, bez danych gości', owner, async (h) => {
  await h.tap('role=button[name=/Tabela CSV/]');
  await expect.poll(() => h.calls('share.file').length).toBe(1);
  const [{ params }] = h.calls('share.file');
  expect(params.mime).toBe('text/csv');
  expect(params.text).toContain('Skany;101;');
  await h.tap('role=button[name=/Raport miesiąca/]');
  await expect.poll(() => h.calls('share.pdf').length, { timeout: 15_000 }).toBe(1);
  expect(h.calls('share.pdf')[0].params.name).toBe('zorzyk-2026-12');
});

test('[B-WYNIKI-05] szacunek dopiero z kwoty właściciela i z podpisem, czyje to założenie', owner, async (h) => {
  await h.page.getByRole('textbox', { name: 'Średni rachunek u ciebie' }).fill('45');
  await h.tap('role=button[name="Policz"]');
  await expect(h.page.locator('.wy-money')).toContainText('Szacunek: 585');
  await expect(h.page.locator('.wy-money')).toContainText('Twoje założenie');
});

test('[B-WYNIKI-02] miesiąc na BASE: uczciwie, co jest w planie, i droga do planu', base, async (h) => {
  await h.tap('role=radio[name=/30 dni/]');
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
    await expect(box(h).getByRole('radio')).toHaveCount(7);
    expect(await h.page.evaluate(() => { const view = document.querySelector('.su .k-view'); return view.scrollWidth - view.clientWidth; })).toBe(0);
  });
}
