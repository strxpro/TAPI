import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, show, signIn, top } from './ekipa/lib.mjs';

const dialog = (h) => h.page.locator('[role=dialog]').last();
const crew = async (h) => {
  await h.page.evaluate(() => window.router.select('guest.crew'));
  await h.wait(700);
};
/** The two buttons under the ranking: lift them over the bar first, as a thumb would. */
const reach = async (h, name) => {
  await button(top(h), name).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await h.wait(300);
  await h.tap(button(top(h), name));
};
const button = (at, name) => at.getByRole('button', { name, exact: true });

test('G-EKIPA-01 G-01 bez konta ekran zaprasza, a kod nie wymaga konta', phone, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  await crew(h);
  await expect(top(h).getByRole('heading', { level: 1 })).toContainText('Kto');
  await expect(top(h).getByText(/online|aktywn/i)).toHaveCount(0);
  await h.tap(button(top(h), 'Mam kod'));
  await h.wait(600);
  await h.page.keyboard.type('ZZZZ2222');
  await expect(dialog(h).getByText(/Nie znamy takiego kodu/)).toBeVisible();
});

test('G-EKIPA-01 G-EKIPA-05 znajomi są prawdziwi, a ostatnia wizyta ma tylko dzień', phone, async (h) => {
  await signIn(h);
  await crew(h);
  await reach(h, 'Znajomi');
  await h.wait(600);
  const { value } = await call(h, 'friends.list');
  for (const { name } of value.items ?? value) await expect(dialog(h).getByText(name, { exact: true })).toBeVisible();
  const seen = await dialog(h).innerText();
  expect(seen).toContain('Ostatnio:');
  expect(seen).not.toMatch(/\d{1,2}:\d{2}/);
});

test('G-EKIPA-01 konto bez znajomych dostaje zaproszenie, nie pustkę', phone, async (h) => {
  await signIn(h);
  await signIn(h, 'druga@example.org', 'Kasia');
  await crew(h);
  await h.tap(button(top(h), 'Zaproś'));
  await h.wait(900);
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'crew-invite');
  await h.tap(button(dialog(h), 'Wyślij link'));
  await expect.poll(() => h.calls('share.text').length).toBe(1);
  expect(h.calls('share.text')[0].params.url).toMatch(/^https:\/\/tapi\.app\/z\/[A-Z0-9]{8}$/);
});

test('G-EKIPA-03 blokada zdejmuje z listy, odblokowanie jest w tym samym miejscu', phone, async (h) => {
  await signIn(h);
  const list = async () => { const { value } = await call(h, 'friends.list'); return (value.items ?? value).map((one) => one.name); };
  const [name] = await list();
  await crew(h);
  await reach(h, 'Znajomi');
  await h.wait(600);
  await h.tap(dialog(h).getByText(name, { exact: true }));
  await h.wait(600);
  await h.tap(button(dialog(h), 'Zablokuj'));
  await h.wait(500);
  expect(await list()).toContain(name);
  await h.tap(button(dialog(h), 'Zablokuj'));
  await expect.poll(list).not.toContain(name);
});

test('G-EKIPA-02 zaproszenie z linku widać przed dołączeniem i bez konta', { ...phone, boot: { start: 'recovered', opened: { from: 'link', url: 'tapi://p/PATEK234' } } }, async (h) => {
  await expect.poll(() => screenName(h)).toBe('guest.invite');
  await expect(top(h).getByRole('heading', { level: 1 })).toContainText('Piątek');
  await expect(top(h).getByText(/zaprasza/)).toBeVisible();
  await h.tap(button(top(h), 'Dołącz'));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'sign-in');
});

test('G-EKIPA-02 po zalogowaniu w trakcie dołącza samo i dopiero wtedy', phone, async (h) => {
  await signIn(h);
  await h.page.evaluate(() => window.data.engine.auth.signOut());
  await show(h, 'guest.invite', { code: 'PATEK234', kind: 'room' });
  await h.tap(button(top(h), 'Dołącz'));
  await expect(dialog(h)).toHaveAttribute('data-sheet', 'sign-in');
  await signIn(h, 'druga@example.org', 'Kasia');
  await expect.poll(async () => (await call(h, 'rooms.get', { roomId: 'r-piatek' })).value?.people.some(({ name, me }) => me && name === 'Kasia'), { timeout: 8000 }).toBe(true);
});

test('G-EKIPA-02 zły link mówi po ludzku i ma wyjście', phone, async (h) => {
  await show(h, 'guest.invite', { kind: 'room', code: 'ZZZZ2222' });
  await expect(top(h).getByRole('heading', { level: 1 })).toBeVisible();
  await expect(top(h).getByText(/zaznaczone pola/)).toHaveCount(0);
  expect(await top(h).getByRole('button').count()).toBeGreaterThan(1);
});

test('G-EKIPA-04 ranking z prawdziwych punktów, można się ukryć', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.ranking');
  const { value } = await call(h, 'friends.ranking', { period: 'month' });
  const rows = value.rows ?? value.items ?? value;
  expect(rows.length).toBeGreaterThan(1);
  await expect(top(h).getByText('Ty', { exact: true })).toBeVisible();
  await h.tap(top(h).getByText('Ukryj mnie'));
  await h.wait(600);
  await expect(top(h).getByText('Nie widać mnie')).toBeVisible();
  expect((await call(h, 'session.get')).value.me.privacy.inFriendsRanking).toBe(false);
});

test('G-EKIPA W-01 brak sieci: zdanie, ponowienie i wyjście', phone, async (h) => {
  await signIn(h);
  await faults(h, { 'friends.ranking': { code: 'offline' } });
  await show(h, 'guest.ranking');
  await expect(top(h).getByText('Brak sieci')).toBeVisible();
  await faults(h, {});
  await h.tap(button(top(h), 'Jeszcze raz'));
  await expect(top(h).getByText('Ty', { exact: true })).toBeVisible();
});
