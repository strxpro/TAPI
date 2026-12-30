import { test } from './harness.mjs';
import { call, expect, faults, phone, screenName, sheet, show, signIn, top, venue } from './lokal/lib.mjs';

const jump = (h, iso) => h.page.clock.setSystemTime(new Date(iso));
const offer = (h) => top(h).locator('[data-morph=offer-o-zorzyk-sernik]');
const points = async (h) => (await call(h, 'points.get')).value.balance;
const state = (h) => top(h).locator('.k-head [role=status]');
/** The slider of the coupon: `far` in shares of the way. */
const slide = async (h, far) => {
  const track = await offer(h).locator('.k-slide').boundingBox();
  await h.drag(offer(h).locator('.k-slide-knob'), [(track.width - 56) * far, 0], { ms: 300, rest: 80 });
};
const take = async (h, offerId = 'o-zorzyk-sernik') => {
  const { value } = await call(h, 'coupons.claim', { offerId });
  await show(h, 'guest.claim', { claimId: value.id });
  return value;
};
/** The first person of the sample city owns Zorzyk too, so the same phone can play the staff. */
const staffTakes = (h, claimId) => call(h, 'biz.redeem.confirm', { venueId: 'v-zorzyk', claimId });

test('G-REZERWACJA-01 stolik w trzech dotknięciach', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).locator('[data-part=table]'));
  await h.wait(700);
  await h.tap(h.page.locator('.b-hours .k-key').nth(1));
  await h.wait(400);
  await h.tap(h.page.getByRole('button', { name: 'Rezerwuj', exact: true }));
  await expect.poll(() => screenName(h)).toBe('guest.booking');
  await expect(state(h)).toHaveText('Przyjęta');
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveText('16:00');
  const { value } = await call(h, 'biz.bookings.list', { venueId: 'v-zorzyk', date: '2027-01-13' });
  expect(value.bookings.some((one) => one.name === 'Ola' && one.time === '16:00')).toBe(true);
});

test('G-REZERWACJA-01 W-08 podwójny dotyk rezerwuje raz, większa grupa czeka na lokal', phone, async (h) => {
  await signIn(h);
  await sheet(h, 'book', { venueId: 'v-knotek' });
  for (let i = 0; i < 4; i++) await h.tap(h.page.getByRole('button', { name: 'Więcej' }).last());
  await h.wait(500);
  await h.tap(h.page.locator('.k-times button:not([aria-disabled])').first());
  await h.wait(400);
  const go = h.page.getByRole('button', { name: 'Rezerwuj', exact: true });
  await go.scrollIntoViewIfNeeded();
  await go.dblclick();
  await expect.poll(async () => (await call(h, 'bookings.mine', { when: 'upcoming' })).value.items.filter((one) => one.venue.id === 'v-knotek' && one.status === 'pending').length).toBe(1);
});

test('G-REZERWACJA-02 ktoś był szybszy: zdanie i świeże godziny', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  await h.tap(top(h).locator('[data-part=table]'));
  await h.wait(700);
  await h.tap(h.page.locator('.b-hours .k-key').first());
  await h.wait(400);
  await faults(h, { 'bookings.create': { code: 'full' } });
  await h.tap(h.page.getByRole('button', { name: 'Rezerwuj', exact: true }));
  await expect(h.page.getByText('Ktoś był szybszy. Wybierz inną godzinę.')).toBeVisible();
  await expect(h.page.locator('.b-hours .k-key').first()).toBeVisible();
  expect(await screenName(h)).toBe('guest.venue');
});

test('G-REZERWACJA-03 dzień zamknięty mówi to wprost', phone, async (h) => {
  await sheet(h, 'book', { venueId: 'v-knotek', date: '2027-01-18' });
  await expect(h.page.getByText('Tego dnia zamknięte.')).toBeVisible();
});

test('G-REZERWACJA-04 północ w trakcie nie zmienia wybranego dnia', { ...phone, now: '2027-01-13T22:58:00.000Z' }, async (h) => {
  await signIn(h);
  await sheet(h, 'book', { venueId: 'v-knotek', date: '2027-01-14' });
  await h.tap(h.page.locator('.k-times button:not([aria-disabled])').first());
  await expect(h.page.getByText(/czwartek, 14 stycznia/i)).toBeVisible();
  await jump(h, '2027-01-13T23:01:00.000Z');
  await h.wait(1200);
  await expect(h.page.getByText(/czwartek, 14 stycznia/i)).toBeVisible();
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
  const more = h.page.getByRole('button', { name: 'Więcej' }).last();
  const { value } = await call(h, 'venues.get', { venueId: 'v-zorzyk' });
  for (let i = 2; i < value.booking.maxParty; i++) await h.tap(more);
  await h.tap(h.page.getByRole('button', { name: 'Więcej osób? Zadzwoń do lokalu.' }));
  await expect.poll(() => h.calls('open.url').length).toBe(1);
});

test('G-REZERWACJA-08 lokal bez rezerwacji nie ma przycisku', phone, async (h) => {
  await venue(h, 'v-galgan');
  await expect(top(h).locator('[data-part=table]')).toHaveCount(0);
  await expect(top(h).getByRole('button', { name: 'Zadzwoń' })).toBeVisible();
});

test('G-NAGRODY-03 suwak puszczony w połowie nic, do końca bierze raz i świeci ekranem', phone, async (h) => {
  await signIn(h);
  await venue(h, 'v-zorzyk');
  const had = await points(h);
  await slide(h, 0.5);
  await h.wait(500);
  expect(await screenName(h)).toBe('guest.venue');
  expect(await points(h)).toBe(had);
  await slide(h, 1.05);
  await expect.poll(() => screenName(h)).toBe('guest.claim');
  expect(await points(h)).toBe(had - 200);
  await expect.poll(() => h.calls('screen.hold').at(-1)?.params).toMatchObject({ awake: true, bright: true });
  await h.page.evaluate(() => window.router.back());
  await expect.poll(() => h.calls('screen.hold').at(-1)?.params).toMatchObject({ awake: false });
});

test('G-NAGRODY-04 ten sam kod po zamknięciu aplikacji i z listy', phone, async (h) => {
  await signIn(h);
  const claim = await take(h);
  const code = top(h).getByRole('heading', { level: 1 });
  await expect(code).toHaveAttribute('aria-label', `Kod kuponu: ${[...claim.code].join(' ')}`);
  await h.restart();
  await show(h, 'guest.coupons');
  await h.tap(top(h).locator(`[data-morph="claim-${claim.id}"]`));
  await expect(top(h).getByRole('heading', { level: 1 })).toHaveAttribute('aria-label', `Kod kuponu: ${[...claim.code].join(' ')}`);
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
  expect(await h.page.evaluate(() => window.waves.size)).toBeGreaterThan(1);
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
  await expect(h.page.locator('.v-sheet')).toContainText('Masz już otwarty kupon');
  await h.emit('back', {});
  await h.wait(600);
  await h.tap(offer(h).getByRole('button', { name: /^Pokaż kupon/ }));
  await expect.poll(() => h.page.evaluate(() => window.router.screen.params.claimId ?? '')).toBe(claim.id);
});

test('G-NAGRODY-09 G-01 listy: historia po zalogowaniu, bez konta jedno wyjście', phone, async (h) => {
  await show(h, 'guest.coupons');
  await expect(top(h).getByRole('button', { name: 'Zaloguj się' })).toBeVisible();
  await show(h, 'guest.bookings');
  await expect(top(h).getByRole('button', { name: 'Zaloguj się' })).toBeVisible();
  await signIn(h);
  await show(h, 'guest.coupons');
  await expect(top(h).getByText('Wygasł')).toBeVisible();
  await expect(top(h).getByText('Wykorzystany')).toBeVisible();
});

test('W-19 ograniczony ruch: kupon i święto działają', { ...phone, reducedMotion: true, theme: 'dark' }, async (h) => {
  await signIn(h);
  const claim = await take(h);
  await staffTakes(h, claim.id);
  await expect(top(h).getByRole('heading', { name: 'Miłego!' })).toBeVisible({ timeout: 3000 });
});
