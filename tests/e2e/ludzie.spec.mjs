import { call, enter, expect, faults, onScreen, phone } from './admin-ludzie/admin.mjs';
import { test } from './harness.mjs';

const button = (h, name) => onScreen(h).getByRole('button', { name }).first();
const inSheet = (h) => h.page.getByRole('dialog').last();
const hold = async (h) => { await h.wait(450); await h.hold(inSheet(h).locator('.k-hold-hand, .k-hold').first(), 1500); };
const log = (h, targetId) => call(h, 'admin.audit.list', { targetId }).then(({ items }) => items);

test('[A-LUDZIE-01][W-05] dane widać tylko po podaniu powodu, zostaje ślad, po zamknięciu znikają', phone, async (h) => {
  await enter(h, 'admin.person', { personId: 'p-eulalia' });
  await expect(onScreen(h).getByText('@example.com')).toHaveCount(0);
  await h.tap(button(h, 'Pokaż dane'));
  await hold(h);
  await expect(inSheet(h).getByText('Najpierw wpisz powód.')).toBeVisible();
  expect(await log(h, 'p-eulalia')).toHaveLength(0);
  await h.tap(inSheet(h).getByRole('button', { name: 'Sprawdzam zgłoszenie' }));
  await hold(h);
  await expect(inSheet(h).getByText('eulalia@example.com')).toBeVisible();
  const [entry] = await log(h, 'p-eulalia');
  expect([entry.action, entry.note]).toEqual(['admin.people.reveal', 'Sprawdzam zgłoszenie']);
  await h.emit('back', {});
  await expect(h.page.getByText('eulalia@example.com')).toHaveCount(0);
  await expect(onScreen(h).getByText('Podgląd danych', { exact: false }).first()).toBeAttached();
});

test('[A-LUDZIE-01] odmowa limitu mówi, co się stało, i nic nie pokazuje', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.person', { personId: 'p-eulalia' });
  await faults(h, { 'admin.people.reveal': { code: 'limit' } });
  await h.tap(button(h, 'Pokaż dane'));
  await h.tap(inSheet(h).getByRole('button', { name: 'Pisze do nas' }));
  await hold(h);
  await expect(inSheet(h).getByRole('alert')).toBeVisible();
  await expect(h.page.getByText('eulalia@example.com')).toHaveCount(0);
});

test('[A-LUDZIE-02] punkty: powód jest konieczny, kwota i ślad się zgadzają, poniżej zera się nie da', phone, async (h) => {
  await enter(h, 'admin.person', { personId: 'p-eulalia' });
  const { balance } = await call(h, 'admin.people.get', { personId: 'p-eulalia' });
  await h.tap(button(h, /^Punkty/));
  await h.tap(inSheet(h).getByRole('button', { name: /^Dodaj 10 / }));
  await h.tap(inSheet(h).getByRole('button', { name: /^Dodaj 10 / }));
  await hold(h);
  await expect(inSheet(h).getByText('Najpierw wpisz powód.')).toBeVisible();
  await inSheet(h).getByLabel('Powód').fill('Stojak nie zadziałał');
  await hold(h);
  await expect.poll(() => call(h, 'admin.people.get', { personId: 'p-eulalia' }).then((p) => p.balance)).toBe(balance + 20);
  await expect(onScreen(h).getByText('Punkty: E', { exact: false }).first()).toBeAttached();
  await h.wait(500);
  await h.tap(button(h, /^Punkty/));
  await h.wait(500);
  for (let i = 0; i < 6; i++) await h.tap(inSheet(h).getByRole('button', { name: /^Odejmij 100 / }));
  await expect(inSheet(h).getByText(/^Będzie 0$/)).toBeVisible();
});

test('[A-LUDZIE-02] blokada z powodem i powrót', phone, async (h) => {
  await enter(h, 'admin.person', { personId: 'p-eulalia' });
  await h.tap(button(h, 'Zablokuj'));
  await hold(h);
  await expect(inSheet(h).getByText('Wybierz powód.')).toBeVisible();
  await h.tap(inSheet(h).getByRole('button', { name: 'Spam' }));
  await inSheet(h).getByLabel('Jedno zdanie dla tej osoby').fill('Wysyła to samo do wszystkich.');
  await hold(h);
  await expect(button(h, 'Odblokuj')).toBeVisible();
  await expect(onScreen(h).getByText('Wysyła to samo do wszystkich.').first()).toBeVisible();
  await h.wait(400);
  await h.tap(button(h, 'Odblokuj'));
  await expect(button(h, 'Zablokuj')).toBeVisible();
  expect((await log(h, 'p-eulalia')).map((e) => e.action)).toEqual(['admin.people.unblock', 'admin.people.block']);
});

test('[A-LUDZIE-02] rola admina: dwa różne ruchy, a ostatni admin zostaje', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.person', { personId: 'p-eulalia' });
  await h.tap(button(h, 'Zrób adminem'));
  await expect(inSheet(h).locator('.k-hold')).toHaveCount(0);
  await h.tap(inSheet(h).getByRole('button', { name: 'Dalej' }));
  await hold(h);
  await expect(button(h, 'Odbierz rolę')).toBeVisible();
  await call(h, 'admin.people.setAdmin', { personId: 'p-eulalia', isAdmin: false });
  const me = (await call(h, 'session.get')).me.id;
  await enter(h, 'admin.person', { personId: me });
  await h.tap(button(h, 'Odbierz rolę'));
  await h.wait(500);
  await h.tap(inSheet(h).getByRole('button', { name: 'Dalej' }));
  await hold(h);
  await expect(inSheet(h).getByRole('alert')).toBeVisible();
  expect((await call(h, 'session.get')).me.isAdmin).toBe(true);
});

test('[A-LUDZIE-03] historia punktów nie mówi, gdzie i kiedy ktoś był', phone, async (h) => {
  await enter(h, 'admin.person', { personId: 'p-eulalia' });
  await expect(onScreen(h).getByText('Wizyta').first()).toBeAttached();
  const text = await onScreen(h).innerText();
  expect(text).toContain('Wizyta');
  for (const place of ['Zorzyk', 'Knotek', 'Łomot', 'Kromuś', 'Siorb']) expect(text).not.toContain(place);
  const visit = await onScreen(h).locator('.k-item', { hasText: 'Wizyta' }).first().innerText();
  expect(visit).not.toMatch(/stycz|grud|\d:\d\d/);
});

test('[W-05][W-06] ludzie: szukanie, pustka, brak sieci i powrót', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.people');
  await expect(onScreen(h).locator('.k-item').first()).toBeVisible();
  const field = onScreen(h).getByLabel('Kto?');
  await field.fill('eulalia@example.com');
  await expect(onScreen(h).locator('.k-item')).toHaveCount(0);
  await expect(onScreen(h).getByRole('button', { name: /^E/ })).toHaveCount(1);
  await h.tap(onScreen(h).getByRole('button', { name: /^E/ }));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('admin.person');
  await h.emit('back', {});
  await expect(field).toHaveValue('eulalia@example.com');
  await field.fill('nikt@nigdzie.pl');
  await expect(onScreen(h).getByRole('button', { name: 'Wyczyść' }).last()).toBeVisible();
  await expect(onScreen(h).locator('.k-item')).toHaveCount(0);
  await faults(h, { 'admin.people.list': { code: 'offline', times: 9 } });
  await field.fill('mau');
  await expect(onScreen(h).getByRole('button', { name: /Jeszcze raz|Spróbuj/ })).toBeVisible();
  // The list asks again by itself after a second; past that one there is time for a finger.
  await h.wait(1500);
  await faults(h, {});
  await h.tap(onScreen(h).getByRole('button', { name: /Jeszcze raz|Spróbuj/ }));
  await expect(onScreen(h).getByRole('button', { name: /^M/ }).first()).toBeVisible();
});
