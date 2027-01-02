import { expect, test } from './harness.mjs';
import { phone, signIn } from './ekipa/lib.mjs';

const city = { now: '2027-01-05T13:00:00Z', boot: { start: 'recovered' } };
const field = (h) => h.page.getByRole('searchbox');
/** The sheet on top. */
const sheet = (h) => h.page.getByRole('dialog').last();
const button = (h, name, exact = false) => sheet(h).getByRole('button', { name, exact });
const pictures = (h) => sheet(h).locator('.q-row');
const line = (h) => sheet(h).getByText(/^\d+ wynik/);
const number = async (at) => Number.parseInt((await at.textContent()).replace(/\D+/, ''), 10);
async function open(h) {
  await h.tap(h.page.getByRole('button', { name: 'Szukaj', exact: true }));
  await expect(field(h)).toBeVisible();
}
async function filters(h) {
  await open(h);
  await h.tap(button(h, 'Filtruj i sortuj'));
  await expect(sheet(h).getByRole('heading', { name: 'Filtry' })).toBeVisible();
  await expect(button(h, /^Pokaż \d/)).toBeVisible();
  // The sheet is still on its way up: a finger waits until it stands.
  await h.wait(500);
}

test('G-SZUKAJ-01 pusty ekran: cztery pytania, plan i prawdziwe rodzaje; dotknięcie prowadzi na siatkę z filtrem', city, async (h) => {
  await open(h);
  for (const name of ['Otwarte teraz', 'Coś z nagrodą', 'Tanio i blisko', 'Stolik na wieczór', /^Ułóż mi plan/, 'Jedzenie', 'Kawa']) await expect(button(h, name)).toBeVisible();
  await h.tap(button(h, 'Coś z nagrodą'));
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Wyłącz: Z nagrodą' })).toBeVisible();
});

test('G-SZUKAJ-01 filtry: zdanie mówi, co jest włączone, a liczba na guziku zgadza się z listą', city, async (h) => {
  await filters(h);
  await expect(sheet(h).getByText('Wszystkie miejsca, najpierw polecane.')).toBeVisible();
  const all = await number(button(h, /^Pokaż \d/));
  await h.tap(button(h, 'Z nagrodą', true));
  await expect(button(h, 'Z nagrodą', true)).toHaveAttribute('aria-pressed', 'true');
  await h.tap(sheet(h).getByRole('radio', { name: 'Rodzaj' }));
  const kinds = sheet(h).locator('.f-kinds button');
  expect(await kinds.count()).toBeGreaterThan(3);
  await h.tap(button(h, 'Jedzenie', true));
  await expect(sheet(h).getByText('Jedzenie, z nagrodą.')).toBeVisible();
  await h.wait(500);
  const said = await number(button(h, /^Pokaż \d/));
  expect(said).toBeGreaterThan(0);
  expect(said).toBeLessThan(all);
  await h.tap(button(h, /^Pokaż \d/));
  await expect(line(h)).toBeVisible();
  expect(await number(line(h))).toBe(said);
  await expect(pictures(h)).toHaveCount(said);
});

test('G-SZUKAJ-01 filtry: kolejność, cena, ocena i dzielnica trafiają do zdania, a „Wyczyść” zdejmuje wszystko', city, async (h) => {
  await filters(h);
  const go = async (stage, name) => {
    await h.tap(sheet(h).getByRole('radio', { name: stage, exact: true }));
    await h.wait(500);
    await h.tap(name);
  };
  await go('Kolejność', sheet(h).getByRole('radio', { name: 'Najtańsze' }));
  await expect(sheet(h).getByText('Lokale bez cen na końcu.')).toBeVisible();
  await go('Cena i ocena', sheet(h).getByRole('radio', { name: 'Średnio' }));
  await h.tap(sheet(h).getByRole('radio', { name: 'Od 4,5' }));
  await expect(sheet(h).getByText('Przy tym wyborze znikają lokale bez opinii.')).toBeVisible();
  await go('Gdzie', button(h, /^Kazimierz/));
  await expect(sheet(h).getByText('Najwyżej ••, ocena od 4,5, Kazimierz, najpierw najtańsze.')).toBeVisible();
  await h.tap(button(h, 'Wyczyść'));
  await expect(sheet(h).getByText('Wszystkie miejsca, najpierw polecane.')).toBeVisible();
});

test('G-SZUKAJ-01 tarcza godzin: „otwarte o 20:00”, wraca do teraz, a miniona godzina nie udaje jutra', city, async (h) => {
  await filters(h);
  const dial = sheet(h).getByRole('slider', { name: 'O której ma być otwarte' });
  await dial.focus();
  for (let i = 0; i < 12; i++) await h.page.keyboard.press('ArrowRight');
  await expect(sheet(h).getByText('Otwarte o 20:00.')).toBeVisible();
  await h.tap(button(h, 'Otwarte', true));
  await expect(sheet(h).getByText('Otwarte teraz.')).toBeVisible();
  await expect(dial).toHaveAttribute('aria-valuetext', /14:00/);
  await dial.focus();
  await h.page.keyboard.press('ArrowLeft');
  await expect(sheet(h).getByText('Ta godzina już dziś minęła')).toBeVisible();
});

test('G-SZUKAJ-01 nic nie pasuje: guzik mówi to wprost i nie zamyka filtrów', city, async (h) => {
  await filters(h);
  await h.tap(button(h, 'Z nagrodą', true));
  await h.tap(button(h, 'Stolik online', true));
  await h.tap(button(h, 'Wydarzenia', true));
  await h.tap(sheet(h).getByRole('radio', { name: 'Rodzaj' }));
  await h.tap(button(h, 'Słodkie', true));
  await h.tap(sheet(h).getByRole('radio', { name: 'Gdzie' }));
  await h.tap(button(h, /^Stare Miasto/));
  const none = button(h, 'Nic nie pasuje, zdejmij coś');
  await expect(none).toHaveAttribute('aria-disabled', 'true');
  // Switched off, so a careful tool will not touch it: the finger does.
  await none.dispatchEvent('click');
  await expect(sheet(h).getByRole('heading', { name: 'Filtry' })).toBeVisible();
});

test('G-SZUKAJ-02 podpowiedzi: „kaw” proponuje kategorię z liczbą miejsc, a dotknięcie zawęża listę', city, async (h) => {
  await open(h);
  await field(h).fill('kaw');
  const hint = sheet(h).getByRole('group', { name: 'Podpowiedzi' }).getByRole('button', { name: /^Kawiarnia.*Kategoria, \d+ miejsc/ });
  await expect(hint).toBeVisible();
  await expect(hint.locator('mark')).toHaveText('Kaw');
  await h.tap(hint);
  await expect(field(h)).toHaveValue('');
  await expect(button(h, 'Zdejmij: kawa')).toBeVisible();
  // The old results stay until the new ones are here.
  const others = () => sheet(h).locator('.q-in').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')).filter((label) => !label.includes('Kawiarnia')));
  await expect.poll(others).toEqual([]);
  expect(await sheet(h).locator('.q-in').count()).toBeGreaterThan(1);
});

test('G-SZUKAJ-02 szybkie pisanie pyta najwyżej dwa razy, „sernik” znajduje danie z ceną', city, async (h) => {
  await open(h);
  await h.page.evaluate(() => {
    globalThis.asked = [];
    globalThis.__tapiFaults = new Proxy({}, { get: (_, key) => void globalThis.asked.push(key) });
  });
  await field(h).pressSequentially('sernik', { delay: 60 });
  await expect(button(h, /^Zorzyk, Sernik.*zł/)).toBeVisible();
  expect(await h.page.evaluate(() => globalThis.asked.filter((one) => one === 'venues.list').length)).toBeLessThanOrEqual(2);
  await field(h).fill('zarko');
  await expect(button(h, /^Żarko/)).toBeVisible();
});

test('G-SZUKAJ-02 G-SZUKAJ-03 nic nie ma: zdanie, trzy prawdziwe miejsca i „Wyczyść”', city, async (h) => {
  await open(h);
  await field(h).fill('xyzzy');
  await expect(sheet(h).getByText('Nie znamy „xyzzy”')).toBeVisible();
  await expect(pictures(h)).toHaveCount(3);
  await h.tap(button(h, 'Wyczyść').last());
  await expect(field(h)).toHaveValue('');
  await expect(button(h, 'Coś z nagrodą')).toBeVisible();
});

test('G-SZUKAJ-03 tekst i filtry wracają po obejrzeniu lokalu', city, async (h) => {
  await filters(h);
  await h.tap(button(h, 'Otwarte', true));
  await h.tap(button(h, /^Pokaż \d/));
  await field(h).fill('sernik');
  await h.tap(button(h, /^Zorzyk, Sernik/));
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await h.wait(900);
  await h.tap(h.page.getByRole('button', { name: /^(Zamknij|Wróć)$/ }).last());
  await expect(field(h)).toHaveValue('sernik', { timeout: 6000 });
  await expect(button(h, 'Zdejmij: otwarte teraz')).toBeVisible();
});

test('G-MIASTO-07 „Dlaczego taka kolejność?” odpowiada w środku', city, async (h) => {
  await open(h);
  await field(h).fill('kaw');
  await h.tap(button(h, 'Dlaczego taka kolejność?'));
  await expect(sheet(h).getByText(/reklam/i).last()).toBeVisible();
});

test('G-SZUKAJ-03 obejrzany wynik zostaje w ostatnio szukanych, a „Wyczyść” je zabiera', city, async (h) => {
  await open(h);
  await field(h).fill('zarko');
  await h.tap(button(h, /^Żarko/));
  await expect(h.page.getByRole('dialog')).toHaveCount(0);
  await h.wait(900);
  await h.tap(h.page.getByRole('button', { name: /^(Zamknij|Wróć)$/ }).last());
  await expect(field(h)).toHaveValue('zarko', { timeout: 6000 });
  await field(h).fill('');
  await expect(sheet(h).getByRole('heading', { name: 'Ostatnio' })).toBeVisible();
  await h.tap(button(h, 'zarko', true));
  await expect(field(h)).toHaveValue('zarko');
  await field(h).fill('');
  await h.tap(button(h, 'Wyczyść').first());
  await expect(sheet(h).getByRole('heading', { name: 'Ostatnio' })).toHaveCount(0);
});

test('G-SZUKAJ-03 bez sieci: zdanie i guzik, a gdy sieć wróci, wyniki pojawiają się same', { ...city, allowErrors: true }, async (h) => {
  await open(h);
  await h.page.context().setOffline(true);
  await h.page.evaluate(() => { globalThis.__tapiFaults = { 'venues.list': { code: 'offline' } }; });
  await field(h).fill('zarko');
  await expect(sheet(h).getByText(/sieci|internetu|połączenia/i).first()).toBeVisible();
  await expect(button(h, /ponownie|Odśwież|Jeszcze raz/)).toBeVisible();
  await h.page.context().setOffline(false);
  await h.page.evaluate(() => { globalThis.__tapiFaults = {}; });
  await expect(button(h, /^Żarko/)).toBeVisible();
});

test('G-SZUKAJ-02 lupa znajduje też znajomego, rozmowę, nagrodę i ustawienie', phone, async (h) => {
  await signIn(h);
  const find = async (q) => {
    await h.page.evaluate((text) => window.sheets.open('search', { q: text }), q);
    await h.wait(900);
  };
  const other = (kind) => sheet(h).locator(`[data-other^=${kind}]`);
  await find('zosia');
  await expect(other('friend')).toHaveCount(1);
  await expect(other('talk')).toHaveCount(1);
  await h.emit('back', {});
  await h.wait(500);
  await find('lemoniada');
  await expect(other('offer').first()).toBeVisible();
  await h.emit('back', {});
  await h.wait(500);
  await find('ciemny');
  await expect(other('set').first()).toBeVisible();
  await h.emit('back', {});
  await h.wait(500);
  await find('zosia');
  await h.tap(other('talk'));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.name)).toBe('guest.talk');
});

test('G-SZUKAJ-02 działy aplikacji, danie z ceną i jedna literówka', city, async (h) => {
  await open(h);
  for (const [word, door] of [['kupony', 'Kupony i stoliki'], ['nagroda', 'Sklep z nagrodami'], ['kapsuła', 'Kapsuły czasu'], ['relacje', 'Relacje'], ['wydarzenia', 'Wydarzenia'], ['ranking', 'Ranking'], ['powitanie', 'Powitanie'], ['firma', 'Twoja firma'], ['punkty', 'Punkty i poziom'], ['stolik', 'Kupony i stoliki'], ['mapa', 'Mapa'], ['zdrapka', 'Niespodzianka dnia'], ['awatar', 'Twój awatar'], ['plan na dziś', 'Plan na dziś'], ['otwarte', 'Co jest otwarte o…'], ['wizytówki', 'Wizytówki lokali']]) {
    await field(h).fill(word);
    await expect(pictures(h).or(sheet(h).locator('.q-in')).filter({ hasText: door }).filter({ hasText: 'Dział aplikacji' }).first()).toBeVisible();
  }
  await field(h).fill('zorzk');
  await h.tap(button(h, /^Chodzi o „Zorzyk”/));
  await expect(field(h)).toHaveValue('Zorzyk');
  await expect(pictures(h).first()).toContainText('Zorzyk');
  // „poziom” is a word of the same screen: a tap has to end on it.
  await field(h).fill('poziom');
  await h.tap(pictures(h).or(sheet(h).locator('.q-in')).filter({ hasText: 'Punkty i poziom' }).first());
  await expect(h.page.getByRole('heading', { level: 1, name: 'Punkty' })).toBeVisible();
});
