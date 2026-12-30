import { expect, test } from './harness.mjs';
import { back, become, button, faults, go, goToMe, open, screen, toggle } from './ja/konto.mjs';

test('G-POWIADOMIENIA-01 -04 skrzynka: dni, tap otwiera miejsce i gasi licznik', async (h) => {
  await become(h, 0);
  await expect(button(h, 'Skrzynka, 5 nieprzeczytanych')).toBeVisible();
  await open(h, /^Skrzynka/);
  await expect(h.page.getByRole('heading', { level: 2 }).first()).toContainText('wczoraj');
  await open(h, /^Nieprzeczytane\. Rezerwacja przyjęta/);
  await screen(h, 'guest.booking');
  await back(h, 'guest.inbox');
  await expect(button(h, /^Nieprzeczytane\. Rezerwacja przyjęta/)).toHaveCount(0);
  await open(h, /^Oznacz jako przeczytane$/);
  await expect(button(h, /^Nieprzeczytane/)).toHaveCount(0);
  await back(h, 'guest.me');
  await expect(button(h, 'Skrzynka')).toBeVisible();
});

test('W-05 skrzynka: awaria i powrót', async (h) => {
  await become(h, 0);
  await faults(h, { 'inbox.list': { code: 'server' } });
  await open(h, /^Skrzynka/, 'Jeszcze raz');
  await faults(h, {});
  await open(h, 'Jeszcze raz');
  await expect(button(h, /^Nieprzeczytane/).first()).toBeVisible();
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
  await open(h, /^Skrzynka/, 'Co ma przychodzić');
  await screen(h, 'guest.notifications');
  await open(h, /^(Otwórz ustawienia|Ustawienia telefonu)/);
  await expect.poll(() => h.calls('open.settings').length).toBe(1);
});
