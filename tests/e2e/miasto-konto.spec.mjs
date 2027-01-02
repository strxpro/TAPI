/** Odkrywaj with an account: a saved event promises a reminder only when one will come, and "Do planu" really lands in a plan. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, `miasto-konto-${process.pid}.html`);
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/journeys/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

/** A Friday, five in the afternoon: the workshop is tomorrow at ten, so the day before at ten is already gone. */
const phone = { view, now: '2027-01-08T16:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const signIn = async (h) => {
  await h.page.waitForFunction(() => Boolean(globalThis.__shell?.data?.engine));
  await h.page.evaluate(async () => {
    const { data, router } = globalThis.__shell;
    const { shownCode } = await data.engine.auth.sendCode('ola@example.org', 'pl');
    await data.engine.auth.verifyCode('ola@example.org', shownCode);
    const session = await data.call('session.get', {});
    await data.call('profile.acceptTerms', { version: session.terms.guest, name: 'Ola', age16: true, offersConsent: false, locale: 'pl' });
    router.push('guest.events', {});
  });
  await expect(h.page.locator('.ev-in').first()).toBeVisible();
  await h.wait(900);
};

test('F-066 F-071 zapis wydarzenia mówi o przypomnieniu tylko wtedy, gdy ono przyjdzie', phone, async (h) => {
  await signIn(h);
  await h.tap(button(h, /^Zapisz: Warsztat/));
  await expect(h.page.getByText('Zapisano w twojej liście.')).toBeVisible();
  await expect(h.page.getByText(/Przypomnimy dzień wcześniej/)).toHaveCount(0);
  await expect(button(h, /^Usuń z zapisanych: Warsztat/)).toBeVisible();
  const later = await h.page.evaluate(async () => (await globalThis.__shell.data.call('events.list', {})).items.find((one) => Date.parse(one.startsAt) > Date.now() + 3 * 86_400_000 && !one.cancelled).title.pl);
  await h.tap(button(h, `Zapisz: ${later}`));
  await expect(h.page.getByText(/Przypomnimy dzień wcześniej/)).toBeVisible();
});

test('F-055 „Do planu” dodaje wydarzenie do prawdziwego planu i go otwiera', phone, async (h) => {
  await signIn(h);
  await h.tap(button(h, /^Warsztat|^Jutro, 10:00|Warsztat: serduszko/).first());
  const add = h.page.locator('.ev-page').getByRole('button', { name: 'Do planu', exact: true });
  await h.tap(add);
  const inside = h.page.locator('.ev-page').getByRole('button', { name: 'W planie' });
  await expect(inside).toBeVisible();
  await h.wait(900);
  await h.tap(inside);
  await expect(h.page.getByText('Warsztat: serduszko w mleku').last()).toBeAttached();
  await expect(h.page.getByRole('button', { name: 'Wyślij' }).last()).toBeVisible();
});

test('„Idę” na karuzeli zapisuje wydarzenie, widać to na jego stronie, a „Cofnij” je oddaje', phone, async (h) => {
  await signIn(h);
  await h.emit('back', {});
  await h.wait(900);
  const go = h.page.locator('.od-go');
  await expect(go).toHaveAttribute('aria-pressed', 'false');
  const asked = () => h.page.evaluate(async () => (await globalThis.__shell.data.call('events.list', {})).items.filter((one) => one.going).map((one) => [one.saved, one.title.pl]));
  expect(await asked()).toEqual([]);
  await h.tap(go);
  await expect(go).toHaveAttribute('aria-pressed', 'true');
  await expect(h.page.getByText('Idziesz. Znajomi to zobaczą.')).toBeVisible();
  const [[saved, title]] = await asked();
  expect(saved).toBe(true);
  await h.tap(button(h, `Wejdź: ${title}`));
  const foot = h.page.locator('.ev-page .ev-foot');
  await expect(foot.getByRole('button', { name: 'Idziesz' })).toBeVisible();
  await h.wait(900);
  await h.tap(foot.getByRole('button', { name: 'Idziesz' }));
  await expect(foot.getByRole('button', { name: /^Idę/ })).toBeVisible();
  expect(await asked()).toEqual([]);
});
