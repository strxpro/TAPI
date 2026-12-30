import { call, enter, expect, faults, onScreen, phone } from './admin-ludzie/admin.mjs';
import { test } from './harness.mjs';

const button = (h, name) => onScreen(h).getByRole('button', { name }).first();
const where = (h) => expect.poll(() => h.page.evaluate(() => window.router.screen.name));

test('[A-BIZNES-01] wielka liczba, udziały i listy za nimi zgadzają się z danymi', phone, async (h) => {
  await enter(h, 'admin.business');
  const { venues, goal } = await call(h, 'admin.business.get');
  const free = venues.public - venues.paying - venues.trial;
  await expect(button(h, /^Co miesiąc 752.*2450/)).toBeVisible();
  expect(goal.mrrGrosze).toBe(245000);
  for (const [name, count] of [['płaci', venues.paying], ['próbuje', venues.trial], ['za darmo', free]]) {
    await h.tap(button(h, `${name}: ${count}. Zobacz listę`));
    await where(h).toBe('admin.business-venues');
    await expect(onScreen(h).locator('.k-item, .k-block .k-block:not(.k-button)')).toHaveCount(count);
    await h.emit('back', {});
    await where(h).toBe('admin.business');
    await h.wait(500);
  }
  const width = async (name) => (await button(h, new RegExp(`^${name}`)).boundingBox()).width;
  expect(await width('płaci')).toBeGreaterThan(await width('za darmo'));
  expect(await width('próbuje')).toBeGreaterThanOrEqual(44);
});

test('[A-BIZNES-04] cichy lokal i telefon o jedno stuknięcie, kończąca się próba z datą', phone, async (h) => {
  await enter(h, 'admin.business');
  const { venue } = await call(h, 'admin.venues.get', { venueId: 'v-knotek' });
  await expect(button(h, 'Zadzwoń: Knotek')).toBeVisible();
  await button(h, 'Zadzwoń: Knotek').scrollIntoViewIfNeeded();
  await h.page.evaluate(() => { const b = [...document.querySelectorAll('[aria-label="Zadzwoń: Knotek"]')].at(-1); b.scrollIntoView({ block: 'center' }); });
  await h.wait(200);
  await h.tap(button(h, 'Zadzwoń: Knotek'));
  await expect.poll(() => h.calls('open.url').at(-1)?.params.url).toBe(`tel:${venue.phone.replace(/\s/g, '')}`);
  await enter(h, 'admin.business-venues', { which: 'trial' });
  await expect(onScreen(h).getByText('do 31 sty')).toBeVisible();
});

test('[A-BIZNES-02][W-08] nowy cel zapisuje się raz i od razu widać go na liczbach', phone, async (h) => {
  await enter(h, 'admin.goal');
  await expect(button(h, 'To jest obecny cel')).toBeDisabled();
  await h.tap(button(h, /\+1000/));
  const save = button(h, 'Ustaw cel');
  await h.wait(500);
  await save.evaluate((el) => { el.click(); el.click(); });
  await expect.poll(() => call(h, 'admin.business.get').then((b) => b.goal.mrrGrosze)).toBe(345000);
  const { items } = await call(h, 'admin.audit.list', { q: 'setGoal' });
  expect(items.filter((e) => e.target.label.startsWith('3450')).length).toBe(1);
});

test('[A-BIZNES-02] wyłączenie funkcji mówi, co zniknie, i wymaga przytrzymania', phone, async (h) => {
  await enter(h, 'admin.flags');
  await h.tap(onScreen(h).locator('.k-item', { hasText: 'Rezerwacje' }));
  await expect(onScreen(h).getByText('Goście nie zarezerwują stolika. Przyjęte rezerwacje zostają.')).toBeVisible();
  await h.wait(400);
  const hand = onScreen(h).locator('.k-hold-hand, .k-hold').first();
  await h.tap(hand);
  await h.wait(900);
  expect((await call(h, 'session.get')).flags.bookings).toBe(true);
  await h.hold(hand, 1500);
  await expect.poll(() => call(h, 'session.get').then((s) => s.flags.bookings)).toBe(false);
  await h.wait(400);
  await h.tap(button(h, 'Włącz'));
  await expect.poll(() => call(h, 'session.get').then((s) => s.flags.bookings)).toBe(true);
});

test('[A-BIZNES-02][W-05] odmowa przy przełączniku nie udaje zmiany', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.flags');
  await h.tap(onScreen(h).locator('.k-item', { hasText: 'Relacje' }));
  await faults(h, { 'admin.flags.set': { code: 'offline', times: 9 } });
  await h.wait(400);
  await h.tap(button(h, 'Wyłącz'));
  await expect(onScreen(h).getByRole('alert')).toBeVisible();
  await expect(button(h, 'Wyłącz')).toBeVisible();
});

test('[W-05] biznes bez sieci mówi o tym i wraca jednym stuknięciem', { ...phone, allowErrors: true }, async (h) => {
  await enter(h, 'admin.people');
  await faults(h, { 'admin.business.get': { code: 'offline', times: 9 } });
  await enter(h, 'admin.business');
  const again = button(h, /Jeszcze raz|Spróbuj/);
  await expect(again).toBeVisible();
  await faults(h, {});
  await h.wait(400);
  await h.tap(again);
  await expect(button(h, /^Co miesiąc/)).toBeVisible();
});
