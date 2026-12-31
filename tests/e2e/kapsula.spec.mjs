/** The time capsule with a finger: three questions, things go in, the hold that closes it, the opening. */
import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, sheet, show, signIn, top } from './ekipa/lib.mjs';

const dialog = (h) => h.page.locator('[role=dialog]').last();
const button = (at, name) => at.getByRole('button', { name, exact: typeof name === 'string' });
const mine = async (h) => (await call(h, 'capsules.list')).value;
const idHere = (h) => h.page.evaluate(() => window.router.screen.params.capsuleId);
async function hold(h, ms) {
  const box = await top(h).locator('.ka-press button').boundingBox();
  await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await h.page.mouse.down();
  await h.wait(ms);
  await h.page.mouse.up();
}
async function made(h, args = {}) {
  const today = await h.page.evaluate(() => new Date(window.data.serverNow() + 40 * 86_400_000).toISOString().slice(0, 10));
  const { value } = await call(h, 'capsules.create', { name: 'Na potem', theme: 'rose', opensOn: today, ...args });
  return value.id;
}

test('kapsuła: z kim, kiedy, nazwa, coś do środka i przytrzymanie, które ją zamyka', phone, async (h) => {
  await signIn(h);
  const before = (await mine(h)).length;
  await show(h, 'guest.capsule-new');
  await h.tap(top(h).getByRole('radio', { name: 'Zosia' }));
  await h.tap(button(top(h), 'Dalej'));
  await h.wait(600);
  await expect(button(top(h), 'Wybierz, kiedy')).toBeDisabled();
  await h.tap(top(h).getByRole('radio', { name: /Za rok/ }));
  await h.tap(button(top(h), 'Dalej'));
  await h.wait(600);
  await expect(top(h).getByLabel('Nazwa')).toHaveValue('Ja i Zosia');
  await top(h).getByLabel('Nazwa').fill('Rok później');
  await h.tap(button(top(h), 'Gotowe, wkładamy'));
  await expect.poll(() => screenName(h)).toBe('guest.capsule');
  await h.wait(800);
  expect(await mine(h)).toHaveLength(before + 1);
  // Empty it does not close, whatever the finger does.
  await hold(h, 2_400);
  const id = await idHere(h);
  expect((await call(h, 'capsules.get', { capsuleId: id })).value.state).toBe('filling');
  await h.tap(button(top(h), 'Słowa'));
  await h.wait(700);
  await dialog(h).locator('textarea').fill('Spotkajmy się tu znowu.');
  await h.tap(button(dialog(h), 'Włóż do środka'));
  await expect(top(h).getByRole('button', { name: 'Przytrzymaj, żeby zamknąć' })).toBeVisible();
  await h.wait(900);
  // Let go half way: it springs open again.
  await hold(h, 500);
  await h.wait(500);
  expect((await call(h, 'capsules.get', { capsuleId: id })).value.state).toBe('filling');
  await hold(h, 2_600);
  await expect(top(h).getByText('dni do otwarcia')).toBeVisible();
  const { value: shut } = await call(h, 'capsules.get', { capsuleId: id });
  expect(shut.state).toBe('sealed');
  // Nobody sees what is inside, not even who put it there.
  expect(shut.things ?? null).toBeNull();
});

test('kapsuła: gotowa otwiera się jednym dotknięciem i pokazuje, co było w środku', phone, async (h) => {
  await signIn(h);
  const ready = (await mine(h)).find(({ state }) => state === 'ready');
  await show(h, 'guest.capsule', { capsuleId: ready.id });
  await h.tap(button(top(h), 'Otwórz').last());
  await expect(top(h).locator('.ka-out').first()).toBeVisible();
  const { value } = await call(h, 'capsules.get', { capsuleId: ready.id });
  expect(value.state).toBe('opened');
  await expect(top(h).locator('.ka-things > li')).toHaveCount(value.things.length, { timeout: 6000 });
});

test('kapsuła: zamknięta nie zdradza niczego i nie otwiera się przed czasem', phone, async (h) => {
  await signIn(h);
  const shut = (await mine(h)).find(({ state }) => state === 'sealed');
  await show(h, 'guest.capsule', { capsuleId: shut.id });
  await h.tap(top(h).getByRole('button', { name: 'Kapsuła jest zamknięta' }));
  await h.wait(400);
  expect((await call(h, 'capsules.get', { capsuleId: shut.id })).value.state).toBe('sealed');
  await expect(top(h).locator('.ka-things')).toHaveCount(0);
});

test('kapsuła: moje rzeczy da się wyjąć, a z kapsuły wyjść', phone, async (h) => {
  await signIn(h);
  const id = await made(h);
  await call(h, 'capsules.put', { capsuleId: id, thing: { type: 'text', text: 'Coś' } });
  await show(h, 'guest.capsule', { capsuleId: id });
  const take = button(top(h), 'Wyjmij to, co moje');
  await take.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await h.tap(take);
  await h.tap(button(top(h), 'Na pewno wyjąć wszystko?'));
  await expect(top(h).getByRole('button', { name: 'Najpierw włóż coś do środka' })).toBeVisible();
  await sheet(h, 'capsule-more', { capsuleId: id });
  await h.tap(button(dialog(h), 'Opuść kapsułę'));
  await h.wait(500);
  expect((await mine(h)).some((one) => one.id === id)).toBe(true);
  await h.tap(button(dialog(h), 'Opuść'));
  await expect.poll(async () => (await mine(h)).some((one) => one.id === id)).toBe(false);
});

test('kapsuła: brak sieci przy zamykaniu mówi to i otwiera połówki z powrotem', phone, async (h) => {
  await signIn(h);
  const id = await made(h);
  await call(h, 'capsules.put', { capsuleId: id, thing: { type: 'text', text: 'Coś' } });
  await show(h, 'guest.capsule', { capsuleId: id });
  await faults(h, { 'capsules.seal': { code: 'offline' } });
  await hold(h, 2_600);
  await expect(top(h).getByRole('alert')).toBeVisible();
  await expect(top(h).getByRole('button', { name: 'Przytrzymaj, żeby zamknąć' })).toBeVisible();
  await faults(h, {});
  await h.wait(500);
  await hold(h, 2_600);
  await expect(top(h).getByText('dni do otwarcia')).toBeVisible();
});
