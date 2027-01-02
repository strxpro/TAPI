/** The kit alone, on its own showcase page (src/view/kit/showcase.tsx). */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import decodeQR from '../../node_modules/qr/decode.js';
import { expect, test } from './harness.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const folder = mkdtempSync(join(tmpdir(), 'tapi-zestaw-'));
const view = join(folder, 'kit.html');
after(() => rmSync(folder, { recursive: true, force: true }));
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=src/view/kit/showcase.tsx', `--out=${view}`], { cwd: ROOT, encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const scene = (name, options = {}) => ({ view, path: `/#s=${name}${options.zoom ? `&zoom=${options.zoom}` : ''}`, ...options });
const button = (h, name) => h.page.getByRole('button', { name, exact: true });
const middle = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const skinOf = (locator) => locator.locator('.k-skin').first();

/** Every letter of every word lies inside its block, and nothing scrolls sideways. */
const spill = (h) =>
  h.page.evaluate(() => {
    const bad = [];
    for (const word of document.querySelectorAll('.k-word')) {
      const box = word.getBoundingClientRect();
      if (!box.width || getComputedStyle(word).visibility === 'hidden') continue;
      for (const line of word.children) {
        const at = line.getBoundingClientRect();
        if (at.left < box.left - 1.5 || at.right > box.right + 1.5) bad.push(`${line.textContent}: ${at.left - box.left} / ${at.right - box.right}`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) bad.push('strona przewija się w bok');
    return bad;
  });

for (const name of ['city', 'choosing', 'venue', 'today', 'queue', 'form', 'dense', 'states', 'hard', 'scanner', 'icons', 'guziki', 'papier', 'stolik', 'adresy', 'pietra']) {
  for (const [width, zoom, theme] of [[320, 130, 'dark'], [430, 100, 'light']]) {
    test(`${name}: litery w swoich polach, ${width} px, tekst ${zoom} %, ${theme}`, scene(name, { width, zoom, theme }), async (h) => {
      await h.wait(400);
      expect(await spill(h)).toEqual([]);
      // Whatever can be pressed has a name and is big enough for a thumb.
      const poor = await h.page.evaluate(() =>
        [...document.querySelectorAll('[data-press]')]
          .filter((el) => el.checkVisibility() && !el.closest('.k-bars'))
          // A small button answers around itself: its ::after is the field of the finger.
          .map((el) => [el, Math.max(el.offsetWidth, parseFloat(getComputedStyle(el, '::after').width) || 0), Math.max(el.offsetHeight, parseFloat(getComputedStyle(el, '::after').height) || 0)])
          .filter(([el, width, height]) => height < 44 || width < 44 || !(el.getAttribute('aria-label') || el.textContent.trim()))
          .map(([el, width, height]) => `${el.textContent} ${width}×${height}`),
      );
      expect(poor).toEqual([]);
    });
  }
}

test('nagłówek chowa się w zwarty pasek i wraca, a rama o tym wie', scene('city', { height: 640 }), async (h) => {
  const bar = h.page.locator('.k-pagebar');
  await expect(bar).not.toHaveAttribute('data-on', 'true');
  await expect(button(h, 'Szukaj wyżej')).toHaveCount(0);
  await h.page.locator('.k-view').evaluate((view) => (view.scrollTop = 300));
  await expect(bar).toHaveAttribute('data-on', 'true');
  await expect(h.page.locator('html')).toHaveAttribute('data-compact', '');
  await expect(button(h, 'Szukaj wyżej')).toBeVisible();
  await h.page.locator('.k-view').evaluate((view) => (view.scrollTop = 0));
  await expect(h.page.locator('html')).not.toHaveAttribute('data-compact', '');
});

test('pasek: czarne pole stoi pod wybraną częścią i jest najszersze, strzałki działają', scene('choosing'), async (h) => {
  const pill = () => h.page.getByRole('radio', { name: 'Tydzień' }).evaluate((el) => {
    const skin = el.querySelector('.k-pasek-skin');
    const right = parseFloat(/inset\(0px ([\d.]+)px|inset\(0 ([\d.]+)px/.exec(skin.style.clipPath).slice(1).find(Boolean));
    return [Math.round(skin.getBoundingClientRect().x), Math.round(skin.offsetWidth - right)];
  });
  const part = (name) => h.page.getByRole('radio', { name, exact: true }).evaluate((el) => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.width)]; });
  await h.page.getByRole('radio', { name: 'Tydzień' }).click();
  await h.wait(500);
  const [at, stands] = [await pill(), await part('Tydzień')];
  expect(Math.max(...at.map((n, i) => Math.abs(n - stands[i])))).toBeLessThanOrEqual(1);
  expect((await part('Tydzień'))[1]).toBeGreaterThan((await part('Dzień'))[1] * 1.2);
  await h.page.keyboard.press('ArrowRight');
  await expect(h.page.getByRole('radio', { name: 'Miesiąc' })).toHaveAttribute('aria-checked', 'true');
  await h.tap(h.page.getByRole('switch', { name: /Rezerwuj online/ }));
  await expect(h.page.getByRole('switch', { name: /Rezerwuj online/ })).toHaveAttribute('aria-checked', 'true');
});

test('„Przesuń”: za krótko wraca, do końca raz', scene('today'), async (h) => {
  const slide = h.page.locator('.k-slide');
  await slide.scrollIntoViewIfNeeded();
  const box = await slide.boundingBox();
  const at = { x: box.x + 28, y: box.y + 28 };
  await h.drag(at, [90, 0], { ms: 300 });
  await h.wait(500);
  await expect(h.page.getByText('bez zmian')).toBeVisible();
  await h.drag(at, [box.width - 40, 0], { ms: 300 });
  await expect(h.page.getByText('wydane: 1')).toBeVisible();
});

test('przytrzymanie: za krótko nic, do końca raz, z klawiatury też', scene('venue'), async (h) => {
  const hold = h.page.getByRole('button', { name: /Odbierz Gyoza/ });
  const at = await middle(hold);
  await h.page.mouse.move(at.x, at.y);
  await h.page.mouse.down();
  await h.wait(500);
  await h.page.mouse.up();
  await h.wait(300);
  await expect(h.page.getByText('Twoje')).toHaveCount(0);
  await hold.focus();
  await h.page.keyboard.down(' ');
  await h.wait(1500);
  await h.page.keyboard.up(' ');
  await expect(h.page.getByText('Twoje').first()).toBeAttached();
  // Each hold goes to the phone in one piece, dense enough to be felt growing, and is called off with the finger.
  const holds = h.calls('feel.play').filter(({ params }) => params.id);
  expect(holds.length).toBe(2);
  expect(holds[0].params.pattern.filter((step) => step.type).length).toBeGreaterThan(8);
  expect(h.calls('feel.stop').map(({ params }) => params.id)).toEqual(expect.arrayContaining(holds.map(({ params }) => params.id)));
});

test('przytrzymanie dla czytnika ekranu: stuknięcie pyta wprost', scene('venue'), async (h) => {
  await h.page.getByRole('button', { name: /Odbierz Gyoza/ }).evaluate((el) => el.click());
  await button(h, 'Tak').click();
  await expect(h.page.getByText('Twoje')).toHaveCount(0);
  await h.wait(700);
  await button(h, 'Tak').click();
  await expect(h.page.getByText('Twoje').first()).toBeAttached();
});

test('jedno stuknięcie w Przytrzymaj niczego nie odbiera ani nie pyta', scene('venue'), async (h) => {
  await h.tap(h.page.getByRole('button', { name: /Odbierz Gyoza/ }));
  await h.wait(200);
  await expect(button(h, 'Tak')).toHaveCount(0);
  await expect(h.page.getByText('Twoje')).toHaveCount(0);
});

const pull = async (h, dx, steps = 8) => {
  await h.page.mouse.move(200, 300);
  await h.page.mouse.down();
  await h.page.mouse.move(200 + dx, 300, { steps });
};
test('decyzja: krótki ruch wraca, rzut zatwierdza, Cofnij przywraca kartę', scene('queue'), async (h) => {
  await pull(h, 60);
  await h.wait(150);
  await h.page.mouse.up();
  await h.wait(500);
  await expect(h.page.getByRole('heading', { name: /Bułkę/ })).toBeVisible();
  await pull(h, 180, 4);
  await h.page.mouse.up();
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toBeVisible();
  await h.page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(h.page.getByRole('heading', { name: /Bułkę/ })).toBeVisible();
  await h.wait(900);
  await button(h, 'Nie').click();
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toBeVisible();
});

test('pola: etykieta zostaje, błąd pod polem, kod z wklejenia', scene('form'), async (h) => {
  await button(h, 'Zapisz').click();
  await expect(h.page.getByRole('alert')).toHaveText('Tu brakuje małpy.');
  const mail = h.page.getByLabel('E-mail', { exact: true });
  await expect(mail).toHaveAttribute('aria-invalid', 'true');
  expect(await mail.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  const code = h.page.getByLabel('Kod z e-maila');
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await code.fill('');
  await code.fill('12 34-56 789');
  await expect(code).toHaveValue('123456');
});

test('kod QR czyta się ze zrzutu, w ciemnym motywie też', scene('dense', { theme: 'dark', scale: 2 }), async (h) => {
  const qr = h.page.getByRole('img', { name: 'Kod QR' });
  await qr.scrollIntoViewIfNeeded();
  await h.wait(500);
  const png = (await qr.screenshot()).toString('base64');
  const image = await h.page.evaluate(async (data) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${data}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    const pen = canvas.getContext('2d');
    pen.drawImage(picture, 0, 0);
    return { width: canvas.width, height: canvas.height, data: [...pen.getImageData(0, 0, canvas.width, canvas.height).data] };
  }, png);
  expect(decodeQR({ ...image, data: Uint8Array.from(image.data) })).toBe('https://tapi.city/k/7K2MQX');
});

test('lista: przesunięcie usuwa, Cofnij oddaje', scene('dense'), async (h) => {
  const row = h.page.getByRole('button', { name: /Marek/ });
  await row.scrollIntoViewIfNeeded();
  const at = await middle(row);
  await h.page.mouse.move(at.x + 120, at.y);
  await h.page.mouse.down();
  await h.page.mouse.move(at.x - 110, at.y, { steps: 6 });
  await h.page.mouse.up();
  await expect(row).toHaveCount(0);
  await h.page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(row).toBeVisible();
});

test('ograniczony ruch: bez lotu, wszystko działa', scene('venue', { reducedMotion: true }), async (h) => {
  await h.page.getByRole('radio', { name: 'Menu' }).click();
  await h.wait(120);
  await expect(h.page.locator('[data-moving]')).toHaveCount(0);
  await expect(h.page.getByText('Shoyu')).toBeVisible();
});

test('pętla rysowania gaśnie, gdy nic się nie rusza', scene('city'), async (h) => {
  await h.wait(600);
  const frames = await h.page.evaluate(async () => {
    let count = 0;
    const real = window.requestAnimationFrame;
    window.requestAnimationFrame = (then) => (count++, real(then));
    await new Promise((done) => setTimeout(done, 400));
    window.requestAnimationFrame = real;
    return count;
  });
  expect(frames).toBe(0);
});

test('przytrzymanie odmówione wraca i da się przytrzymać znowu', scene('hard', { height: 1200 }), async (h) => {
  const hold = h.page.getByRole('button', { name: /^Usuń/ });
  await h.hold(hold, 1500);
  await expect(h.page.locator('.k-hold-face').first()).toContainText('Razy 1');
  await expect(h.page.locator('.k-hold-fill')).toBeHidden();
  await h.hold(hold, 1500);
  await expect(h.page.locator('.k-hold-face').first()).toContainText('Razy 2');
});

test('wielkie litery w polu ustępują długiej nazwie', scene('hard'), async (h) => {
  const field = h.page.locator('.k-field[data-look=word] input');
  const size = () => field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await field.fill('Kot');
  const short = await size();
  await field.fill('Wieczór planszówek i pierogów');
  expect(await size()).toBeLessThan(short);
  expect(await field.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('wiersz listy: słowa nie pękają, dopisek schodzi pod spód', scene('hard', { width: 320, zoom: 130 }), async (h) => {
  const row = h.page.locator('.k-item', { hasText: 'Śródmiejska' });
  const broken = await row.evaluate((el) => {
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const bad = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const word of node.data.matchAll(/\p{L}+/gu)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (range.getClientRects().length > 1) bad.push(word[0]);
      }
    }
    return bad;
  });
  expect(broken).toEqual([]);
});

test('jedno dotknięcie to jeden wzór: krótkie stuknięcie na przewijanym ekranie nie gra dwa razy', scene('hard', { height: 1200 }), async (h) => {
  await h.page.evaluate(() => { window.__feelLog = []; });
  await h.page.getByRole('radio', { name: 'Przerwij' }).evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const at = { bubbles: true, pointerId: 9, isPrimary: true, clientX: x + width / 2, clientY: y + height / 2 };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    el.dispatchEvent(new PointerEvent('pointerup', at));
    el.click();
  });
  expect(await h.page.evaluate(() => window.__feelLog)).toEqual(['zatrzask']);
});

test('decyzja: karta w locie daje się złapać i cofnąć, zanim cokolwiek poszło', scene('queue'), async (h) => {
  const { clock, mouse } = h.page;
  const box = await h.page.locator('.k-decide').first().boundingBox();
  // The page's own clock stands still between the steps, so a slow machine does not let the card land first.
  await clock.pauseAt(new Date((await h.page.evaluate(() => Date.now())) + 1000));
  await button(h, 'Tak').evaluate((yes) => yes.click());
  await clock.runFor(100);
  await mouse.move(box.x + 300, box.y + 120);
  await mouse.down();
  for (let i = 1; i <= 15; i++) {
    await mouse.move(box.x + 300 - i * 14, box.y + 120);
    await clock.runFor(33);
  }
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toHaveCount(0);
  await mouse.up();
  await clock.runFor(1200);
  await expect(h.page.getByRole('heading', { name: /Bułkę/ })).toBeVisible();
  await expect(h.page.getByRole('heading', { name: /stojaki/ })).toHaveCount(0);
});

test('pasek: palec jedzie po nim, wybiera to, na czym puści, zajętego nie', scene('stolik'), async (h) => {
  const hour = (name) => h.page.getByRole('radio', { name });
  await h.drag(hour('19:00'), hour('20:00'), { ms: 300 });
  await expect(hour('20:00')).toHaveAttribute('aria-checked', 'true');
  await expect(h.page.locator('.stol-says')).toContainText('20:00');
  await h.tap(await middle(hour('18:30')));
  await expect(hour('20:00')).toHaveAttribute('aria-checked', 'true');
});

test('guzik mówi, co się dzieje: zajęty, zrobione, błąd, brak sieci', scene('guziki'), async (h) => {
  const all = h.page.locator('.k-button');
  await h.tap(button(h, 'Zapisz miejsce'));
  await expect(all.nth(0)).toHaveAttribute('aria-busy', 'true');
  await expect(all.nth(0)).toContainText('Chwila');
  // A second touch of a busy button starts nothing.
  await h.tap(all.nth(0));
  await expect(all.nth(0)).toContainText('Zapisane');
  await h.tap(button(h, 'Zarezerwuj'));
  await expect(all.nth(1)).toContainText('Nie poszło');
  await h.tap(button(h, 'Weź kupon'));
  await expect(all.nth(2)).toContainText('Brak sieci');
  await h.wait(3600);
  await expect(all.nth(0)).toContainText('Zapisz miejsce');
  const played = h.calls('feel.play').map(({ params }) => JSON.stringify(params)).join();
  expect(played.length).toBeGreaterThan(0);
});

test('arkusz: wyrasta, zamyka go pociągnięcie, tło, Escape i krzyżyk, a skupienie wraca', scene('guziki'), async (h) => {
  const sheet = h.page.getByRole('dialog', { name: 'Kto idzie?' });
  const open = async () => {
    await h.tap(button(h, 'Otwórz arkusz'));
    await expect(sheet).toBeVisible();
    await h.wait(700);
    expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  };
  await open();
  await h.drag(sheet.getByRole('heading'), [0, 40], { ms: 400, rest: 200 });
  await expect(sheet).toBeVisible();
  await h.wait(400);
  await h.drag(sheet.getByRole('heading'), [0, 180], { ms: 250 });
  await expect(sheet).toHaveCount(0);
  await open();
  await h.page.touchscreen.tap(195, 40);
  await expect(sheet).toHaveCount(0);
  await open();
  await h.page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(button(h, 'Otwórz arkusz')).toBeFocused();
  await open();
  await h.tap(sheet.getByRole('button', { name: 'Zamknij' }));
  await expect(sheet).toHaveCount(0);
});

test('kupon: odrywa go stuknięcie i pociągnięcie, za drogi zostaje na miejscu', scene('papier'), async (h) => {
  const coupon = h.page.locator('.kupon');
  await h.drag(coupon.nth(0).getByRole('button'), [30, 0], { ms: 200 });
  await h.wait(400);
  await expect(coupon.nth(0)).not.toHaveAttribute('data-mine', 'true');
  await h.drag(coupon.nth(0).getByRole('button'), [90, 0], { ms: 250 });
  await expect(coupon.nth(0)).toContainText('K7P4');
  await expect(h.page.locator('.k-count')).toContainText('80');
  await h.tap(coupon.nth(1).getByRole('button'));
  await h.wait(800);
  await expect(coupon.nth(1)).toContainText('120');
  await expect(coupon.nth(1)).not.toContainText('K7P4');
});

test('ocena: stuknięcie, przejechanie palcem i strzałki', scene('papier'), async (h) => {
  const rate = h.page.getByRole('slider', { name: 'Jak było?' });
  const pins = h.page.locator('.ocena-row > svg');
  await h.tap(pins.nth(3));
  await expect(rate).toHaveAttribute('aria-valuenow', '4');
  await h.drag(pins.nth(0), pins.nth(2), { ms: 300 });
  await expect(rate).toHaveAttribute('aria-valuenow', '3');
  await rate.focus();
  await h.page.keyboard.press('ArrowRight');
  await expect(rate).toHaveAttribute('aria-valuenow', '4');
});

test('stół: krzesło sadza i zwalnia, ostatnia osoba zostaje, palec zmienia lokal', scene('stolik'), async (h) => {
  const chairs = h.page.locator('.stol-chair');
  const taken = () => chairs.evaluateAll((all) => all.filter((el) => el.getAttribute('aria-pressed') === 'true').length);
  const says = h.page.locator('.stol-says');
  await expect(says).toContainText('dwojga');
  await h.tap(h.page.locator('.stol-chair[aria-pressed=false]').first());
  await expect(says).toContainText('trojga');
  while ((await taken()) > 1) await h.tap(h.page.locator('.stol-chair[aria-pressed=true]').first());
  await h.tap(h.page.locator('.stol-chair[aria-pressed=true]').first());
  expect(await taken()).toBe(1);
  await expect(says).toContainText('jednej');
  const plates = h.page.locator('.stol-plate');
  const x = (i) => plates.nth(i).evaluate((el) => el.getBoundingClientRect().x);
  await h.drag(h.page.locator('.stol-zone'), [-120, 0], { ms: 200 });
  await h.wait(900);
  expect(Math.round(await x(1))).toBe(195);
});

test('tarcza: palec obraca godzinę, środek wraca do teraz, strzałki idą po pół godziny', scene('stolik'), async (h) => {
  const dial = h.page.getByRole('slider', { name: 'O której' });
  await dial.scrollIntoViewIfNeeded();
  const box = await dial.boundingBox();
  const hour = async () => Number(await dial.getAttribute('aria-valuenow'));
  await h.drag({ x: box.x + 175, y: box.y + 60 }, [103, 0], { ms: 700, rest: 300 });
  await h.wait(900);
  expect(await hour()).toBeCloseTo(18.5, 0);
  await h.page.touchscreen.tap(box.x + box.width / 2, box.y + 190);
  await expect(dial).toHaveAttribute('aria-valuetext', '20:30, teraz');
  await dial.focus();
  await h.page.keyboard.press('ArrowRight');
  await expect(dial).toHaveAttribute('aria-valuetext', '21:00');
});

test('wizytówki: odwrót, rzut, strzałki i karta z tyłu stosu', scene('adresy'), async (h) => {
  const top = h.page.locator('.karta:not([aria-hidden])');
  const count = h.page.locator('.talia-turn b');
  const back = top.locator('> div').nth(1);
  await expect(back).toHaveAttribute('inert', '');
  await h.tap(top);
  await expect(back).not.toHaveAttribute('inert', '');
  await h.wait(700);
  await h.tap(button(h, 'Zapisz kontakt'));
  await expect(h.page.locator('.karta-save').first()).toContainText('Zapisany');
  await h.drag(top, [-170, 0], { ms: 160 });
  await expect(count).toHaveText('2 z 5');
  await h.wait(600);
  await h.tap(button(h, 'Poprzednia wizytówka'));
  await expect(count).toHaveText('1 z 5');
  await h.wait(600);
  const deck = await h.page.locator('.talia-deck').boundingBox();
  await h.page.touchscreen.tap(deck.x + 260, deck.y + 22);
  await expect(count).toHaveText('4 z 5');
});

test('piętra: kolor następnego piętra wjeżdża kartką i nigdy nie miesza się z poprzednim', scene('pietra'), async (h) => {
  // Each sheet sticks by itself. It is seen when its edge is on the screen and the next one has not covered it yet.
  const seen = () => h.page.locator('.pietra-sky i').evaluateAll((all) => {
    const view = document.querySelector('.k-view');
    const { top } = view.getBoundingClientRect();
    const edges = all.map((el) => Math.round(el.getBoundingClientRect().top - top));
    return all.map((el, i) => ({ on: edges[i] < view.clientHeight && !(edges[i + 1] <= -34), whole: getComputedStyle(el).opacity === '1', y: edges[i] }));
  });
  const view = h.page.locator('.k-view');
  // The next sheet waits with its corners right under the edge of the screen.
  const high = await view.evaluate((el) => el.clientHeight);
  expect((await seen()).map(({ on, y }) => on && y < high)).toEqual([true, false, false, false]);
  const ways = [];
  for (let y = 0; y <= 900; y += 30) {
    await view.evaluate((el, top) => { el.scrollTop = top; }, y);
    await h.wait(40);
    const now = await seen();
    expect(now.every(({ whole }) => whole)).toBe(true);
    if (now[1].on) ways.push(now[1].y);
  }
  // It goes with the finger, step by step, and stays when it has covered the screen.
  expect(ways.length).toBeGreaterThan(5);
  expect(ways.every((y, i) => i === 0 || (y <= ways[i - 1] + 1 && ways[i - 1] - y < 60))).toBe(true);
  expect((await seen()).slice(0, 2).map(({ on }) => on)).toEqual([false, true]);
});
