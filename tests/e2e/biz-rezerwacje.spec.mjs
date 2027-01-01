import { expect } from './harness.mjs';
import { ask, button, check, faults, press } from './biz-start/phone.mjs';
import { go } from './biz-start/phone.mjs';

const V = { venueId: 'v-zorzyk' };
const at = 'bookings';
const day = async (h, date = '2027-01-13') => (await ask(h, 'biz.bookings.list', { ...V, date })).value;
const one = async (h, id, date) => (await day(h, date)).bookings.find((booking) => booking.id === id);
const pending = async (h) => (await day(h)).bookings.filter(({ status }) => status === 'pending');
const card = (h) => h.page.locator('.rz-ask').last();

check('B-REZERWACJE-01 lekkie przesunięcie nic nie robi, mocne decyduje; odmowa z powodem i powrót', { at }, async (h) => {
  const [first] = await pending(h);
  // The finger stops before it lifts: how fast it seemed to go must not depend on how busy this machine is.
  await h.drag(card(h), [90, 0], { rest: 120 });
  await h.wait(900);
  expect((await one(h, first.id)).status).toBe('pending');
  await h.drag(card(h), [-300, 0]);
  await h.wait(1200);
  await expect(h.page.getByRole('heading', { name: 'Dlaczego nie?' })).toBeVisible();
  expect((await one(h, first.id)).status).toBe('pending');
  await press(h, 'Brak miejsc');
  await h.wait(500);
  expect(await one(h, first.id)).toMatchObject({ status: 'declined', reason: expect.stringMatching(/^Nie mamy już wolnych miejsc o\s*tej porze\.$/) });
  await press(h, 'Przyjmij jednak');
  await expect.poll(async () => (await one(h, first.id)).status).toBe('confirmed');
});

check('B-REZERWACJE-01 po „Przyjmij” dymek nie zasłania tytułu ani następnej karty, a „Cofnij” prosi o powód', { at }, async (h) => {
  const [first, second] = await pending(h);
  expect(second).toBeTruthy();
  await press(h, 'Przyjmij');
  await h.wait(900);
  const say = h.page.locator('.k-say-one');
  await expect(say).toContainText(`Przyjęta, ${first.time}`);
  const box = await say.boundingBox();
  for (const free of [h.page.getByRole('heading', { name: 'Rezerwacje' }).last(), button(h, 'Zasady rezerwacji'), button(h, 'Przyjmij'), button(h, 'Odmów')]) {
    const it = await free.boundingBox();
    expect(it.y + it.height <= box.y || it.y >= box.y + box.height).toBe(true);
  }
  // A sheet that opens takes it away.
  await press(h, 'Odmów');
  await h.wait(500);
  await expect(say).toHaveCount(0);
  await h.emit('back', {});
  await h.wait(1200);
  await press(h, 'Przyjmij');
  await h.wait(900);
  await press(h, 'Cofnij');
  await expect(h.page.getByRole('heading', { name: 'Dlaczego cofasz?' })).toBeVisible();
  await press(h, 'Zamknięte');
  await expect.poll(async () => (await one(h, second.id)).status).toBe('cancelled');
  expect((await one(h, first.id)).status).toBe('confirmed');
});

check('B-REZERWACJE-01 zamknięte pytanie o powód: karta wraca, nic nie wysłane', { at }, async (h) => {
  const [first] = await pending(h);
  await press(h, 'Odmów');
  await h.wait(900);
  await h.emit('back', {});
  await h.wait(1200);
  await expect(button(h, 'Przyjmij')).toBeVisible();
  expect((await one(h, first.id)).status).toBe('pending');
});

check('B-REZERWACJE-02 ktoś odpowiedział pierwszy: mówi to i pokazuje, jak jest', { at, allowErrors: true }, async (h) => {
  const [first] = await pending(h);
  await ask(h, 'biz.bookings.setStatus', { ...V, bookingId: first.id, status: 'declined', reason: 'Pełna sala' });
  await faults(h, { 'biz.bookings.setStatus': { code: 'conflict', details: { reason: 'changed', id: first.id }, times: 1 } });
  await press(h, 'Przyjmij');
  await expect(h.page.locator('.k-say')).toContainText('Ktoś już odpowiedział');
  await expect(card(h)).not.toContainText(first.time);
  expect((await one(h, first.id)).status).toBe('declined');
});

check('B-REZERWACJE-03 dni: sumy gości zgadzają się, pusty dzień mówi, czy zamknięty', { at }, async (h) => {
  const { bookings } = await day(h, '2027-01-14');
  const guests = bookings.filter(({ status }) => ['confirmed', 'arrived'].includes(status)).reduce((sum, { party }) => sum + party, 0);
  await h.page.locator('.k-days button, .k-days [role=radio], .k-days [role=button]').filter({ hasText: '14' }).first().click();
  await h.wait(800);
  await expect(h.page.locator('.k-count').last()).toContainText(String(guests));
  await h.page.evaluate(() => { const { router } = globalThis.__shell; router.setParams(router.screen.key, { date: '2027-03-01' }); });
  await expect(h.page.getByText('Ktoś dzwoni?')).toBeVisible();
});

check('B-REZERWACJE-04 „Przyszli” tylko wtedy, gdy już wolno', { at }, async (h) => {
  const later = (await day(h)).bookings.find(({ status, next }) => status === 'confirmed' && !next.includes('arrived'));
  await press(h, new RegExp(`Pokaż rezerwację: ${later.time}`));
  await h.wait(500);
  await expect(button(h, 'Odwołaj')).toBeVisible();
  await expect(h.page.getByRole('button', { name: 'Przyszli', exact: true })).toHaveCount(0);
  await expect(h.page.getByText(/„Przyszli” zaznaczysz od/)).toBeVisible();
  await h.emit('back', {});
  await h.wait(700);
  const soon = (await day(h)).bookings.find(({ next }) => next.includes('arrived') && next.includes('cancelled'));
  if (!soon) return;
  await press(h, new RegExp(`Pokaż rezerwację: ${soon.time}`));
  await press(h, /^Przyszli$/);
  await expect.poll(async () => (await one(h, soon.id)).status).toBe('arrived');
});

check('B-REZERWACJE-05 wpis z telefonu, a przy pełnej sali mówi, ilu miejsc brakuje', { at, allowErrors: true }, async (h) => {
  await press(h, 'Dopisz');
  await h.wait(500);
  await h.page.getByRole('textbox', { name: 'Imię' }).fill('Teofil');
  await h.page.getByRole('textbox', { name: /Telefon/ }).fill('600700800');
  await faults(h, { 'biz.bookings.create': { code: 'full', details: { left: 0 }, times: 1 } });
  await button(h, 'Dopisz').click();
  await expect(h.page.getByText(/Brakuje 2/).or(h.page.locator('.k-word', { hasText: 'Brakuje' })).first()).toBeVisible();
  await press(h, 'Wpisz mimo to');
  await expect(h.page.locator('.k-say')).toContainText('Dopisane');
  const made = (await day(h)).bookings.find(({ name }) => name === 'Teofil');
  expect(made).toMatchObject({ source: 'manual', status: 'confirmed', party: 2, phone: expect.stringContaining('600') });
});

check('B-REZERWACJE-06 nowe zasady zostawiają przyjęte, a niezapisane zmiany nie giną po cichu', {}, async (h) => {
  await go(h, 'biz.booking-settings');
  const before = (await day(h)).bookings.filter(({ status }) => status === 'confirmed').length;
  await press(h, /^\+ miejsc/);
  await h.emit('back', {});
  await h.wait(400);
  await expect(button(h, 'Najpierw zapisz albo cofnij zmiany')).toBeVisible();
  await press(h, 'Najpierw zapisz albo cofnij zmiany');
  await expect(h.page.locator('.k-say')).toContainText('Zapisane');
  expect((await ask(h, 'biz.bookings.settings', V)).value.seats).toBe(19);
  expect((await day(h)).bookings.filter(({ status }) => status === 'confirmed')).toHaveLength(before);
});

check('B-REZERWACJE-07 telefon do gościa jednym dotknięciem', { at }, async (h) => {
  const who = (await day(h)).bookings.find(({ status, phone }) => status === 'confirmed' && phone);
  await press(h, new RegExp(`Pokaż rezerwację: ${who.time}, ${who.name}`));
  await h.wait(500);
  await press(h, /^Zadzwoń/);
  expect(h.calls('open.url').at(-1).params.url).toMatch(/^tel:\+?\d{9,}$/);
});

check('B-REZERWACJE-08 obsługa widzi zasady, ale ich nie zmienia; bez PRO jedno spokojne zdanie', { venue: 'v-ulep' }, async (h) => {
  await go(h, 'biz.booking-settings');
  await expect(h.page.getByText('Zasady zmienia właściciel.')).toBeVisible();
  await expect(h.page.getByRole('button', { name: /^\+|^−/ })).toHaveCount(0);
  await h.emit('back', {});
  await h.wait(500);
  await h.page.locator('.nav button').filter({ hasText: 'Rezerwacje' }).click();
  await h.wait(700);
  // Ulep has no booking left from an earlier plan: the whole screen is that one sentence.
  await expect(h.page.getByRole('heading', { name: /Stoliki\s*z PRO/ }).last()).toBeVisible();
  // Plans are the owner's; and the server takes no booking on BASE, so nothing here offers one.
  await expect(h.page.getByRole('button', { name: /Nowe tylko z PRO|^Dopisz|Zobacz plany/ })).toHaveCount(0);
  // The example says that it is one, and the one button hands the matter to the owner.
  await expect(h.page.getByRole('img', { name: /^Przykład/ })).toBeVisible();
  await press(h, 'Poproś właściciela o PRO');
  await h.wait(300);
  expect(h.calls('share').at(-1).params.text).toContain('Ulep');
});

check('B-REZERWACJE-02 duża liczba to przyjęci, kto czeka, stoi osobno i jest pustą kropką', { at }, async (h) => {
  const { bookings } = await day(h);
  const people = (...states) => bookings.filter(({ status }) => states.includes(status)).reduce((sum, { party }) => sum + party, 0);
  const [sure, waits] = [people('confirmed', 'arrived'), people('pending')];
  expect(waits).toBeGreaterThan(0);
  const top = h.page.locator('.rz-top').last();
  await expect(top.locator('.su-big')).toContainText(new RegExp(`i\\s${waits}\\sos\\S+\\sczeka`));
  await expect(top.locator('.su-big [role=img], .su-big [aria-label]').first()).toHaveAttribute('aria-label', new RegExp(`^${sure} `));
  const said = await top.locator('.su-cols button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')));
  const sumOf = (rule) => said.reduce((sum, text) => sum + Number(rule.exec(text)?.[1] ?? 0), 0);
  expect(sumOf(/, (\d+) os/)).toBe(sure);
  expect(sumOf(/, (\d+) czeka/)).toBe(waits);
  expect(await top.locator('.su-dot[data-waits]').count()).toBeGreaterThan(0);
});

check('B-REZERWACJE-06 przytrzymany plus biegnie sam i staje z palcem; krótkie stuknięcie to jeden krok', {}, async (h) => {
  await go(h, 'biz.booking-settings');
  // Of this screen: „Dziś” waits under it with a big number of its own.
  const screen = h.page.locator('.layer[data-screen="biz.booking-settings"]');
  const seats = async () => Number(await screen.locator('.k-word').filter({ hasText: /^\d+$/ }).filter({ visible: true }).first().innerText());
  const plus = screen.getByRole('button', { name: '+ miejsca' });
  await expect(plus).toBeVisible();
  const before = await seats();
  await h.tap(plus);
  await h.wait(200);
  expect(await seats()).toBe(before + 1);
  await h.hold(plus, 1400);
  await h.wait(200);
  const after = await seats();
  expect(after).toBeGreaterThan(before + 4);
  await h.wait(500);
  expect(await seats()).toBe(after);
});

check('B-REZERWACJE-09 gość w drzwiach: „przyszli” jednym dotknięciem z listy dnia', { at }, async (h) => {
  const soon = (await day(h)).bookings.find(({ next }) => next.includes('arrived'));
  if (!soon) return;
  await h.page.getByRole('button', { name: `Przyszli: ${soon.name}` }).click();
  await expect.poll(async () => (await one(h, soon.id)).status).toBe('arrived');
  await expect(h.page.locator('.rz-guests > li[data-here]').filter({ hasText: soon.name })).toBeVisible();
});
