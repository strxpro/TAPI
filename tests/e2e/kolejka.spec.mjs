import { readFileSync } from 'node:fs';
import { expect, test } from './harness.mjs';
import { call, enter, faults, onScreen, phone } from './admin-kolejka/admin.mjs';

const button = (h, word) => h.page.locator('.k-decide-card .k-button', { hasText: new RegExp(`^${word}$`) });
const calm = { ...phone, reducedMotion: 'reduce' };
const left = async (h) => (await call(h, 'admin.queue.list')).items.map(({ id }) => id);

test('A-KOLEJKA-01 decyzja jednym rzutem, cofnięcie wraca ze sprawą', phone, async (h) => {
  await enter(h);
  await expect(h.page.locator('.aq-ask')).toContainText('Usunąć');
  const before = await left(h);
  // Right = yes; a report asks for the reason, and only then the server hears of it.
  await h.drag('.aq-ask', [300, 0], { ms: 180 });
  await expect(h.page.locator('.aq-why')).toBeVisible();
  expect(await left(h)).toEqual(before);
  await h.tap('.aq-why .k-block >> nth=0');
  await expect(h.page.locator('.aq-undo')).toContainText('Usunięte');
  expect(await left(h)).toEqual(before.slice(1));
  await h.wait(500);
  await h.tap('.aq-undo button');
  await expect(h.page.locator('.aq-ask')).toContainText('Usunąć');
  await expect.poll(() => left(h)).toEqual(before);
  await expect(h.page.locator('.aq-undo')).toHaveCount(0);
});

test('A-KOLEJKA-02 odmowa ma powód, własne słowa też', calm, async (h) => {
  await enter(h);
  await button(h, 'Zostaw').click();
  await expect(h.page.locator('.aq-why')).toBeVisible();
  await h.wait(500);
  await h.tap('text=/^Wróć$/');
  await expect(h.page.locator('.aq-why')).toHaveCount(0);
  await expect(button(h, 'Zostaw')).toBeVisible();
  await h.wait(600);
  await button(h, 'Zostaw').click();
  await h.wait(500);
  await h.tap('.aq-why .k-block >> nth=-1');
  await h.page.fill('.sheet textarea', 'Sprawdzone na miejscu.');
  await h.wait(400);
  await h.tap('.sheet .k-button');
  await expect(h.page.locator('.aq-undo')).toContainText('Zostaje');
  const log = (await call(h, 'admin.audit.list', { limit: 5 })).items;
  expect(log.some(({ action }) => action === 'admin.queue.decide')).toBe(true);
});

test('A-KOLEJKA-03 ktoś był szybszy: jedno zdanie i następna sprawa', calm, async (h) => {
  await enter(h);
  const [first] = await left(h);
  await faults(h, { 'admin.queue.decide': { code: 'conflict', details: { reason: 'changed', id: null }, times: 1 } });
  await button(h, 'Usuń').click();
  await h.wait(500);
  await h.tap('.aq-why .k-block >> nth=0');
  await expect(h.page.locator('body')).toContainText('już to rozstrzygnął');
  await expect(h.page.locator('.aq-undo')).toHaveCount(0);
  await expect(h.page.locator('.aq-ask')).not.toContainText('opinię');
  expect((await left(h))[0]).toBe(first);
});

test('A-KOLEJKA-04 podobny lokal widać na karcie', calm, async (h) => {
  await enter(h);
  for (let i = 0; i < 12; i++) {
    const [top] = (await call(h, 'admin.queue.list')).items;
    if (top.kind === 'venue' && top.venue.name === 'Cafe Zorzyk') break;
    await call(h, 'admin.queue.decide', { itemId: top.id, approve: true, reason: 'other', text: 'Tak' });
  }
  await expect(h.page.locator('.aq-warn')).toContainText('Zorzyk');
  await expect(h.page.locator('.aq-ask')).toContainText('Cafe Zorzyk');
});

test('A-KOLEJKA-05 pusta kolejka to dobra wiadomość', calm, async (h) => {
  await enter(h);
  for (let i = 0; i < 30; i++) {
    const [top] = (await call(h, 'admin.queue.list')).items;
    if (!top) break;
    await call(h, 'admin.queue.decide', { itemId: top.id, approve: top.kind === 'account_deletion', reason: 'other', text: 'Tak' });
  }
  await expect(onScreen(h).getByRole('heading', { name: 'Czysto' })).toBeVisible();
  await expect(h.page.locator('.k-decide')).toHaveCount(0);
});

test('W-02 W-06 bez odpowiedzi serwera karta wraca i nic nie jest zrobione', calm, async (h) => {
  await enter(h);
  const before = await left(h);
  await faults(h, { 'admin.queue.decide': { code: 'offline', times: 1 } });
  await button(h, 'Usuń').click();
  await h.wait(500);
  await h.tap('.aq-why .k-block >> nth=0');
  await expect(h.page.locator('.k-say, [role=alert]').first()).toBeVisible();
  await expect(h.page.locator('.aq-undo')).toHaveCount(0);
  expect(await left(h)).toEqual(before);
  await h.wait(400);
  await h.tap('.aq-why .k-block >> nth=0');
  await expect(h.page.locator('.aq-undo')).toContainText('Usunięte');
});

test('W-05 kolejka: czekanie, brak sieci i powrót', calm, async (h) => {
  await h.page.waitForFunction(() => Boolean(window.data?.engine));
  await faults(h, { 'admin.queue.list': { code: 'offline', times: 1 } });
  await enter(h);
  const again = h.page.locator('.k-block [data-press], .k-button').first();
  await expect(again).toBeVisible();
  await expect(h.page.locator('.k-decide')).toHaveCount(0);
});

for (const [locale, word] of [['en', /Remove|Keep/], ['it', /Rimuov|Elimin|Togli/]]) {
  test(`W-11 W-21 kolejka po ${locale} mieści się na 320 px`, { ...calm, width: 320, height: 640, locale }, async (h) => {
    await enter(h);
    await expect(h.page.locator('.k-decide-card')).toContainText(word);
    expect(await h.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

test('A-KOLEJKA-01 W-06 cofnięcie bez sieci: droga powrotu zostaje i za drugim razem działa', { ...calm, allowErrors: true }, async (h) => {
  await enter(h);
  const before = await left(h);
  await button(h, 'Usuń').click();
  await h.wait(500);
  await h.tap('.aq-why .k-block >> nth=0');
  await expect(h.page.locator('.aq-undo')).toContainText('Usunięte');
  await faults(h, { 'admin.queue.undo': { code: 'offline' } });
  await h.wait(300);
  await h.tap('.aq-undo button');
  await h.wait(700);
  await expect(h.page.locator('.aq-undo')).toHaveCount(1);
  expect(await left(h)).toEqual(before.slice(1));
  await faults(h, {});
  await h.tap('.aq-undo button');
  await expect.poll(() => left(h)).toEqual(before);
  await expect(h.page.locator('.aq-undo')).toHaveCount(0);
});

test('W-08 cała kolejka niecierpliwym palcem: podwójne stuknięcie rozstrzyga jedną sprawę', { ...phone, timeout: 90_000 }, async (h) => {
  await enter(h);
  let open = (await left(h)).length;
  expect(open).toBeGreaterThan(5);
  while (open > 0) {
    await h.wait(500);
    const box = await h.page.locator('.k-decide-card .k-button').last().boundingBox();
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await h.tap(at);
    await h.page.touchscreen.tap(at.x, at.y);
    await h.wait(900);
    if (await h.page.locator('.aq-why').count()) await h.tap('.aq-why .k-block >> nth=0');
    await expect.poll(async () => (await left(h)).length).toBe(open - 1);
    open -= 1;
  }
  await expect(onScreen(h)).toContainText('Czysto');
});

test('A-KOLEJKA-02 W-15 Wstecz przy powodach oddaje kartę, nic nie rozstrzyga', calm, async (h) => {
  await enter(h);
  const before = await left(h);
  await button(h, 'Zostaw').click();
  await expect(h.page.locator('.aq-why')).toBeVisible();
  await h.wait(400);
  await h.emit('back', {});
  await expect(h.page.locator('.aq-why')).toHaveCount(0);
  await expect(h.page.locator('.aq-ask')).toContainText('Usunąć');
  expect(await left(h)).toEqual(before);
});

/** The films of the demo lie beside the app, as on the site. */
const films = (url) => {
  const name = /\/foto\/film\/([\w-]+\.mp4)$/.exec(url)?.[1];
  return name && { contentType: 'video/mp4', headers: { 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' }, body: readFileSync(new URL(`../../assets/foto/film/${name}`, import.meta.url)) };
};
test('A-KOLEJKA-06 zgłoszoną relację z filmem widać całą i z dźwiękiem', { ...phone, network: films }, async (h) => {
  await enter(h);
  const row = onScreen(h).locator('.aq-tab, .ap-rows > *').filter({ hasText: /Relacja lokalu/ }).first();
  await row.scrollIntoViewIfNeeded();
  await h.wait(300);
  await h.tap(row);
  const play = h.page.getByRole('button', { name: 'Obejrzyj film' });
  await expect(play).toBeVisible();
  await h.wait(600);
  await h.tap(play);
  const film = h.page.locator('.aq-film video');
  await expect(film).toHaveCount(1);
  await expect.poll(() => film.evaluate((one) => !one.paused && !one.muted && one.currentTime > 0.2)).toBe(true);
  // The film closes and the matter is still there, undecided.
  const before = await left(h);
  await h.page.keyboard.press('Escape');
  await expect(film).toHaveCount(0);
  await expect(play).toBeVisible();
  expect(await left(h)).toEqual(before);
});

test('A-KOLEJKA-06 film, który się nie wczytał, mówi o tym i wczytuje się jeszcze raz', { ...phone, network: (url) => (/film/.test(url) && !globalThis.__filmOk ? { status: 404, body: '' } : films(url)) }, async (h) => {
  globalThis.__filmOk = false;
  await enter(h);
  const row = onScreen(h).locator('.aq-tab, .ap-rows > *').filter({ hasText: /Relacja lokalu/ }).first();
  await row.scrollIntoViewIfNeeded();
  await h.wait(300);
  await h.tap(row);
  await h.wait(900);
  await h.tap(h.page.getByRole('button', { name: 'Obejrzyj film' }));
  const again = h.page.getByRole('button', { name: 'Wczytaj jeszcze raz' });
  await expect(again).toBeVisible();
  globalThis.__filmOk = true;
  await h.wait(500);
  await h.tap(again);
  await expect(again).toHaveCount(0);
  await expect.poll(() => h.page.locator('.aq-film video').evaluate((one) => one.currentTime > 0.2)).toBe(true);
});
