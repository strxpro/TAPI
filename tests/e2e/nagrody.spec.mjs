import { test } from './harness.mjs';
import { room } from './ja/konto.mjs';
import { call, expect, faults, phone, show, signIn, stands, top } from './stuknij/lib.mjs';

const button = (h, name) => top(h).getByRole('button', { name, exact: true });
/** „Nagrody” is a room of the profile. */
const rewards = async (h) => {
  await h.tap(h.page.locator('nav').getByRole('button', { name: /Profil/ }));
  await h.tap(h.page.locator('.ty button[data-room=rewards], .ty button:has([data-room=rewards])').first());
  await expect(room(h)).toBeVisible();
};
const visit = async (h, many) => {
  for (const { code } of (await stands(h)).slice(0, many)) await call(h, 'tap.checkIn', { code });
};

test('G-NAGRODY-01 nowe konto: 0 i jeden guzik do pierwszych punktów', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.points');
  await expect(top(h).getByRole('heading', { name: '0 punktów do wydania' })).toBeVisible();
  await expect(top(h).getByText('Pierwsza wizyta otworzy tę listę.')).toBeVisible();
  await h.tap(button(h, 'Zbierz pierwsze punkty'));
  await expect.poll(() => h.page.evaluate(() => window.router.screen?.name ?? window.router.tab)).toBe('guest.tap');
});

test('G-NAGRODY-01 stan równa się sumie historii, także po kuponie', phone, async (h) => {
  await signIn(h);
  await visit(h, 4);
  const offer = (await call(h, 'coupons.list', { claimable: true })).value.items.find((one) => one.cost > 0);
  expect((await call(h, 'coupons.claim', { offerId: offer.id })).code).toBeUndefined();
  const { balance, level } = (await call(h, 'points.get')).value;
  const ledger = (await call(h, 'points.ledger', { limit: 50 })).value.items;
  expect(ledger.reduce((sum, entry) => sum + entry.points, 0)).toBe(balance);
  expect(level.earned).toBeGreaterThan(balance);
  await show(h, 'guest.points');
  await expect(top(h).getByRole('heading', { name: new RegExp(`^${balance} punkt`) })).toBeVisible();
  const shown = await top(h).getByRole('list', { name: 'Historia' }).locator('.wiersz-end').allTextContents();
  // One visit, one row: four visits and a coupon.
  expect(shown).toHaveLength(5);
  expect(shown.reduce((sum, text) => sum + Number.parseInt(text.replace('−', '-').replace('+', ''), 10), 0)).toBe(balance);
});

const cards = (h) => room(h).locator('.sh-card');
const pagesIn = async (h) => {
  for (let n = -1; n !== (await cards(h).count()); ) {
    n = await cards(h).count();
    await cards(h).last().evaluate((one) => one.scrollIntoView());
    await h.wait(250);
  }
};

test('G-NAGRODY-02 w sklepie stoją wszystkie nagrody miasta, a „Stać Cię” zostawia te, na które są punkty', phone, async (h) => {
  await signIn(h);
  await visit(h, 3);
  const all = (await call(h, 'coupons.list', { limit: 50 })).value.items;
  const { balance } = (await call(h, 'points.get')).value;
  await rewards(h);
  await expect(room(h)).toContainText(`${balance} punkt`);
  await pagesIn(h);
  await expect(cards(h)).toHaveCount(all.length);
  const said = (await cards(h).allTextContents()).join(' ');
  for (const { venue } of all) expect(said).toContain(venue.name);
  // What is too dear says how much is missing.
  const dear = all.find(({ cost }) => cost > balance);
  await expect(room(h).getByRole('button', { name: new RegExp(`^${dear.title.pl}, ${dear.venue.name}`) })).toContainText(`brakuje ${dear.cost - balance}`);
  await h.tap(room(h).getByRole('switch', { name: 'Stać Cię' }));
  await pagesIn(h);
  const mine = all.filter(({ cost, left, my }) => cost > 0 && cost <= balance && left !== 0 && !['first_only', 'visits', 'used', 'sold_out'].includes(my.why));
  await expect(cards(h)).toHaveCount(mine.length);
  expect((await cards(h).allTextContents()).join(' ')).not.toContain('brakuje');
});

test('G-NAGRODY-02 lupa znajduje nagrodę i lokal, rodzaje pokazują swoje, a pustka mówi, co dalej', phone, async (h) => {
  await signIn(h);
  await rewards(h);
  const glass = room(h).getByRole('searchbox', { name: 'Nagroda albo lokal' });
  const [first] = (await call(h, 'coupons.list', { limit: 50 })).value.items;
  await glass.fill(first.venue.name.toUpperCase());
  await expect.poll(async () => (await cards(h).allTextContents()).every((text) => text.includes(first.venue.name))).toBe(true);
  await glass.fill('takiego czegoś nie ma');
  await expect(room(h).getByRole('heading', { name: 'Nic takiego tu nie ma' })).toBeVisible();
  await h.tap(room(h).getByRole('button', { name: 'Pokaż wszystkie' }));
  await expect(glass).toHaveValue('');
  await h.tap(room(h).getByRole('group', { name: 'Rodzaje' }).getByRole('button', { name: 'Kawa' }));
  await expect(cards(h).first()).toBeVisible();
  const cafes = (await call(h, 'coupons.list', { limit: 50 })).value.items.filter(({ venue }) => venue.kind === 'cafe').length;
  await expect(cards(h)).toHaveCount(cafes);
});

test('G-NAGRODY-02 karta rośnie z kafla, jeden guzik zamienia ją w kupon, a kod stoi potem u góry sklepu', phone, async (h) => {
  await signIn(h);
  await visit(h, 3);
  const before = (await call(h, 'points.get')).value.balance;
  await show(h, 'guest.shop');
  const shop = h.page.locator('[data-screen="guest.shop"]');
  await h.tap(shop.getByRole('switch', { name: 'Stać Cię' }));
  await h.tap(shop.locator('.sh-card').first());
  const take = top(h).getByRole('button', { name: /^Biorę za \d+/ });
  await expect(take).toBeVisible();
  const cost = Number((await take.innerText()).replace(/\D/g, ''));
  await h.tap(take);
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('guest.claim');
  expect((await call(h, 'points.get')).value.balance).toBe(before - cost);
  const [claim] = (await call(h, 'coupons.mine', { status: 'active' })).value.items;
  await h.wait(600);
  await h.emit('back', {});
  const row = shop.getByRole('button', { name: /Masz ten kupon/ });
  await expect(row).toContainText(`${claim.code.slice(0, 3)} ${claim.code.slice(3)}`);
  await h.tap(row);
  expect(await h.page.evaluate(() => window.router.screen.name)).toBe('guest.claim');
});

test('G-NAGRODY sposoby na punkty mają prawdziwe liczby, a gość wie, że nic nie płaci', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.points');
  for (const text of ['+100', '+50', 'do +50', 'Pierwsza wizyta w lokalu']) await expect(top(h).getByText(text, { exact: true }).first()).toBeVisible();
  await expect(top(h).getByText(/Dla gości TAPI nic nie kosztuje.*Za opinie nie ma punktów/)).toBeVisible();
});

test('G-NAGRODY stemple: po jednym na miejsce, palec je toczy', phone, async (h) => {
  await signIn(h);
  await visit(h, 5);
  await show(h, 'guest.visits');
  const wall = top(h).getByRole('list', { name: 'Wszystkie stemple' });
  await expect(wall.getByRole('button')).toHaveCount(5);
  await expect(wall.locator('[aria-current]')).toHaveCount(1);
  const first = await wall.locator('[aria-current]').getAttribute('aria-label');
  await h.drag(top(h).locator('.st-reel'), [-200, 0], { ms: 200 });
  await h.wait(900);
  const next = await wall.locator('[aria-current]').getAttribute('aria-label');
  expect(next).not.toBe(first);
  await expect(button(h, new RegExp(`Otwórz ${next}`))).toBeVisible();
  // What is still missing stands beside it.
  await expect(top(h).getByRole('list', { name: /^Jeszcze \d+/ }).getByRole('button').first()).toHaveAttribute('aria-label', /jeszcze bez stempla/);
});

test('G-01 bez konta punkty i stemple zapraszają, nie zamykają drzwi', phone, async (h) => {
  await show(h, 'guest.points');
  await expect(button(h, 'Załóż konto')).toBeVisible();
  await show(h, 'guest.visits');
  await h.tap(button(h, 'Załóż konto'));
  await expect(h.page.getByRole('dialog')).toBeVisible();
});

test('W-05 brak sieci i błąd mają swój ekran i drogę dalej', { ...phone, allowErrors: true }, async (h) => {
  // Before signing in: the avatar's ring asks for the points at once, and what has been read once stays on the screen.
  await show(h, 'guest.points');
  await faults(h, { 'points.get': { code: 'offline' }, 'tap.history': { code: 'server' } });
  await signIn(h);
  const again = top(h).getByRole('button', { name: /raz|Spróbuj/i });
  await expect(again).toBeVisible({ timeout: 15_000 });
  await h.wait(900);
  await h.tap(again);
  await expect(again).toBeVisible();
  await faults(h, {});
  // The network is back: it may recover by itself before the finger is there.
  await h.tap(again).catch(() => {});
  await expect(top(h).getByRole('heading', { name: '0 punktów do wydania' })).toBeVisible();
});
