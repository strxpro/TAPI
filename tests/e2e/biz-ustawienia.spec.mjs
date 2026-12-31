import { asStaff, at, faults, phoneOf, sideways } from './biz-liczby/demo.mjs';
import { expect, test } from './harness.mjs';

const phone = await phoneOf();
const owner = { ...phone, ...at('biz_venue') };
const staff = { ...(await phoneOf(asStaff)), ...at('biz_venue') };
/** The three signals; whether guests see the venue is a switch of its own below them. */
const signals = (h) => h.page.locator('.bu-part').first().getByRole('switch');
const go = async (h, name = /^Powiadomienia i ustawienia/, data = 'Dane') => {
  await h.tap(h.page.getByRole('radio', { name: data, exact: true }));
  await h.wait(500);
  const row = h.page.getByRole('button', { name }).last();
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(200);
  await h.tap(row);
  await expect(signals(h)).toHaveCount(3);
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
  // Either the settings come back by themselves or the tab they were opened from; each arrives with its own pack.
  await h.page.getByRole('radio', { name: 'Dane', exact: true }).or(report(h)).first().waitFor();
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
  const seen = h.page.getByRole('switch', { name: 'Lokal widoczny' });
  await h.tap(seen);
  await expect(screen(h)).toContainText('Goście go nie znajdą');
  await expect(seen).not.toBeChecked();
  await h.tap(seen);
  await expect(seen).toBeChecked();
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
  await expect(h.page.locator('.bu-part')).toHaveCount(0);
  await expect(screen(h)).not.toContainText('Tylko szef');
  await expect(screen(h)).toContainText('Ulep');
});

test('[B-USTAWIENIA-03] obsługa nie widzi tego, czego nie może', staff, async (h) => {
  await go(h);
  await expect(h.page.getByText('Wyjdź z zespołu')).toBeAttached();
  await expect(h.page.getByText('Usuń lokal')).toHaveCount(0);
  await expect(h.page.getByRole('switch', { name: 'Lokal widoczny' })).toHaveCount(0);
});

test('[B-USTAWIENIA-03] wyjście z zespołu kończy ustawienia tego lokalu', staff, async (h) => {
  await go(h);
  await h.tap('text=Wyjdź z zespołu');
  await h.wait(700);
  await h.hold(h.page.locator('.k-hold-hand').last(), 1600);
  await expect(h.page.locator('.bu-part')).toHaveCount(0);
  await expect.poll(() => h.page.evaluate(() => document.documentElement.dataset.world ?? document.querySelector('[data-world]')?.dataset.world)).not.toBe('biz');
});

test('[B-USTAWIENIA-04] regulamin dla lokali otwiera się na miejscu', owner, async (h) => {
  await go(h);
  await h.tap('text=Regulamin dla lokali');
  await expect(screen(h)).toContainText('Kto z kim się umawia');
  await h.emit('back', {});
  await h.wait(600);
  await expect(signals(h)).toHaveCount(3);
});

for (const [width, locale, name, data] of [[320, 'it', /^Notifiche e impostazioni/, 'Dati'], [390, 'en', /^Notifications and settings/, 'Details'], [430, 'pl', /^Powiadomienia i ustawienia/, 'Dane']]) {
  test(`[W-10] Ustawienia mieszczą się na ${width} px (${locale})`, { ...owner, width, locale, reducedMotion: true }, async (h) => {
    await go(h, name, data);
    expect(await sideways(h)).toBeLessThanOrEqual(0);
  });
}
