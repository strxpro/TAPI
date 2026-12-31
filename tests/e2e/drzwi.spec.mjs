/** The first minute with TAPI and what the frame keeps at hand: the door, the tour, the bar, the avatar. */
import { expect, test } from './harness.mjs';

const first = { storage: { 'shell.welcome': null }, width: 390, height: 844 };
const ready = { boot: { start: 'recovered' }, width: 390, height: 844 };
const lit = (h) => h.page.locator('.nav-tab[data-lit]');
const screen = (h, name) => h.page.locator(`.layer[data-screen="${name}"]:not([data-away])`);

test('pierwszy start: drzwi, trzy kroki, miasto; za drugim razem od razu miasto', first, async (h) => {
  const skip = h.page.getByRole('button', { name: 'Pomiń i przeglądaj' });
  await expect(skip).toBeVisible({ timeout: 8000 });
  await skip.tap();
  for (let i = 0; i < 2; i++) { await h.page.getByRole('button', { name: 'Dalej' }).tap(); await h.wait(500); }
  await expect(h.page.getByRole('button', { name: 'Dalej' })).toHaveCount(0);
  await h.page.locator('.tour').getByRole('button').last().tap();
  await expect(h.page.locator('.tour')).toHaveCount(0);
  await expect(screen(h, 'guest.city')).toBeVisible();
  await h.restart('recovered');
  await expect(screen(h, 'guest.city')).toBeVisible();
  await expect(skip).toHaveCount(0);
});

test('drzwi: e-mail otwiera logowanie, a rezygnacja zostawia przy drzwiach', first, async (h) => {
  await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
  await h.tap(h.page.getByRole('button', { name: /e-mail/i }));
  await expect(h.page.locator('.sheet')).toBeVisible();
  await h.emit('back', {});
  await expect(h.page.locator('.sheet')).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Pomiń i przeglądaj' })).toBeVisible();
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
  // On the words at the top: lower down there are rows of cards that move sideways by themselves.
  const from = await screen(h, 'guest.city').getByRole('heading').first().evaluate((it) => ({ x: 330, y: it.getBoundingClientRect().top + it.clientHeight / 2 }));
  await h.drag(from, [-40, 0], { ms: 300, rest: 200 });
  await h.wait(700);
  await expect(lit(h)).toHaveText('Odkrywaj');
  await h.drag(from, [-230, 0], { ms: 160 });
  await expect(lit(h)).toHaveText('W pobliżu');
});

test('awatar w Firmie: panel nad ekranem, menu zostaje na swojej zakładce, a ze Skrzynki wraca się do panelu', ready, async (h) => {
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
  await h.tap(panel.getByRole('button', { name: /^Skrzynka/ }));
  await expect(screen(h, 'guest.inbox')).toBeVisible();
  await h.emit('back', {});
  await expect(panel).toBeVisible();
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
