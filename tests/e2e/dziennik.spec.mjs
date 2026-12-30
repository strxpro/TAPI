import { call, enter, expect, faults, onScreen, phone } from './admin-ludzie/admin.mjs';
import { test } from './harness.mjs';

test('[A-DZIENNIK-01] każda decyzja jest zwykłym zdaniem, nigdy nazwą metody', phone, async (h) => {
  await enter(h, 'admin.audit');
  await call(h, 'admin.people.reveal', { personId: 'p-eulalia', reason: 'Pisze do nas' });
  await call(h, 'admin.people.adjustPoints', { personId: 'p-eulalia', points: 10, reason: 'Pomyłka' });
  await call(h, 'admin.people.block', { personId: 'p-eulalia', reason: 'spam', text: 'Spam' });
  await call(h, 'admin.people.unblock', { personId: 'p-eulalia' });
  await call(h, 'admin.people.setAdmin', { personId: 'p-teodor', isAdmin: true });
  await call(h, 'admin.people.setAdmin', { personId: 'p-teodor', isAdmin: false });
  await call(h, 'admin.venues.suspend', { venueId: 'v-knotek', reason: 'wrong_data', text: 'Zły adres.' });
  await call(h, 'admin.venues.restore', { venueId: 'v-knotek' });
  await call(h, 'admin.flags.set', { key: 'stories', on: false });
  await call(h, 'admin.business.setGoal', { mrrGrosze: 300000, payingVenues: 30 });
  await call(h, 'admin.events.cancel', { eventId: 'e-targ' });
  await call(h, 'admin.spots.remove', { spotId: 'spot-krakus' });
  for (const what of ['Miejsce usunięte: Kopiec Krakusa', 'Odwołane: Targ sąsiedzki', 'Wyłączone: Relacje', 'Znowu na mapie: Knotek', 'Zawieszenie: Knotek', 'Koniec roli admina', 'Nowy admin', 'Koniec blokady', 'Blokada', 'Punkty', 'Podgląd danych']) {
    const head = what === 'Miejsce usunięte: Kopiec Krakusa' ? onScreen(h).getByRole('button', { name: what }) : onScreen(h).getByText(what, { exact: false });
    await expect(head.first()).toBeAttached();
  }
  const text = await onScreen(h).innerText();
  expect(text).not.toMatch(/admin\.|biz\.|undefined|\{/);
  expect(text).not.toContain('eulalia@');
});

test('[A-DZIENNIK-02] szukanie, rodzaj, brak wyników i droga do rzeczy', phone, async (h) => {
  await enter(h, 'admin.audit');
  const search = onScreen(h).getByLabel('Szukaj');
  await search.fill('Łomot');
  await expect(onScreen(h).getByText('Targ sąsiedzki')).toHaveCount(0);
  await h.tap(onScreen(h).getByRole('button', { name: /Łomot/ }).first());
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('admin.venue');
  await h.emit('back', {});
  await expect(search).toHaveValue('Łomot');
  await search.fill('nic takiego');
  await h.wait(500);
  await h.tap(onScreen(h).getByRole('button', { name: 'Wyczyść' }).last());
  await expect(onScreen(h).locator('.k-item').first()).toBeVisible();
  await h.tap(onScreen(h).getByRole('button', { name: 'Miasto' }));
  await expect(onScreen(h).getByText('Decyzja', { exact: false })).toHaveCount(0);
});

test('[A-DZIENNIK-02] wpis o rzeczy, której już nie ma, prowadzi do uczciwego „nie ma”', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.audit');
  await call(h, 'admin.spots.remove', { spotId: 'spot-krakus' });
  await h.tap(onScreen(h).getByRole('button', { name: /Miejsce usunięte: Kopiec Krakusa/ }));
  await expect(onScreen(h).getByText('Tego już tu nie ma.')).toBeVisible();
});

test('[W-05] dziennik bez sieci', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.people');
  await faults(h, { 'admin.audit.list': { code: 'offline', times: 9 } });
  await enter(h, 'admin.audit');
  await expect(onScreen(h).getByRole('button', { name: /Jeszcze raz|Spróbuj/ })).toBeVisible();
});
