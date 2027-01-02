import { expect, test } from './harness.mjs';
import { back, become, board, button, faults, go, goToMe, open, panel, screen, toggle } from './ja/konto.mjs';

const unread = (h) => panel(h).getByRole('button', { name: /^Nieprzeczytane/ });

test('G-POWIADOMIENIA-01 -04 nowości: dni, dotknięcie otwiera miejsce i gasi znak', async (h) => {
  await become(h, 0);
  await go(h, 'Nowości');
  await expect(panel(h).getByRole('heading', { name: 'Wczoraj' })).toBeVisible();
  // What concerns my venue is folded into one row: here I am a guest.
  const firm = panel(h).getByRole('button', { name: /^Z Twojej firmy/ });
  await expect(firm).toContainText(/\d+ now/);
  await h.tap(firm);
  await expect(panel(h).locator('.news-firm').getByRole('heading').first()).toBeVisible();
  await h.tap(firm);
  await expect(panel(h).locator('.news-firm')).toHaveCount(0);
  await open(h, /^Nieprzeczytane\. Rezerwacja przyjęta/);
  await screen(h, 'guest.booking');
  await back(h);
  await expect(board(h)).toHaveAttribute('data-open', 'news');
  await expect(panel(h).getByRole('button', { name: /^Nieprzeczytane\. Rezerwacja przyjęta/ })).toHaveCount(0);
  await expect(panel(h).getByRole('button', { name: /^Rezerwacja przyjęta/ })).toHaveCount(1);
  await open(h, 'Oznacz jako przeczytane');
  await expect(unread(h)).toHaveCount(0);
  await expect(button(h, 'Oznacz jako przeczytane')).toHaveCount(0);
});

test('W-05 nowości: awaria i powrót', async (h) => {
  await become(h, 0);
  await faults(h, { 'inbox.list': { code: 'server' } });
  await h.restart('cold').catch(() => {});
  await goToMe(h);
  await faults(h, { 'inbox.list': { code: 'server' } });
  await go(h, 'Nowości');
  await faults(h, {});
  await open(h, 'Jeszcze raz').catch(() => {});
  await expect(unread(h).first()).toBeVisible();
});

test('W-02 nowości: gdy odznaczenie nie doszło, znaki wracają i widać dlaczego', async (h) => {
  await become(h, 0);
  await go(h, 'Nowości');
  const before = await unread(h).count();
  expect(before).toBeGreaterThan(0);
  await faults(h, { 'inbox.markRead': { code: 'offline' } });
  await open(h, 'Oznacz jako przeczytane');
  await expect(h.page.getByRole('alert').or(h.page.getByRole('status')).filter({ hasText: /sieci|internetu/i }).first()).toBeVisible();
  await expect(unread(h)).toHaveCount(before);
});

test('G-POWIADOMIENIA-02 W-03 przełącznik tematu zostaje, szybkie stukanie kończy się ostatnim stanem', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  for (let i = 0; i < 3; i++) await h.tap(toggle(h, /^Znajomi/));
  await expect(toggle(h, /^Znajomi/)).not.toBeChecked();
  await h.wait(900);
  await h.restart('cold');
  await goToMe(h);
  await go(h, 'Ustawienia');
  await expect(toggle(h, /^Znajomi/)).not.toBeChecked();
  await expect(toggle(h, /^Rezerwacje/)).toBeChecked();
});

test('G-POWIADOMIENIA-02 cisza nocna: godziny ustawia się po jednej i zostają', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await expect(panel(h).getByText('Od 23:00 do 08:00 czat milczy')).toBeVisible();
  await h.tap(panel(h).locator('.u-night').getByRole('button').first());
  await expect(panel(h).getByText('Od 22:00 do 08:00 czat milczy')).toBeVisible();
  await h.wait(900);
  await h.restart('cold');
  await goToMe(h);
  await go(h, 'Ustawienia');
  await expect(panel(h).getByText('Od 22:00 do 08:00 czat milczy')).toBeVisible();
  await h.tap(toggle(h, /^Cisza nocna/));
  await expect(panel(h).locator('.u-night')).toHaveCount(0);
  await expect(panel(h).getByText('Czat może zadzwonić o każdej porze')).toBeVisible();
});

test('G-USTAWIENIA-03 zgoda na oferty: wyłączona na start, włącza i cofa ją jeden ruch', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  const offers = toggle(h, /^Okazje i/);
  await expect(offers).not.toBeChecked();
  await h.tap(offers);
  await expect(offers).toBeChecked();
  await h.wait(500);
  await h.tap(offers);
  await expect(offers).not.toBeChecked();
  await faults(h, { 'profile.setOffersConsent': { code: 'offline' } });
  await h.wait(500);
  await h.tap(offers);
  await h.wait(900);
  await expect(offers).not.toBeChecked();
});

const asked = { 'notify.permission': 'ask', 'notify.ask': 'granted' };
test('G-POWIADOMIENIA-03 W-32 telefon pyta dopiero po zdaniu z powodem', { native: { 'notify.permission': () => asked['notify.permission'], 'notify.ask': () => (asked['notify.permission'] = 'granted') } }, async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await expect(h.page.getByText(/Gdy lokal odpowie/)).toBeVisible();
  expect(h.calls('notify.ask').length).toBe(0);
  await open(h, 'Włącz powiadomienia');
  await expect.poll(() => h.calls('notify.ask').length).toBe(1);
  await expect(button(h, 'Włącz powiadomienia')).toHaveCount(0);
});

test('W-32 zablokowane przez telefon: mówi to i prowadzi do ustawień', { native: { 'notify.permission': () => 'blocked' } }, async (h) => {
  await become(h, 0);
  await go(h, 'Nowości');
  await open(h, 'Co ma przychodzić');
  await screen(h, 'guest.notifications');
  await open(h, /^(Otwórz ustawienia|Ustawienia telefonu)/);
  await expect.poll(() => h.calls('open.settings').length).toBe(1);
});
