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
const send = (h) => h.tap('role=button[name="Wyślij prośbę"]');

test('[B-PLAN-01] trzy plany, prawdziwe ceny i liczba miejsc, żadnego „Kup” ani „Zapłać”', base, async (h) => {
  await expect(h.page.getByRole('group', { name: 'PRO' })).toContainText(/79\szł\s*miesięcznie/);
  await expect(h.page.getByRole('group', { name: 'PRO' })).toContainText(/79\szł przez 12 miesięcy, potem 99\szł\. Został[yao]/);
  await h.tap('role=button[name^="VIP"]');
  await expect(h.page.getByRole('group', { name: 'VIP' })).toContainText(/199\szł\s*miesięcznie/);
  await expect(h.page.getByRole('group', { name: 'VIP' })).toContainText('Reklama');
  await expect(screen(h)).not.toContainText(/\b(kup|zapłać|subskryb)/i);
});

test('[B-PLAN-02] pomyłka w NIP zatrzymuje prośbę, dobra prośba dochodzi raz i można ją cofnąć', trial, async (h) => {
  await h.tap('role=button[name="Poproś o plan"]');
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
  await expect(h.page.getByRole('button', { name: 'Poproś o plan' })).toHaveCount(0);
  await h.tap('role=button[name="Cofnij"]');
  await expect(h.page.getByRole('button', { name: 'Poproś o plan' })).toBeVisible();
});

test('[B-PLAN-02] odmowa serwera nie udaje sukcesu, a wpisane dane zostają', { ...trial, allowErrors: true }, async (h) => {
  await h.tap('role=button[name="Poproś o plan"]');
  await fill(h, '5252445767');
  await faults(h, { 'biz.plan.request': { code: 'server' } });
  await send(h);
  await expect(h.page.getByRole('alert').last()).toBeVisible();
  await expect(screen(h)).not.toContainText('Prośba wysłana');
  await expect(h.page.locator('[name=company]')).toHaveValue('Zorzyk sp. z o.o.');
});

test('[B-PLAN-03] próba rusza dopiero po przytrzymaniu i ma dokładną datę końca', base, async (h) => {
  const hand = h.page.getByRole('button', { name: /Zacznij 30 dni próby/ });
  await h.tap(hand);
  await h.wait(400);
  await expect(hand).toBeVisible();
  await h.hold(hand, 1600);
  await expect(screen(h)).toContainText('PRO do 14 lut');
  await expect(screen(h)).toContainText('Próba trwa do 14 lutego. Potem BASE za 0 zł');
  await h.restart();
  await expect(screen(h)).toContainText('PRO do 14 lut');
});

test('[B-PLAN-04] zużycie jest prawdziwe: „2 z 10”', trial, async (h) => {
  const pro = h.page.getByRole('group', { name: 'PRO' });
  await expect(pro).toContainText(/Oferty naraz\s*2\sz\s10/);
  await expect(pro).toContainText(/Zespół\s*3\sz\s10/);
});

test('[B-PLAN-01] obsługa widzi, czyje to jest, a nie pusty ekran', staff, async (h) => {
  await expect(screen(h)).toContainText('To widzi właściciel lokalu');
});

for (const [width, locale] of [[320, 'it'], [390, 'en'], [430, 'pl']]) {
  test(`[W-10] Plan mieści się na ${width} px (${locale})`, { ...base, width, locale, reducedMotion: true }, async (h) => {
    await expect(h.page.getByRole('group', { name: 'PRO' })).toBeVisible();
    expect(await sideways(h)).toBeLessThanOrEqual(0);
  });
}
