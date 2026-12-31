import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const email = (h) => h.page.getByRole('textbox', { name: 'E-mail' });
const code = (h) => h.page.getByRole('textbox', { name: /6 cyfr/ });
const dialog = (h) => h.page.getByRole('dialog');

/** The way of a guest: an event, „Zapisz”, and only then the account. */
async function toSignIn(h) {
  await expect(button(h, /^Gałgan/)).toBeVisible();
  await h.drag({ x: 195, y: 600 }, [0, -300], { ms: 200 });
  await h.wait(700);
  // The tile is cut out of the whole field, so its middle belongs to the clock. A finger goes for what it can read.
  await h.tap(button(h, /Dziś 18:00/).getByText('Dziś 18:00'));
  await h.wait(900);
  await h.tap(button(h, 'Zapisz'));
  await expect(email(h)).toBeVisible();
  // Typing into a sheet that is still rising would scroll the frame; a finger cannot do that.
  await h.wait(600);
}
async function toCode(h, address = 'ala@poczta.pl') {
  await email(h).fill(address);
  await h.page.keyboard.press('Enter');
  await expect(h.page.getByText(`Kod poszedł na ${address}`)).toBeVisible();
  const text = await h.page.getByText(/Pokaz: Twój kod/).textContent();
  return text.replace(/\D/g, '');
}

test('G-WEJSCIE-03 G-WEJSCIE-07 G-WEJSCIE-09 od „Zapisz” przez kod i zgody z powrotem do „Zapisane”', city, async (h) => {
  await toSignIn(h);
  await expect(dialog(h).getByRole('heading')).toHaveText('Zapisz na potem');
  await expect(h.page.getByText(/Google|Apple/)).toHaveCount(0);
  const digits = await toCode(h);
  expect(digits).toHaveLength(6);
  // Pasted in one go, sent by itself with the sixth digit.
  await code(h).fill(digits);
  const name = h.page.getByRole('textbox', { name: 'Imię' });
  await expect(name).toBeVisible({ timeout: 8000 });
  await h.wait(600);
  const boxes = h.page.getByRole('checkbox');
  await expect(boxes).toHaveCount(2);
  for (const box of await boxes.all()) await expect(box).toHaveAttribute('aria-checked', 'false');
  await expect(button(h, 'Wchodzę')).toBeDisabled();
  await name.fill('Ala');
  await h.tap(boxes.nth(0));
  await expect(button(h, 'Wchodzę')).toBeDisabled();
  await h.tap(boxes.nth(1));
  await h.tap(button(h, 'Wchodzę'));
  await expect(dialog(h)).toHaveCount(0, { timeout: 8000 });
  const saved = button(h, /^Usuń z zapisanych/).last();
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  // The account is real: a cold start still knows it, and saving asks for nothing.
  await h.restart('recovered');
  await expect(saved).toBeVisible({ timeout: 8000 });
  await h.tap(saved);
  await expect(button(h, /^Zapisz/).last()).toBeVisible();
  await expect(dialog(h)).toHaveCount(0);
});

test('G-WEJSCIE-05 zły adres zostaje w pierwszym kroku, zły kod czyści pola jednym zdaniem', city, async (h) => {
  await toSignIn(h);
  await h.page.evaluate(() => {
    globalThis.asked = [];
    globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void globalThis.asked.push(key) });
  });
  await email(h).fill('ala@');
  await h.page.keyboard.press('Enter');
  await expect(h.page.getByText('Sprawdź adres, na przykład ola@poczta.pl')).toBeVisible();
  expect(await h.page.evaluate(() => globalThis.asked.includes('auth.sendCode'))).toBe(false);
  const digits = await toCode(h);
  await expect(button(h, /Nowy kod za 0:\d\d/)).toBeDisabled();
  await code(h).fill(digits === '000000' ? '111111' : '000000');
  await expect(h.page.getByText('To nie ten kod. Wpisz go jeszcze raz.')).toBeVisible();
  await expect(code(h)).toHaveValue('');
});

test('G-WEJSCIE-08 regulamin i polityka otwierają się w środku i oddają to, co wpisane', city, async (h) => {
  await toSignIn(h);
  await code(h).fill(await toCode(h));
  const name = h.page.getByRole('textbox', { name: 'Imię' });
  await expect(name).toBeVisible({ timeout: 8000 });
  await h.wait(600);
  await name.fill('Ala');
  await h.tap(h.page.getByRole('checkbox').first());
  for (const open of [/^Czytaj/, 'Polityka prywatności']) {
    await h.tap(button(h, open));
    await expect(dialog(h).getByText('W skrócie')).toBeVisible();
    await h.tap(button(h, 'Wróć'));
    await expect(name).toHaveValue('Ala');
  }
  await expect(h.page.getByRole('checkbox').first()).toHaveAttribute('aria-checked', 'true');
});

test('G-WEJSCIE-05 bez sieci kod nie udaje, że poszedł', { ...city, allowErrors: true }, async (h) => {
  await toSignIn(h);
  await h.page.evaluate(() => void (globalThis.__tapiFaults = { 'auth.sendCode': { code: 'offline' } }));
  await email(h).fill('ala@poczta.pl');
  await h.tap(button(h, 'Wyślij kod'));
  await expect(dialog(h).getByText(/sieci/i).first()).toBeVisible();
  await expect(email(h)).toHaveValue('ala@poczta.pl');
  await expect(code(h)).toHaveCount(0);
});

test('G-WEJSCIE rezygnacja nic nie zapisuje', city, async (h) => {
  await toSignIn(h);
  await h.tap(dialog(h).getByRole('button', { name: 'Zamknij' }));
  await expect(dialog(h)).toHaveCount(0);
  await expect(button(h, 'Zapisz')).toHaveAttribute('aria-pressed', 'false');
});

test('G-WEJSCIE-03 niski telefon: przycisk wejścia widać w całości, a arkusz przewija się pod nim', { ...city, width: 360, height: 640 }, async (h) => {
  await expect(button(h, /^Gałgan/)).toBeVisible();
  await h.tap(h.page.getByRole('navigation').getByRole('button', { name: /^Profil/ }));
  await h.wait(900);
  await h.tap(button(h, 'Zaloguj').first());
  await expect(email(h)).toBeVisible();
  await h.wait(600);
  const digits = await toCode(h);
  await code(h).fill(digits);
  await expect(h.page.getByRole('textbox', { name: 'Imię' })).toBeVisible({ timeout: 8000 });
  await h.wait(600);
  const enter = button(h, 'Wchodzę');
  const frame = await dialog(h).boundingBox();
  const at = await enter.boundingBox();
  expect(at.y + at.height).toBeLessThanOrEqual(frame.y + frame.height);
  await h.drag({ x: 180, y: 420 }, [0, -260], { ms: 220 });
  await h.wait(500);
  await expect(button(h, 'Polityka prywatności')).toBeInViewport({ ratio: 1 });
});
