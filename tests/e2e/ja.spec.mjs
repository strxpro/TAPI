import { expect, test } from './harness.mjs';
import { back, become, button, decide, drawer, faults, go, goToMe, open, panel, part, screen, signIn } from './ja/konto.mjs';

test('G-JA-01 nieznajomy widzi jedno zdanie i jedno wejście, ustawienia działają bez konta', async (h) => {
  await goToMe(h);
  await expect(panel(h).getByRole('heading', { name: /zbierać punkty/ })).toBeVisible();
  await expect(signIn(h)).toHaveCount(1);
  await go(h, 'Zapisane');
  await expect(panel(h).locator('.me-drawers')).toHaveCount(0);
  await go(h, 'Ustawienia');
  await expect(panel(h).getByRole('radio', { name: 'Noc' })).toBeVisible();
  await expect(button(h, 'Usuń konto')).toHaveCount(0);
  await expect(button(h, /^Konto i bezpieczeństwo/)).toHaveCount(0);
  await go(h, 'Punkty');
  await h.tap(signIn(h));
  await expect(h.page.locator('.wej, [role=dialog]').last()).toContainText(/e-mail/i);
});

test('G-JA-01 nowe konto jest puste, a każda pustka ma jeden następny krok', async (h) => {
  await become(h, 1);
  await expect(panel(h).getByRole('heading', { name: 'Jeszcze trochę' })).toBeVisible();
  await expect(panel(h).getByText('0 z 12')).toBeVisible();
  await go(h, 'Zapisane');
  for (const [name, next] of [['Miejsca', 'Znajdź miejsce'], ['Wydarzenia', 'Zobacz wydarzenia'], ['Kolekcje', 'Nowa kolekcja'], ['Obserwujesz', 'Znajdź miejsca'], ['Kupony', 'Skanuj'], ['Plany', 'Zaplanuj dzień']]) {
    await drawer(h, name);
    await expect(panel(h).getByRole('button', { name: next, exact: true })).toBeVisible();
  }
  await go(h, 'Nowości');
  await expect(button(h, 'Co ma przychodzić')).toBeVisible();
});

test('G-JA-01 punkty: na co stać, album z tym, co znane, droga do całej historii', async (h) => {
  await become(h, 0);
  await expect(panel(h).getByRole('heading', { name: 'Stać Cię na' })).toBeVisible();
  await expect(panel(h).getByText('7 z 12')).toBeVisible();
  await expect(panel(h).getByRole('button', { name: /, odkryte$/ }).first()).toBeAttached();
  await open(h, 'Rozłóż cały album');
  await expect(panel(h).getByRole('button', { name: /, (jeszcze nie)?odkryte$/ })).toHaveCount(12);
  await open(h, /^Croissant do kawy gratis/);
  await expect(h.page.getByRole('dialog').last()).toContainText('Croissant do kawy');
  await back(h);
  await open(h, /^Cała historia/);
  await screen(h, 'guest.points');
  await back(h);
});

test('G-JA-02 W-03 imię zmienia się po zapisie i zostaje po zamknięciu', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await open(h, 'Twoje dane: Ola');
  const name = h.page.getByRole('textbox', { name: 'Imię' });
  await name.fill('Zo');
  await expect(h.page.getByRole('img', { name: 'zmienione' })).toBeVisible();
  await open(h, 'Cofnij zmiany');
  await expect(name).toHaveValue('Ola');
  await name.fill('Zośka');
  await open(h, 'Zapisz zmiany');
  await expect(h.page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
  await back(h);
  await expect(button(h, 'Twoje dane: Zośka')).toBeVisible();
  await h.restart('cold');
  await goToMe(h);
  await go(h, 'Ustawienia');
  await expect(button(h, 'Twoje dane: Zośka')).toBeVisible();
});

test('W-02 odmowa zapisu imienia nie udaje sukcesu', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await open(h, 'Twoje dane: Ola');
  await faults(h, { 'profile.update': { code: 'server' } });
  await h.page.getByRole('textbox', { name: 'Imię' }).fill('Zośka');
  await open(h, 'Zapisz zmiany');
  await h.wait(700);
  await expect(h.page.getByRole('textbox', { name: 'Imię' })).toHaveValue('Zośka');
  await expect(h.page.locator('.me-savebar')).not.toContainText('Zapisane');
  await expect(h.page.locator('.me-savebar')).toContainText(/Spróbuj|Jeszcze raz|Nie udało/);
});

test('G-JA-02 W-09 szybkie stukanie w zainteresowania: liczy się ostatni stan, zostaje po zamknięciu', async (h) => {
  const likes = async () => { await go(h, 'Ustawienia'); await open(h, /^Twoje dane: /, /^Co lubisz/); await screen(h, 'guest.interests'); };
  await become(h, 1);
  await likes();
  await faults(h, { 'profile.update': { delayMs: 300 } });
  const chip = (name) => h.page.getByRole('checkbox', { name });
  for (const name of ['Kawa', 'Kino', 'Kawa', 'Winyle', 'Kluby', 'Kluby']) {
    await chip(name).evaluate((one) => one.scrollIntoView({ block: 'center' }));
    await h.tap(chip(name));
  }
  await h.wait(1500);
  for (const [name, on] of [['Kawa', false], ['Kino', true], ['Winyle', true], ['Kluby', false]]) await expect(chip(name)).toBeChecked({ checked: on });
  await h.restart('cold');
  await goToMe(h);
  await likes();
  await expect(chip('Kino')).toBeChecked();
  await expect(chip('Kawa')).not.toBeChecked();
});

test('G-JA-03 zapisane: usunięcie da się cofnąć w tym samym miejscu, dotknięcie otwiera lokal', async (h) => {
  await become(h, 0);
  await go(h, 'Zapisane');
  const off = panel(h).getByRole('button', { name: 'Usuń z zapisanych: Knotek' });
  await h.tap(off);
  await open(h, 'Cofnij: Knotek');
  await expect(off).toBeVisible();
  await h.tap(off);
  await expect(button(h, 'Cofnij: Knotek')).toBeVisible();
  await go(h, 'Punkty');
  await go(h, 'Zapisane');
  await expect(off).toHaveCount(0);
  await h.tap(panel(h).getByRole('button', { name: /^Łomot/ }).first());
  await screen(h, 'guest.venue');
  await back(h);
  await expect(part(h, 'Zapisane')).toHaveAttribute('aria-checked', 'true');
});

test('W-05 brak sieci w zapisanych i powrót', async (h) => {
  await become(h, 0);
  await faults(h, { 'saves.list': { code: 'offline' }, 'follows.list': { code: 'offline' } });
  await go(h, 'Zapisane');
  // What is not known is not „0”.
  await expect(panel(h).getByRole('radio', { name: 'Obserwujesz', exact: true })).toBeVisible();
  await expect(panel(h).getByText(/sieci|internetu/i).first()).toBeVisible();
  await faults(h, {});
  // The app also asks again by itself, so the button may be gone before the finger lands.
  await open(h, 'Jeszcze raz').catch(() => {});
  await expect(panel(h).getByRole('button', { name: /^Knotek/ }).first()).toBeVisible();
});

test('G-JA-03 obserwowane: dzwonek przy każdym, przestać da się cofnąć, ekipę zaprasza się stąd', async (h) => {
  await become(h, 0);
  await go(h, 'Zapisane');
  await drawer(h, 'Obserwujesz');
  const bell = panel(h).getByRole('button', { name: 'Powiadamiaj o nowościach: Siorb' });
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  await h.tap(bell);
  await expect(bell).toHaveAttribute('aria-pressed', 'true');
  await open(h, 'Przestań obserwować: Żarko', 'Cofnij: Żarko');
  await expect(button(h, 'Przestań obserwować: Żarko')).toBeVisible();
  await open(h, 'Zaproś ekipę do: Siorb');
  await expect(h.page.getByRole('dialog').last()).toContainText('Siorb');
});

test('G-JA-04 wylogowanie bez sieci czyści telefon', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await faults(h, Object.fromEntries(['auth.signOut', 'session.get', 'push.unregister'].map((name) => [name, { code: 'offline' }])));
  await open(h, 'Wyloguj');
  await expect(h.page.getByText('Wylogować?')).toBeVisible();
  await h.wait(500);
  await open(h, 'Wyloguj');
  await expect(h.page.getByText('Wylogować?')).toHaveCount(0);
  await expect(h.page.getByText('pokaz@tapi.app')).toHaveCount(0);
  await faults(h, {});
  await h.restart('cold');
  await goToMe(h);
  await expect(signIn(h)).toBeVisible();
  await expect.poll(() => h.calls('notify.clear').length).toBeGreaterThan(0);
  expect(h.calls('notify.cancel').length).toBeGreaterThan(0);
  expect(JSON.stringify(h.memory.vault)).not.toContain('pokaz@');
});

test('G-JA-05 do firmy i do panelu wchodzi się z ustawień', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await expect(panel(h).getByRole('heading', { name: 'Twoja firma' })).toBeVisible();
  await open(h, /^Zmień świat/);
  await expect(button(h, /^Panel TAPI/)).toBeVisible();
  await open(h, /^Twoja firma/);
  await expect(h.page.locator('[data-world="biz"]').first()).toBeAttached();
});

test('G-JA-05 gość nie widzi firmy ani panelu', async (h) => {
  await become(h, 1);
  await go(h, 'Ustawienia');
  await expect(panel(h).getByRole('heading', { name: 'Twoja firma' })).toHaveCount(0);
  await open(h, /^Zmień świat/);
  await expect(button(h, /^Miasto/)).toBeVisible();
  await expect(button(h, /^Panel TAPI/)).toHaveCount(0);
  await expect(button(h, /^Twoja firma/)).toHaveCount(0);
});

test('W-27 zablokowane konto: powód, własne dane i usunięcie', async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, { blocked: { reason: 'spam', text: 'Trzy razy ta sama reklama w opiniach.', at: '2026-12-20T10:00:00.000Z' } });
  await expect(panel(h).getByText('Trzy razy ta sama reklama')).toBeVisible();
  await go(h, 'Zapisane');
  await expect(panel(h).locator('.me-drawers')).toHaveCount(0);
  await go(h, 'Ustawienia');
  await expect(button(h, 'Usuń konto')).toBeVisible();
  await open(h, /^Kto Cię widzi/);
  await expect(h.page.locator('[data-screen="guest.privacy"]').getByRole('switch')).toHaveCount(0);
  await back(h);
  await open(h, /^Konto i bezpieczeństwo/);
  await expect(button(h, 'Pobierz')).toBeVisible();
});

const leaving = () => ({ deletion: { requestedAt: new Date().toISOString(), dueAt: new Date(Date.now() + 20 * 864e5).toISOString() } });
test('G-USTAWIENIA-01 konto czeka na usunięcie: data w panelu i powrót jednym ruchem', async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, leaving(), { kind: 'account_deletion', open: true, at: new Date().toISOString() });
  await expect(panel(h).getByRole('heading', { name: /^Konto zniknie najpóźniej/ })).toBeVisible();
  await open(h, 'Zostaję');
  await expect(panel(h).getByRole('heading', { name: /^Konto zniknie/ })).toHaveCount(0);
});

test('G-USTAWIENIA-01 usuwanie już ruszyło: odmowa mówi prawdę', async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, leaving());
  await open(h, 'Zostaję');
  await expect(h.page.getByText(/już się zaczęło/)).toBeVisible();
  await expect(button(h, 'Zostaję')).toBeVisible();
});

test('G-JA-03 kolekcja: nazwa, dwa miejsca, zostaje po zamknięciu, usunięcie da się cofnąć', async (h) => {
  const lists = async () => { await go(h, 'Zapisane'); await drawer(h, 'Kolekcje'); };
  await become(h, 0);
  await lists();
  await open(h, 'Nowa kolekcja');
  await h.page.getByRole('textbox').last().fill('Randka bez planu');
  await open(h, 'Utwórz', 'Dodaj Knotek', 'Dodaj Łomot', 'Wyjmij Łomot', 'Dodaj Łomot');
  await h.wait(600);
  await h.restart('cold');
  await goToMe(h);
  await lists();
  await open(h, /^Randka bez planu\s*2 miejsca/, 'Zmień nazwę: Randka bez planu');
  await h.page.getByRole('textbox').last().fill('Na deszcz');
  await open(h, 'Zapisz');
  await expect(panel(h).getByRole('heading', { name: 'Na deszcz' })).toBeVisible();
  await open(h, 'Usuń kolekcję Na deszcz');
  await expect(button(h, /^Na deszcz/)).toHaveCount(0);
  await open(h, 'Cofnij');
  await expect(button(h, /^Na deszcz\s*2 miejsca/)).toBeVisible();
});

for (const [width, height, locale, theme, letters] of [[320, 640, 'it', 'light', 'normal'], [360, 740, 'pl', 'dark', 'huge'], [430, 932, 'en', 'light', 'normal']]) {
  test(`W-11 W-12 W-18 ${width} px, ${locale}, ${theme}, litery ${letters}: nic nie wystaje, wszystko da się trafić palcem`, { width, height, locale, theme, reducedMotion: true, storage: { 'shell.letters': letters } }, async (h) => {
    await become(h, 0, locale);
    for (let i = 0; i < 4; i++) {
      await h.tap(panel(h).locator('.k-pasek').first().getByRole('radio').nth(i));
      await h.wait(700);
      expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const wide = await panel(h).locator('.pan-page').evaluate((page) => page.scrollWidth - page.clientWidth);
      expect(wide).toBeLessThanOrEqual(0);
      const small = await panel(h).locator('.pan-page').locator('button, [role=radio], [role=switch]').evaluateAll((all) => all
        .filter((one) => one.getClientRects().length)
        .filter((one) => { const { height: own } = one.getBoundingClientRect(); const { top, bottom } = getComputedStyle(one, '::after'); return own + Math.max(0, -parseFloat(top) || 0) + Math.max(0, -parseFloat(bottom) || 0) < 44; })
        .map((one) => `${one.className}: ${one.getAttribute('aria-label') ?? one.textContent}`));
      expect(small).toEqual([]);
    }
  });
}
