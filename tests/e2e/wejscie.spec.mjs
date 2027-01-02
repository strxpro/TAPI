import { expect, test } from './harness.mjs';
import { meets, on, page, skipMeeting } from './wejscie/poznaj.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const email = (h) => h.page.getByRole('textbox', { name: 'Twój e-mail' });
const code = (h) => h.page.getByRole('textbox', { name: /6 cyfr/ });
const dialog = (h) => h.page.getByRole('dialog');

/** The event that was being saved: the same screen has to be there again afterwards. */
const event = (h) => h.page.locator('[data-screen="guest.event"]');
const save = (h) => event(h).getByRole('button', { name: /^Zapisz: / });
const saved = (h) => event(h).getByRole('button', { name: /^Usuń z zapisanych/ });

/** The way of a guest: an event, „Zapisz”, and only then the account. Gives back the name of the event. */
async function toSignIn(h) {
  await expect(button(h, /^Gałgan/)).toBeVisible();
  await h.drag({ x: 195, y: 600 }, [0, -300], { ms: 200 });
  await h.wait(700);
  // The tile is cut out of the whole field, so its middle belongs to the clock. A finger goes for what it can read.
  await h.tap(button(h, /Dziś 18:00/).getByText('Dziś 18:00'));
  await h.wait(900);
  const title = await event(h).getByRole('heading').first().textContent();
  await expect(save(h)).toHaveAttribute('aria-pressed', 'false');
  await h.tap(save(h));
  await expect(email(h)).toBeVisible();
  // Typing into a sheet that is still rising would scroll the frame; a finger cannot do that.
  await h.wait(600);
  return title;
}
async function toCode(h, address = 'ala@poczta.pl') {
  await email(h).fill(address);
  await h.page.keyboard.press('Enter');
  await expect(h.page.getByText(`Kod poszedł na ${address}`)).toBeVisible();
  const text = await h.page.getByText(/Pokaz: Twój kod/).textContent();
  return text.replace(/\D/g, '');
}

/* ── after the code: one page with the name, two ticks and the offers ── */
const name = (h) => h.page.getByRole('textbox', { name: 'Imię' });
const age = (h) => h.page.getByRole('checkbox', { name: 'Mam skończone 16 lat' });
const terms = (h) => h.page.getByRole('checkbox', { name: 'Akceptuję regulamin' });
const enter = (h) => button(h, 'Wchodzę');
/** The page stands still: only then a finger knows where things are. */
async function toPage(h, digits) {
  if (digits) await code(h).fill(digits);
  await expect(enter(h)).toBeVisible({ timeout: 8000 });
  await h.wait(600);
}
/** Out from under the button at the bottom, as a thumb would pull it. */
const middle = async (h, one) => {
  await one.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await h.wait(150);
};
async function fillIn(h, who = 'Ala') {
  if (who) await name(h).fill(who);
  for (const one of [age(h), terms(h)]) {
    await middle(h, one);
    await h.tap(one);
  }
}
/** Nothing is ticked for anybody. */
async function nothingTicked(h) {
  await expect(h.page.getByRole('checkbox')).toHaveCount(2);
  for (const one of [age(h), terms(h)]) await expect(one).toHaveAttribute('aria-checked', 'false');
  await expect(dialog(h).getByRole('switch')).toHaveAttribute('aria-checked', 'false');
}
/** Every method the app asks the server for from now on. */
const listen = (h) => h.page.evaluate(() => {
  globalThis.asked = [];
  globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void globalThis.asked.push(key) });
});
const asked = (h) => h.page.evaluate(() => globalThis.asked);
/** Those of them that write something down about the person. */
const written = async (h) => (await asked(h)).filter((method) => /^(profile\.(acceptTerms|update|setOffersConsent)|saves\.set|media\.)/.test(method));
const toProfile = async (h) => {
  await h.tap(h.page.getByRole('navigation').getByRole('button', { name: /^Profil/ }));
  await h.wait(900);
};

test('G-WEJSCIE-03 G-WEJSCIE-07 G-WEJSCIE-09 od „Zapisz” przez kod i jedną stronę z imieniem z powrotem do „Zapisane”', city, async (h) => {
  const title = await toSignIn(h);
  await expect(dialog(h).getByRole('heading')).toHaveText('Zapisz na potem');
  // The two other ways in are there, and the demo says that they are not the real ones.
  await expect(button(h, 'Wejdź przez Google')).toBeVisible();
  await expect(button(h, 'Wejdź przez Apple')).toBeVisible();
  await expect(dialog(h).getByText('To pokaz: Google i Apple zakładają tu konto na próbę.')).toBeVisible();
  const digits = await toCode(h);
  expect(digits).toHaveLength(6);
  // Pasted in one go, sent by itself with the sixth digit.
  await toPage(h, digits);
  await expect(dialog(h).getByRole('heading', { name: 'Jak masz na imię?' })).toBeVisible();
  await nothingTicked(h);
  await listen(h);
  // The button is never asleep: it says what is missing, one thing at a time, and nothing is written.
  await h.tap(enter(h));
  await expect(h.page.getByText('Wpisz imię, najwyżej 40 znaków.')).toBeVisible();
  await name(h).fill('Ala');
  await h.tap(enter(h));
  await expect(h.page.getByText('Zaznacz, że masz skończone 16 lat.')).toBeVisible();
  await h.tap(age(h));
  await h.tap(enter(h));
  await expect(h.page.getByText('Zaznacz, że akceptujesz regulamin.')).toBeVisible();
  expect(await written(h)).toEqual([]);
  await h.tap(terms(h));
  await expect(h.page.getByText('Zaznacz, że akceptujesz regulamin.')).toHaveCount(0);
  await h.tap(enter(h));
  // Exactly where it began, and what was asked for is done.
  await expect(dialog(h)).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.getByText('Cześć, Ala. Punkty i kupony są już zapisywane.')).toBeVisible();
  expect(await written(h)).toContain('profile.acceptTerms');
  await expect(event(h).getByRole('heading').first()).toHaveText(title);
  await expect(saved(h)).toHaveAttribute('aria-pressed', 'true');
  // The account is real: a cold start still knows it, and saving asks for nothing.
  await h.restart('recovered');
  await expect(saved(h)).toBeVisible({ timeout: 8000 });
  await h.tap(saved(h));
  await expect(save(h)).toBeVisible();
  await expect(dialog(h)).toHaveCount(0);
});

test('G-WEJSCIE-03 Google w pokazie: imię już jest, a za drugim razem nie pyta o nic', city, async (h) => {
  const title = await toSignIn(h);
  await h.tap(button(h, 'Wejdź przez Google'));
  await toPage(h);
  await expect(name(h)).toHaveValue('Ola');
  await nothingTicked(h);
  await fillIn(h, null);
  await h.tap(enter(h));
  await expect(dialog(h)).toHaveCount(0, { timeout: 8000 });
  await expect(event(h).getByRole('heading').first()).toHaveText(title);
  await expect(saved(h)).toHaveAttribute('aria-pressed', 'true');

  await h.restart('cold');
  await toProfile(h);
  // The page of the profile scrolls: a person brings the row out from under the bottom bar.
  await button(h, 'Ustawienia').first().evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(button(h, 'Ustawienia').first());
  await h.wait(700);
  await h.tap(button(h, 'Wyloguj').last());
  await h.wait(700);
  await h.tap(h.page.getByRole('dialog', { name: 'Wylogować?' }).getByRole('button', { name: 'Wyloguj' }));
  await expect(button(h, 'Wyloguj')).toHaveCount(0);
  await h.restart('cold');
  await toProfile(h);
  await h.tap(button(h, 'Załóż konto').first());
  await expect(email(h)).toBeVisible();
  await h.wait(600);
  await h.tap(button(h, 'Wejdź przez Google'));
  await expect(h.page.getByRole('heading', { name: 'Ola', exact: true })).toBeVisible({ timeout: 8000 });
  await expect(email(h)).toHaveCount(0);
  await expect(enter(h)).toHaveCount(0);
});

test('G-WEJSCIE-05 zły adres zostaje w pierwszym kroku, zły kod czyści pola jednym zdaniem', city, async (h) => {
  await toSignIn(h);
  await listen(h);
  await email(h).fill('ala@');
  await h.page.keyboard.press('Enter');
  await expect(h.page.getByText('Sprawdź adres, na przykład ola@poczta.pl')).toBeVisible();
  expect(await asked(h)).not.toContain('auth.sendCode');
  const digits = await toCode(h);
  await expect(button(h, /Nowy kod za 0:\d\d/)).toBeDisabled();
  await code(h).fill(digits === '000000' ? '111111' : '000000');
  await expect(h.page.getByText('To nie ten kod. Wpisz go jeszcze raz.')).toBeVisible();
  await expect(code(h)).toHaveValue('');
});

test('G-WEJSCIE-08 regulamin i polityka otwierają się w środku i oddają to, co wpisane i zaznaczone', city, async (h) => {
  await toSignIn(h);
  await toPage(h, await toCode(h));
  await name(h).fill('Ala');
  // Read first, then agree: opening a document ticks nothing.
  for (const ticked of ['false', 'true']) {
    if (ticked === 'true') await h.tap(terms(h));
    for (const open of [/^Czytaj/, 'Polityka prywatności']) {
      const link = button(h, open);
      await middle(h, link);
      await h.tap(link);
      await expect(h.page.getByText('W skrócie')).toBeVisible();
      await h.wait(400);
      await h.tap(dialog(h).getByRole('button', { name: 'Wróć' }));
      await expect(h.page.getByText('W skrócie')).toHaveCount(0);
      await expect(terms(h)).toHaveAttribute('aria-checked', ticked);
      await expect(name(h)).toHaveValue('Ala');
    }
  }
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
  await expect(save(h)).toHaveAttribute('aria-pressed', 'false');
});

test('G-WEJSCIE rezygnacja przy imieniu nic nie zapisuje, a „Dokończ” otwiera tę samą stronę z nagłówkiem', city, async (h) => {
  const title = await toSignIn(h);
  await toPage(h, await toCode(h));
  await listen(h);
  await name(h).fill('Ala');
  await h.emit('back', {});
  await expect(dialog(h)).toHaveCount(0, { timeout: 8000 });
  await expect(event(h).getByRole('heading').first()).toHaveText(title);
  await expect(save(h)).toHaveAttribute('aria-pressed', 'false');
  // Not a word of it has gone to the server, and nobody asks again by themselves.
  expect(await written(h)).toEqual([]);
  await h.wait(1200);
  await expect(dialog(h)).toHaveCount(0);

  // Also after the app was closed: „Profil” does not pretend that there is an account.
  await h.restart('cold');
  await toProfile(h);
  await h.tap(button(h, 'Dokończ'));
  await toPage(h);
  await expect(dialog(h).getByRole('heading', { name: 'Jak masz na imię?' })).toBeInViewport({ ratio: 1 });
  await fillIn(h);
  await h.tap(enter(h));
  // Finished in „Profil”, not in the middle of something: the two questions come now.
  await skipMeeting(h);
});

test('G-WEJSCIE pierwszy start: z imienia da się zawrócić do „Siemka!”, a „Mam już konto” prowadzi prosto do niego', { storage: { 'shell.siemka': null }, now: city.now }, async (h) => {
  const door = h.page.locator('.ws-door').nth(1);
  const greeted = async () => {
    await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
    await expect(door).toBeVisible({ timeout: 8000 });
    await h.wait(900);
  };
  await greeted();
  await h.tap(door);
  await expect(email(h)).toBeVisible();
  await h.wait(700);
  await toPage(h, await toCode(h));
  await h.emit('back', {});
  await greeted();
  await h.tap(door);
  await toPage(h);
  await fillIn(h);
  await h.tap(enter(h));
  // Three taps and the city: two balls, one tile.
  await listen(h);
  await meets(h, 'Co lubisz?');
  await expect(on(h, 'Dotknij, co lubisz')).toBeDisabled();
  for (const ball of ['Pizza', 'Kawa']) await h.tap(page(h).getByRole('checkbox', { name: ball, exact: true }));
  await h.tap(on(h, 'Biorę 2'));
  await meets(h, 'Skąd o nas wiesz?');
  await h.tap(on(h, /^Naklejka/));
  await meets(h, 'Cześć, Ala!');
  expect((await written(h)).filter((method) => method === 'profile.update')).toHaveLength(2);
  await h.tap(on(h, 'Do miasta'));
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.locator('[data-screen="guest.city"]:not([data-away])')).toBeVisible();
  // For half a second the menu takes no finger: it was still meant for „Do miasta”.
  await h.wait(700);
  // Answered: „Profil” does not ask again.
  await toProfile(h);
  await expect(h.page.getByRole('heading', { name: 'Ala', exact: true })).toBeVisible();
  await expect(h.page.locator('.ty-slip').filter({ hasText: /Co lubisz|Skąd o nas/ })).toHaveCount(0);
});

test('G-WEJSCIE po koncie: wstecz wraca do pierwszego pytania, a z pierwszego omija oba', { ...city, width: 360, height: 640 }, async (h) => {
  await expect(button(h, /^Gałgan/)).toBeVisible();
  await toProfile(h);
  await h.tap(button(h, 'Załóż konto').first());
  await expect(email(h)).toBeVisible();
  await h.wait(600);
  await toPage(h, await toCode(h));
  await fillIn(h);
  await h.tap(enter(h));
  await meets(h, 'Co lubisz?');
  await whole(h, on(h, 'Pomiń'), { step: 'likes' });
  await whole(h, on(h, 'Dotknij, co lubisz'), { step: 'likes' });
  await h.tap(on(h, 'Pomiń'));
  await meets(h, 'Skąd o nas wiesz?');
  await whole(h, on(h, 'Pomiń'), { step: 'heard' });
  for (const tile of await page(h).locator('.sd-ways > button').all()) await whole(h, tile, { step: 'heard' });
  await h.emit('back', {});
  await meets(h, 'Co lubisz?');
  await h.emit('back', {});
  await meets(h, 'Cześć, Ala!');
  await whole(h, on(h, 'Do miasta'), { step: 'hello' });
  await h.emit('back', {});
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.locator('.sheet-room')).toHaveCount(0);
});

/** The whole button is on the screen, over the keyboard, and nothing lies on it. */
async function whole(h, one, { keyboard = 0, step = '' } = {}) {
  const box = await one.boundingBox();
  const { width, height } = h.page.viewportSize();
  expect(box, step).not.toBeNull();
  expect(box.x, step).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, step).toBeLessThanOrEqual(width);
  expect(box.y, step).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, step).toBeLessThanOrEqual(height - keyboard);
  const covered = () => one.evaluate((el) => {
    const { left, top, width: w, height: tall } = el.getBoundingClientRect();
    return [[0.5, 0.5], [0.12, 0.5], [0.88, 0.5], [0.5, 0.12], [0.5, 0.88]].map(([x, y]) => document.elementFromPoint(left + w * x, top + tall * y)).filter((found) => !el.contains(found)).map((found) => found?.outerHTML.slice(0, 120) ?? 'nothing');
  });
  // The screen grows out of the sheet: for that moment the bar underneath is still seen at the edges.
  await expect.poll(covered, { message: step, timeout: 1500, intervals: [50] }).toEqual([]);
}

test('G-WEJSCIE-03 niski telefon: na każdym kroku przycisk widać w całości, także nad klawiaturą', { ...city, width: 360, height: 640 }, async (h) => {
  await expect(button(h, /^Gałgan/)).toBeVisible();
  await toProfile(h);
  await h.tap(button(h, 'Załóż konto').first());
  await expect(email(h)).toBeVisible();
  await h.wait(600);
  await whole(h, button(h, 'Wyślij kod'), { step: 'e-mail' });
  await toPage(h, await toCode(h));
  await whole(h, enter(h), { step: 'name' });
  await h.tap(name(h));
  await h.emit('keyboard', { height: 270, ms: 200 });
  await h.wait(500);
  await whole(h, enter(h), { keyboard: 270, step: 'name + keyboard' });
  await h.emit('keyboard', { height: 0, ms: 200 });
  await h.wait(500);
  // Everything about the terms can be reached above the button.
  for (const one of [age(h), terms(h), button(h, /^Czytaj/), button(h, 'Polityka prywatności'), dialog(h).getByRole('switch', { name: 'Chcę dostawać na telefon' })]) {
    await middle(h, one);
    await whole(h, one, { step: 'ticks' });
  }
  await name(h).fill('Ala');
  for (const one of [age(h), terms(h)]) {
    await middle(h, one);
    await h.tap(one);
  }
  await h.tap(enter(h));
  await skipMeeting(h);
});

/* ── another language: a phone reads only the words of the one it speaks ── */
const NAV = {
  it: [/^Scopri/, /^Pannello/, /^Coda/],
  en: [/^Discover/, /^Dashboard/, /^Queue/],
};
for (const [locale, hello, mine, ask1, doors] of [
  ['it', 'Ciao!', 'Ho già un account', 'Come ti chiami?', ['Azienda', 'Admin', 'Città']],
  ['en', 'Hiya!', 'I have an account', 'What’s your name?', ['Business', 'Admin', 'City']],
]) {
  test(`G-WEJSCIE pierwszy start bez sieci, telefon mówi „${locale}”: powitanie, konto, a przez pokaz także Firma i Panel`, { locale, offline: true, sample: false, now: city.now, storage: { 'shell.siemka': null } }, async (h) => {
    await expect(h.page.locator('.intro')).toHaveCount(0, { timeout: 8000 });
    await expect(h.page.getByRole('heading', { name: hello })).toBeVisible();
    await expect(h.page.locator('html')).toHaveAttribute('lang', locale);
    await h.wait(900);
    await h.tap(h.page.locator('.ws-door').filter({ hasText: mine }));
    await h.wait(700);
    const mail = h.page.getByRole('textbox', { name: /E-?mail/i });
    await mail.fill('ala@poczta.pl');
    await h.page.keyboard.press('Enter');
    const digits = (await h.page.locator('.we-shown').textContent()).replace(/\D/g, '');
    await h.page.getByRole('textbox', { name: /6/ }).fill(digits);
    await expect(h.page.getByRole('heading', { name: ask1 })).toBeVisible({ timeout: 8000 });
    await h.wait(900);

    // Back to the greeting, and past it into the city.
    await h.emit('back', {});
    await expect(h.page.getByRole('heading', { name: hello })).toBeVisible({ timeout: 8000 });
    await h.wait(900);
    await h.tap(h.page.locator('.ws-hi-skip'));
    await expect(h.page.locator('.demo-mark')).toBeVisible({ timeout: 8000 });
    await h.wait(900);
    for (const [i, door] of [[1, doors[0]], [2, doors[1]], [0, doors[2]]]) {
      await h.tap('.demo-mark');
      await h.wait(700);
      await h.tap(h.page.getByRole('dialog').last().locator('button').filter({ hasText: door }).first());
      await expect(h.page.locator('.nav').getByRole('button').first()).toHaveAccessibleName(NAV[locale][i], { timeout: 8000 });
      await expect(h.page.locator('.layer:not([data-away]) .k-screen').last()).toBeVisible();
      await h.wait(900);
    }
  });
}
