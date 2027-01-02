import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, sheet, show, signIn, top, venue } from './lokal/lib.mjs';

const part = (h, name) => top(h).locator(`[data-part=${name}]`);
const jump = (h, iso) => h.page.clock.setSystemTime(new Date(iso));

test('G-LOKAL-01 pierwszy ekran: nazwa, godzina, zdjęcie i powrót, bez konta', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveText('Zorzyk');
  await expect(top(h).locator('.l-open > b')).toHaveText(/^Otwarte\s?do 19:00$/);
  await expect(top(h).locator('.k-photo').first()).toBeVisible();
  await h.tap(top(h).getByRole('button', { name: 'Wróć' }));
  await expect.poll(() => screenName(h)).toBe('guest.city');
});

test('G-LOKAL-02 stan otwarcia zmienia się sam w minucie zamknięcia', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await jump(h, '2027-01-13T17:40:00.000Z');
  await expect(top(h).locator('.l-open > b')).toHaveText(/Otwarte\s?jeszcze 20/);
  await jump(h, '2027-01-13T17:59:58.000Z');
  await expect(top(h).locator('.l-open > b')).toHaveText(/zamknięte/i, { timeout: 8000 });
  await expect(top(h).locator('.l-open > b')).not.toHaveText(/jeszcze/);
});

test('G-LOKAL-02 lokal całą dobę i lokal zamknięty mówią prawdę', phone, async (h) => {
  await venue(h, 'v-siorb');
  await expect(top(h).locator('.l-open > b')).toHaveText(/^Otwarte\s?całą dobę$/);
  await venue(h, 'v-knotek');
  await expect(top(h).locator('.l-open > b')).toHaveText(/^Zamknięte\s?do 16:00$/);
  await h.tap(top(h).locator('.l-open > b'));
  await expect(part(h, 'hours')).toContainText('16:00');
  await expect(part(h, 'hours').getByRole('heading', { name: 'Godziny' })).toBeInViewport();
});

test('G-LOKAL-03 dzwoń, strona, wyślij i trasa wołają telefon', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  const { value } = await call(h, 'venues.get', { venueId: 'v-zorzyk' });
  await h.tap(top(h).getByRole('button', { name: 'Trasa' }));
  await h.wait(600);
  await h.tap(h.page.getByRole('button', { name: 'Otwórz w mapach' }));
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Otwórz w Mapach Google' }));
  await expect.poll(() => h.calls('open.url').length).toBe(1);
  expect(h.calls('open.url')[0].params.url).toContain(encodeURIComponent(`${value.lat.toFixed(6)},${value.lng.toFixed(6)}`));
  await h.wait(600);
  await h.tap(top(h).getByRole('button', { name: 'Zadzwoń' }));
  const more = async (name) => {
    await h.tap(top(h).getByRole('button', { name: 'Więcej o lokalu' }));
    await h.wait(500);
    await h.tap(h.page.getByRole('dialog').getByRole('button', { name }));
  };
  await more('Strona');
  await expect.poll(() => h.calls('open.url').length).toBe(3);
  expect(h.calls('open.url').slice(1).map((one) => one.params.url)).toEqual([expect.stringContaining('tel:'), value.links.website]);
  await h.wait(500);
  await more(/^Udostępnij/);
  await expect.poll(() => h.calls('share.text')[0]?.params.url ?? '').toContain(value.slug);
});

test('G-LOKAL-04 zapis widać od razu, zostaje, a bez sieci wraca ze zdaniem', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zarko');
  const block = top(h).locator('.l-icons').getByRole('button', { name: /^Zapis/ });
  const was = await block.getAttribute('aria-pressed');
  await h.tap(block);
  await expect(block).toHaveAttribute('aria-pressed', was === 'true' ? 'false' : 'true');
  await expect.poll(async () => String((await call(h, 'venues.get', { venueId: 'v-zarko' })).value.saved)).toBe(was === 'true' ? 'false' : 'true');
  await faults(h, { 'saves.set': { code: 'offline' } });
  await h.wait(500);
  await h.tap(block);
  await expect(block).toHaveAttribute('aria-pressed', was === 'true' ? 'false' : 'true');
  await expect(h.page.getByText(/Nie ma sieci/).last()).toBeVisible();
});

test('G-LOKAL-05 oferta z panelu, a lokal bez oferty nie ma tej części', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  const { value } = await call(h, 'venues.get', { venueId: 'v-zorzyk' });
  expect(value.offers.length).toBeGreaterThan(1);
  for (const offer of value.offers) await expect(top(h).getByText(offer.title.pl).first()).toBeAttached();
  const list = (await call(h, 'venues.list', {})).value.items;
  let none = null;
  // A place from our list, without a sign at the counter, gives no points at all.
  for (const one of list) if (!one.listed && !(await call(h, 'venues.get', { venueId: one.id })).value.offers.length) none ??= one.id;
  if (none) {
    await venue(h, none);
    await expect(top(h).locator('[data-morph^=offer-]')).toHaveCount(0);
    // The points of a visit are true wherever there is a sign.
    await expect(part(h, 'rewards')).toContainText('punktów');
  }
});

test('G-LOKAL-06 każdy powód ma swoje słowa, a cena trzy kwoty', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  const coupon = part(h, 'rewards').locator('.l-coupon');
  await expect(coupon).toContainText('200');
  await signIn(h);
  await h.wait(600);
  await expect(coupon).toContainText('Oderwij odcinek przy kasie.');
  await venue(h, 'v-knotek');
  await expect(part(h, 'rewards').locator('.l-coupon')).toContainText('Lokal jest zamknięty');
  await sheet(h, 'offer', { offerId: 'o-siorb-shoyu', venueId: 'v-siorb' });
  await expect(h.page.locator('.l-sheet').getByText(/Zwykle\s39.*obniżką/).first()).toBeVisible();
});

test('G-LOKAL-07 opinia tylko po wizycie, palcem po gwiazdkach, jedna na osobę', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.reviews', { venueId: 'v-zorzyk' });
  await expect(top(h).getByRole('slider')).toHaveCount(0);
  await expect(top(h).getByText('Opinię napiszesz po wizycie w tym lokalu.')).toBeVisible();
  await show(h, 'guest.reviews', { venueId: 'v-siorb' });
  await h.tap(top(h).getByRole('button', { name: 'Zmień opinię' })).catch(() => undefined);
  const slider = await top(h).getByRole('slider').boundingBox();
  await h.drag({ x: slider.x + 12, y: slider.y + slider.height / 2 }, [slider.width * 0.68, 0], { ms: 300 });
  await expect(top(h).getByRole('slider')).toHaveAttribute('aria-valuenow', '4');
  expect(h.calls('feel.play').length).toBeGreaterThan(2);
  const send = top(h).getByRole('button', { name: 'Opublikuj' });
  await top(h).locator('textarea').fill('Dobre');
  await expect(send).toHaveCount(0);
  await expect(top(h).getByRole('button', { name: 'Napisz kilka słów' })).toBeDisabled();
  await top(h).locator('textarea').fill('Bulion wart kolejki, wracam w piątek.');
  await h.tap(send);
  await expect(top(h).getByRole('article').filter({ hasText: 'Bulion wart kolejki' })).toContainText(/Wizyta: \d/);
  await h.tap(top(h).getByRole('button', { name: 'Zmień opinię' }));
  await h.tap(top(h).getByRole('button', { name: 'Usuń' }));
  await expect(top(h).getByRole('alert')).toBeVisible();
  await h.tap(top(h).getByRole('alert').getByRole('button', { name: 'Usuń' }));
  await expect(top(h).getByRole('article').filter({ hasText: 'Bulion wart kolejki' })).toHaveCount(0);
});

test('G-LOKAL-08 zgłoszenie bez konta dociera, e-mail jest potrzebny', phone, async (h) => {
  await sheet(h, 'report', { target: 'venue', targetId: 'v-siorb' });
  await h.tap(h.page.getByText('Błędne dane'));
  const send = h.page.getByRole('button', { name: 'Wyślij zgłoszenie' });
  await expect(send).toBeDisabled();
  await h.page.getByLabel('Twój e-mail').fill('ktos@example.org');
  await h.tap(send);
  await expect(h.page.getByRole('status').filter({ hasText: 'Dzięki' })).toBeVisible();
});

test('G-LOKAL-09 inny lokal zaczyna od góry, powrót oddaje miejsce', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await top(h).locator('.k-view').evaluate((el) => el.scrollTo(0, 700));
  await h.wait(200);
  await venue(h, 'v-siorb');
  expect(await top(h).locator('.k-view').evaluate((el) => el.scrollTop)).toBe(0);
  await h.emit('back', {});
  await h.wait(800);
  expect(await top(h).locator('.k-view').evaluate((el) => el.scrollTop)).toBeGreaterThan(600);
});

test('G-LOKAL-10 menu: działy, ceny, alergeny, obniżka, brak „0 zł”', phone, async (h) => {
  await show(h, 'guest.menu', { venueId: 'v-zorzyk' });
  await expect(top(h).getByText('Zamiast 19 zł. Najniższa z 30 dni przed obniżką: 17 zł')).toBeAttached();
  await expect(top(h).getByText(/^0 zł$/)).toHaveCount(0);
  await h.tap(top(h).locator('.m-dish', { hasText: 'Cappuccino' }));
  await expect(h.page.locator('.m-more').getByText(/Zawiera: mleko/)).toBeVisible();
  await h.emit('back', {});
  await expect(h.page.locator('.m-more')).toHaveCount(0);
  await h.tap(top(h).getByRole('button', { name: 'Do kawy', exact: true }));
  await h.wait(900);
  await expect(top(h).getByRole('heading', { name: 'Do kawy' })).toBeInViewport();
});

test('G-LOKAL-10 długie menu: szukanie, skok do działu, pozycje bez ceny', phone, async (h) => {
  await signIn(h);
  const word = (pl) => ({ pl, en: '', it: '' });
  const sections = Array.from({ length: 11 }, (_, s) => ({
    name: word(`Dział ${s + 1}`),
    items: Array.from({ length: 25 }, (__, k) => ({ name: word(s === 9 && k === 7 ? 'Żurek na zakwasie' : `Danie z bardzo długą nazwą i dodatkami ${s}.${k}`), note: word(''), priceGrosze: k % 5 ? 1200 + k * 100 : null, alcohol: false })),
  }));
  expect((await call(h, 'biz.menu.import', { venueId: 'v-zorzyk', draft: { sections } })).code).toBe(undefined);
  await show(h, 'guest.menu', { venueId: 'v-zorzyk' });
  await expect(top(h).getByText(/^0\s?zł$/)).toHaveCount(0);
  const all = await top(h).locator('.m-dish').count();
  await h.tap(top(h).getByRole('button', { name: 'Dział 3', exact: true }));
  await h.wait(1200);
  await expect(top(h).getByRole('heading', { name: 'Dział 3', exact: true })).toBeInViewport();
  await expect(top(h).getByRole('button', { name: 'Dział 3', exact: true })).toHaveAttribute('aria-current', 'true');
  const field = top(h).getByRole('searchbox', { name: 'Szukaj w menu' });
  await h.tap(field);
  await expect(field).toBeFocused();
  await field.fill('zurek');
  await expect(top(h).locator('.m-dish')).toHaveCount(1);
  await expect(top(h).locator('mark')).toHaveText('Żurek');
  // One letter too many, and it is still found.
  await field.fill('zuurek');
  await expect(top(h).locator('.m-dish')).toHaveCount(1);
  await field.fill('sushi');
  await expect(top(h).getByRole('heading', { name: 'Nie ma tego w menu' })).toBeVisible();
  await h.tap(top(h).getByRole('button', { name: 'Pokaż całe menu' }));
  await expect(top(h).locator('.m-dish')).toHaveCount(all);
});

test('menu: filtry liczą na żywo, widać je nad listą i zdejmuje się jednym dotknięciem', phone, async (h) => {
  await show(h, 'guest.menu', { venueId: 'v-mlask' });
  const all = await top(h).locator('.m-dish').count();
  const sheet = h.page.getByRole('dialog', { name: 'Filtry' });
  await h.tap(top(h).getByRole('button', { name: 'Filtry' }));
  await expect(sheet.getByRole('button', { name: `Pokaż ${all} pozycji` })).toBeVisible();
  // Only what this venue has said: nothing here is spicy or without gluten.
  await expect(sheet.getByRole('button', { name: 'Ostre' })).toHaveCount(0);
  await h.tap(sheet.getByRole('button', { name: 'Wegańskie' }));
  await sheet.getByRole('slider').focus();
  await h.page.keyboard.press('Home');
  const cheapest = await sheet.locator('.m-upto strong').textContent();
  expect(cheapest).toMatch(/^do \d+/);
  await h.page.keyboard.press('End');
  await expect(sheet.locator('.m-upto strong')).toHaveText('Każda cena');
  await h.tap(sheet.getByRole('radio', { name: 'Od najtańszych' }));
  await h.tap(sheet.getByRole('button', { name: /^Pokaż \d/ }));
  await expect(sheet).toHaveCount(0);
  const prices = (await top(h).locator('.m-dish .m-words > i').allTextContents()).map((text) => Number.parseFloat(text.replace(',', '.'))).filter(Number.isFinite);
  expect(prices.length).toBeLessThan(all);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
  await h.tap(top(h).getByRole('button', { name: 'Zdejmij: Wegańskie' }));
  await h.tap(top(h).getByRole('button', { name: 'Zdejmij: Od najtańszych' }));
  await expect(top(h).locator('.m-dish')).toHaveCount(all);
});

test('danie bez zdjęcia ma rysunek i mówi, że to rysunek; można je wysłać znajomemu', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.menu', { venueId: 'v-zarko' });
  await expect.poll(() => top(h).locator('.m-dish:not([data-shot]) .m-still').count()).toBeGreaterThan(1);
  await h.tap(top(h).locator('.m-dish', { hasText: 'Marinara' }));
  const more = h.page.locator('.m-more');
  await expect(more.getByText('Rysunek, bo lokal nie dodał zdjęcia')).toBeVisible();
  await h.tap(more.getByRole('button', { name: 'Wyślij', exact: true }));
  await h.tap(more.getByRole('button', { name: /^Wyślij: / }).first());
  await h.tap(more.getByRole('button', { name: /^Otwórz rozmowę: / }));
  await expect.poll(() => screenName(h)).toBe('guest.talk');
});

test('G-LOKAL-11 lokal, którego nie ma, prowadzi do miasta', phone, async (h) => {
  await show(h, 'guest.venue', { slug: 'nie-ma-takiego' });
  await expect(top(h).getByRole('heading', { name: 'Nie ma takiego miejsca' })).toBeVisible();
  await h.tap(top(h).getByRole('button', { name: 'Pokaż miasto' }));
  await expect.poll(() => screenName(h)).toBe('guest.city');
});

test('G-LOKAL-11 swój szkic widzi tylko właściciel, bez menu, zdjęć i godzin', phone, async (h) => {
  await signIn(h);
  const made = await call(h, 'biz.venues.create', { name: 'Kącik u Babci Jadzi i Dziadka Staszka', kind: 'cafe', address: 'ul. Długa 1, Kraków', lat: 50.0655, lng: 19.9402, notDuplicate: true });
  expect(made.code).toBe(undefined);
  await venue(h, made.value.id);
  await expect(top(h).getByText('Widzisz to tylko Ty')).toBeVisible();
  for (const name of ['photos', 'table', 'menu', 'going']) await expect(part(h, name)).toHaveCount(0);
  await expect(part(h, 'hours')).toContainText('Lokal nie podał godzin');
  await expect(top(h).getByRole('button', { name: 'Trasa' })).toBeVisible();
  await h.shot('lokal-szkic');
});

test('„Tego jeszcze Ci brakuje”: liczby z miejscowości, lód tylko tam, gdzie mnie nie było, dotknięcie pokazuje miejsce na mapie', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-knotek');
  const pins = (await call(h, 'venues.pins', { town: (await call(h, 'venues.get', { venueId: 'v-knotek' })).value.town.id })).value.filter((one) => !one.listed);
  const mine = pins.filter((one) => one.visited);
  expect(mine.some((one) => one.id === 'v-knotek')).toBe(false);
  await expect(part(h, 'missing').getByRole('heading')).toHaveText('Tego jeszcze Ci brakuje');
  await expect(part(h, 'missing')).toContainText(new RegExp(`${mine.length}\\s*odkryt.*${pins.length - mine.length}\\s*czeka`));
  await expect(part(h, 'missing').locator('polygon').first()).toBeAttached();
  await part(h, 'missing').scrollIntoViewIfNeeded();
  await h.wait(500);
  await h.shot('lokal-lod');
  await venue(h, mine[0].id);
  await expect(part(h, 'missing').getByRole('heading')).toHaveText('To miejsce już masz');
  await expect(part(h, 'missing').locator('polygon')).toHaveCount(0);
  await part(h, 'missing').scrollIntoViewIfNeeded();
  await h.wait(500);
  await h.tap(part(h, 'missing').getByRole('button'));
  await expect(h.page.getByRole('tab', { name: /W pobliżu/, selected: true }).or(h.page.locator('.nav-tab[aria-current]', { hasText: 'W pobliżu' })).first()).toBeVisible();
});

test('znajomy, który tu jest: jedno dotknięcie mówi mu, o której będę, i nie wysyła dwa razy', phone, async (h) => {
  await venue(h, 'v-siorb');
  await expect(top(h).locator('.l-here')).toHaveCount(0);
  await signIn(h);
  const there = (await call(h, 'friends.here')).value.friends.filter((one) => one.venue?.id === 'v-siorb');
  expect(there).toHaveLength(1);
  await venue(h, 'v-siorb');
  await expect(top(h).locator('.l-here')).toContainText(`${there[0].person.name.split(' ')[0]} tu jest`);
  await top(h).locator('.l-here').scrollIntoViewIfNeeded();
  await h.page.evaluate(() => [...document.querySelectorAll('.layer:not([data-away]) .k-view')].at(-1).scrollBy(0, 160));
  await h.wait(300);
  await h.tap(top(h).locator('.l-here').getByRole('button', { name: /Będę\s+o\s+14:/ }));
  await expect(top(h).locator('.l-here')).toContainText(/ wie: 14:\d\d/);
  const said = (await call(h, 'talks.messages', { talkId: there[0].talkId })).value.items.filter((one) => one.content.type === 'eta');
  expect(said).toHaveLength(1);
  await venue(h, 'v-mlask');
  await expect(top(h).locator('.l-here')).toHaveCount(0);
});

test('zgłoszenie: nieuznany kupon idzie razem z numerem kuponu, relację znajomego też można zgłosić', phone, async (h) => {
  await signIn(h);
  const mine = (await call(h, 'coupons.mine')).value.items[0];
  await sheet(h, 'report', { target: 'venue', targetId: mine.venue.id });
  await h.tap(h.page.getByRole('radio', { name: 'Kupon nie został uznany' }));
  await expect(h.page.getByRole('radiogroup', { name: 'Który kupon?' }).getByRole('radio', { checked: true })).toContainText(mine.title.pl);
  await h.tap(h.page.getByRole('button', { name: 'Wyślij zgłoszenie' }));
  await expect(h.page.getByRole('heading', { name: 'Dzięki' })).toBeVisible();
  // The person who checks it sees which coupon it was.
  const queue = (await call(h, 'admin.queue.list')).value.items;
  expect(queue.map((one) => one.report?.claim?.at).filter(Boolean)).toEqual([mine.createdAt]);
  await h.emit('back', {});
  await h.wait(500);
  const one = (await call(h, 'moments.at', { venueId: 'v-siorb' })).value.friends.find((ring) => !ring.me);
  await show(h, 'guest.moment', { venueId: 'v-siorb', personId: one.person.id });
  await h.tap(top(h).getByRole('button', { name: 'Więcej' }));
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: /^Zgłoś/ }));
  await h.wait(500);
  await h.tap(h.page.getByRole('radio', { name: 'Spam' }));
  await h.tap(h.page.getByRole('button', { name: 'Wyślij zgłoszenie' }));
  await expect(h.page.getByRole('heading', { name: 'Dzięki' })).toBeVisible();
});

test('„To mój lokal” stoi tylko tam, gdzie nikt jeszcze nie prowadzi lokalu, i otwiera prośbę', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'venue-more', { venueId: 'v-siorb' });
  await expect(h.page.getByRole('button', { name: /Regulamin i zasady/ })).toBeVisible();
  await h.wait(600);
  await expect(h.page.getByRole('button', { name: /To mój lokal/ })).toHaveCount(0);
  await h.emit('back', {});
  await h.wait(500);
  await sheet(h, 'venue-more', { venueId: 'v-galgan' });
  await h.tap(h.page.getByRole('button', { name: /To mój lokal/ }));
  await expect.poll(() => h.page.evaluate(() => window.router.world)).toBe('biz');
  expect(await h.page.evaluate(() => window.router.screen.name)).toBe('biz.start');
});

test('nagroda dla ekipy stoi na kuponie i przy zapraszaniu tylko wtedy, gdy lokal naprawdę ją daje', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'venue-invite', { venueId: 'v-zorzyk' });
  await expect(h.page.getByText('Dla grupy od')).toHaveCount(0);
  await h.emit('back', {});
  const same = (pl) => ({ pl, en: pl, it: pl });
  const made = await call(h, 'biz.offers.save', {
    venueId: 'v-zorzyk', publish: true,
    offer: { title: same('Dzbanek lemoniady'), terms: same('Jeden na stolik'), reward: { type: 'gift' }, cost: 0, stock: null, perGuest: null, validFrom: null, validTo: null, window: null, audience: { type: 'crew', people: 4 } },
  });
  expect(made.code).toBe(undefined);
  await venue(h, 'v-zorzyk');
  await expect(part(h, 'rewards')).toContainText('Dla grupy od 4 osób');
  await sheet(h, 'venue-invite', { venueId: 'v-zorzyk' });
  const gift = h.page.locator('.l-sheet').getByRole('button', { name: /Dzbanek lemoniady/ });
  await expect(gift).toContainText('Dla grupy od 4 osób');
  await h.tap(gift);
  await expect(h.page.locator('.sheet').last().getByRole('heading', { name: 'Dzbanek lemoniady' })).toBeVisible();
});

test('W-05 brak sieci ma swój ekran i drogę dalej', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await faults(h, { 'venues.get': { code: 'offline' } });
  await venue(h, 'v-mlask');
  await expect(top(h).getByText('Brak sieci')).toBeVisible();
  // The screen stands still before the network is back: the app notices that by itself, too.
  await h.wait(600);
  await faults(h, {});
  await h.tap(top(h).getByRole('button', { name: 'Jeszcze raz' }));
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveText('Mlask');
});

test('menu na stronie lokalu: dania na obrotowym stole, całe menu o jedno dotknięcie', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect.poll(() => part(h, 'menu').locator('.l-plate').count()).toBeGreaterThan(2);
  await signIn(h);
  const items = Array.from({ length: 14 }, (_, i) => ({ name: { pl: `Danie ${i}`, en: '', it: '' }, note: { pl: '', en: '', it: '' }, priceGrosze: 1200, alcohol: false }));
  expect((await call(h, 'biz.menu.import', { venueId: 'v-zorzyk', draft: { sections: [{ name: { pl: 'Dania', en: '', it: '' }, items }] } })).code).toBe(undefined);
  await h.tap(part(h, 'menu').getByRole('button', { name: /^Całe menu, \d+/ }));
  await expect.poll(() => screenName(h)).toBe('guest.menu');
  await h.wait(700);
  await h.emit('back', {});
  await expect.poll(() => screenName(h)).toBe('guest.venue');
  await h.wait(700);
  await h.tap(part(h, 'menu').getByRole('button', { name: 'Szukaj w menu' }));
  await expect.poll(() => screenName(h)).toBe('guest.menu');
  await expect(top(h).getByRole('searchbox', { name: 'Szukaj w menu' })).toBeFocused();
});

test('menu otwarte ze strony lokalu: pasek działów idzie za listą', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  // The card has already read the menu, so the screen stands complete in its first commit.
  await expect.poll(() => part(h, 'menu').locator('.l-plate').count()).toBeGreaterThan(2);
  await show(h, 'guest.menu', { venueId: 'v-zorzyk' });
  const marker = () => top(h).locator('.m-strip-on').evaluate((el) => el.style.clipPath);
  await expect.poll(marker).toMatch(/^inset/);
  const before = await marker();
  await h.wait(600);
  await top(h).locator('.k-view').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect.poll(marker).not.toBe(before);
  await expect(top(h).locator('.m-strip button').last()).toHaveAttribute('aria-current', 'true');
});

test('G-MAPA-05 „Powiadom, gdy będę blisko”: najpierw powód, potem prawdziwy przełącznik', { ...phone, native: { 'location.permission': 'undetermined', 'location.get': { status: 'ok', lat: 50.0614, lng: 19.9366, accuracyM: 15 } } }, async (h) => {
  await venue(h, 'v-zarko');
  const bell = top(h).getByRole('switch', { name: /^Powiadom, gdy będę blisko/ });
  await bell.scrollIntoViewIfNeeded();
  await expect(bell).toHaveAttribute('aria-checked', 'false');
  await h.tap(bell);
  expect(h.calls('location.get')).toHaveLength(0);
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: 'Zezwól' }));
  await expect(bell).toHaveAttribute('aria-checked', 'true');
  await h.wait(500);
  await h.tap(bell);
  await expect(bell).toHaveAttribute('aria-checked', 'false');
});

test('opinie: filtr i kolejność liczą się ze wszystkich', phone, async (h) => {
  await show(h, 'guest.reviews', { venueId: 'v-siorb' });
  const { value } = await call(h, 'reviews.list', { venueId: 'v-siorb' });
  const best = value.items.filter((one) => one.stars === 5).length;
  await h.tap(top(h).getByRole('radio', { name: 'Tylko 5' }));
  await expect(top(h).getByRole('article')).toHaveCount(best);
  await h.tap(top(h).getByRole('radio', { name: 'Wszystkie', exact: true }));
  await h.tap(top(h).getByRole('radio', { name: 'Najsłabsze' }));
  await expect(top(h).getByRole('article').first().getByRole('img')).toHaveAttribute('aria-label', `${Math.min(...value.items.map((one) => one.stars))} na 5`);
});

test('ekipa: dwie osoby i godzina to jeden wieczór z lokalem i z nimi, także przy podwójnym dotknięciu', phone, async (h) => {
  await signIn(h);
  const { value: before } = await call(h, 'rooms.mine');
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).locator('[data-part=crew] button').last());
  await h.wait(600);
  await expect(h.page.getByRole('button', { name: 'Wybierz, kto idzie' })).toHaveAttribute('aria-disabled', 'true');
  const faces = h.page.locator('.l-faces > [aria-pressed]');
  await h.tap(faces.nth(0));
  await h.tap(faces.nth(1));
  await h.tap(h.page.getByRole('radiogroup', { name: 'O której' }).getByRole('radio', { name: '18:00' }));
  await h.page.getByRole('button', { name: 'Zaproś na 18:00' }).dblclick();
  await expect.poll(() => screenName(h)).toBe('guest.room');
  const { value: after } = await call(h, 'rooms.mine');
  const made = after.filter((one) => !before.some(({ id }) => id === one.id));
  expect(made.map((one) => [one.name, one.members])).toEqual([['Zorzyk, 18:00', 3]]);
  const { value: messages } = await call(h, 'rooms.messages', { roomId: made[0].id });
  expect(messages.items.filter((one) => one.me && one.content.type === 'venue' && one.content.venue.id === 'v-zorzyk')).toHaveLength(1);
  const { value: room } = await call(h, 'rooms.get', { roomId: made[0].id });
  expect(room.votes.map((one) => [one.venue.id, one.mine])).toEqual([['v-zorzyk', true]]);
});

test('ekipa: jedna osoba dostaje pytanie z godziną, gotowy wieczór dostaje lokal raz', { ...phone, allowErrors: true }, async (h) => {
  await signIn(h);
  const { value: rooms } = await call(h, 'rooms.mine');
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).locator('[data-part=crew] button').last());
  await h.wait(600);
  await h.page.getByRole('button', { name: `Wyślij do: ${rooms[0].name}` }).dblclick();
  await expect(h.page.getByText('Wysłane', { exact: true })).toBeVisible();
  const { value: messages } = await call(h, 'rooms.messages', { roomId: rooms[0].id });
  expect(messages.items.filter((one) => one.me && one.content.type === 'venue' && one.content.venue.id === 'v-zorzyk')).toHaveLength(1);
  await h.tap(h.page.locator('.l-faces > [aria-pressed]').first());
  await h.tap(h.page.getByRole('button', { name: /^Zaproś na/ }));
  await expect(h.page.getByRole('button', { name: 'Zaproszenie poszło' })).toBeVisible();
  const { value: talks } = await call(h, 'talks.list');
  const pair = talks.items.find((one) => one.kind === 'pair' && one.last?.me !== false);
  expect(pair?.last?.text ?? JSON.stringify(pair?.last)).toMatch(/Idziemy dziś o \d\d:\d\d\?/);
});

test('zdjęcia: rośnie z ramki, palec przesuwa, dwa palce przybliżają, w dół zamyka', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).getByRole('button', { name: /^Zdjęcia: Zorzyk/ }));
  await expect.poll(() => screenName(h)).toBe('guest.photos');
  await h.wait(600);
  const reel = top(h).locator('.l-reel');
  await h.drag(reel, [-190, 0], { ms: 120 });
  await expect(top(h).getByText(/^Zdjęcie\s2\sz\s\d+/)).toBeVisible();
  await h.wait(400);
  await h.pinch(reel, 2.4);
  await expect(reel).toHaveAttribute('data-close', 'true');
  // Looking closer, a finger moves the photograph and nothing else.
  await h.drag(reel, [0, 160], { ms: 160 });
  expect(await screenName(h)).toBe('guest.photos');
  await h.pinch(reel, 0.3, { gap: 260 });
  await expect(reel).not.toHaveAttribute('data-close', 'true');
  await h.wait(500);
  await h.drag(reel, [0, 420], { ms: 160 });
  await expect.poll(() => screenName(h)).toBe('guest.venue');
});

test('logo zjeżdża do paska obok małej nazwy i wraca na swoje miejsce', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  const logo = top(h).locator('.l-travel');
  const big = await logo.locator('.znak').boundingBox();
  await top(h).locator('.k-view').evaluate((el) => el.scrollTo(0, 420));
  await h.wait(500);
  const small = await logo.locator('.znak').boundingBox();
  expect(Math.round(small.width)).toBe(40);
  const bar = await top(h).locator('.l-bar-name').boundingBox();
  expect(Math.abs(small.y + small.height / 2 - (bar.y + bar.height / 2))).toBeLessThan(3);
  await expect(top(h).locator('.l-bar')).toHaveAttribute('data-away', /.*/);
  await top(h).locator('.k-view').evaluate((el) => el.scrollTo(0, 0));
  await h.wait(500);
  expect(Math.abs((await logo.locator('.znak').boundingBox()).width - big.width)).toBeLessThan(1);
});

test('obserwowanie: widać od razu, zostaje, a dzwonek pyta osobno', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zarko');
  const was = (await call(h, 'venues.get', { venueId: 'v-zarko' })).value.followed;
  await h.tap(top(h).getByRole('button', { name: 'Więcej o lokalu' }));
  await h.wait(500);
  const block = h.page.getByRole('dialog').getByRole('switch', { name: /^Obserwuj/ });
  await h.tap(block);
  await expect.poll(async () => (await call(h, 'venues.get', { venueId: 'v-zarko' })).value.followed).toBe(!was);
  await expect(block).toHaveAttribute('aria-checked', String(!was));
  // The phone rings only after a question of its own, and only about a followed place.
  await expect(h.page.getByRole('dialog').getByRole('switch', { name: 'Powiadomienia o nowościach' })).toHaveCount(was ? 0 : 1);
});

test('relacja znajomej osoby z tego miejsca: na cały ekran jak wszędzie, obejrzana, odpowiedź idzie do rozmowy', phone, async (h) => {
  await signIn(h);
  const all = (await call(h, 'venues.list', {})).value.items;
  let place = null;
  for (const one of all) if (!place && (await call(h, 'moments.at', { venueId: one.id })).value?.friends.some((ring) => !ring.me)) place = one.id;
  test.skip?.(!place, 'nikt niczego stąd nie pokazał');
  if (!place) return;
  const ring = (await call(h, 'moments.at', { venueId: place })).value.friends.find((one) => !one.me);
  await venue(h, place);
  await h.tap(part(h, 'going').getByRole('button', { name: new RegExp(ring.person.name) }));
  await expect.poll(() => screenName(h)).toBe('guest.moment');
  await expect(top(h).getByText(ring.person.name).first()).toBeVisible();
  await expect.poll(async () => (await call(h, 'moments.at', { venueId: place })).value.friends.find((one) => one.person.id === ring.person.id).moments[0].seen).toBe(true);
  await top(h).getByRole('textbox').fill('Zajmij mi miejsce');
  await h.tap(top(h).getByRole('button', { name: 'Wyślij' }));
  await expect.poll(async () => JSON.stringify((await call(h, 'talks.list', {})).value)).toContain('Zajmij mi miejsce');
});

test('relacja bez zdjęcia: słowa stoją w kółku w jej kolorze albo pod nim, nigdy na obcym rysunku', phone, async (h) => {
  await signIn(h);
  for (const [id, text, where] of [['v-siorb', 'Najlepsza zupa w mieście', '.l-told'], ['v-zorzyk', 'Dziś bez kolejki, a zupa z soczewicy lepsza niż u mamy. Wpadajcie!', 'button > b']]) {
    expect((await call(h, 'moments.add', { venueId: id, theme: 'coral', text })).code).toBe(undefined);
    await venue(h, id);
    const mine = part(h, 'going').getByRole('button', { name: /^Twoja relacja/ });
    await expect(mine.locator('.okno')).toHaveCount(0);
    expect((await part(h, 'going').locator(where).allInnerTexts()).join(' ').replace(/\s+/g, ' ')).toContain(text);
    await h.tap(mine);
    await expect.poll(() => screenName(h)).toBe('guest.moment');
    await expect(top(h).getByText(text)).toBeVisible();
    await h.emit('back', {});
    await expect.poll(() => screenName(h)).toBe('guest.venue');
  }
});

test('lokal bez menu: tytuł, jedno zdanie i dwa guziki, które dzwonią i otwierają stronę; muzeum mówi „Bilety”, sklep „W sklepie”', phone, async (h) => {
  await venue(h, 'v-alchemia');
  const none = part(h, 'menu');
  await expect(none.getByRole('heading', { name: 'Menu jeszcze tu nie ma' })).toBeVisible();
  const [title, line] = [await none.locator('h2').boundingBox(), await none.locator('.l-about').boundingBox()];
  expect(line.y).toBeGreaterThanOrEqual(title.y + title.height);
  await h.tap(none.getByRole('button', { name: 'Zadzwoń' }));
  await h.tap(none.getByRole('button', { name: 'Strona' }));
  await expect.poll(async () => (await h.calls()).filter(({ method }) => method.startsWith('open.')).length).toBe(2);
  for (const [id, word] of [['v-mocak', 'Bilety'], ['v-lokator', 'W sklepie']]) {
    await venue(h, id);
    await expect(part(h, 'menu').getByRole('heading', { name: word })).toHaveCount(1);
    await expect(top(h).locator('.l-card').getByRole('button', { name: word, exact: true })).toBeVisible();
    await expect(top(h).locator('.l-card').getByRole('button', { name: 'Menu', exact: true })).toHaveCount(0);
  }
});

for (const [width, height, locale] of [[320, 568, 'it'], [360, 640, 'pl'], [430, 932, 'en']]) {
  test(`W-11 W-12 W-21 ${width} px, ${locale}: nic nie wystaje`, { ...phone, width, height, locale, safeArea: { top: 24, bottom: 0 } }, async (h) => {
    for (const id of ['v-zorzyk', 'v-wieloryb', 'v-siorb']) {
      await venue(h, id);
      const out = await top(h).evaluate((layer, w) => [...layer.querySelectorAll('.l-card > *, .l-title, .l-bar > div, .k-button, .k-iconword, .wiersz, .pasek, .kupon, .l-dish, .l-review, h2')].filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.right > w + 1 || box.left < -1);
      }).map((el) => el.textContent.slice(0, 40)), width);
      expect(out).toEqual([]);
    }
  });
}
