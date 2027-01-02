/** What was skipped after making the account: it waits in the Profile, one thing at a time. And the ball of „Co lubisz”. */
import { expect, test } from './harness.mjs';
import { skipMeeting } from './wejscie/poznaj.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' }, sample: false };
const button = (h, name) => h.page.getByRole('button', { name });
const card = (h) => h.page.locator('.ty-slip').filter({ hasText: 'O Tobie' });
const ball = (h, name) => h.page.getByRole('checkbox', { name, exact: true });

/** A new person, with nothing but a name, in front of their Profile. */
async function join(h) {
  await h.tap(h.page.getByRole('navigation').getByRole('button', { name: /^Profil/ }));
  await h.wait(900);
  await h.tap(button(h, 'Załóż konto').first());
  const mail = h.page.getByRole('textbox', { name: 'Twój e-mail' });
  await expect(mail).toBeVisible();
  await h.wait(600);
  await mail.fill('ala@poczta.pl');
  await h.page.keyboard.press('Enter');
  await h.tap('.we-shown');
  const name = h.page.getByRole('textbox', { name: 'Imię' });
  await expect(name).toBeVisible({ timeout: 8000 });
  await h.wait(500);
  await name.fill('Ala');
  for (const one of ['Mam skończone 16 lat', 'Akceptuję regulamin']) await h.tap(ball(h, one));
  await h.tap(button(h, 'Wchodzę'));
  await skipMeeting(h);
  await h.tap(h.page.getByRole('navigation').getByRole('button', { name: /^Profil/ }));
  await h.wait(900);
}
const open = async (h, text) => {
  await expect(card(h)).toContainText(text, { timeout: 8000 });
  await card(h).scrollIntoViewIfNeeded();
  await h.wait(500);
  await h.tap(card(h));
  await h.wait(1000);
};

test('O Tobie: po jednym pytaniu, każde da się pominąć, odpowiedź chowa kartkę', city, async (h) => {
  await join(h);
  await open(h, 'Co lubisz?');
  // A touch on a ball chooses it, and nothing runs away from under the finger.
  const before = await ball(h, 'Pizza').boundingBox();
  await h.tap(ball(h, 'Pizza'));
  await expect(ball(h, 'Pizza')).toHaveAttribute('aria-checked', 'true');
  await h.wait(700);
  const after = await ball(h, 'Pizza').boundingBox();
  for (const [at, size] of [['x', 'width'], ['y', 'height']]) expect(Math.abs(after[at] + after[size] / 2 - before[at] - before[size] / 2)).toBeLessThan(3);
  await h.emit('back', {});
  await h.wait(900);

  await open(h, 'Stwórz swój awatar');
  await h.tap(h.page.getByRole('radio', { name: 'Kształt, 3 z 6' }));
  await h.tap(button(h, 'Gotowe'));
  await expect(h.page.locator('.aw')).toHaveCount(0);
  await expect(h.page.locator('.ty-face img')).toBeVisible();
  await h.wait(600);

  // Everything with one touch for an answer is asked in one go.
  await open(h, 'Skąd o nas wiesz?');
  await h.tap(button(h, /^Naklejka/));
  await expect(h.page.getByRole('heading', { name: 'Z kim najczęściej wychodzisz?' })).toBeVisible();
  await h.wait(500);
  await h.tap(button(h, /^We dwoje/));
  await expect(h.page.getByRole('heading', { name: 'Gdzie mieszkasz?' })).toBeVisible();
  await h.wait(500);
  await h.tap(h.page.locator('.rj-towns > button').first());
  await expect(h.page.getByRole('heading', { name: 'Z którego jesteś roku?' })).toBeVisible();
  await h.wait(500);
  await h.drag(h.page.getByRole('spinbutton', { name: 'Rok urodzenia' }), [0, -76], { ms: 260 });
  await h.wait(900);
  await h.tap(button(h, /^Mój rok to/));
  await expect(h.page.getByText('Dzięki, to nam pomaga')).toBeVisible();
  await expect(card(h)).toHaveCount(0);
});

test('O Tobie: kto woli nie mówić, skąd nas zna, nie jest pytany drugi raz', { ...city, width: 360, height: 640 }, async (h) => {
  await join(h);
  await open(h, 'Co lubisz?');
  await h.tap(ball(h, 'Pizza'));
  await h.emit('back', {});
  await h.wait(900);
  await open(h, 'Stwórz swój awatar');
  await h.tap(button(h, 'Gotowe'));
  await expect(h.page.locator('.aw')).toHaveCount(0);
  await h.wait(600);
  await open(h, 'Skąd o nas wiesz?');
  await h.tap(button(h, 'Wolę nie mówić'));
  await h.wait(900);
  await h.restart('cold');
  await h.tap(h.page.getByRole('navigation').getByRole('button', { name: /^Profil/ }));
  await h.wait(1200);
  await expect(h.page.getByRole('heading', { name: 'Ala', exact: true })).toBeVisible();
  await expect(card(h)).toHaveCount(0);
});

test('kula dla klawiatury i czytnika: dziewiętnaście pól wyboru, a przy mniejszym ruchu płaska siatka', { ...city, reducedMotion: true }, async (h) => {
  await join(h);
  await open(h, 'Co lubisz?');
  await expect(h.page.locator('.kule-flat')).toBeVisible();
  await expect(h.page.getByRole('group', { name: /Co lubisz/ }).getByRole('checkbox')).toHaveCount(19);
  await ball(h, 'Kino').focus();
  await h.page.keyboard.press('Space');
  await expect(ball(h, 'Kino')).toBeChecked();
});
