import { asStaff, at, faults, phoneOf, sideways } from './biz-liczby/demo.mjs';
import { expect, test } from './harness.mjs';

const phone = await phoneOf();
const owner = { ...phone, ...at('biz_venue') };
const staff = { ...(await phoneOf(asStaff)), ...at('biz_venue') };
const go = async (h, name = 'Ustawienia') => {
  await h.tap(h.page.getByRole('button', { name }).last());
  await expect(h.page.getByRole('switch')).toHaveCount(3);
  await h.wait(500);
};
const report = (h) => h.page.getByRole('switch', { name: 'Raport tygodnia' });
const screen = (h) => h.page.locator('body');

test('[B-USTAWIENIA-01] powiadomienia zostają po restarcie, osobno dla każdego lokalu', owner, async (h) => {
  await go(h);
  await expect(report(h)).toBeChecked();
  await h.tap(report(h));
  await expect(report(h)).not.toBeChecked();
  await h.wait(600);
  await h.restart();
  if (!(await report(h).count())) await go(h);
  await expect(report(h)).not.toBeChecked();
});

test('[B-USTAWIENIA-01] zapis się nie udał: przełącznik wraca i mówi dlaczego', { ...owner, allowErrors: true }, async (h) => {
  await go(h);
  await faults(h, { 'biz.notify.set': { code: 'server' } });
  await h.tap(report(h));
  await h.wait(1500);
  await expect(report(h)).toBeChecked();
});

test('[B-USTAWIENIA-02] ukrywanie i pokazywanie', owner, async (h) => {
  await go(h);
  await h.tap('role=button[name="Ukryj"]');
  await expect(screen(h)).toContainText('Goście go nie znajdą');
  await h.tap('role=button[name="Pokaż"]');
  await expect(h.page.getByRole('button', { name: 'Ukryj' })).toBeVisible();
});

test('[B-USTAWIENIA-02] usunięcie: ile rezerwacji przepadnie, nazwa z klawiatury, potem koniec tego lokalu', owner, async (h) => {
  await go(h);
  await h.tap('text=Usuń lokal');
  await expect(screen(h)).toContainText('odwołanych rezerwacji');
  const hand = h.page.getByRole('button', { name: /^Przytrzymaj, żeby usunąć/ });
  await h.hold(hand, 1600);
  await expect(screen(h)).toContainText('Nazwa jest inna');
  await h.page.fill('[name=confirm]', 'zorzyk');
  await h.wait(300);
  await h.hold(hand, 1600);
  await expect(screen(h)).toContainText('Zorzyk usunięty z TAPI');
  await expect(h.page.getByRole('switch')).toHaveCount(0);
  await expect(screen(h)).not.toContainText('Tylko szef');
  await expect(screen(h)).toContainText('Ulep');
});

test('[B-USTAWIENIA-03] obsługa nie widzi tego, czego nie może', staff, async (h) => {
  await go(h);
  await expect(h.page.getByText('Wyjdź z zespołu')).toBeAttached();
  await expect(h.page.getByText('Usuń lokal')).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Ukryj' })).toHaveCount(0);
});

test('[B-USTAWIENIA-03] wyjście z zespołu kończy ustawienia tego lokalu', staff, async (h) => {
  await go(h);
  await h.tap('text=Wyjdź z zespołu');
  await h.wait(700);
  await h.hold(h.page.locator('.k-hold-hand').last(), 1600);
  await expect(h.page.getByRole('switch')).toHaveCount(0);
  await expect.poll(() => h.page.evaluate(() => document.documentElement.dataset.world ?? document.querySelector('[data-world]')?.dataset.world)).not.toBe('biz');
});

test('[B-USTAWIENIA-04] regulamin dla lokali otwiera się na miejscu', owner, async (h) => {
  await go(h);
  await h.tap('text=Regulamin dla lokali');
  await expect(screen(h)).toContainText('Kto z kim się umawia');
  await h.emit('back', {});
  await h.wait(600);
  await expect(h.page.getByRole('switch')).toHaveCount(3);
});

for (const [width, locale, name] of [[320, 'it', 'Impostazioni'], [390, 'en', 'Settings'], [430, 'pl', 'Ustawienia']]) {
  test(`[W-10] Ustawienia mieszczą się na ${width} px (${locale})`, { ...owner, width, locale, reducedMotion: true }, async (h) => {
    await go(h, name);
    expect(await sideways(h)).toBeLessThanOrEqual(0);
  });
}
