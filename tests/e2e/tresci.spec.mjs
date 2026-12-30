import { call, enter, expect, faults, onScreen, phone } from './admin-ludzie/admin.mjs';
import { test } from './harness.mjs';

const button = (h, name) => onScreen(h).getByRole('button', { name }).first();
const field = (h, name) => onScreen(h).getByLabel(name, { exact: true });
const events = (h) => call(h, 'admin.events.list', { when: 'upcoming', limit: 50 }).then(({ items }) => items);
const center = async (h, target) => { await target.evaluate((el) => el.scrollIntoView({ block: 'center' })); await h.wait(250); };
const pin = async (h) => {
  await center(h, button(h, 'Postaw pinezkę'));
  await h.tap(button(h, 'Postaw pinezkę'));
  await h.wait(700);
  await h.tap(h.page.getByRole('dialog').last().getByRole('button', { name: 'Tutaj' }));
  await h.wait(600);
};

test('[A-TRESCI-01] wydarzenie: od pustego formularza do Miasta, potem odwołanie z chwilą na zmianę zdania', phone, async (h) => {
  await enter(h, 'admin.events');
  await h.tap(button(h, 'Dodaj'));
  await h.wait(600);
  await field(h, 'Nazwa').fill('Kino pod chmurką');
  await h.tap(onScreen(h).getByRole('radio', { name: 'English' }));
  await expect(onScreen(h).getByText('Bez tłumaczenia: angielski, włoski.', { exact: false })).toBeVisible();
  await field(h, 'Nazwa').fill('Open-air cinema');
  await field(h, 'Nazwa miejsca').fill('Błonia');
  await field(h, 'Adres').fill('Błonia, Kraków');
  await pin(h);
  await h.tap(button(h, 'Zapisz'));
  await expect.poll(() => events(h).then((all) => all.some((e) => e.title.pl === 'Kino pod chmurką' && e.title.en === 'Open-air cinema'))).toBe(true);
  const { id } = (await events(h)).find((e) => e.title.pl === 'Kino pod chmurką');
  expect((await call(h, 'events.list', { limit: 50 })).items.some((e) => e.id === id)).toBe(true);

  await h.wait(600);
  await enter(h, 'admin.event-edit', { eventId: id });
  await center(h, button(h, 'Odwołaj wydarzenie'));
  await h.tap(button(h, 'Odwołaj wydarzenie'));
  await h.wait(1500);
  await h.tap(button(h, 'Cofnij'));
  await h.wait(6500);
  expect((await events(h)).find((e) => e.id === id).cancelled).toBe(false);
  await h.tap(button(h, 'Odwołaj wydarzenie'));
  await expect(onScreen(h).getByText('Odwołane', { exact: false }).first()).toBeVisible({ timeout: 9000 });
  expect((await call(h, 'events.get', { eventId: id })).cancelled).toBe(true);
});

test('[A-TRESCI-01] miejsce: nowe z godzinami, ukrycie i usunięcie', phone, async (h) => {
  await enter(h, 'admin.spot-edit');
  await field(h, 'Nazwa').fill('Kopiec Kościuszki');
  await pin(h);
  const hours = onScreen(h).getByRole('radio', { name: 'Ma godziny' });
  await center(h, hours);
  await h.tap(hours);
  await h.tap(onScreen(h).getByRole('radio', { name: 'Zawsze otwarte' }));
  await h.tap(onScreen(h).getByRole('radio', { name: 'Ma godziny' }));
  await h.wait(400);
  await h.tap(button(h, 'Zapisz'));
  const find = () => call(h, 'admin.spots.list').then((all) => all.find((s) => s.name.pl === 'Kopiec Kościuszki'));
  await expect.poll(() => find().then((s) => s?.week?.[1]?.[0]?.open)).toBe('10:00');
  const { id } = await find();
  await h.wait(600);
  await enter(h, 'admin.spot-edit', { spotId: id });
  await h.tap(onScreen(h).getByRole('switch', { name: /^W planach dnia/ }));
  await h.tap(button(h, 'Zapisz'));
  await expect.poll(() => find().then((s) => s.active)).toBe(false);
  await h.wait(600);
  await enter(h, 'admin.spot-edit', { spotId: id });
  await center(h, button(h, 'Usuń miejsce'));
  await h.tap(button(h, 'Usuń miejsce'));
  await expect.poll(find, { timeout: 9000 }).toBe(undefined);
});

test('[A-TRESCI-02][W-07] formularz: błąd przy polu, nic nie ginie bez sieci ani po zamknięciu aplikacji', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.event-edit');
  await field(h, 'Opis').fill('Weź koc.');
  await h.tap(button(h, 'Zapisz'));
  await expect(onScreen(h).locator('[data-wrong]')).toHaveCount(4);
  await expect(onScreen(h).getByText('Bez pinezki nikt tam nie trafi.')).toBeAttached();
  await field(h, 'Nazwa').fill('Piknik');
  await field(h, 'Nazwa miejsca').fill('Planty');
  await field(h, 'Adres').fill('Planty, Kraków');
  await pin(h);
  await faults(h, { 'admin.events.save': { code: 'offline', times: 9 } });
  await h.tap(button(h, 'Zapisz'));
  await expect(onScreen(h).getByRole('alert')).toBeAttached();
  await expect(field(h, 'Nazwa')).toHaveValue('Piknik');
  await h.wait(500);
  await h.restart('recovered');
  await enter(h, 'admin.event-edit');
  await expect(field(h, 'Nazwa')).toHaveValue('Piknik');
  await expect(onScreen(h).getByText('To Twój niezapisany szkic.')).toBeVisible();
  await h.tap(button(h, 'Zapisz'));
  await expect.poll(() => events(h).then((all) => all.filter((e) => e.title.pl === 'Piknik').length)).toBe(1);
  await h.wait(600);
  await enter(h, 'admin.event-edit');
  await expect(field(h, 'Nazwa')).toHaveValue('');
});

test('[A-TRESCI-02] koniec po północy to ten sam wieczór', phone, async (h) => {
  await enter(h, 'admin.event-edit', { eventId: 'e-targ' });
  await field(h, 'Od').fill('20:00');
  await field(h, 'Do').fill('02:00');
  await expect(onScreen(h).getByText('Skończy się następnego dnia.')).toBeVisible();
  await h.tap(button(h, 'Zapisz'));
  await expect.poll(() => call(h, 'events.get', { eventId: 'e-targ' }).then((e) => Date.parse(e.endsAt) - Date.parse(e.startsAt))).toBe(6 * 3_600_000);
});
