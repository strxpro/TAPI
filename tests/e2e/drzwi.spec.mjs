/** The first minute with TAPI and what the frame keeps at hand: the door, the tour, the bar, the avatar. */
import { expect, test } from './harness.mjs';

const first = { storage: { 'shell.siemka': null }, width: 390, height: 844 };
const ready = { boot: { start: 'recovered' }, width: 390, height: 844 };
const lit = (h) => h.page.locator('.nav-tab[data-lit]');
const screen = (h, name) => h.page.locator(`.layer[data-screen="${name}"]:not([data-away])`);

const door = (h, n) => h.page.locator('.ws-door').nth(n);
/** The greeting stands still and takes a finger. */
const greeted = async (h) => {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
  await expect(door(h, 0)).toBeVisible({ timeout: 8000 });
  await h.wait(900);
};
const top = (h) => h.page.locator('.ws-paint:not([inert]):not(:has(.ws-paint))').last();
const step = (h) => top(h).getByRole('button', { name: /^(Dalej|Do miasta)$/ });

test('pierwszy start: „Siemka!”, cztery kroki, miasto; za drugim razem od razu miasto', first, async (h) => {
  await greeted(h);
  await door(h, 0).tap();
  const said = new Set();
  for (let i = 0; i < 4; i++) {
    await h.wait(900);
    said.add(await top(h).getByRole('heading').first().textContent());
    await step(h).tap();
  }
  expect(said.size).toBe(4);
  await expect(h.page.locator('.ws')).toHaveCount(0);
  await expect(screen(h, 'guest.city')).toBeVisible();
  await h.restart('recovered');
  await expect(screen(h, 'guest.city')).toBeVisible();
  await expect(h.page.locator('.ws')).toHaveCount(0);
});

test('przewodnik: wstecz telefonu cofa scenę, z pierwszej wraca do powitania, „Pomiń” prowadzi do miasta bez konta', first, async (h) => {
  await greeted(h);
  await door(h, 0).tap();
  await h.wait(900);
  await step(h).tap();
  await h.wait(900);
  await h.emit('back', {});
  await h.wait(900);
  await h.emit('back', {});
  await greeted(h);
  await h.page.getByRole('button', { name: 'Pomiń', exact: true }).tap();
  await expect(h.page.locator('.ws')).toHaveCount(0);
  await expect(screen(h, 'guest.city')).toBeVisible();
  await expect(h.page.locator('.sheet')).toHaveCount(0);
});

test('„Mam już konto”: zły adres mówi, co poprawić; wstecz wraca do powitania', first, async (h) => {
  await greeted(h);
  await door(h, 1).tap();
  const mail = h.page.locator('.ws-account input[inputmode=email]');
  await expect(mail).toBeVisible();
  await h.wait(700);
  await mail.fill('ola@');
  await h.page.getByRole('button', { name: 'Wyślij kod' }).tap();
  await expect(h.page.locator('.ws-account [role=alert]')).toBeVisible();
  await mail.fill('ola@poczta.pl');
  await h.page.getByRole('button', { name: 'Wyślij kod' }).tap();
  await expect(h.page.locator('.we-code input')).toBeVisible();
  await h.wait(700);
  await h.emit('back', {});
  await expect(mail).toBeVisible();
  await h.wait(500);
  await h.emit('back', {});
  await greeted(h);
});

const gives = (h) => h.page.getByRole('heading', { name: 'Co daje Ci TAPI' });
test('„Mam lokal” z powitania: co daje i ile kosztuje, potem nazwa, a konto dopiero z nią; wstecz wraca do powitania', first, async (h) => {
  await greeted(h);
  await door(h, 2).tap();
  await expect(gives(h)).toBeVisible({ timeout: 8000 });
  await expect(h.page.getByText(/za 0\szł/)).toBeVisible();
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await h.wait(900);
  // Only looked in: the greeting is still there for them.
  await h.emit('back', {});
  await greeted(h);
  await expect(gives(h)).toHaveCount(0);
  await door(h, 2).tap();
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await h.wait(900);
  await h.page.getByRole('button', { name: 'Dodaj lokal' }).tap();
  const name = h.page.getByRole('searchbox', { name: 'Nazwa' });
  await name.fill('gałg');
  await expect(h.page.getByRole('button', { name: /^Gałgan/ })).toBeVisible();
  await name.fill('Baza Kotów');
  await h.page.getByRole('button', { name: 'Dodaj', exact: true }).tap();
  const sheet = h.page.getByRole('dialog', { name: 'Twój lokal' });
  await expect(sheet).toBeVisible();
  await h.wait(600);
  await sheet.getByRole('textbox', { name: 'Twój e-mail' }).fill('ala@poczta.pl');
  await h.page.keyboard.press('Enter');
  await h.page.locator('.we-shown').tap();
  await expect(h.page.getByRole('textbox', { name: 'Imię' })).toBeVisible({ timeout: 8000 });
  await h.wait(600);
  await h.page.getByRole('textbox', { name: 'Imię' }).fill('Ala');
  for (const one of ['Mam skończone 16 lat', 'Akceptuję regulamin']) await h.page.getByRole('checkbox', { name: one }).tap();
  await h.page.getByRole('button', { name: 'Wchodzę' }).tap();
  // In the middle of something: nobody asks what they like, the venue goes on.
  await expect(h.page.getByRole('heading', { name: 'Co prowadzisz?' })).toBeVisible({ timeout: 8000 });
  await expect(h.page.locator('.ws')).toHaveCount(0);
});

test('„Mam lokal” w Profilu prowadzi w to samo miejsce, a wstecz wraca na miasto', { ...ready, sample: false }, async (h) => {
  await h.page.locator('.nav-tab').last().tap();
  await h.wait(900);
  const row = h.page.getByRole('button', { name: /^Mam lokal/ });
  await row.scrollIntoViewIfNeeded();
  await row.tap();
  await expect(gives(h)).toBeVisible({ timeout: 8000 });
  await expect(h.page.getByText(/za 0\szł/)).toBeVisible();
  await h.wait(900);
  await h.emit('back', {});
  await expect(screen(h, 'guest.city')).toBeVisible({ timeout: 8000 });
  await expect(h.page.locator('.ws')).toHaveCount(0);
});

test('kulka menu idzie za palcem, a drzwi otwierają się tam, gdzie ją puszczono', ready, async (h) => {
  await expect(lit(h)).toHaveText('Odkrywaj');
  const bar = await h.page.locator('.nav').boundingBox();
  const y = bar.y + bar.height / 2;
  await h.drag({ x: bar.x + bar.width * 0.1, y }, [bar.width * 0.8, 0], { ms: 500, rest: 80 });
  await expect(lit(h)).toHaveText('Profil');
  await expect(h.page.locator('.nav-tab[aria-current] .nav-word')).toHaveText('Profil');
});

test('palec w bok zmienia zakładkę, a cofnięty zostaje', ready, async (h) => {
  // Not on „Odkrywaj”: there a finger sideways goes to the next place. And not towards „Profil”: the panel comes only out of its icon.
  await h.page.locator('[data-tab="guest.crew"]').tap();
  await expect(lit(h)).toHaveText('Znajomi');
  await h.wait(900);
  const from = await screen(h, 'guest.crew').getByRole('heading').first().evaluate((it) => ({ x: 60, y: it.getBoundingClientRect().top + it.clientHeight / 2 }));
  await h.drag(from, [40, 0], { ms: 300, rest: 200 });
  await h.wait(700);
  await expect(lit(h)).toHaveText('Znajomi');
  await h.drag(from, [230, 0], { ms: 160 });
  await expect(lit(h)).toHaveText('Skanuj');
});

test('w Firmie i w Panelu w rogu jest „Na miasto” zamiast mojego Profilu: menu zawsze należy do świata, w którym jestem', ready, async (h) => {
  for (const nth of [1, 2]) {
    await h.tap('.demo-mark');
    await h.wait(500);
    await h.tap(`.demo-door >> nth=${nth}`);
    await expect(h.page.locator('html')).toHaveAttribute('data-world', nth === 1 ? 'biz' : 'admin');
    await h.wait(1500);
    await expect(h.page.locator('.ava')).toHaveCount(0);
    await h.tap(h.page.getByRole('button', { name: 'Na miasto' }));
    await expect(h.page.locator('html')).toHaveAttribute('data-world', 'guest');
    await h.wait(900);
    await expect(h.page.locator('.nav-tab[aria-current]')).toHaveText('Odkrywaj');
  }
});

test('liczniki menu: sprawy w Panelu, pytania o stolik w Firmie, a przyjęte pytanie znika z licznika', ready, async (h) => {
  const count = (tab) => h.page.locator(`[data-tab="${tab}"] .nav-count`);
  const enter = async (nth) => {
    await h.tap('.demo-mark');
    await h.wait(500);
    await h.tap(`.demo-door >> nth=${nth}`);
    await h.wait(1500);
  };
  await enter(2);
  await expect(count('admin.queue')).toHaveText(/^[1-9]/);
  await enter(1);
  await expect(count('biz.bookings')).toHaveText(/^[1-9]/);
  const before = Number(await count('biz.bookings').textContent());
  await h.tap(screen(h, 'biz.today').getByRole('button', { name: 'Przyjmij' }).first());
  await expect.poll(async () => ((await count('biz.bookings').count()) ? Number(await count('biz.bookings').textContent()) : 0)).toBe(before - 1);
});

/** No word on a door lies under the thing that stands there: at least 12 px of air between them. */
const apart = (h) => h.page.locator('.ws-door').evaluateAll((doors) => doors.map((one) => {
  const words = [...one.querySelectorAll('.nazwa span')].map((line) => line.getBoundingClientRect().right);
  return { word: one.textContent.trim(), air: Math.round(one.querySelector('.ws-door-in > i').getBoundingClientRect().left - Math.max(...words)) };
}));
for (const [width, height, locale] of [[390, 844, 'pl'], [360, 640, 'pl'], [360, 640, 'it']]) {
  test(`powitanie ${width}×${height} „${locale}”: nic nie nachodzi na słowa drzwi`, { ...first, width, height, locale }, async (h) => {
    await greeted(h);
    for (const { word, air } of await apart(h)) expect(air, word).toBeGreaterThanOrEqual(12);
  });
}

test('pierwszy raz w miejscu, o którym przewodnik nie mówi: jedno zdanie, i tylko raz', first, async (h) => {
  await greeted(h);
  await h.page.getByRole('button', { name: 'Pomiń', exact: true }).tap();
  await expect(h.page.locator('.ws')).toHaveCount(0);
  await h.wait(3200);
  const tab = (name) => h.page.getByRole('navigation').getByRole('button', { name });
  const said = h.page.locator('.k-say-one').filter({ hasText: 'Na mapie są też miejsca, których jeszcze nie znasz' });
  await h.tap(tab(/^W pobliżu|^Mapa/));
  await expect(said).toBeVisible({ timeout: 6000 });
  await h.tap(tab(/^Odkrywaj/));
  await expect(said).toHaveCount(0, { timeout: 12_000 });
  await h.tap(tab(/^W pobliżu|^Mapa/));
  await h.wait(2500);
  await expect(said).toHaveCount(0);
});
