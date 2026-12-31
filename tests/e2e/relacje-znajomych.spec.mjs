/** Stories of friends with a finger: watching, resting, answering, and my own. Stories of a venue: relacje.spec.mjs. */
import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, show, signIn, top } from './ekipa/lib.mjs';

const dialog = (h) => h.page.locator('[role=dialog]').last();
const button = (at, name) => at.getByRole('button', { name, exact: typeof name === 'string' });
const rings = async (h) => (await call(h, 'moments.circles')).value.circles.filter(({ of }) => of === 'friend').map(({ ring }) => ring);

test('relacja znajomego: oglądanie, przytrzymanie zatrzymuje, reakcja i odpowiedź do rozmowy', phone, async (h) => {
  await signIn(h);
  await h.page.evaluate(() => window.router.select('guest.crew'));
  const [ring] = await rings(h);
  const name = ring.person.name;
  const face = top(h).getByRole('button', { name: `Relacja: ${name}` });
  await expect(face).toBeVisible();
  await h.tap(face);
  await expect.poll(() => screenName(h)).toBe('guest.moment');
  await h.wait(900);
  await expect.poll(async () => (await rings(h)).find(({ person }) => person.id === ring.person.id).moments.some(({ seen }) => seen)).toBe(true);
  // The bar stands under a resting finger.
  const wide = () => top(h).locator('.s-bars b').first().evaluate((el) => el.style.transform);
  await h.page.mouse.move(195, 420);
  await h.page.mouse.down();
  await h.wait(500);
  const first = await wide();
  expect(first).not.toBe('');
  await h.wait(600);
  expect(await wide()).toBe(first);
  await h.page.mouse.up();
  await expect.poll(() => screenName(h)).toBe('guest.moment');
  const heart = top(h).locator('.re-reacts button').first();
  await h.tap(heart);
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await top(h).getByRole('textbox').fill('Też chcę!');
  await h.tap(button(top(h), 'Wyślij'));
  await h.tap(button(top(h), 'Poszło do rozmowy'));
  await expect.poll(() => screenName(h)).toBe('guest.talk');
  await expect(top(h).getByText('Też chcę!')).toBeVisible();
});

test('moja relacja: wielki napis, lokal, bez jednej osoby, usunięcie na dwa dotknięcia', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.moment-new');
  await expect(button(top(h), 'Najpierw coś napisz')).toBeDisabled();
  await top(h).getByRole('textbox').fill('Sylwester tutaj');
  await h.tap(top(h).getByRole('radio').nth(1));
  await h.tap(button(top(h), 'Dodaj miejsce'));
  await h.wait(800);
  await h.tap(dialog(h).locator('button[data-press], .k-item button, button.k-item').filter({ hasText: /\S/ }).nth(1));
  await h.wait(700);
  await h.tap(top(h).locator('.re-seen'));
  await h.wait(700);
  await h.tap(dialog(h).getByRole('checkbox').or(dialog(h).getByRole('switch')).or(dialog(h).locator('[aria-pressed]')).first());
  await h.tap(button(dialog(h), /^Ukryj przed/));
  await h.wait(500);
  await expect(top(h).locator('.re-seen')).toContainText('Bez');
  await h.tap(button(top(h), 'Dodaj relację'));
  await expect.poll(() => screenName(h)).toBe('guest.moment');
  await expect(top(h).getByText('Sylwester tutaj')).toBeVisible();
  const me = await h.page.evaluate(() => window.data.session().me.id);
  const own = async () => (await call(h, 'moments.circles')).value;
  const views = await call(h, 'moments.seenBy', { momentId: (await own()).mine?.moments?.at(-1)?.id ?? (await call(h, 'friends.page', { personId: me })).value.moments.at(-1).id });
  expect(views.value.hiddenFrom?.length ?? views.value.hidden?.length).toBe(1);
  await h.tap(button(top(h), 'Usuń'));
  await h.tap(button(top(h), 'Na pewno?'));
  await expect.poll(() => screenName(h)).not.toBe('guest.moment');
});

test('relacja: bez sieci słowa zostają, a guzik mówi, co się stało', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.moment-new');
  await top(h).getByRole('textbox').fill('Nie zgub tego');
  await faults(h, { 'moments.add': { code: 'offline' } });
  await h.tap(button(top(h), 'Dodaj relację'));
  await h.wait(900);
  expect(await screenName(h)).toBe('guest.moment-new');
  await expect(top(h).getByRole('textbox')).toHaveValue('Nie zgub tego');
  await expect(top(h).getByText(/Brak sieci|sieci/)).toBeVisible();
});
