import { test } from './harness.mjs';
import { call, expect, faults, phone, show, signIn, stands, top } from './stuknij/lib.mjs';

const button = (h, name) => top(h).getByRole('button', { name, exact: true });
const visit = async (h, many) => {
  for (const { code } of (await stands(h)).slice(0, many)) await call(h, 'tap.checkIn', { code });
};

test('G-NAGRODY-01 nowe konto: 0 i jedno zdanie, jak zdobyć pierwsze 100', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.points');
  await expect(top(h).getByRole('heading', { name: 'Masz 0 pkt' })).toBeVisible();
  await expect(top(h).getByText('Pierwsza wizyta w lokalu to 100 pkt.')).toBeVisible();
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
  await expect(top(h).getByRole('heading', { name: `Masz ${balance} pkt` })).toBeVisible();
  const shown = await top(h).getByRole('list', { name: 'Historia' }).locator('.wiersz-end').allTextContents();
  expect(shown.length).toBeGreaterThan(0);
  expect(shown.reduce((sum, text) => sum + Number.parseInt(text.replace('−', '-').replace('+', ''), 10), 0)).toBe(balance);
});

test('G-NAGRODY-02 na półce są tylko oferty lokali, które można wziąć', phone, async (h) => {
  await signIn(h);
  await visit(h, 3);
  const offers = (await call(h, 'coupons.list', { claimable: true, limit: 12 })).value.items;
  await show(h, 'guest.points');
  const shelf = top(h).getByRole('group', { name: /^Stać Cię na/ }).getByRole('button');
  await expect(shelf.first()).toBeVisible();
  const more = top(h).getByRole('button', { name: /^Pokaż jeszcze/ });
  if (await more.count()) await h.tap(more);
  await expect(shelf).toHaveCount(offers.length);
  const said = (await shelf.allTextContents()).join(' ');
  for (const offer of offers) expect(said).toContain(offer.venue.name);
});

test('G-NAGRODY-02 wzięta nagroda stoi na liście ze swoim kodem i prowadzi do kuponu', phone, async (h) => {
  await signIn(h);
  await visit(h, 3);
  const offer = (await call(h, 'coupons.list', { claimable: true, limit: 12 })).value.items.find((one) => one.cost > 0);
  const claim = (await call(h, 'coupons.claim', { offerId: offer.id })).value;
  await show(h, 'guest.points');
  const row = top(h).getByRole('button', { name: /Masz ten kupon/ });
  await expect(row).toContainText(`${claim.code.slice(0, 3)} ${claim.code.slice(3)}`);
  await h.tap(row);
  expect(await h.page.evaluate(() => window.router.screen.name)).toBe('guest.claim');
});

test('G-NAGRODY sposoby na punkty mają prawdziwe liczby, a gość wie, że nic nie płaci', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.points');
  for (const text of ['+100', '+50', 'do +50', 'Dla gości TAPI nic nie kosztuje. Płacą tylko lokale.']) await expect(top(h).getByText(text, { exact: true }).first()).toBeVisible();
  await expect(top(h).getByText(/Za opinie nie ma punktów/)).toBeVisible();
  await expect(top(h).getByRole('button', { name: /^Zaproś znajomego/ })).toBeVisible();
  // Only for somebody with a venue.
  await expect(top(h).getByRole('button', { name: /^Wyniki lokalu/ })).toHaveCount(0);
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
  await expect(button(h, 'Zaloguj się')).toBeVisible();
  await show(h, 'guest.visits');
  await h.tap(button(h, 'Zaloguj się'));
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
  await expect(top(h).getByRole('heading', { name: 'Masz 0 pkt' })).toBeVisible();
});
