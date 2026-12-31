import { expect } from './harness.mjs';
import { ask, check, faults, press } from './biz-start/phone.mjs';

const at = 'redeem';
const coupon = (api) => api.call('coupons.claim', { offerId: 'o-zorzyk-kawa' });
const type = async (h, code, gap = 0) => {
  await h.page.getByRole('radio', { name: 'Wpisz kod' }).last().click();
  await h.wait(500);
  for (const key of code) {
    await h.page.getByRole('button', { name: `Znak ${key}`, exact: true }).click({ force: true });
    if (gap) await h.wait(gap);
  }
};
const big = (h, word) => h.page.getByRole('heading', { name: word }).last();

check('B-ODBIERZ-01 B-ODBIERZ-02 kod wpisany: TAK, przytrzymanie, wydane; drugi raz NIE z godziną', { at, before: coupon }, async (h) => {
  await type(h, h.extra.code);
  await expect(big(h, /^TAK/)).toBeVisible();
  expect((await ask(h, 'coupons.status', { claimId: h.extra.id })).value.status).toBe('active');
  await h.hold(h.page.locator('.k-hold-hand'), 1400);
  await expect(big(h, 'Nagroda odebrana')).toBeVisible();
  expect((await ask(h, 'coupons.status', { claimId: h.extra.id })).value.status).toBe('used');
  await h.wait(600);
  await press(h, 'Następny');
  await type(h, h.extra.code);
  await expect(big(h, 'NIE')).toBeVisible();
  await expect(h.page.getByRole('img', { name: /Już wykorzystany/ }).or(h.page.getByText(/Już wykorzystany/)).first()).toBeVisible();
});

check('B-ODBIERZ-05 przerwane przytrzymanie niczego nie wydaje', { at, before: coupon }, async (h) => {
  await type(h, h.extra.code);
  await expect(big(h, /^TAK/)).toBeVisible();
  await h.hold(h.page.locator('.k-hold-hand'), 500);
  await h.wait(900);
  await expect(big(h, /^TAK/)).toBeVisible();
  expect((await ask(h, 'coupons.status', { claimId: h.extra.id })).value.status).toBe('active');
});

check('B-ODBIERZ-05 wstecz w trakcie sprawdzania i na „TAK” wraca do skanera, kupon zostaje ważny', { at, before: coupon }, async (h) => {
  await faults(h, { 'biz.redeem.preview': { delayMs: 1200, times: 1 } });
  await type(h, h.extra.code);
  await h.emit('back', {});
  await h.wait(1500);
  await expect(big(h, 'Odbierz nagrodę')).toBeVisible();
  await expect(big(h, /^TAK/)).toHaveCount(0);
  await type(h, h.extra.code);
  await expect(big(h, /^TAK/)).toBeVisible();
  await h.emit('back', {});
  await expect(big(h, 'Odbierz nagrodę')).toBeVisible();
  expect((await ask(h, 'coupons.status', { claimId: h.extra.id })).value.status).toBe('active');
});

check('B-ODBIERZ-01 zeskanowany kod gościa', {
  at, before: coupon,
  native: { 'camera.scan': () => ({ status: 'code', text: globalThis.__token }) },
}, async (h) => {
  globalThis.__token = `https://tapi.app/k/${h.extra.token}`;
  await press(h, /^Skanuj/);
  await expect(big(h, /^TAK/)).toBeVisible();
  expect(h.calls('camera.scan')[0].params.accept).toEqual(['https://tapi.app/k/']);
});

check('B-ODBIERZ-01 skan stojaka to nie kupon, zły kod to NIE', { at, native: { 'camera.scan': { status: 'code', text: 'https://tapi.app/s/ZRZYK222' } } }, async (h) => {
  await press(h, /^Skanuj/);
  await expect(h.page.getByRole('alert')).toContainText('To nie jest kod kuponu');
  await type(h, 'ABCDEF');
  await expect(big(h, 'NIE')).toBeVisible();
  await expect(h.page.getByText(/Nie ma takiego kuponu/).first()).toBeAttached();
});

check('B-ODBIERZ-01 kupon z innego lokalu', { at, before: (api) => api.call('coupons.claim', { offerId: 'o-ulep-kubek' }) }, async (h) => {
  await type(h, h.extra.code);
  await expect(big(h, 'NIE')).toBeVisible();
  await expect(h.page.getByText(/innego lokalu/).first()).toBeAttached();
});

check('B-ODBIERZ-03 klawiatura: tylko znaki kodu, 56 px, szybkie palce niczego nie gubią', { at }, async (h) => {
  await h.page.getByRole('radio', { name: 'Wpisz kod' }).last().click();
  await h.wait(500);
  const keys = h.page.getByRole('button', { name: /^Znak / });
  expect((await keys.allInnerTexts()).join('').replace(/\s/g, '')).toBe('23456789ABCDEFGHJKMNPQRSTUVWXYZ');
  for (const key of await keys.all()) expect((await key.boundingBox()).height).toBeGreaterThanOrEqual(56);
  await faults(h, { 'biz.redeem.preview': { delayMs: 600 } });
  await h.page.evaluate(async () => {
    for (const key of 'QWERTY') {
      const el = [...document.querySelectorAll('.od-keys button')].find((one) => one.getAttribute('aria-label') === `Znak ${key}`);
      el.click();
      await new Promise((done) => setTimeout(done, 20));
    }
  });
  await expect(h.page.locator('.od-code')).toHaveAttribute('aria-label', /6.z.6/);
  await expect(h.page.locator('.od-code')).toHaveText(/Q\s*W\s*E\s*R\s*T\s*Y/);
  await expect(big(h, 'NIE')).toBeVisible();
});

check('B-ODBIERZ-04 czas mija na oczach: „Czas minął”', { at, before: coupon }, async (h) => {
  await faults(h, {});
  await type(h, h.extra.code);
  await expect(h.page.getByRole('timer')).toContainText('jeszcze 14:');
  await h.page.clock.setSystemTime(new Date('2027-01-13T10:48:00Z'));
  await expect(big(h, 'NIE')).toBeVisible({ timeout: 15_000 });
  await expect(h.page.getByText('Czas minął').first()).toBeAttached();
  await expect(h.page.locator('.k-hold-hand')).toHaveCount(0);
});

check('B-ODBIERZ-06 bez sieci ani TAK, ani NIE; po powrocie sieci jeden ruch', { at, before: coupon, allowErrors: true }, async (h) => {
  await faults(h, { 'biz.redeem.preview': { code: 'offline', times: 2 } });
  await type(h, h.extra.code);
  await expect(big(h, 'Nie wiemy')).toBeVisible();
  await expect(h.page.getByRole('heading', { name: /^(TAK|NIE)$/ })).toHaveCount(0);
  await h.wait(700);
  await faults(h, {});
  await press(h, 'Sprawdź jeszcze raz');
  await expect(big(h, /^TAK/)).toBeVisible();
});

check('B-ODBIERZ-06 za dużo prób: godzina następnej', { at, allowErrors: true }, async (h) => {
  await faults(h, { 'biz.redeem.preview': { code: 'limit', details: { what: 'code_attempts', max: 10, retryAt: '2027-01-13T11:15:00Z' } } });
  await type(h, 'ABCDEF');
  await expect(big(h, 'Chwila')).toBeVisible();
  await expect(h.page.getByText(/12:15/).first()).toBeAttached();
});

check('B-ODBIERZ-02 nie wiadomo, czy przeszło: drugi raz bezpiecznie', { at, before: coupon, allowErrors: true }, async (h) => {
  await type(h, h.extra.code);
  await faults(h, { 'biz.redeem.confirm': { code: 'offline', times: 2 } });
  await h.hold(h.page.locator('.k-hold-hand'), 1400);
  await expect(h.page.getByRole('alert')).toContainText('Nie wiemy, czy przeszło');
  await faults(h, {});
  await h.hold(h.page.locator('.k-hold-hand'), 1400);
  await expect(big(h, 'Nagroda odebrana')).toBeVisible();
});
