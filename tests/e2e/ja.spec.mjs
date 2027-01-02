import { expect, test } from './harness.mjs';
import { back, become, board, button, decide, drawer, faults, go, goToMe, home, open, panel, room, rooms, screen, signIn } from './ja/konto.mjs';

test('G-JA-01 bez konta: jedno zdanie, jedno wejście, a nagrody, noc, język i firma działają od razu', async (h) => {
  await goToMe(h);
  await expect(signIn(h)).toHaveCount(1);
  // The rewards of this town are real, and nobody is told he lacks points before he has any.
  await expect(board(h).getByRole('button', { name: /^Nagrody \d+ do zdobycia/ })).toBeVisible();
  await go(h, 'Nagrody');
  await expect(room(h).locator('.sh-card').first()).toBeVisible();
  await expect(room(h)).not.toContainText(/brakuje/i);
  await home(h);
  // Nothing that needs an account pretends to be here.
  for (const name of [/^Zapisane/, /^Album/, /^Kupony/]) await expect(board(h).getByRole('button', { name })).toHaveCount(0);
  await h.tap(board(h).getByRole('switch', { name: 'Noc' }));
  await expect.poll(() => h.page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await expect(board(h).getByRole('switch', { name: 'Noc' })).toBeChecked();
  await expect(board(h).getByRole('button', { name: /^Mam lokal/ })).toBeVisible();
  await go(h, 'Ustawienia');
  await expect(panel(h).getByRole('radio', { name: 'Italiano' })).toBeVisible();
  await expect(button(h, 'Usuń konto')).toHaveCount(0);
  await expect(button(h, /^Konto i bezpieczeństwo/)).toHaveCount(0);
  await home(h);
  await h.tap(signIn(h));
  await expect(h.page.locator('.wej, [role=dialog]').last()).toContainText(/e-mail/i);
});

const SKOCZOW = { id: 'pl-skoczow', name: { pl: 'Skoczów', en: '', it: '' }, country: 'PL', region: { pl: 'śląskie', en: 'Silesia', it: 'Slesia' }, lat: 49.8, lng: 18.79, timezone: 'Europe/Warsaw', people: 14000 };
test('G-JA-01 miejscowość bez lokali: żadnych obietnic punktów, jedna kartka prowadzi do lokali, na które czekamy', { sample: false, storage: { 'api.town.demo': { town: SKOCZOW, source: 'typed', recent: [] } } }, async (h) => {
  await become(h, 1);
  const card = board(h).getByRole('button', { name: /^Skoczów: dopiero zaczynamy/ });
  await expect(card).toContainText('Wskaż lokal, na który czekasz');
  await expect(board(h)).not.toContainText(/100 punktów|na razie pusto/i);
  await h.tap(card);
  await screen(h, 'guest.city');
  await expect(h.page.locator('#invite')).toBeInViewport({ timeout: 6000 });
});

// As on a phone: without the history that tests give to the first account.
test('G-JA-01 nowe konto jest puste, a każda pustka ma jeden następny krok', { sample: false }, async (h) => {
  await become(h, 1);
  await expect(board(h).getByRole('button', { name: /^Album 12 do odkrycia/ })).toBeVisible();
  // Nothing is ahead and there is no day to put on a postcard, so the first card says where to begin; the one after it asks.
  await expect(board(h).locator('.ty-slip').first()).toHaveAccessibleName(/^Zacznij tutaj/);
  await expect(board(h).locator('.ty-slip')).toHaveCount(2);
  await expect(board(h).getByRole('button', { name: /^Zacznij tutaj/ })).toBeVisible();
  await go(h, 'Nagrody');
  await expect(room(h)).toContainText('Do pierwszej nagrody brakuje');
  await go(h, 'Zapisane');
  await expect(panel(h).getByRole('button', { name: 'Znajdź miejsce', exact: true })).toBeVisible();
  // A tab or a row with nothing behind it is not there.
  await expect(room(h).getByRole('radio')).toHaveCount(0);
  await expect(room(h).getByText('Obserwujesz')).toHaveCount(0);
  await drawer(h, 'Kolekcje');
  await expect(panel(h).getByRole('button', { name: 'Nowa kolekcja' })).toBeVisible();
  await go(h, 'Kupony i stoliki');
  await expect(room(h).getByRole('heading', { name: 'Minione' })).toHaveCount(0);
  await h.tap(panel(h).getByRole('button', { name: 'Zobacz nagrody', exact: true }));
  await expect(board(h)).toHaveAttribute('data-open', 'rewards');
  await go(h, 'Nowości');
  await expect(button(h, 'Co ma przychodzić')).toBeVisible();
  await home(h);
  await h.tap(board(h).getByRole('button', { name: /^Zacznij tutaj/ }));
  await screen(h, 'guest.tap');
});

test('G-JA-01 punkty: na co stać, album z tym, co znane, a pod liczbą poziom, sposoby i cała historia', async (h) => {
  await become(h, 0);
  await expect(board(h).getByRole('button', { name: /^Album 7 z 12 miejsc/ })).toBeVisible();
  await go(h, 'Album');
  await expect(room(h).getByRole('button', { name: /, (jeszcze nie)?odkryte$/ })).toHaveCount(12);
  await go(h, 'Nagrody');
  await expect(room(h)).toContainText(/Stać Cię na \d+ nagr/);
  const one = room(h).locator('.sh-card').first();
  const name = (await one.getAttribute('aria-label')).split(',')[0];
  await h.tap(one);
  await screen(h, 'guest.reward');
  await expect(h.page.locator('[data-screen="guest.reward"]')).toContainText(name);
  // A place that is shut at this hour shows itself instead.
  await expect(button(h, /^(Biorę za \d+|Zobacz lokal)/)).toBeVisible();
  await back(h);
  // The number leads to one page that answers all: the level, what it is for, how points come, where they came from.
  await home(h);
  await h.tap(board(h).getByRole('button', { name: /^790 punktów do wydania/ }));
  await expect(room(h).getByRole('heading', { name: '790 punktów do wydania' })).toBeVisible();
  await expect(room(h)).toContainText('Poziom Bywalec');
  await expect(room(h)).toContainText('Do poziomu Odkrywca brakuje 10 pkt');
  await open(h, 'Wszystkie poziomy');
  await expect(room(h).locator('.me-ladder > [aria-current]')).toContainText('Bywalec');
  await expect(room(h).getByRole('heading', { name: 'Jak zdobywasz punkty' })).toBeVisible();
  const history = room(h).getByRole('list', { name: 'Historia' });
  await expect(history.locator('.wiersz').first()).toBeVisible();
  // One visit is one row, whatever it was counted from.
  await expect(history.getByText(/^Pierwsza wizyta/).first()).toBeAttached();
  await expect(history).not.toContainText('Pierwsza wizyta, wizyta');
});

test('G-JA-01 dolne menu stoi na „Profil” na ekranach z Profilu, a jego dotknięcie wraca na początek', async (h) => {
  const lit = () => h.page.locator('nav [aria-current]').getAttribute('aria-label').then((name) => name ?? h.page.locator('nav [aria-current]').innerText());
  await become(h, 0);
  await expect.poll(lit).toMatch(/Profil/);
  await go(h, 'Kupony i stoliki');
  await h.tap(room(h).locator('.wiersz').first());
  await screen(h, 'guest.booking');
  await expect.poll(lit).toMatch(/Profil/);
  await expect(h.page.locator('[data-screen="guest.booking"] .k-back')).toHaveAttribute('aria-label', 'Wróć');
  await h.tap(h.page.locator('nav').getByRole('button', { name: /Profil/ }));
  await expect(h.page.locator('[data-screen="guest.booking"]')).toHaveCount(0);
  await expect(panel(h)).toBeVisible();
});

/** „Zapisane” at the field: the server has answered. */
const keptAt = (h, label) => h.page.locator('.pr-one', { has: h.page.getByRole('textbox', { name: label, exact: true }) }).getByText('Zapisane');

test('G-JA-02 W-03 imię zapisuje się samo i zostaje po zamknięciu', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await open(h, 'Twój profil: Ola');
  await screen(h, 'guest.profile');
  const name = h.page.getByRole('textbox', { name: 'Imię' });
  await name.fill('Zośka');
  await expect(keptAt(h, 'Imię')).toBeVisible();
  await expect(h.page.locator('.pr-card b')).toHaveText('Zośka');
  await back(h);
  await expect(button(h, 'Twój profil: Zośka')).toBeVisible();
  await h.restart('cold');
  await goToMe(h);
  await go(h, 'Ustawienia');
  await expect(button(h, 'Twój profil: Zośka')).toBeVisible();
});

test('W-02 odmowa zapisu imienia nie udaje sukcesu, a pustego nie wysyła', async (h) => {
  await become(h, 0);
  await go(h, 'Ustawienia');
  await open(h, 'Twój profil: Ola');
  await faults(h, { 'profile.update': { code: 'server' } });
  const name = h.page.getByRole('textbox', { name: 'Imię' });
  await name.fill('Zośka');
  const line = h.page.locator('.pr-one', { has: name });
  await expect(line.getByRole('alert')).toBeVisible();
  await expect(name).toHaveValue('Zośka');
  await expect(line.getByText('Zapisane')).toHaveCount(0);
  await faults(h, {});
  await name.fill('');
  await name.blur();
  await expect(line.getByRole('alert')).toBeVisible();
  await name.fill('Zofia');
  await expect(keptAt(h, 'Imię')).toBeVisible();
});

test('G-JA-02 W-09 szybkie stukanie w zainteresowania: liczy się ostatni stan, zostaje po zamknięciu', { sample: false }, async (h) => {
  const likes = async () => {
    await go(h, 'Ustawienia');
    await open(h, /^Twój profil: /);
    // The card on the tab underneath asks about the same.
    const row = h.page.locator('[data-screen="guest.profile"]').getByRole('button', { name: /^Co lubisz/ });
    await row.evaluate((one) => one.scrollIntoView({ block: 'center' }));
    await h.tap(row);
    await screen(h, 'guest.interests');
  };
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
  await go(h, 'Zapisane');
  await expect(off).toHaveCount(0);
  await h.tap(panel(h).getByRole('button', { name: /^Łomot/ }).first());
  await screen(h, 'guest.venue');
  await back(h);
  await expect(board(h)).toHaveAttribute('data-open', 'saved');
});

test('W-05 brak sieci w zapisanych i powrót', async (h) => {
  await h.page.waitForSelector('.demo-mark');
  // The board asks for the same list, so the network has to be gone before the panel opens.
  await faults(h, { 'saves.list': { code: 'offline' }, 'follows.list': { code: 'offline' } });
  await become(h, 0);
  await go(h, 'Zapisane');
  // What is not known is not „0”.
  await expect(room(h).getByText(/^(Obserwujesz|Wszystko)/)).toHaveCount(0);
  await expect(panel(h).getByText(/sieci|internetu/i).first()).toBeVisible();
  await faults(h, {});
  // The app also asks again by itself, so the button may be gone before the finger lands.
  await open(h, 'Jeszcze raz').catch(() => {});
  await expect(panel(h).getByRole('button', { name: /^Knotek/ }).first()).toBeVisible();
});

test('G-JA-03 obserwowane: dzwonek przy każdym, przestać da się cofnąć, znajomych zaprasza się stąd', async (h) => {
  await become(h, 0);
  await go(h, 'Zapisane');
  await drawer(h, 'Obserwujesz');
  const bell = panel(h).getByRole('button', { name: 'Powiadamiaj o nowościach: Siorb' });
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  await h.tap(bell);
  await expect(bell).toHaveAttribute('aria-pressed', 'true');
  await open(h, 'Przestań obserwować: Żarko', 'Cofnij: Żarko');
  await expect(button(h, 'Przestań obserwować: Żarko')).toBeVisible();
  await open(h, 'Zaproś znajomych do: Siorb');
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
  await open(h, /^Zmień świat/);
  await expect(button(h, /^Panel TAPI/)).toBeVisible();
  await open(h, /^Twoja firma/);
  await expect(h.page.locator('[data-world="biz"]').first()).toBeAttached();
});

test('G-JA-05 gość nie widzi firmy ani panelu', { sample: false }, async (h) => {
  await become(h, 1);
  await go(h, 'Ustawienia');
  await open(h, /^Zmień świat/);
  await expect(button(h, /^Miasto/)).toBeVisible();
  await expect(button(h, /^Panel TAPI/)).toHaveCount(0);
  await expect(button(h, /^Twoja firma/)).toHaveCount(0);
});

test('W-27 zablokowane konto: powód, własne dane i usunięcie', { sample: false }, async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, { blocked: { reason: 'spam', text: 'Trzy razy ta sama reklama w opiniach.', at: '2026-12-20T10:00:00.000Z' } });
  await expect(panel(h).getByText('Trzy razy ta sama reklama')).toBeVisible();
  await expect(board(h).locator('.ty-tile')).toHaveCount(0);
  await go(h, 'Ustawienia');
  await expect(button(h, 'Usuń konto')).toBeVisible();
  await open(h, /^Kto Cię widzi/);
  await expect(h.page.locator('[data-screen="guest.privacy"]').getByRole('switch')).toHaveCount(0);
  await back(h);
  await open(h, /^Konto i bezpieczeństwo/);
  await expect(button(h, 'Pobierz')).toBeVisible();
});

const leaving = () => ({ deletion: { requestedAt: new Date().toISOString(), dueAt: new Date(Date.now() + 20 * 864e5).toISOString() } });
test('G-USTAWIENIA-01 konto czeka na usunięcie: data w panelu i powrót jednym ruchem', { sample: false }, async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, leaving(), { kind: 'account_deletion', open: true, at: new Date().toISOString() });
  await expect(panel(h).getByRole('heading', { name: /^Konto zniknie najpóźniej/ })).toBeVisible();
  await open(h, 'Zostaję');
  await expect(panel(h).getByRole('heading', { name: /^Konto zniknie/ })).toHaveCount(0);
});

test('G-USTAWIENIA-01 usuwanie już ruszyło: odmowa mówi prawdę', { sample: false }, async (h) => {
  await become(h, 1);
  await h.wait(800);
  await decide(h, leaving());
  await open(h, 'Zostaję');
  await expect(h.page.getByText(/już się zaczęło/)).toBeVisible();
  await expect(button(h, 'Zostaję')).toBeVisible();
});

test('G-JA-03 kolekcja: nazwa, dwa miejsca, zostaje po zamknięciu, usunięcie da się cofnąć', async (h) => {
  const lists = async () => { await go(h, 'Zapisane'); await open(h, /^Kolekcje/); };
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

test('G-JA-01 pokój łapie się w połowie, wraca na swoje miejsce, a przewijanie go nie zamyka', async (h) => {
  await become(h, 0);
  await go(h, 'Album');
  const hand = await h.finger({ x: 195, y: 300 });
  await hand.move(0, 170, 160);
  expect(await room(h).evaluate((one) => one.style.clipPath)).toMatch(/^path/);
  await hand.move(0, -200, 160);
  await hand.up();
  await expect.poll(() => room(h).evaluate((one) => one.style.clipPath)).toBe('');
  await h.drag({ x: 195, y: 300 }, [0, 260], { ms: 160 });
  await expect(room(h)).toHaveCount(0);
  await expect(panel(h)).toBeVisible();
  await go(h, 'Ustawienia');
  await h.drag({ x: 195, y: 600 }, [0, -300], { ms: 200 });
  await h.wait(600);
  await h.drag({ x: 195, y: 300 }, [0, 90], { ms: 200 });
  await h.wait(600);
  await expect(room(h)).toHaveCount(1);
  await h.emit('back', {});
  await expect(room(h)).toHaveCount(0);
  await expect(panel(h)).toBeVisible();
});

test('G-JA-01 z szukania prosto do pokoju, a powrót zostawia na wierszu, do którego pokój należy', async (h) => {
  await become(h, 0);
  await h.emit('back', {});
  await expect(panel(h)).toHaveCount(0);
  await h.tap(h.page.getByRole('button', { name: 'Szukaj', exact: true }));
  await h.page.getByRole('searchbox').fill('język');
  await h.tap(h.page.getByRole('button', { name: /^Język/ }).first());
  await expect(board(h)).toHaveAttribute('data-open', 'settings');
  await home(h);
  const [row, nav] = [await board(h).getByRole('button', { name: /^Ustawienia/ }).boundingBox(), await h.page.locator('nav').boundingBox()];
  expect(row.y).toBeGreaterThan(80);
  expect(row.y + row.height).toBeLessThan(nav.y);
});

test('G-JA-01 teraz: najbliższa rzecz pierwsza, palec i kropki prowadzą do następnej, każda otwiera swój ekran', async (h) => {
  await become(h, 0);
  const row = board(h).locator('.ty-slips');
  const slip = (name) => row.getByRole('button', { name });
  const left = () => row.evaluate((one) => one.scrollLeft);
  await expect(row.locator('.ty-slip').first()).toContainText('Twój stolik');
  await expect(slip(/^Kartka z dnia/)).toHaveCount(1);
  await h.wait(600);
  await h.tap(board(h).getByRole('button', { name: 'Pokaż następne: Kartka z dnia' }));
  await expect.poll(left).toBeGreaterThan(200);
  await expect(board(h).getByRole('button', { name: 'Pokaż następne: Kartka z dnia' })).toHaveCount(0);
  await expect(board(h).getByRole('button', { name: /^Pokaż następne/ })).toBeVisible();
  await h.wait(500);
  const at = await row.boundingBox();
  await h.drag({ x: 120, y: at.y + 50 }, [220, 0], { ms: 160 });
  await expect.poll(left).toBeLessThan(5);
  // A sideways finger turns the row and never the panel.
  await expect(panel(h)).toBeVisible();
  await h.wait(500);
  await h.tap(slip(/^Twój stolik/));
  await screen(h, 'guest.booking');
  await back(h);
});

test('G-JA-01 cały Profil bez sieci: żadnych zmyślonych liczb, zdanie zamiast punktów, ustawienia działają', async (h) => {
  await become(h, 0);
  // Gone before the app starts, so that nothing at all is known yet.
  await h.page.addInitScript(() => { globalThis.__tapiFaults = { '*': { code: 'offline' }, 'session.get': {} }; });
  await h.restart('cold');
  await goToMe(h);
  await expect(board(h).getByText('Nie ma sieci. Punkty pokażą się, gdy wróci.')).toBeVisible();
  await expect(board(h).locator('.ty-tile')).toHaveCount(4);
  await expect(board(h).locator('.ty-tile small')).toHaveCount(0);
  await go(h, 'Kupony i stoliki');
  // One sentence for both lists, and one way to ask again.
  await expect(room(h).getByRole('button', { name: 'Jeszcze raz' })).toHaveCount(1);
  await go(h, 'Ustawienia');
  await expect(panel(h).getByRole('radio', { name: 'Noc' })).toBeVisible();
  await home(h);
  await faults(h, {});
  await expect(board(h).getByRole('button', { name: /^790 punktów/ })).toBeVisible({ timeout: 40_000 });
});

for (const [width, height, locale, theme, letters] of [[320, 640, 'it', 'light', 'normal'], [360, 740, 'pl', 'dark', 'huge'], [430, 932, 'en', 'light', 'normal']]) {
  test(`W-11 W-12 W-18 ${width} px, ${locale}, ${theme}, litery ${letters}: nic nie wystaje, wszystko da się trafić palcem`, { width, height, locale, theme, reducedMotion: true, storage: { 'shell.letters': letters } }, async (h) => {
    await become(h, 0, locale);
    for (const id of [null, ...rooms]) {
      if (id) await go(h, id);
      await h.wait(500);
      const page = panel(h).locator(id ? '.ty-room-page' : '.ty-page');
      expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const wide = await page.evaluate((page) => page.scrollWidth - page.clientWidth);
      expect(wide).toBeLessThanOrEqual(0);
      const small = await page.locator('button, [role=radio], [role=switch]').evaluateAll((all) => all
        .filter((one) => one.getClientRects().length)
        .filter((one) => { const { height: own } = one.getBoundingClientRect(); const { top, bottom } = getComputedStyle(one, '::after'); return own + Math.max(0, -parseFloat(top) || 0) + Math.max(0, -parseFloat(bottom) || 0) < 44; })
        .map((one) => `${one.className}: ${one.getAttribute('aria-label') ?? one.textContent}`));
      expect(small).toEqual([]);
    }
  });
}
