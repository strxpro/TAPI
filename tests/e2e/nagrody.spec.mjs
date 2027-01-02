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

test('G-NAGRODY-02 na półce są tylko oferty lokali, które można wziąć', phone, async (h) => {
  await signIn(h);
  await visit(h, 3);
  const offers = (await call(h, 'coupons.list', { claimable: true, limit: 50 })).value.items;
  await rewards(h);
  const part = room(h).locator('.u-group').filter({ hasText: /^Stać Cię na/ });
  const shelf = part.locator('.wiersz');
  await expect(shelf.first()).toBeVisible();
  const more = part.getByRole('button', { name: /^Pokaż jeszcze/ });
  if (await more.count()) await h.tap(more);
  await expect(part.getByText('Biorę')).toHaveCount(offers.length);
  await expect(shelf).toHaveCount(offers.length);
  const said = (await shelf.allTextContents()).join(' ');
  for (const offer of offers) expect(said).toContain(offer.venue.name);
});

test('G-NAGRODY-02 wzięta nagroda stoi na liście ze swoim kodem i prowadzi do kuponu', phone, async (h) => {
  await signIn(h);
  await visit(h, 3);
  const offer = (await call(h, 'coupons.list', { claimable: true, limit: 12 })).value.items.find((one) => one.cost > 0);
  const claim = (await call(h, 'coupons.claim', { offerId: offer.id })).value;
  await rewards(h);
  const row = room(h).getByRole('button', { name: /Masz ten kupon/ });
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
