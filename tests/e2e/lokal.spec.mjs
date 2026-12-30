import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, sheet, show, signIn, top, venue } from './lokal/lib.mjs';

const part = (h, name) => top(h).locator(`[data-part=${name}]`);
const jump = (h, iso) => h.page.clock.setSystemTime(new Date(iso));

test('G-LOKAL-01 pierwszy ekran: nazwa, godzina, zdjęcie i powrót, bez konta', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveText('Zorzyk');
  await expect(top(h).locator('.v-open')).toHaveText(/^Otwarte\s?do 19:00$/);
  await expect(top(h).locator('.k-photo').first()).toBeVisible();
  await h.tap(top(h).getByRole('button', { name: 'Wróć' }));
  await expect.poll(() => screenName(h)).toBe('guest.city');
});

test('G-LOKAL-02 stan otwarcia zmienia się sam w minucie zamknięcia', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await jump(h, '2027-01-13T17:40:00.000Z');
  await expect(top(h).locator('.v-open')).toHaveText(/Otwarte\s?jeszcze 20/);
  await jump(h, '2027-01-13T17:59:58.000Z');
  await expect(top(h).locator('.v-open')).toHaveText(/zamknięte/i, { timeout: 8000 });
  await expect(top(h).locator('.v-open')).not.toHaveText(/jeszcze/);
});

test('G-LOKAL-02 lokal całą dobę i lokal zamknięty mówią prawdę', phone, async (h) => {
  await venue(h, 'v-siorb');
  await expect(top(h).locator('.v-open')).toHaveText(/^Otwarte\s?całą dobę$/);
  await venue(h, 'v-knotek');
  await expect(top(h).locator('.v-open')).toHaveText(/^Zamknięte\s?do 16:00$/);
  await h.tap(top(h).locator('.v-open'));
  await expect(top(h).locator('.v-week')).toContainText('16:00');
});

test('G-LOKAL-03 dzwoń, strona, wyślij i trasa wołają telefon', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  const { value } = await call(h, 'venues.get', { venueId: 'v-zorzyk' });
  await h.tap(top(h).getByRole('button', { name: 'Trasa' }));
  await expect.poll(() => h.calls('open.maps').length).toBe(1);
  expect(h.calls('open.maps')[0].params).toMatchObject({ lat: value.lat, lng: value.lng });
  await h.tap(top(h).getByRole('button', { name: 'Zadzwoń' }));
  await h.tap(top(h).getByRole('button', { name: 'Strona', exact: true }));
  await expect.poll(() => h.calls('open.url').length).toBe(2);
  expect(h.calls('open.url').map((one) => one.params.url)).toEqual([expect.stringContaining('tel:'), value.links.website]);
  await h.tap(top(h).getByRole('button', { name: 'Więcej o lokalu' }));
  await h.wait(500);
  await h.tap(h.page.getByRole('button', { name: /^Udostępnij/ }));
  await expect.poll(() => h.calls('share.text')[0]?.params.url ?? '').toContain(value.slug);
});

test('G-LOKAL-04 zapis widać od razu, zostaje, a bez sieci wraca ze zdaniem', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zarko');
  const block = top(h).getByRole('button', { name: /^Zapis/ });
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
  for (const one of list) if (!(await call(h, 'venues.get', { venueId: one.id })).value.offers.length) none ??= one.id;
  if (none) {
    await venue(h, none);
    await expect(top(h).locator('[data-morph^=offer-]')).toHaveCount(0);
  }
});

test('G-LOKAL-06 każdy powód ma swoje słowa, a cena trzy kwoty', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect(top(h).locator('[data-morph^=offer-]').first()).toContainText('Przesuń, poprosimy o logowanie');
  await signIn(h);
  await h.wait(600);
  await expect(top(h).locator('[data-morph^=offer-]').first()).toContainText('Przesuń, aby odebrać');
  await sheet(h, 'offer', { offerId: 'o-siorb-shoyu', venueId: 'v-siorb' });
  await expect(h.page.locator('.v-sheet').getByText(/Zwykle\s39.*obniżką/).first()).toBeVisible();
});

test('G-LOKAL-07 opinia tylko po wizycie, palcem po gwiazdkach, jedna na osobę', phone, async (h) => {
  await signIn(h);
  await show(h, 'guest.reviews', { venueId: 'v-zorzyk' });
  await expect(top(h).getByRole('slider')).toHaveCount(0);
  await expect(top(h).getByText('Opinię napiszesz po stuknięciu w tym lokalu.')).toBeVisible();
  await show(h, 'guest.reviews', { venueId: 'v-siorb' });
  await h.drag(top(h).locator('.v-stars > span').first(), [215, 0], { ms: 300 });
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
  await expect(top(h).getByText(/Zawiera: mleko/).first()).toBeVisible();
  await h.tap(top(h).getByRole('button', { name: 'Do kawy' }));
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
  await h.tap(top(h).getByRole('button', { name: 'Dział 3' }));
  await h.wait(1200);
  await expect(top(h).getByRole('heading', { name: 'Dział 3', exact: true })).toBeInViewport();
  await top(h).getByLabel('Szukaj w menu').fill('zurek');
  await expect(top(h).locator('.v-dish')).toHaveCount(1);
  await expect(top(h).getByText('Żurek na zakwasie')).toBeVisible();
  await top(h).getByLabel('Szukaj w menu').fill('sushi');
  await expect(top(h).getByRole('heading', { name: 'Nie ma tego w menu' })).toBeVisible();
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
  await expect(top(h).locator('[data-part]')).toHaveCount(0);
  await expect(top(h).getByRole('button', { name: 'Trasa' })).toBeVisible();
  await h.shot('lokal-szkic');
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

test('menu na stronie lokalu: pierwsze dania, całe menu o jedno dotknięcie', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect.poll(() => part(h, 'menu').locator('.v-dish').count()).toBeGreaterThan(2);
  await h.tap(part(h, 'menu').getByRole('button', { name: 'Całe menu' }));
  await expect.poll(() => screenName(h)).toBe('guest.menu');
});

test('opinie: filtr i kolejność liczą się ze wszystkich', phone, async (h) => {
  await show(h, 'guest.reviews', { venueId: 'v-siorb' });
  const { value } = await call(h, 'reviews.list', { venueId: 'v-siorb' });
  const best = value.items.filter((one) => one.stars === 5).length;
  await h.tap(top(h).getByRole('button', { name: 'Filtruj' }));
  await h.tap(top(h).getByRole('button', { name: 'Tylko 5' }));
  await expect(top(h).getByRole('article')).toHaveCount(best);
  await h.tap(top(h).getByRole('button', { name: 'Wszystkie', exact: true }));
  await h.tap(top(h).getByRole('button', { name: 'Najniższe oceny' }));
  await expect(top(h).getByRole('article').first().getByRole('img')).toHaveAttribute('aria-label', `${Math.min(...value.items.map((one) => one.stars))} na 5`);
});

test('ekipa: lokal trafia do wieczoru raz, także przy podwójnym dotknięciu', phone, async (h) => {
  await signIn(h);
  const { value: rooms } = await call(h, 'rooms.mine');
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).getByRole('button', { name: /^Zaproś ekipę/ }));
  await h.wait(600);
  const row = h.page.getByRole('button', { name: `Wyślij do: ${rooms[0].name}` });
  await row.dblclick();
  await expect(h.page.getByText('Wysłane')).toBeVisible();
  await h.wait(400);
  const { value: messages } = await call(h, 'rooms.messages', { roomId: rooms[0].id });
  expect(messages.items.filter((one) => one.me && one.content.type === 'venue' && one.content.venue.id === 'v-zorzyk')).toHaveLength(1);
});

test('zdjęcia: palec przesuwa, w dół zamyka', phone, async (h) => {
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).getByRole('button', { name: /^Zdjęcia/ }));
  await expect.poll(() => screenName(h)).toBe('guest.photos');
  await h.wait(600);
  await h.drag(top(h).locator('.v-reel'), [-190, 0], { ms: 120 });
  await expect(top(h).getByText('2/2')).toBeVisible();
  await h.drag(top(h).locator('.v-reel'), [0, 420], { ms: 160 });
  await expect.poll(() => screenName(h)).toBe('guest.venue');
});

for (const [width, height, locale] of [[320, 568, 'it'], [360, 640, 'pl'], [430, 932, 'en']]) {
  test(`W-11 W-12 W-21 ${width} px, ${locale}: nic nie wystaje`, { ...phone, width, height, locale, safeArea: { top: 24, bottom: 0 } }, async (h) => {
    for (const id of ['v-zorzyk', 'v-wieloryb', 'v-siorb']) {
      await venue(h, id);
      if (id === 'v-zorzyk') {
        await h.tap(part(h, 'table'));
        await h.wait(800);
      }
      const out = await top(h).evaluate((layer, w) => [...layer.querySelectorAll('.v-card, .k-item, .k-button, .k-section, .k-text, .k-key, .v-tool')].filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.right > w + 1 || box.left < -1);
      }).map((el) => el.textContent.slice(0, 40)), width);
      expect(out).toEqual([]);
    }
  });
}
