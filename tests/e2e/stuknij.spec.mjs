import { test } from './harness.mjs';
import { asked, call, count, expect, faults, later, phone, screenName, show, signIn, stands, top } from './stuknij/lib.mjs';

const button = (h, name) => top(h).getByRole('button', { name, exact: true });
const digits = (h) => h.page.getByRole('textbox', { name: /Kod ze stojaka/ });

test('G-STUKNIJ-01 stuknięcie daje 100 pkt, wpis, stempel i kawałek mapy', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await show(h, 'guest.tap');
  await asked(h);
  await h.tap(button(h, `Stuknij w ${stand.name}`));
  await expect(button(h, 'Dalej')).toBeVisible();
  await expect(top(h).getByText('+100').first()).toBeVisible();
  expect(await count(h, 'tap.checkIn')).toBe(1);
  await faults(h, {});
  expect((await call(h, 'points.get')).value.balance).toBe(100);
  expect((await call(h, 'tap.history')).value.items.map((visit) => visit.venue.id)).toEqual([stand.id]);
  expect((await call(h, 'tap.fog')).value.cells).toHaveLength(1);
  await h.wait(900);
  await h.tap(button(h, 'Dalej'));
});

test('G-STUKNIJ-01 święto czeka na odpowiedź i daje się pospieszyć dotknięciem', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await faults(h, { 'tap.checkIn': { delayMs: 2500 } });
  await show(h, 'guest.stamp', { code: stand.code });
  await h.wait(900);
  await expect(top(h).getByText('+100')).toHaveCount(0);
  await expect(top(h).getByText('+100').first()).toBeVisible({ timeout: 4000 });
  await h.page.touchscreen.tap(195, 300);
  await expect(button(h, 'Dalej')).toBeVisible({ timeout: 700 });
});

test('G-STUKNIJ-01 bębnienie palcem przyspiesza święto, ale niczego pod spodem nie otwiera', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await show(h, 'guest.stamp', { code: stand.code });
  await expect(top(h).getByText('+100').first()).toBeVisible({ timeout: 4000 });
  // From inside the page, with the time of a finger: a slow machine must not turn drumming into separate, calm touches.
  await h.page.evaluate(async () => {
    const start = performance.now();
    for (let i = 0; i < 9; i++) {
      const touch = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 195, clientY: 300 });
      Object.defineProperty(touch, 'timeStamp', { value: start + i * 90 });
      document.elementFromPoint(195, 300)?.dispatchEvent(touch);
      await new Promise(requestAnimationFrame);
    }
  });
  await expect(button(h, 'Dalej')).toBeVisible();
  // The last touch of the drumming carries a time 720 ms ahead of its frame: only after it does the calm begin.
  await h.wait(1200);
  expect(await screenName(h)).toBe('guest.stamp');
  // A calm touch is a choice again.
  const number = await top(h).getByText('+100').first().boundingBox();
  await h.page.touchscreen.tap(195, number.y + number.height / 2);
  await h.wait(800);
  expect(await screenName(h)).toBe('guest.points');
});

test('G-STUKNIJ-02 drugi raz: ten sam wynik, potem godzina, po 20 godzinach znowu 50', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  const first = (await call(h, 'tap.checkIn', { code: stand.code })).value;
  const again = (await call(h, 'tap.checkIn', { code: stand.code })).value;
  expect([again.id, again.repeated]).toEqual([first.id, true]);
  await later(h, 60);
  await show(h, 'guest.stamp', { code: stand.code });
  await expect(top(h).getByRole('alert')).toContainText('Punkty stąd już masz. Następne: jutro, 10:00');
  expect((await call(h, 'points.get')).value.balance).toBe(100);
  await later(h, 19 * 60 + 5);
  expect((await call(h, 'tap.checkIn', { code: stand.code })).value.earned).toBe(50);
});

test('G-STUKNIJ-03 kod z ręki stoi od razu na ekranie: małe litery, myślnik i spacja, zły kod zostaje do poprawienia', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await show(h, 'guest.tap');
  await expect(digits(h)).toHaveAttribute('inputmode', 'text');
  await expect(digits(h)).toHaveAttribute('autocapitalize', 'characters');
  await digits(h).pressSequentially('zzzz-zzzz');
  await expect(h.page.getByText(/Nie znamy tego kodu/)).toBeVisible();
  await expect(digits(h)).toHaveValue('ZZZZZZZZ');
  expect(await screenName(h)).toBe('guest.tap');
  for (let i = 0; i < 8; i++) await h.page.keyboard.press('Backspace');
  await digits(h).pressSequentially(`${stand.code.slice(0, 4).toLowerCase()}- ${stand.code.slice(4).toLowerCase()}`);
  await expect(button(h, 'Dalej')).toBeVisible({ timeout: 8000 });
});

test('G-STUKNIJ-03 nieznany kod z linku: „Wpisz kod” otwiera arkusz, a dobry kod daje stempel', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await show(h, 'guest.stamp', { code: 'ZZZZZZZZ' });
  await h.tap(button(h, 'Wpisz kod'));
  const sheet = h.page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Jeszcze 8 znaków' })).toBeVisible();
  await sheet.getByRole('textbox').pressSequentially(stand.code);
  await expect(button(h, 'Dalej')).toBeVisible({ timeout: 8000 });
});

for (const [name, answer] of [
  ['odmowa prowadzi do ustawień', { 'camera.scan': { status: 'cancelled' }, 'camera.permission': 'blocked' }],
  ['kod z obcej firmy niczego nie otwiera', { 'camera.scan': { status: 'code', text: 'https://example.com/s/ZRZYK222' } }],
  ['zamknięcie wraca bez słowa', { 'camera.scan': { status: 'cancelled' }, 'camera.permission': 'granted' }],
]) {
  test(`G-STUKNIJ-04 aparat otwiera się sam: ${name}`, { ...phone, native: answer }, async (h) => {
    await show(h, 'guest.tap');
    // Nothing has been touched yet.
    await expect.poll(() => h.calls('camera.scan').length).toBe(1);
    if (name.startsWith('kod')) await expect(h.page.getByText('To nie jest kod TAPI')).toBeVisible();
    await h.wait(400);
    expect(await screenName(h)).toBe('guest.tap');
    if (name.startsWith('odmowa')) {
      await expect(button(h, 'Aparat wyłączony')).toBeVisible();
      await h.tap(button(h, 'Włącz aparat w ustawieniach'));
      await expect.poll(() => h.calls('settings').length + h.calls('open').length).toBeGreaterThan(0);
    } else {
      await h.tap(button(h, 'Otwórz aparat'));
      await expect.poll(() => h.calls('camera.scan').length).toBe(2);
    }
    await expect(digits(h)).toBeVisible();
  });
}

test('G-STUKNIJ-04 kod przeczytany aparatem daje stempel bez dotykania czegokolwiek', { ...phone, native: { 'camera.scan': { status: 'code', text: 'https://tapi.app/s/ZRZYK222' } } }, async (h) => {
  await signIn(h);
  await asked(h);
  await show(h, 'guest.tap');
  await expect(button(h, 'Dalej')).toBeVisible({ timeout: 8000 });
  expect(await count(h, 'tap.checkIn')).toBe(1);
});

test('G-STUKNIJ-04 „Wpisz kod” w aparacie stawia kursor w polu kodu', { ...phone, native: { 'camera.scan': { status: 'manual' } } }, async (h) => {
  await show(h, 'guest.tap');
  await expect(digits(h)).toBeFocused();
});

test('G-STUKNIJ-04 teksty aparatu są w języku aplikacji', { ...phone, locale: 'it', native: { 'camera.scan': { status: 'cancelled' } } }, async (h) => {
  await show(h, 'guest.tap');
  await expect.poll(() => h.calls('camera.scan').length).toBe(1);
  expect(h.calls('camera.scan')[0].params.title).toBe('Codice sull’espositore');
});

test('G-STUKNIJ-05 strona nie prosi o własny aparat, a podwójny dotyk otwiera go raz', { ...phone, native: { 'camera.scan': () => new Promise((resolve) => setTimeout(() => resolve({ status: 'cancelled' }), 800)) } }, async (h) => {
  await h.page.evaluate(() => {
    globalThis.own = 0;
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => ((globalThis.own += 1), Promise.reject(new Error('no')));
  });
  await show(h, 'guest.tap');
  await h.wait(1300);
  expect(h.calls('camera.scan')).toHaveLength(1);
  const box = await button(h, 'Otwórz aparat').boundingBox();
  await h.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await h.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await h.wait(1100);
  expect(h.calls('camera.scan')).toHaveLength(2);
  expect(await h.page.evaluate(() => globalThis.own)).toBe(0);
});

test('G-STUKNIJ-06 naklejka bez konta: widać, ile czeka, po „Zbierz” trzeba się zalogować', { ...phone, boot: { start: 'cold', opened: { from: 'link', url: 'tapi://s/ZRZYK222' } } }, async (h) => {
  await expect(button(h, 'Zbierz')).toBeVisible({ timeout: 8000 });
  expect(await screenName(h)).toBe('guest.stamp');
  await expect(top(h).getByText('+100').first()).toBeVisible();
  await h.tap(button(h, 'Zbierz'));
  await expect(h.page.getByRole('dialog')).toBeVisible();
});

test('G-STUKNIJ-06 naklejka z kontem: na ciepło liczy się sama i raz', phone, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await asked(h);
  await h.emit('opened', { from: 'link', url: `tapi://s/${stand.code}` });
  await expect(button(h, 'Dalej')).toBeVisible({ timeout: 8000 });
  expect(await count(h, 'tap.checkIn')).toBe(1);
});

test('G-STUKNIJ-08 zamknięte, nieznany kod i wyłączony stojak mają swoje zdania', { ...phone, now: '2027-01-13T03:30:00.000Z' }, async (h) => {
  await signIn(h);
  const { code, name } = (await stands(h)).find((one) => one.name === 'Zorzyk');
  await show(h, 'guest.stamp', { code });
  await expect(top(h).getByRole('alert')).toContainText('Punkty zbierasz, gdy lokal jest otwarty.');
  await expect(top(h).getByText(name, { exact: true })).toBeVisible();
  // After hours the code still opens something true: the venue.
  await expect(button(h, 'Zajrzyj do lokalu')).toBeVisible();
  await show(h, 'guest.stamp', { code: 'ZZZZZZZZ' });
  await expect(top(h).getByRole('alert')).toContainText('Lokal mógł wymienić stojak');
  await faults(h, { 'tap.checkIn': { code: 'not_allowed', details: { reason: 'off' } } });
  await show(h, 'guest.stamp', { code });
  await expect(top(h).getByRole('alert')).toContainText('Ten lokal nie zbiera teraz stuknięć');
});

test('G-STUKNIJ-08 własny lokal: próba bez punktów', phone, async (h) => {
  await signIn(h, 'pierwsza@example.org', 'Ewa');
  const all = await stands(h);
  let own;
  for (const one of all) {
    if ((await call(h, 'tap.preview', { code: one.code })).value && (await call(h, 'tap.checkIn', { code: one.code })).value?.test) own ??= one;
  }
  expect(own).toBeTruthy();
  await show(h, 'guest.stamp', { code: own.code });
  await expect(top(h).getByText('Stojak działa. To próba, bez punktów.').first()).toBeVisible();
});

test('G-STUKNIJ-09 bez sieci mówi wprost, a ponowienie daje jedno święto', { ...phone, allowErrors: true }, async (h) => {
  await signIn(h);
  const [stand] = await stands(h);
  await faults(h, { 'tap.checkIn': { code: 'offline', times: 1 } });
  await show(h, 'guest.stamp', { code: stand.code });
  await expect(top(h).getByRole('alert')).toContainText('Punkty jeszcze nie weszły');
  expect((await call(h, 'points.get')).value.balance).toBe(0);
  await h.tap(button(h, 'Jeszcze raz'));
  await expect(button(h, 'Dalej')).toBeVisible();
  expect((await call(h, 'points.get')).value.balance).toBe(100);
});

test('G-STUKNIJ-10 nowy poziom i drugi tydzień serii', phone, async (h) => {
  await signIn(h);
  const [a, b, c] = await stands(h);
  await call(h, 'tap.checkIn', { code: a.code });
  await later(h, 7 * 24 * 60);
  await show(h, 'guest.stamp', { code: b.code });
  await expect(top(h).getByText('za 2. tydzień')).toBeVisible();
  await expect(top(h).getByText('+120').first()).toBeVisible();
  await show(h, 'guest.stamp', { code: c.code });
  await expect(top(h).getByText('Nowy poziom')).toBeVisible();
  await h.page.touchscreen.tap(195, 400);
  await expect(button(h, 'Dalej')).toBeVisible();
});

test('W-19 ograniczony ruch i 320 px: wszystko jest i nic nie wystaje', { ...phone, reducedMotion: true, width: 320, height: 640, theme: 'dark' }, async (h) => {
  await signIn(h);
  const all = await stands(h);
  await show(h, 'guest.stamp', { code: all.find((one) => one.name.length > 20).code });
  await expect(button(h, 'Dalej')).toBeVisible();
  expect(await h.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
