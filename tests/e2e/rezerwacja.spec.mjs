import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, sheet, show, signIn, top, venue } from './lokal/lib.mjs';

const jump = (h, iso) => h.page.clock.setSystemTime(new Date(iso));
const offer = (h) => top(h).locator('.l-coupon').first();
const points = async (h) => (await call(h, 'points.get')).value.balance;
const state = (h) => top(h).locator('.b-state');
/** The stub of the coupon, pulled this far. It tears off after 46 px. */
const tear = async (h, px) => h.drag(offer(h).locator('.kupon-stub'), [px, 0], { ms: 300, rest: 80 });
/** The wide button of a venue, and the ticket it opens. */
const cta = (h) => top(h).locator('.l-cta');
const ticket = (h) => h.page.locator('.b-sheet .b-ticket');
const go = (h) => h.page.locator('.b-sheet .sheet-foot .k-button');
const take = async (h, offerId = 'o-zorzyk-sernik') => {
  const { value } = await call(h, 'coupons.claim', { offerId });
  await show(h, 'guest.claim', { claimId: value.id });
  return value;
};
/** The first person of the sample city owns Zorzyk too, so the same phone can play the staff. */
const staffTakes = (h, claimId) => call(h, 'biz.redeem.confirm', { venueId: 'v-zorzyk', claimId });

test('G-REZERWACJA-01 stolik w dwóch dotknięciach, a z inną godziną w trzech', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  // The nearest free hour stands on the button before anything is touched, and the sheet begins with it.
  await expect(cta(h)).toHaveText(/Zarezerwuj\s*dla 2 osób\s*dziś\s*1\d:\d\d/);
  const first = (await cta(h).locator('.bilet-stub > b').textContent()).trim();
  await h.tap(cta(h));
  await h.wait(900);
  await expect(ticket(h)).toContainText(first);
  await expect(go(h)).toHaveText(`Zarezerwuj: dziś, ${first}`);
  await h.tap(h.page.locator('.k-times button', { hasText: '16:00' }));
  await expect(ticket(h)).toContainText('16:00');
  await h.tap(go(h));
  await expect.poll(() => screenName(h)).toBe('guest.booking');
  await expect(state(h)).toHaveText('Przyjęta');
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveText('16:00');
  const { value } = await call(h, 'biz.bookings.list', { venueId: 'v-zorzyk', date: '2027-01-13' });
  expect(value.bookings.some((one) => one.name === 'Ola' && one.time === '16:00')).toBe(true);
  // Back at the venue the same button is my table now.
  await h.page.evaluate(() => window.router.back());
  await h.wait(900);
  await expect(cta(h)).toHaveText(/Masz tu stolik\s*Potwierdzone\s*dziś\s*16:00/);
  await h.tap(cta(h));
  await expect.poll(() => screenName(h)).toBe('guest.booking');
});

test('dzień, godzina i osoby: każda zmiana to jedno dotknięcie, bilet mówi ją od razu, a godzina zostaje', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  await h.tap(cta(h));
  await h.wait(900);
  await h.tap(h.page.locator('.b-heads').getByRole('radio', { name: '4 osoby' }));
  await expect(ticket(h)).toContainText('4 osoby');
  await h.tap(h.page.locator('.k-times button', { hasText: '17:00' }));
  await h.tap(h.page.locator('.k-days button').nth(1));
  await expect(ticket(h)).toContainText('jutro');
  await expect(ticket(h)).toContainText('17:00');
  await h.wait(400);
  await h.tap(go(h));
  // The stub comes off, then the booking opens.
  await expect(h.page.locator('.b-ticket .bilet[data-torn]')).toBeVisible();
  await expect.poll(() => screenName(h)).toBe('guest.booking');
  await expect.poll(async () => (await call(h, 'bookings.mine', { when: 'upcoming' })).value.items.filter((one) => one.venue.id === 'v-zorzyk').map(({ date, time, party }) => [date, time, party])).toEqual([['2027-01-14', '17:00', 4]]);
});

test('G-REZERWACJA-01 W-08 podwójny dotyk rezerwuje raz, większa grupa czeka na lokal', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'book', { venueId: 'v-knotek' });
  await h.tap(h.page.locator('.b-heads').getByRole('radio', { name: '6 osób' }));
  await h.wait(500);
  await h.tap(h.page.locator('.k-times button:not([aria-disabled])').first());
  await h.wait(400);
  await go(h).dblclick();
  await expect.poll(async () => (await call(h, 'bookings.mine', { when: 'upcoming' })).value.items.filter((one) => one.venue.id === 'v-knotek' && one.status === 'pending').length).toBe(1);
});

test('G-REZERWACJA-02 ktoś był szybszy: zdanie i świeże godziny', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  await h.tap(cta(h));
  await h.wait(900);
  await faults(h, { 'bookings.create': { code: 'full' } });
  await h.tap(go(h));
  await expect(h.page.getByText('Ktoś był szybszy. Wybierz inną godzinę.')).toBeVisible();
  // Another hour is not put in by itself: the guest says which.
  await expect(go(h)).toHaveText('Wybierz godzinę');
  await expect(h.page.locator('.k-times [aria-checked=true]')).toHaveCount(0);
  await expect(h.page.locator('.k-times button:not([aria-disabled])').first()).toBeVisible();
  expect(await screenName(h)).toBe('guest.venue');
});

test('G-REZERWACJA-03 dzień zamknięty mówi to wprost', phone, async (h) => {
  await sheet(h, 'book', { venueId: 'v-knotek', date: '2027-01-18' });
  await expect(h.page.getByText('Tego dnia zamknięte.')).toBeVisible();
  await expect(go(h)).toHaveText('Wybierz inny dzień');
});

test('G-REZERWACJA-04 północ w trakcie nie zmienia wybranego dnia', { ...phone, now: '2027-01-13T22:58:00.000Z' }, async (h) => {
  await signIn(h);
  await sheet(h, 'book', { venueId: 'v-knotek', date: '2027-01-14' });
  await h.tap(h.page.locator('.k-times button:not([aria-disabled])').first());
  const day = h.page.locator('.k-days [aria-checked=true]');
  await expect(day).toContainText('14');
  await expect(h.page.locator('.b-sheet .sheet-foot')).toContainText('jutro');
  await jump(h, '2027-01-13T23:01:00.000Z');
  await h.wait(1200);
  await expect(day).toContainText('14');
});

test('G-REZERWACJA-05 odpowiedź lokalu przychodzi sama, z powodem', phone, async (h) => {
  await signIn(h);
  const { value: slots } = await call(h, 'bookings.slots', { venueId: 'v-zorzyk', date: '2027-01-14', party: 6 });
  const { value } = await call(h, 'bookings.create', { venueId: 'v-zorzyk', date: '2027-01-14', time: slots.slots.find((one) => one.state !== 'full').time, party: 6, name: 'Ola' });
  await show(h, 'guest.booking', { bookingId: value.id });
  await expect(state(h)).toHaveText('Czeka na lokal');
  await call(h, 'biz.bookings.setStatus', { venueId: 'v-zorzyk', bookingId: value.id, status: 'declined', reason: 'Mamy wtedy koncert.' });
  await expect(state(h)).toHaveText('Brak miejsca', { timeout: 12_000 });
  await expect(top(h).getByText('Mamy wtedy koncert.')).toBeVisible();
  await expect(top(h).getByRole('button', { name: /Odwołaj/ })).toHaveCount(0);
  await expect(top(h).getByRole('button', { name: 'Inna godzina' })).toBeVisible();
});

test('G-REZERWACJA-05 G-REZERWACJA-07 odwołanie przytrzymaniem, krótki dotyk nic nie robi, przypomnienie znika', phone, async (h) => {
  await signIn(h);
  const { value } = await call(h, 'bookings.create', { venueId: 'v-zorzyk', date: '2027-01-14', time: '16:00', party: 2, name: 'Ola' });
  await show(h, 'guest.booking', { bookingId: value.id });
  await expect.poll(() => h.calls('notify.schedule').length).toBe(1);
  await expect(top(h).getByText(/Przypomnimy.*13:00/)).toBeVisible();
  const cancel = top(h).getByRole('button', { name: /Odwołaj rezerwację/ });
  await h.hold(cancel, 250);
  expect((await call(h, 'bookings.get', { bookingId: value.id })).value.status).toBe('confirmed');
  await h.wait(500);
  await h.hold(cancel, 1500);
  await expect(state(h)).toHaveText('Odwołana');
  expect(h.calls('notify.cancel').length).toBeGreaterThan(0);
});

test('G-REZERWACJA-06 za dużo osób: numer lokalu', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'book', { venueId: 'v-zorzyk' });
  const { value } = await call(h, 'venues.get', { venueId: 'v-zorzyk' });
  await h.tap(h.page.locator('.b-heads button').nth(value.booking.maxParty - 1));
  await h.tap(h.page.getByRole('button', { name: 'Więcej osób? Zadzwoń do lokalu.' }));
  await expect.poll(() => h.calls('open.url').length).toBe(1);
});

test('G-REZERWACJA-08 lokal bez rezerwacji: ten sam guzik pokazuje go na mapie', phone, async (h) => {
  await venue(h, 'v-galgan');
  await expect(top(h).getByText('Zarezerwuj')).toHaveCount(0);
  await expect(top(h).getByRole('button', { name: 'Zadzwoń' })).toBeVisible();
  await expect(cta(h)).toContainText('Pokaż na mapie');
  await h.tap(cta(h));
  await expect.poll(() => h.page.evaluate(() => [window.router.screen.name, window.router.screen.params.venueId])).toEqual(['guest.map', 'v-galgan']);
});

for (const [width, height, zoom] of [[390, 844, 1], [360, 640, 1], [360, 640, 1.3]]) {
  test(`guzik na dole karty: od pierwszej chwili do końca strony cały nad menu i niczego nie zasłania, ${width}×${height}, litery ${zoom * 100} %`, { ...phone, width, height, ...(height < 700 && { safeArea: { top: 24, bottom: 0 } }) }, async (h) => {
    if (zoom !== 1) await h.page.addStyleTag({ content: `:root { font-size: ${zoom * 100}% !important }` });
    for (const id of ['v-zorzyk', 'v-siorb', 'v-alchemia']) {
      await venue(h, id);
      const view = top(h).locator('.k-view');
      const nav = await h.page.locator('.nav-tab').first().boundingBox();
      let still = null;
      // The page grows out of what was touched: measured once it stands.
      await expect.poll(async () => {
        const before = still;
        still = await cta(h).boundingBox();
        return before?.y === still.y && before.width === still.width;
      }, { intervals: [150] }).toBe(true);
      expect(still.width).toBeGreaterThan(width - 40);
      expect(still.height).toBeGreaterThanOrEqual(60);
      expect(still.y + still.height).toBeLessThan(nav.y);
      // The row of pins stands whole above it on the first screen.
      const pins = await top(h).locator('.l-icons').boundingBox();
      expect(pins.y + pins.height).toBeLessThanOrEqual(still.y + 1);
      await view.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await h.wait(700);
      await view.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await h.wait(300);
      expect(await cta(h).boundingBox()).toEqual(still);
      // At the end of the page the last thing ends above the button.
      const last = await top(h).evaluate((layer) => {
        const all = [...layer.querySelectorAll('.l-floor:last-child :is(button, a, p, h2, span)')].filter((el) => el.textContent.trim() && el.getClientRects().length);
        return Math.max(...all.map((el) => el.getBoundingClientRect().bottom));
      });
      expect(last).toBeLessThanOrEqual(still.y);
    }
  });
}

test('zamknięty lokal mówi na guziku prawdę: następna wolna godzina jest jutro, a bez rezerwacji stoi, kiedy otwierają', { ...phone, now: '2027-01-13T22:30:00.000Z' }, async (h) => {
  await venue(h, 'v-zorzyk');
  await expect(cta(h)).toHaveText(/Zarezerwuj.*jutro/s);
  await venue(h, 'v-galgan');
  const line = cta(h).locator('small');
  if (await top(h).locator('.l-open[data-now]').count()) await expect(line).not.toContainText(/zamk/i);
  else await expect(line).toHaveText((await top(h).locator('.l-open > b').textContent()).trim());
});

test('zmiana rezerwacji: nowa godzina zastępuje starą, stolika nie da się stracić', phone, async (h) => {
  await signIn(h);
  const { value } = await call(h, 'bookings.create', { venueId: 'v-zorzyk', date: '2027-01-14', time: '16:00', party: 2, name: 'Ola' });
  await show(h, 'guest.booking', { bookingId: value.id });
  await top(h).locator('.k-view').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await h.tap(top(h).getByRole('button', { name: /^Zmień rezerwację/ }));
  await h.wait(900);
  await expect(ticket(h)).toContainText('16:00');
  await expect(go(h)).toHaveText('Najpierw coś zmień');
  await h.tap(h.page.locator('.k-times button', { hasText: '17:00' }));
  await h.wait(300);
  await h.tap(go(h));
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveText('17:00');
  await expect.poll(async () => (await call(h, 'bookings.mine', { when: 'upcoming' })).value.items.filter((one) => one.venue.id === 'v-zorzyk' && one.status === 'confirmed').map((one) => one.time)).toEqual(['17:00']);
  expect((await call(h, 'bookings.get', { bookingId: value.id })).value.status).toBe('cancelled');
});

test('G-NAGRODY-03 odcinek puszczony za wcześnie nic, oderwany bierze raz i świeci ekranem', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  const had = await points(h);
  await tear(h, 24);
  await h.wait(500);
  expect(await screenName(h)).toBe('guest.venue');
  expect(await points(h)).toBe(had);
  await tear(h, 80);
  await expect.poll(() => screenName(h)).toBe('guest.claim');
  expect(await points(h)).toBe(had - 200);
  await expect.poll(() => h.calls('screen.hold').at(-1)?.params).toMatchObject({ awake: true, bright: true });
  await h.page.evaluate(() => window.router.back());
  await expect.poll(() => h.calls('screen.hold').at(-1)?.params).toMatchObject({ awake: false });
});

test('G-NAGRODY-04 ten sam kod po zamknięciu aplikacji i z listy', phone, async (h) => {
  await signIn(h);
  const claim = await take(h);
  const code = () => top(h).locator('.c-code');
  await expect(code()).toHaveAttribute('aria-label', `Kod kuponu: ${[...claim.code].join(' ')}`);
  await h.restart();
  await show(h, 'guest.coupons');
  await h.tap(top(h).locator(`[data-morph="claim-${claim.id}"]`).getByRole('button', { name: 'Pokaż w lokalu' }));
  await expect(code()).toHaveAttribute('aria-label', `Kod kuponu: ${[...claim.code].join(' ')}`);
});

test('G-NAGRODY-05 o 0:00 kod znika, a punkty wracają', phone, async (h) => {
  await signIn(h);
  const had = await points(h);
  const claim = await take(h);
  await jump(h, new Date(Date.parse(claim.expiresAt) + 500).toISOString());
  await expect(top(h).locator('svg[role=img], .c-qr')).toHaveCount(0, { timeout: 2500 });
  await expect(top(h).getByRole('heading', { name: 'Czas minął' })).toBeVisible();
  await expect(top(h).getByText(new RegExp(`Masz teraz ${had}`))).toBeVisible();
});

test('G-NAGRODY-06 obsługa potwierdza, telefon świętuje sam', phone, async (h) => {
  await signIn(h);
  const claim = await take(h);
  await h.page.evaluate(() => {
    window.waves = new Set();
    const look = () => {
      const { clipPath } = document.querySelector('.c-flood')?.style ?? {};
      if (clipPath) window.waves.add(clipPath);
      requestAnimationFrame(look);
    };
    look();
  });
  expect((await staffTakes(h, claim.id)).value.ok).toBe(true);
  await expect(top(h).getByRole('heading', { name: 'Miłego!' })).toBeVisible({ timeout: 3000 });
  await expect(top(h).locator('.c-qr')).toHaveCount(0);
  expect(h.calls('feel.play').length).toBeGreaterThan(0);
  await expect.poll(() => h.page.evaluate(() => window.waves.size)).toBeGreaterThan(1);
});

test('G-NAGRODY-07 cofnięcie nie oddaje kuponu, oddanie pyta', phone, async (h) => {
  await signIn(h);
  const had = await points(h);
  const claim = await take(h);
  await h.emit('back', {});
  await h.wait(600);
  expect((await call(h, 'coupons.status', { claimId: claim.id })).value.status).toBe('active');
  await show(h, 'guest.claim', { claimId: claim.id });
  await h.tap(top(h).getByRole('button', { name: 'Oddaj kupon' }));
  await expect(top(h).getByRole('alert')).toBeVisible();
  await h.tap(top(h).getByRole('alert').getByRole('button', { name: 'Oddaj kupon' }));
  await expect(top(h).getByRole('heading', { name: 'Oddany' })).toBeVisible();
  expect(await points(h)).toBe(had);
});

test('G-NAGRODY-08 drugi kupon naraz: prowadzi do otwartego', phone, async (h) => {
  await signIn(h);
  const claim = await take(h);
  await venue(h, 'v-zorzyk');
  await expect(offer(h)).toContainText(claim.code);
  await sheet(h, 'offer', { offerId: 'o-zorzyk-kawa', venueId: 'v-zorzyk' });
  await expect(h.page.locator('.l-sheet')).toContainText('Masz już otwarty kupon');
  await h.emit('back', {});
  await h.wait(600);
  await h.tap(offer(h).getByRole('button', { name: /^Pokaż przy barze/ }));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.params.claimId ?? '')).toBe(claim.id);
});

test('G-NAGRODY-09 G-01 listy: historia po zalogowaniu, bez konta jedno wyjście', phone, async (h) => {
  for (const name of ['guest.coupons', 'guest.bookings']) {
    await show(h, name);
    await expect(top(h).getByRole('heading', { name: 'Kupony i stoliki', exact: true })).toBeVisible();
    await expect(top(h).getByRole('button', { name: 'Załóż konto' })).toBeVisible();
  }
  await signIn(h);
  await show(h, 'guest.coupons');
  // One list: the tables and the coupons that are over stand together, the latest first.
  const over = top(h).locator('.u-group').filter({ hasText: /^Minione/ });
  await expect(over.getByText(/wygasł/i)).toBeVisible();
  await expect(over.getByText(/wykorzystany/i)).toBeVisible();
});

test('W-19 ograniczony ruch: kupon i święto działają', { ...phone, reducedMotion: true, theme: 'dark' }, async (h) => {
  await signIn(h);
  const claim = await take(h);
  await staffTakes(h, claim.id);
  await expect(top(h).getByRole('heading', { name: 'Miłego!' })).toBeVisible({ timeout: 3000 });
});
