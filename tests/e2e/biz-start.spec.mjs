import { expect } from './harness.mjs';
import { answered, ask, button, check, faults, press, sent } from './biz-start/phone.mjs';

const fresh = { venue: null, starting: true, before: async (_, demo) => void (await demo.enter('Nowy')) };
const name = (h) => h.page.getByRole('searchbox', { name: 'Nazwa' });
/** Past the page that says what TAPI gives. */
const begin = async (h) => { await press(h, 'Dodaj lokal'); return name(h); };
async function toPin(h) {
  await begin(h);
  await name(h).fill('Baza Kotów');
  await press(h, 'Dodaj');
  await press(h, 'Kawiarnia');
  await h.wait(400);
  await h.page.getByRole('textbox', { name: 'Ulica i numer' }).fill('Józefa 12');
  await press(h, 'Dalej');
  await h.wait(700);
}
const TAPS = (h) => h.page.getByRole('checkbox');

check('B-START-01 B-START-04 cała droga: od nazwy do kolejki, zgody nie są zaznaczone', fresh, async (h) => {
  await toPin(h);
  await press(h, 'Tu są drzwi');
  await h.page.getByText('Od', { exact: true }).last().waitFor();
  await press(h, 'Od: wcześniej');
  await press(h, 'Dalej');
  await expect(button(h, 'Dalej')).toHaveCount(0);
  await expect(h.page.getByRole('button', { name: 'Brakuje telefonu' })).toHaveAttribute('aria-disabled', 'true');
  await h.page.getByRole('textbox', { name: 'Telefon' }).fill('600700800');
  await press(h, 'Dalej');
  // How to check them: a call is chosen already.
  await press(h, 'Dalej');
  for (const box of await TAPS(h).all()) await expect(box).toHaveAttribute('aria-checked', 'false');
  await TAPS(h).nth(0).click();
  await TAPS(h).nth(0).click();
  await expect(TAPS(h).nth(0)).toHaveAttribute('aria-checked', 'false');
  await expect(h.page.getByRole('button', { name: 'Zaznacz oba zdania' })).toHaveAttribute('aria-disabled', 'true');
  await TAPS(h).nth(0).click();
  await TAPS(h).nth(1).click();
  expect((await ask(h, 'biz.venues.mine')).value[0].status).toBe('draft');
  await press(h, 'Wyślij');
  await expect(h.page.getByRole('heading', { name: 'Sprawdzamy' })).toBeVisible();
  const [mine] = (await ask(h, 'biz.venues.mine')).value;
  expect(mine).toMatchObject({ name: 'Baza Kotów', status: 'pending', role: 'owner' });
  const card = (await ask(h, 'biz.venue.get', { venueId: mine.id })).value;
  expect(card.week[1][0].open).toBe('09:30');
  expect(card.inReview).toBe(true);
});

check('B-START-02 właściciel wchodzi prosto na Dziś', { world: 'biz' }, async (h) => {
  await expect(button(h, /Zmień lokal, teraz: Zorzyk/)).toBeVisible();
});

check('B-START-05 zgłoszenie do lokalu z listy nie daje praw przed odpowiedzią', fresh, async (h) => {
  await begin(h);
  await name(h).fill('gałg');
  await h.page.getByText('Brodzińskiego').waitFor();
  await press(h, /Gałgan/);
  await h.page.getByRole('textbox', { name: 'Telefon' }).fill('600700800');
  await press(h, 'Dalej');
  await h.page.getByRole('textbox', { name: 'Kim jesteś w lokalu?' }).fill('Prowadzę go od roku');
  await press(h, 'Dalej');
  await TAPS(h).nth(0).click();
  await TAPS(h).nth(1).click();
  await press(h, 'Wyślij');
  await expect(h.page.getByRole('heading', { name: 'Sprawdzamy, czy to Ty' })).toBeVisible();
  await expect(h.page.getByText('Człowiek z TAPI')).toBeVisible();
  expect((await ask(h, 'biz.venues.mine')).value[0].access).toBe('waiting');
  expect(await ask(h, 'biz.today.get', { venueId: 'v-galgan' })).toMatchObject({ ok: false, code: 'not_allowed' });
});

check('B-START-06 ten sam lokal drugi raz: „Już go mamy” i droga do niego', fresh, async (h) => {
  const place = (await ask(h, 'biz.venues.search', { q: 'Gałgan' })).value[0];
  await begin(h);
  await name(h).fill('Galgan');
  await press(h, /Dodaj/);
  await press(h, 'Sklep i pracownia');
  await h.wait(400);
  await h.page.getByRole('textbox', { name: 'Ulica i numer' }).fill('Brodzińskiego 41');
  await h.wait(500);
  // The map starts where the draft says; the sample venue stands exactly there.
  const kept = JSON.parse(h.memory.storage['biz.start.draft']);
  h.memory.storage['biz.start.draft'] = JSON.stringify({ ...kept, step: 'pin', at: { lat: place.lat, lng: place.lng } });
  await h.restart();
  await h.page.locator('.nav').waitFor();
  await h.page.evaluate(() => void globalThis.__shell.worlds.enter('biz'));
  await h.wait(1500);
  await press(h, 'Tu są drzwi');
  await expect(h.page.getByRole('heading', { name: 'Gałgan' })).toBeVisible();
  await press(h, 'To mój');
  await expect(h.page.getByRole('textbox', { name: 'Telefon' })).toBeVisible();
});

check('B-START-07 przerwany szkic wraca w to samo miejsce, gest wstecz cofa pytanie', fresh, async (h) => {
  await toPin(h);
  await h.restart();
  await h.page.locator('.nav').waitFor();
  await h.page.evaluate(() => void globalThis.__shell.worlds.enter('biz'));
  await h.wait(1500);
  await expect(button(h, 'Tu są drzwi')).toBeVisible();
  await h.emit('back', {});
  await h.wait(600);
  await expect(h.page.getByRole('textbox', { name: 'Ulica i numer' })).toHaveValue('Józefa 12');
  await h.emit('back', {});
  await h.wait(600);
  await expect(button(h, 'Kawiarnia')).toHaveAttribute('aria-pressed', 'true');
});

check('B-START-08 adres bez numeru: jedno pytanie, bez blokady; brak położenia nie zatrzymuje', { ...fresh, native: { 'location.get': { status: 'denied', permission: 'denied' } } }, async (h) => {
  await begin(h);
  await name(h).fill('Baza Kotów');
  await press(h, 'Dodaj');
  await press(h, 'Bar');
  await h.wait(400);
  await h.page.getByRole('textbox', { name: 'Ulica i numer' }).fill('Bulwar Wołyński');
  await press(h, 'Dalej');
  await expect(h.page.getByRole('alert')).toContainText('Bez numeru?');
  await press(h, 'Dalej');
  await h.wait(700);
  await press(h, 'Stoję przed nim');
  await expect(h.page.getByText('Nie widać, gdzie jesteś')).toBeVisible();
  await expect(button(h, 'Tu są drzwi')).toBeVisible();
});

check('B-START-09 każdy rodzaj da się wybrać', fresh, async (h) => {
  await begin(h);
  await name(h).fill('Baza Kotów');
  await press(h, 'Dodaj');
  expect(await h.page.locator('.st-kinds button').count()).toBe(10);
  for (const box of await h.page.locator('.st-kinds button').all()) {
    const { width, height } = await box.boundingBox();
    expect(Math.min(width, height)).toBeGreaterThan(60);
  }
});

check('B-START-10 odrzucony: powód, zdanie od TAPI, poprawka i znowu czekamy', { venue: null, before: answered(false) }, async (h) => {
  await expect(h.page.getByRole('heading', { name: 'Do poprawy' })).toBeVisible();
  await expect(h.page.getByText('Pod Józefa 12 jest pralnia.')).toBeVisible();
  await press(h, 'Popraw');
  await h.wait(500);
  await h.page.getByRole('textbox', { name: 'Ulica i numer' }).fill('Józefa 14');
  await press(h, 'Dalej');
  await h.wait(900);
  await press(h, 'Tu są drzwi');
  await h.wait(500);
  await press(h, 'Dalej');
  await h.page.getByRole('textbox', { name: 'Telefon' }).fill('600700800');
  await press(h, 'Dalej');
  // How to check them: a call is chosen already.
  await press(h, 'Dalej');
  await TAPS(h).nth(0).click();
  await TAPS(h).nth(1).click();
  await press(h, 'Wyślij');
  await expect(h.page.getByRole('heading', { name: 'Sprawdzamy' })).toBeVisible();
  await expect(h.page.getByText('do 2 dni')).toBeVisible();
  expect((await ask(h, 'biz.venue.get', { venueId: h.extra })).value.address).toBe('Józefa 14');
});

check('B-START-01 przyjęty lokal ma swoją chwilę, raz', { venue: null, before: answered(true) }, async (h) => {
  // The phone that waited remembers it.
  h.memory.storage['biz.waited'] = h.extra;
  await h.restart();
  await expect(h.page.getByRole('heading', { name: 'Witamy w TAPI, Baza Kotów' })).toBeVisible();
  await h.wait(700);
  await press(h, 'Najpierw się rozejrzę');
  await expect(button(h, /Zmień lokal, teraz: Baza Kotów/)).toBeVisible();
  await h.restart();
  await expect(button(h, /Zmień lokal, teraz: Baza Kotów/)).toBeVisible();
});

check('B-START-01 podwójne stuknięcie „Tu są drzwi” robi jeden lokal, przy błędzie zostaje na mapie', { ...fresh, allowErrors: true }, async (h) => {
  await toPin(h);
  await faults(h, { 'biz.venues.create': { code: 'offline', times: 1 } });
  await press(h, 'Tu są drzwi');
  await expect(h.page.locator('.k-say')).toContainText('Nie ma sieci');
  await expect(button(h, 'Tu są drzwi')).toBeVisible();
  await faults(h, { 'biz.venues.create': { delayMs: 800 } });
  const door = h.page.getByRole('button', { name: 'Tu są drzwi' });
  await door.click();
  await door.click({ force: true });
  await h.wait(1800);
  expect((await ask(h, 'biz.venues.mine')).value).toHaveLength(1);
});

check('W-08 czekający lokal: jeden następny krok, nic o gotowości', { venue: null, before: sent }, async (h) => {
  await expect(h.page.getByRole('heading', { name: 'Sprawdzamy' })).toBeVisible();
  await expect(h.page.getByText('Witamy w TAPI')).toHaveCount(0);
  await expect(button(h, 'Dodaj zdjęcia')).toBeVisible();
});

check('B-START-04 regulamin czyta się na miejscu, a zgody i dane zostają', fresh, async (h) => {
  await begin(h);
  await name(h).fill('gałg');
  await h.page.getByText('Brodzińskiego').waitFor();
  await press(h, /Gałgan/);
  await h.page.getByRole('textbox', { name: 'Telefon' }).fill('600700800');
  await press(h, 'Dalej');
  // How to check them: a call is chosen already.
  await press(h, 'Dalej');
  await TAPS(h).nth(1).click();
  await press(h, 'Czytaj');
  await h.wait(600);
  expect((await h.page.locator('.ls-text').last().innerText()).length).toBeGreaterThan(2000);
  await h.emit('back', {});
  await h.wait(700);
  await expect(TAPS(h).nth(1)).toHaveAttribute('aria-checked', 'true');
});
