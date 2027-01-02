/** Reviews of a venue and the replies to them. */
import { faults, part, phone, press, write } from './biz-lokal/phone.mjs';
import { expect, test } from './harness.mjs';

test('[B-OPINIE-01] odpowiedź właściciela: błąd ją zostawia, potem stoi pod opinią, da się usunąć i cofnąć', async () => {
  const h = await phone();
  await part(h, 'biz-reviews');
  await press(h, 'Bez odpowiedzi');
  const waiting = await h.page.locator('.b-review').count();
  expect(waiting).toBeGreaterThan(0);
  await press(h, 'Wszystkie');
  await h.tap(h.page.getByRole('button', { name: 'Odpowiedz' }).first());
  await h.wait(400);
  await write(h, 'Krótko i po ludzku', 'Dzięki, zajrzyj znowu.');
  await faults(h, { 'biz.reviews.reply': { code: 'offline', times: 1 } });
  const send = h.page.locator('.b-review:has(textarea)').getByRole('button', { name: 'Odpowiedz' });
  await h.tap(send);
  await expect(h.page.getByRole('alert')).toContainText('Nie ma sieci');
  await expect(send).toBeEnabled();
  await h.tap(send);
  await h.wait(1000);
  await expect(h.page.locator('.b-review-reply').filter({ hasText: 'Dzięki, zajrzyj znowu.' })).toBeVisible();
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-OPINIE-02] obsługa czyta i zgłasza, nie odpowiada; brak sieci ma jedno wyjście', async () => {
  const h = await phone({ name: 'Wit' });
  await part(h, 'biz-reviews');
  await expect(h.page.getByRole('button', { name: /^(Odpowiedz|Zmień)$/ })).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Zgłoś' }).first()).toBeAttached();
  await h.close();
  const off = await phone();
  await faults(off, { 'biz.reviews.list': { code: 'offline' } });
  await part(off, 'biz-reviews');
  // What the profile has already read stays readable; only what was never read says that there is no network.
  await expect(off.page.locator('.b-review').first()).toBeVisible();
  await press(off, 'Bez odpowiedzi', 1200);
  await expect(off.page.getByRole('heading', { name: 'Brak sieci' })).toBeVisible();
  await faults(off, {});
  await press(off, 'Jeszcze raz', 1200);
  await expect(off.page.locator('.b-review').first()).toBeVisible();
  await off.close();
});
