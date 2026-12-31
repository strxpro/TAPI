/** Rejestracja palcem: cała droga, tylko brakujące kroki po Google, zawrócenie w połowie, wiek, awarie przy zapisie, czytnik i klawiatura. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'rejestracja.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/rejestracja/page.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const at = (h, step) => expect(h.page.locator(`.rj-ball[data-step=${step}]`)).toBeAttached();
/** The step stands still: only then a finger knows where things are. */
const calm = async (h, step) => {
  await at(h, step);
  await expect(h.page.locator('.rj-step')).toHaveCount(1);
};
const next = (h) => h.tap(h.page.locator('.rj-foot .k-button').last());
const ball = (h, name) => h.page.getByRole('checkbox', { name, exact: true });
const me = async (h) => JSON.parse(await h.page.locator('#me').textContent());
const write = async (h, text) => {
  await h.tap('.rj-step input');
  await h.page.keyboard.type(text);
};
const year = async (h, value) => {
  await h.tap('.rj-lata-year input');
  await h.page.keyboard.type(String(value));
  await h.page.keyboard.press('Enter');
};
const PHOTO = '/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAoACgDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAQF/8QAFhABAQEAAAAAAAAAAAAAAAAAABNh/8QAFwEBAQEBAAAAAAAAAAAAAAAAAAYBBf/EABcRAQEBAQAAAAAAAAAAAAAAAAAUAhP/2gAMAwEAAhEDEQA/ANW2ltQW0tqXmUK+2ltQW0tpML7aILaEwgsWQW0tqgmYvsWQW0tpML7CC2hMM+2ltB3OeWFtLaBzyFtAOeR//9k=';

test('cała droga: każda odpowiedź trafia na konto, miejscowość też', { view, native: { 'photo.get': { status: 'photo', base64: PHOTO, mime: 'image/jpeg', width: 40, height: 40 } } }, async (h) => {
  await calm(h, 'name');
  await expect(h.page.locator('.rj-foot .k-button')).toBeDisabled();
  await write(h, 'Marysia');
  await next(h);
  await calm(h, 'surname');
  await expect(h.page.getByText('Nazwisko widzisz tylko Ty.')).toBeVisible();
  await write(h, 'Kowalska');
  await h.page.keyboard.press('Enter');
  await calm(h, 'year');
  const before = h.calls('feel').length;
  await h.drag({ x: 60, y: 600 }, [250, 0], { ms: 900, rest: 200 });
  await h.wait(900);
  const slow = Number(await h.page.getByRole('slider').getAttribute('aria-valuenow'));
  // Every year is felt under the finger.
  expect(h.calls('feel').length - before).toBeGreaterThanOrEqual(2000 - slow);
  await h.drag({ x: 80, y: 600 }, [150, 0], { ms: 160 });
  await h.wait(1300);
  const born = Number(await h.page.getByRole('slider').getAttribute('aria-valuenow'));
  // Thrown, it goes on by itself: further than the finger went.
  expect(slow - born).toBeGreaterThan(6);
  await next(h);
  await calm(h, 'likes');
  await h.tap(ball(h, 'Pizza'));
  await h.wait(900);
  await h.tap(ball(h, 'Drinki'));
  await expect(h.page.getByRole('button', { name: 'Biorę 2' })).toBeVisible();
  await next(h);
  await calm(h, 'town');
  await write(h, 'Skocz');
  await h.tap(h.page.getByRole('button', { name: /Skoczów.*śląskie/ }));
  await calm(h, 'heard');
  await h.tap(h.page.getByRole('radio', { name: /Naklejka/ }));
  await calm(h, 'face');
  await h.tap(h.page.getByRole('button', { name: 'Zrób zdjęcie' }));
  await expect(h.page.locator('.rj-ball img')).toBeAttached();
  await h.tap(h.page.getByRole('button', { name: '@marysia' }));
  await expect(h.page.getByText('@marysia jest wolny')).toBeVisible();
  await next(h);
  await calm(h, 'ticks');
  // Nothing is agreed to in advance.
  await expect(h.page.getByRole('checkbox')).not.toBeChecked();
  await expect(h.page.getByRole('switch')).not.toBeChecked();
  await expect(h.page.getByRole('button', { name: 'Wchodzę' })).toBeDisabled();
  expect((await me(h)).termsAccepted).toBe(false);
  await h.tap(h.page.getByRole('checkbox'));
  await next(h);
  await calm(h, 'hello');
  await expect(h.page.getByRole('heading', { name: 'Siemka, Marysia!' })).toBeVisible();
  await next(h);
  await expect(h.page.locator('#done')).toHaveText('Marysia');
  const saved = await me(h);
  expect({ ...saved, town: saved.town?.id, avatar: Boolean(saved.avatar) }).toMatchObject({
    name: 'Marysia', surname: 'Kowalska', birthYear: born, interests: ['pizza', 'drinks'], town: 'pl-skoczow', heardFrom: 'sticker', handle: 'marysia', avatar: true, termsAccepted: true, offersConsent: false,
  });
});

test('po Google bez pytania o imię i nazwisko, a zawrócenie w połowie wraca', { view, path: '/?google' }, async (h) => {
  await calm(h, 'year');
  await expect(h.page.getByRole('img', { name: 'Krok 1 z 7' })).toBeVisible();
  await expect(h.page.getByRole('button', { name: 'Wróć' })).toHaveCount(0);
  await year(h, 1990);
  await next(h);
  await h.wait(260);
  await h.page.evaluate(() => document.querySelector('.rj-head button').click());
  await calm(h, 'year');
  await expect(h.page.getByRole('slider')).toHaveAttribute('aria-valuenow', '1990');
  // The pin stands on the rim again.
  const [pin, wheel] = await h.page.evaluate(() => ['.rj-ball', '.rj-lata-room'].map((one) => document.querySelector(one).getBoundingClientRect().toJSON()));
  expect(Math.abs(pin.x + pin.width / 2 - (wheel.x + wheel.width / 2))).toBeLessThan(2);
  for (const step of ['likes', 'town', 'heard', 'face', 'ticks']) {
    await next(h);
    await calm(h, step);
  }
  await h.tap(h.page.getByRole('checkbox'));
  await next(h);
  await expect(h.page.getByRole('heading', { name: 'Siemka, Ola!' })).toBeVisible();
});

test('za młody: ciepły ekran, rok da się poprawić, a „Rozglądam się” niczego nie zapisuje', { view, path: '/?google' }, async (h) => {
  await calm(h, 'year');
  // At once, while the wheel is still turning there: none of the years on the way counts.
  await year(h, 2015);
  await next(h);
  await expect(h.page.getByRole('heading', { name: 'Jeszcze chwila!' })).toBeVisible();
  await h.tap(h.page.getByRole('button', { name: 'Poprawiam rok' }));
  const sixteen = await h.page.evaluate(() => new Date(globalThis.__data.serverNow()).getFullYear() - 16);
  await year(h, sixteen);
  await h.wait(900);
  await next(h);
  await expect(h.page.getByRole('heading', { name: 'Masz już skończone 16 lat?' })).toBeVisible();
  await h.tap(h.page.getByRole('button', { name: 'Jeszcze nie' }));
  // The colour has to spill down to the button first.
  await h.wait(700);
  await h.tap(h.page.getByRole('button', { name: 'Rozglądam się' }));
  await expect(h.page.locator('#done')).toHaveText('-');
  await expect(h.page.locator('#me')).toHaveText('null');
});

/** The last step, with everything skipped on the way. */
async function toTicks(h, nick) {
  await calm(h, 'year');
  await year(h, 1990);
  for (const step of ['likes', 'town', 'heard', 'face']) {
    await next(h);
    await calm(h, step);
  }
  if (nick) {
    await write(h, nick);
    await expect(h.page.getByText(`@${nick} jest wolny`)).toBeVisible();
  }
  await next(h);
  await calm(h, 'ticks');
  await h.tap(h.page.getByRole('checkbox'));
}
/** The next answers of the server to `method` are this error; without it, as always again. */
const refuse = (h, method, code, details) =>
  h.page.evaluate(([name, what, more]) => {
    const { engine } = globalThis.__data;
    globalThis.__call ??= engine.call.bind(engine);
    engine.call = async (asked, ...rest) => {
      if (asked === name && what) throw new globalThis.__ApiError(what, more);
      return globalThis.__call(asked, ...rest);
    };
  }, [method, code, details]);

test('brak sieci przy zapisie: mówi o tym, odpowiedzi zostają, drugi raz się udaje', { view, path: '/?google' }, async (h) => {
  await toTicks(h, 'olka');
  await refuse(h, 'profile.acceptTerms', 'offline', {});
  await next(h);
  await expect(h.page.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await calm(h, 'ticks');
  await h.shot('rejestracja-bez-sieci');
  await refuse(h, 'profile.acceptTerms', null);
  await h.tap(h.page.getByRole('button', { name: 'Spróbuj jeszcze raz' }));
  await calm(h, 'hello');
  expect(await me(h)).toMatchObject({ name: 'Ola', surname: 'Nowak', handle: 'olka', termsAccepted: true });
});

test('nick zajęty w ostatniej chwili: wraca do nicku i mówi czemu', { view, path: '/?google' }, async (h) => {
  await toTicks(h, 'olka');
  await refuse(h, 'profile.update', 'conflict', { reason: 'taken', id: null });
  await next(h);
  await calm(h, 'face');
  await expect(h.page.getByRole('alert')).toHaveText('Ten nick ktoś już ma.');
  await refuse(h, 'profile.update', null);
  await write(h, '7');
  await expect(h.page.getByText('@olka7 jest wolny')).toBeVisible();
  await next(h);
  await calm(h, 'ticks');
  await next(h);
  await calm(h, 'hello');
  expect(await me(h)).toMatchObject({ handle: 'olka7' });
});

test('kula dla klawiatury i czytnika: dziewiętnaście pól wyboru, a przy mniejszym ruchu płaska siatka', { view, path: '/?google', reducedMotion: true }, async (h) => {
  await calm(h, 'year');
  await h.page.getByRole('slider').focus();
  await h.page.keyboard.press('ArrowLeft');
  await expect(h.page.getByRole('slider')).toHaveAttribute('aria-valuenow', '1999');
  await next(h);
  await calm(h, 'likes');
  await expect(h.page.locator('.kule-flat')).toBeVisible();
  await expect(h.page.getByRole('group', { name: 'Co lubisz?' }).getByRole('checkbox')).toHaveCount(19);
  await ball(h, 'Kino').focus();
  await h.page.keyboard.press('Space');
  await expect(ball(h, 'Kino')).toBeChecked();
  await expect(h.page.getByRole('button', { name: 'Biorę 1' })).toBeVisible();
});
