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
const step = (h) => h.page.locator('.ws-guide').getByRole('button', { name: /^(Dalej|Do miasta)$/ });

test('pierwszy start: „Siemka!”, osiem scen, miasto; za drugim razem od razu miasto', first, async (h) => {
  await greeted(h);
  await door(h, 0).tap();
  const said = new Set();
  for (let i = 0; i < 8; i++) {
    await h.wait(900);
    said.add(await h.page.locator('.ws-paint:not([inert]) .ws-words').first().textContent());
    await step(h).tap();
  }
  expect(said.size).toBe(8);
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

test('pierwsze kroki: zakładka sama mówi, co dalej, krok liczy się po obejrzeniu, a potem jest spokój', first, async (h) => {
  await greeted(h);
  await h.page.getByRole('button', { name: 'Pomiń', exact: true }).tap();
  const line = h.page.locator('.wk-line[data-open]');
  // The words of the welcome go first: one thing is said at a time.
  await expect(line).toContainText('Krok 1 z 5', { timeout: 9000 });
  // Another way than the hill counts too.
  await h.page.locator('[data-tab="guest.map"]').tap();
  await expect(screen(h, 'guest.map')).toBeVisible();
  await h.page.locator('[data-tab="guest.city"]').tap();
  await expect(line).toContainText('miejscowość', { timeout: 9000 });
  await line.getByRole('button').first().tap();
  await expect(h.page.locator('.sheet[data-sheet=town]')).toBeVisible();
  await h.emit('back', {});
  await expect(line).toContainText('Krok 3 z 5', { timeout: 9000 });
  await line.getByRole('button', { name: 'Pomiń pierwsze kroki' }).tap();
  await expect(h.page.locator('.wk')).toHaveCount(0);
  await h.restart('recovered');
  await expect(screen(h, 'guest.city')).toBeVisible();
  await expect(h.page.locator('.wk')).toHaveCount(0);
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

test('awatar w Firmie: panel nad ekranem, menu zostaje na swojej zakładce, a z Nowości wraca się do panelu', ready, async (h) => {
  await h.tap('.demo-mark');
  await h.wait(500);
  await h.tap('.demo-door >> nth=1');
  await expect(h.page.locator('html')).toHaveAttribute('data-world', 'biz');
  await h.wait(1500);
  await h.tap('.ava');
  const panel = h.page.locator('.sheet[data-sheet=me]');
  await expect(panel).toBeVisible();
  await expect(lit(h)).toHaveText('Pulpit');
  await expect(h.page.locator('.nav-tab[aria-current]')).toHaveText('Pulpit');
  await h.tap(panel.getByRole('button', { name: /^Nowości/ }));
  await expect(panel.getByRole('button', { name: 'Oznacz jako przeczytane' })).toBeVisible();
  await expect(lit(h)).toHaveText('Pulpit');
  await h.emit('back', {});
  await expect(panel.getByRole('button', { name: /^Nagrody/ })).toBeVisible();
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
