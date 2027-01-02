/** Offers of a venue: the coupon is the form. */
import { back, faults, guestSees, part, phone, press, slider, tab, write } from './biz-lokal/phone.mjs';
import { expect, test } from './harness.mjs';

const TITLE = 'Co dostaje gość';
const publish = async (h) => {
  await h.tap(h.page.getByRole('button', { name: /^Opublikuj kupon/ }).last());
  await h.wait(1300);
};

test('[B-OFERTY-01, B-OFERTY-06] nowa oferta: słowo, punkty, trzy kwoty; gość widzi to samo; restart jej nie gubi', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'offer-new');
  await publish(h);
  await expect(h.page.getByRole('alert').first()).toHaveText('Napisz, co gość dostanie');
  await write(h, TITLE, 'Tarta za pół ceny');
  await h.drag(slider(h, 'Ile punktów'), [120, 0], { ms: 400, rest: 200 });
  await h.wait(500);
  const points = Number(await slider(h, 'Ile punktów').getAttribute('aria-valuenow'));
  expect(points).toBeLessThan(300);
  expect(points % 10).toBe(0);
  await press(h, 'Taniej w zł');
  await write(h, 'Cena z ofertą', '12,5');
  await write(h, 'Zwykła cena', '10');
  await publish(h);
  await expect(h.page.getByText('Ma być taniej niż zwykle')).toBeVisible();
  await expect(h.page.getByText('Wpisz kwotę, na przykład 24,50')).toBeVisible();
  await write(h, 'Zwykła cena', '25.00');
  await write(h, 'Najniższa z 30 dni', '22');
  await publish(h);
  await expect(h.page.getByRole('button', { name: /^Tarta za pół ceny\. Działa/ })).toBeAttached();
  await h.restart();
  await h.wait(900);
  await tab(h, 'Oferty');
  await expect(h.page.getByRole('button', { name: /^Tarta za pół ceny\. Działa/ })).toBeAttached();
  await tab(h, 'Profil');
  expect(await guestSees(h)).toContain('Tarta za pół ceny');
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-OFERTY-01, B-LOKAL-06] niedokończona oferta czeka, a szkicu gość nie widzi', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'offer-new');
  await write(h, TITLE, 'Bułka na drogę');
  await h.restart();
  // The phone comes back to the same screen, with the same words.
  await h.wait(1200);
  await expect(h.page.getByText('Wróciła niedokończona oferta')).toBeVisible();
  await back(h);
  await press(h, 'Zapisz', 1300);
  await expect(h.page.getByText('Bułka na drogę').first()).toBeAttached();
  await tab(h, 'Profil');
  expect(await guestSees(h)).not.toContain('Bułka na drogę');
  await h.close();
});

test('[B-OFERTY-02] alkohol zatrzymuje publikację, pokazuje słowo i podaje zamiennik', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'offer-new');
  await write(h, TITLE, 'Kieliszek wina do pizzy');
  await expect(h.page.locator('[data-test=alcohol]')).toContainText('„wina”');
  await expect(h.page.getByRole('button', { name: /^Opublikuj kupon/ }).last()).toBeDisabled();
  await write(h, TITLE, 'Winogrona i sery');
  await expect(h.page.locator('[data-test=alcohol]')).toHaveCount(0);
  await write(h, TITLE, 'Piwo gratis');
  await press(h, 'Domowa lemoniada');
  await expect(h.page.locator('[data-test=alcohol]')).toHaveCount(0);
  await expect(h.page.getByLabel(TITLE, { exact: true })).toHaveValue('Domowa lemoniada');
  await h.close();
});

test('[B-OFERTY-03] wstrzymana znika gościom od razu, wznowiona wraca, usunięta nie', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  const works = h.page.getByRole('switch', { name: 'Czy oferta działa: Przelew za darmo' });
  await h.tap(works);
  await h.wait(800);
  await expect(h.page.getByRole('button', { name: /^Przelew za darmo\. Wstrzymana/ })).toBeAttached();
  await tab(h, 'Profil');
  expect(await guestSees(h)).not.toContain('Przelew za darmo');
  await tab(h, 'Oferty');
  await h.tap(works);
  await h.wait(800);
  await tab(h, 'Profil');
  expect(await guestSees(h)).toContain('Przelew za darmo');
  await tab(h, 'Oferty');
  await press(h, /^Przelew za darmo/, 1100);
  const remove = h.page.getByRole('button', { name: /^Usunąć ofertę/ }).last();
  await remove.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.hold(remove, 1400);
  await h.wait(1300);
  await expect(h.page.getByRole('button', { name: /^Przelew za darmo/ })).toHaveCount(0);
  await tab(h, 'Profil');
  expect(await guestSees(h)).not.toContain('Przelew za darmo');
  await h.close();
});

test('[B-OFERTY-04] liczby na kuponie: wzięte z ilu i użyte osobno', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await expect(h.page.getByText(/^\d+\sz\s\d+$/).first()).toBeVisible();
  await expect(h.page.getByText(/^\d+\sużyt/).first()).toBeVisible();
  await h.close();
});

test('[B-OFERTY-05] na BASE druga oferta: szkic, wstrzymanie tamtej albo plany', async () => {
  const h = await phone({ venue: 'v-ulep', name: 'Klemens' });
  await tab(h, 'Oferty');
  await expect(h.page.getByText('1 z 1 działa')).toBeVisible();
  await part(h, 'offer-new');
  await write(h, TITLE, 'Miseczka w prezencie');
  await expect(h.page.locator('[data-test=limit]')).toContainText('BASE mieści 1 ofertę naraz');
  await expect(h.page.getByRole('button', { name: /^Opublikuj kupon/ })).toHaveCount(0);
  await press(h, /^Wstrzymaj: /, 1200);
  await expect(h.page.locator('[data-test=limit]')).toHaveCount(0);
  await publish(h);
  await expect(h.page.getByRole('button', { name: /^Miseczka w prezencie\. Działa/ })).toBeAttached();
  await h.close();
});

test('[B-OFERTY-03] błąd zapisu nic nie gubi, podwójne stuknięcie robi jedną ofertę', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'offer-new');
  await write(h, TITLE, 'Ciastko do kawy');
  await faults(h, { 'biz.offers.save': { code: 'offline', times: 1 } });
  await publish(h);
  await expect(h.page.getByRole('alert')).toContainText('Nie ma sieci');
  await expect(h.page.getByLabel(TITLE, { exact: true })).toHaveValue('Ciastko do kawy');
  const go = await h.page.getByRole('button', { name: /^Opublikuj kupon/ }).last().boundingBox();
  for (let i = 0; i < 2; i += 1) await h.page.mouse.click(go.x + go.width / 2, go.y + go.height / 2);
  await h.wait(1500);
  await expect(h.page.getByRole('button', { name: /^Ciastko do kawy\. Działa/ })).toHaveCount(1);
  await h.close();
});

test('[B-OFERTY-07] dla kogo i na jak długo: kupon od trzeciej wizyty na siedem dni zostaje taki po zapisie', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'offer-new');
  await write(h, TITLE, 'Ciasto dla stałych');
  await press(h, 'Od 3. wizyty');
  await press(h, '+ Od której wizyty');
  const waits = () => h.page.getByRole('radiogroup', { name: 'Ile czeka po wzięciu' }).last().getByRole('radio', { name: '7 dni' });
  await waits().evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(200);
  await h.tap(waits());
  await publish(h);
  const card = h.page.getByRole('button', { name: /^Ciasto dla stałych\. Działa/ });
  await expect(card).toContainText('Od 4. wizyty');
  await card.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await h.wait(200);
  await h.tap(card);
  await h.wait(900);
  await expect(h.page.getByRole('radio', { name: 'Od 4. wizyty' }).last()).toBeChecked();
  await expect(waits()).toBeChecked();
  expect(h.errors).toEqual([]);
  await h.close();
});

test('[B-OFERTY-07] „Dorzuć do zdrapki”: dzienny limit, jedno zdanie i liczby; nie przy kuponie na pierwszą wizytę', async () => {
  const h = await phone();
  await tab(h, 'Oferty');
  await part(h, 'offer-new');
  await write(h, TITLE, 'Precel na drogę');
  const into = h.page.getByRole('switch', { name: /^Dorzuć do zdrapki/ });
  await expect(into).not.toBeChecked();
  await into.evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(into);
  await expect(into).toBeChecked();
  await expect(into).toContainText('bez punktów, z Twojego zapasu');
  await expect(h.page.getByRole('group', { name: 'Najwyżej co dzień: 5 osób' })).toBeVisible();
  await press(h, '+ Najwyżej co dzień');
  await expect(h.page.getByRole('group', { name: 'Najwyżej co dzień: 6 osób' })).toBeVisible();
  // Only for everybody: a coupon for a first visit is not found under the paint.
  await press(h, 'Za pierwsze stuknięcie');
  await expect(into).toHaveCount(0);
  await press(h, 'Za punkty');
  await expect(into).toBeChecked();
  await publish(h);
  const row = h.page.getByRole('button', { name: /^Precel na drogę\. Działa/ });
  await expect(row).toContainText('Zdrapka: dziś 0 z 6');
  await row.evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(row);
  await h.wait(900);
  await expect(h.page.getByText('Dziś odsłonięte: 0. Od początku: 0, odebrane w lokalu: 0.')).toBeAttached();
  await h.tap(into);
  await press(h, 'Zapisz', 1300);
  await expect(h.page.getByRole('button', { name: /^Precel na drogę\. Działa/ })).not.toContainText('Zdrapka');
  expect(h.errors).toEqual([]);
  await h.close();
});
