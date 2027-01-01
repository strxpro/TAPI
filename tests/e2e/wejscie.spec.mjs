import { expect, test } from './harness.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const button = (h, name) => h.page.getByRole('button', { name });
const email = (h) => h.page.getByRole('textbox', { name: 'E-mail' });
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

/* ── the questions after the code, one on a screen ── */
const joining = (h) => h.page.getByRole('dialog', { name: 'Zakładam konto' });
const ask = (h, name) => joining(h).getByRole('heading', { name });
/** The step stands still: only then a finger knows where things are. */
async function still(h, step) {
  await expect(h.page.locator(`.rj-ball[data-step=${step}]`)).toBeAttached({ timeout: 8000 });
  await expect(h.page.locator('.rj-step')).toHaveCount(1);
}
const main = (h) => h.page.locator('.rj-foot .k-button').last();
const next = (h) => h.tap(main(h));
const terms = (h) => joining(h).getByRole('checkbox', { name: 'Akceptuję regulamin' });
const ALL = ['name', 'surname', 'year', 'likes', 'town', 'heard', 'face', 'ticks'];

/** Says only what has to be said and goes on with the button of the step. `seen(step)` is called on every one. */
async function answer(h, { from = 'name', to = 'ticks', name = 'Ala', seen } = {}) {
  for (const step of ALL.slice(ALL.indexOf(from), ALL.indexOf(to) + 1)) {
    await still(h, step);
    if (step === 'name') {
      await h.tap('.rj-step input');
      await h.page.keyboard.type(name);
    }
    if (step === 'year') {
      await h.tap('.rj-lata-year input');
      await h.page.keyboard.type('1990');
      await h.page.keyboard.press('Enter');
      await h.wait(600);
    }
    await seen?.(step);
    if (step !== to) await next(h);
  }
}
/** Nothing is ticked for anybody, and without the terms there is no way in. */
async function nothingTicked(h) {
  await expect(joining(h).getByRole('checkbox')).toHaveCount(1);
  await expect(terms(h)).toHaveAttribute('aria-checked', 'false');
  for (const one of await joining(h).getByRole('switch').all()) await expect(one).toHaveAttribute('aria-checked', 'false');
  await expect(button(h, 'Wchodzę')).toBeDisabled();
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

test('G-WEJSCIE-03 G-WEJSCIE-07 G-WEJSCIE-09 od „Zapisz” przez kod, pytania i zgody z powrotem do „Zapisane”', city, async (h) => {
  const title = await toSignIn(h);
  await expect(dialog(h).getByRole('heading')).toHaveText('Zapisz na potem');
  // The two other ways in are there, and the demo says that they are not the real ones.
  await expect(button(h, 'Wejdź przez Google')).toBeVisible();
  await expect(button(h, 'Wejdź przez Apple')).toBeVisible();
  await expect(dialog(h).getByText('To pokaz: Google i Apple zakładają tu konto na próbę.')).toBeVisible();
  const digits = await toCode(h);
  expect(digits).toHaveLength(6);
  // Pasted in one go, sent by itself with the sixth digit.
  await code(h).fill(digits);
  await still(h, 'name');
  await expect(ask(h, 'Jak masz na imię?')).toBeVisible();
  await expect(joining(h).getByLabel('Krok 1 z 9')).toBeVisible();
  await expect(main(h)).toBeDisabled();
  await listen(h);
  await answer(h);
  await nothingTicked(h);
  // A finger on the sleeping button changes nothing.
  const { x, y, width, height } = await main(h).boundingBox();
  await h.tap({ x: x + width / 2, y: y + height / 2 });
  await h.wait(500);
  await still(h, 'ticks');
  expect(await written(h)).toEqual([]);
  await h.tap(terms(h));
  await expect(terms(h)).toHaveAttribute('aria-checked', 'true');
  await h.tap(button(h, 'Wchodzę'));
  await still(h, 'hello');
  await expect(ask(h, /Ala/)).toBeVisible();
  expect(await written(h)).toContain('profile.acceptTerms');
  await next(h);
  // Exactly where it began, and what was asked for is done.
  await expect(dialog(h)).toHaveCount(0, { timeout: 8000 });
  await expect(event(h).getByRole('heading').first()).toHaveText(title);
  await expect(saved(h)).toHaveAttribute('aria-pressed', 'true');
  // The account is real: a cold start still knows it, and saving asks for nothing.
  await h.restart('recovered');
  await expect(saved(h)).toBeVisible({ timeout: 8000 });
  await h.tap(saved(h));
  await expect(save(h)).toBeVisible();
  await expect(dialog(h)).toHaveCount(0);
});

test('G-WEJSCIE-03 Google w pokazie: pyta tylko o to, czego brakuje, a za drugim razem o nic', city, async (h) => {
  const title = await toSignIn(h);
  await h.tap(button(h, 'Wejdź przez Google'));
  // The name and the surname came with the account.
  await still(h, 'year');
  await expect(joining(h).getByLabel('Krok 1 z 7')).toBeVisible();
  const steps = [];
  await answer(h, { from: 'year', seen: (step) => steps.push(step) });
  expect(steps).toEqual(['year', 'likes', 'town', 'heard', 'face', 'ticks']);
  await nothingTicked(h);
  await h.tap(terms(h));
  await h.tap(button(h, 'Wchodzę'));
  await still(h, 'hello');
  await expect(ask(h, /Ola/)).toBeVisible();
  await next(h);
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
  await expect(joining(h)).toHaveCount(0);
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
  await code(h).fill(await toCode(h));
  await answer(h);
  const doc = h.page.locator('.rj-doc');
  // Read first, then agree: opening a document ticks nothing.
  for (const ticked of ['false', 'true']) {
    if (ticked === 'true') await h.tap(terms(h));
    for (const open of ['Regulamin', 'Jak dbamy o Twoje dane']) {
      await h.tap(joining(h).getByRole('button', { name: open }));
      await expect(doc.getByText('W skrócie')).toBeVisible();
      await h.wait(400);
      await h.tap(doc.getByRole('button', { name: 'Wróć' }));
      await expect(doc).toHaveCount(0);
      await expect(terms(h)).toHaveAttribute('aria-checked', ticked);
    }
  }
  // The phone's own „back” closes the document too, not the registration.
  await h.tap(joining(h).getByRole('button', { name: 'Regulamin' }));
  await expect(doc.getByText('W skrócie')).toBeVisible();
  await h.emit('back', {});
  await expect(doc).toHaveCount(0);
  await still(h, 'ticks');
  // All the way back to the first question: the answers are where they were.
  for (const step of ALL.slice(0, -1).reverse()) {
    await h.tap(joining(h).getByRole('button', { name: 'Wróć' }));
    await still(h, step);
  }
  await expect(joining(h).getByRole('textbox')).toHaveValue('Ala');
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

test('G-WEJSCIE rezygnacja w połowie pytań nic nie zapisuje, a „Dokończ” wraca do tego samego pytania', city, async (h) => {
  const title = await toSignIn(h);
  await code(h).fill(await toCode(h));
  await still(h, 'name');
  await listen(h);
  await answer(h, { to: 'heard' });
  await h.tap(joining(h).getByRole('button', { name: 'Dokończę później' }));
  await expect(dialog(h)).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.getByText('Dokończysz, kiedy zechcesz. Odpowiedzi czekają w tym telefonie.')).toBeVisible();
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
  await still(h, 'heard');
  await expect(joining(h).getByLabel('Krok 6 z 9')).toBeVisible();
  for (const step of ['town', 'likes', 'year', 'surname', 'name']) {
    await h.emit('back', {});
    await still(h, step);
  }
  await expect(joining(h).getByRole('textbox')).toHaveValue('Ala');
  // On the first question the phone's „back” is the way out.
  await h.emit('back', {});
  await expect(joining(h)).toHaveCount(0);
  await expect(button(h, 'Dokończ')).toBeVisible();
});

test('G-WEJSCIE rezygnacja przy pierwszym starcie: znów „Siemka!”, a „Mam już konto” prowadzi prosto do pytania', { storage: { 'shell.siemka': null }, now: city.now }, async (h) => {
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
  await code(h).fill(await toCode(h));
  await answer(h, { to: 'surname' });
  await h.tap(joining(h).getByRole('button', { name: 'Dokończę później' }));
  await greeted();
  await h.tap(door);
  await still(h, 'surname');
  await expect(joining(h).getByLabel('Krok 2 z 9')).toBeVisible();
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
  const digits = await toCode(h);
  await code(h).fill(digits);
  const seen = [];
  await answer(h, {
    async seen(step) {
      seen.push(step);
      await whole(h, main(h), { step });
      if (step !== 'name' && step !== 'surname') return;
      await h.emit('keyboard', { height: 270, ms: 200 });
      await h.wait(500);
      await whole(h, main(h), { keyboard: 270, step: `${step} + keyboard` });
      await h.emit('keyboard', { height: 0, ms: 200 });
      await h.wait(500);
    },
  });
  expect(seen).toEqual(ALL);
  // Everything about the terms can be reached above the button.
  for (const one of [terms(h), joining(h).getByRole('button', { name: 'Regulamin' }), joining(h).getByRole('button', { name: 'Jak dbamy o Twoje dane' }), joining(h).getByRole('switch')]) {
    await one.scrollIntoViewIfNeeded();
    await whole(h, one, { step: 'ticks' });
  }
  await h.tap(terms(h));
  await h.tap(button(h, 'Wchodzę'));
  await still(h, 'hello');
  await whole(h, main(h), { step: 'hello' });
  await next(h);
  await expect(joining(h)).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.getByRole('heading', { name: 'Ala', exact: true })).toBeVisible();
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
    await still(h, 'name');
    await expect(h.page.getByRole('heading', { name: ask1 })).toBeVisible();

    // Out of the questions, back to the greeting, and through its first door into the city.
    await h.tap('.rj-out');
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
