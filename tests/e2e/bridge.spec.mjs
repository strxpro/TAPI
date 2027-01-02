/** The view's side of the bridge, with a phone behind it and in a plain browser. */
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import qrcode from 'qrcode-generator';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'bridge.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/bridge/page.ts', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

const cssVar = (h, name) => h.page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n), name);

test('widok zna telefon przed pierwszą klatką', { view, locale: 'it', theme: 'dark', storage: { a: { b: 1 } } }, async (h) => {
  const seen = await h.page.evaluate(() => [bridge.native, bridge.boot.locale, bridge.scheme(), bridge.storage.get('a')]);
  expect(seen).toEqual([true, 'it', 'dark', '{"b":1}']);
  expect([await cssVar(h, '--safe-top'), await cssVar(h, '--safe-bottom')]).toEqual(['47px', '34px']);
});

/** What the harness itself puts there before every test. */
const SEEDED = ['shell.siemka', 'shell.intro', 'tapi.newyear'];
const added = (keys) => keys.filter((key) => !SEEDED.includes(key));

test('to, co zapisane, przeżywa ubicie widoku', { view }, async (h) => {
  await h.page.evaluate(() => Promise.all([bridge.storage.set('x', '</script>'), bridge.vault.setItem('', 'sekret'), bridge.feel.set({ sounds: false })]));
  await h.restart();
  const seen = await h.page.evaluate(async () => [bridge.boot.start, bridge.storage.get('x'), await bridge.vault.getItem(), bridge.feel.settings()]);
  expect(seen).toEqual(['recovered', '</script>', 'sekret', { haptics: true, sounds: false }]);
  expect(added(await h.page.evaluate(() => Object.keys(localStorage)))).toEqual([]);
});

test('odmowa telefonu wraca jako błąd z kodem', { view, native: { 'photo.get': () => { throw Object.assign(new Error('nie'), { code: 'invalid' }); } } }, async (h) => {
  const error = await h.page.evaluate(() => bridge.getPhoto({ from: 'camera' }).catch((e) => [e instanceof bridge.BridgeError, e.code, e.message]));
  expect(error).toEqual([true, 'invalid', 'nie']);
});

test('zdjęcie z telefonu staje się plikiem', { view, native: { 'photo.get': { status: 'photo', base64: '/9j/4AA=', mime: 'image/jpeg', width: 2, height: 1 } } }, async (h) => {
  const seen = await h.page.evaluate(async () => {
    const photo = await bridge.getPhoto({ from: 'library' });
    return [photo.file.type, [...new Uint8Array(await photo.file.arrayBuffer())]];
  });
  expect(seen).toEqual(['image/jpeg', [0xff, 0xd8, 0xff, 0xe0, 0x00]]);
});

test('link czeka, aż ktoś umie go otworzyć', { view, boot: { opened: { from: 'link', url: 'tapi://s/BR7K2XQM' } } }, async (h) => {
  await h.emit('opened', { from: 'notification', link: { kind: 'home' } });
  const seen = await h.page.evaluate(async () => {
    const got = [];
    bridge.on('opened', (event) => got.push(event.from));
    await new Promise((r) => setTimeout(r, 20));
    return got;
  });
  expect(seen).toEqual(['link', 'notification']);
  await h.emit('opened', { from: 'link', url: 'tapi://v/x' });
});

test('wstecz zamyka ostatnie otwarte, a na końcu aplikację', { view, boot: { platform: 'android' } }, async (h) => {
  await h.page.evaluate(() => {
    window.gone = [];
    const offs = ['a', 'b'].map((name) => bridge.onBack(() => { gone.push(name); offs[gone.length === 1 ? 1 : 0](); }));
  });
  await h.emit('back', {});
  await h.emit('back', {});
  expect(await h.page.evaluate(() => gone)).toEqual(['b', 'a']);
  expect(h.calls('app.leave').length).toBe(0);
  await h.emit('back', {});
  await expect.poll(() => h.calls('app.leave').length).toBe(1);
});

test('klawiatura: zmienna --kb i pole nad klawiaturą, strona stoi w miejscu', { view }, async (h) => {
  await h.page.locator('#field').focus();
  await h.page.evaluate(() => (document.getElementById('list').scrollTop = 0));
  await h.emit('keyboard', { height: 336, ms: 250 });
  expect([await cssVar(h, '--kb'), await cssVar(h, '--kb-ms')]).toEqual(['336px', '250ms']);
  await expect.poll(() => h.page.evaluate(() => document.getElementById('field').getBoundingClientRect().bottom)).toBeLessThanOrEqual(844 - 336);
  expect(await h.page.evaluate(() => window.scrollY)).toBe(0);
  await h.emit('keyboard', { height: 0, ms: 200 });
  expect(await cssVar(h, '--kb')).toBe('0px');
});

test('Android, który sam skraca okno, nie dostaje odstępu dwa razy', { view, boot: { platform: 'android' } }, async (h) => {
  const shrink = (height) => h.page.setViewportSize({ width: 390, height });
  await shrink(544);
  await h.emit('keyboard', { height: 300, ms: 0 });
  await expect.poll(() => cssVar(h, '--kb')).toBe('0px');
  await shrink(844);
  await h.emit('keyboard', { height: 0, ms: 0 });
  await h.emit('keyboard', { height: 300, ms: 0 });
  await expect.poll(() => cssVar(h, '--kb')).toBe('300px');
  await shrink(744);
  await expect.poll(() => cssVar(h, '--kb')).toBe('200px');
});

test('wibracja leci bez czekania, przytrzymanie można puścić', { view }, async (h) => {
  await h.page.evaluate(() => {
    bridge.feel.play([{ t: 0, type: 'rigid' }]);
    bridge.feel.hold([{ t: 0, type: 'soft' }, { t: 100, type: 'heavy' }])();
  });
  await expect.poll(() => h.calls('feel').length).toBe(3);
  const [, hold, stop] = h.calls('feel');
  expect(hold.params.id).toBe(stop.params.id);
});

test('dziesięć dotknięć naraz to najwyżej jedno na 60 ms, a to, co mówi więcej, nie ginie', { view }, async (h) => {
  await h.page.evaluate(async () => {
    const tooth = [{ t: 0, type: 'selection' }];
    for (let i = 0; i < 10; i++) {
      bridge.feel.play(i === 4 ? [{ t: 0, type: 'heavy' }, { t: 60, sound: 'stamp' }] : tooth);
      await new Promise((r) => setTimeout(r, 5));
    }
  });
  await h.wait(150);
  const played = h.calls('feel.play').map((c) => c.params.pattern.length);
  expect(played.length).toBeLessThanOrEqual(3);
  expect(played).toContain(2);
});

test('aparat zasłania widok: strona o tym wie, a potrząśnięcie dochodzi', { view }, async (h) => {
  const seen = () => h.page.evaluate(() => [bridge.covered(), document.documentElement.hasAttribute('data-covered')]);
  expect(await seen()).toEqual([false, false]);
  await h.emit('covered', { covered: true });
  expect(await seen()).toEqual([true, true]);
  await h.emit('covered', { covered: false });
  expect(await seen()).toEqual([false, false]);

  expect(await h.page.evaluate(async () => {
    window.shaken = [];
    bridge.on('shake', ({ force }) => shaken.push(force));
    return bridge.motion.watch({ on: true });
  })).toBe('granted');
  await h.emit('shake', { force: 0.8 });
  expect(await h.page.evaluate(() => shaken)).toEqual([0.8]);
  expect(h.calls('motion.watch').map((c) => c.params)).toEqual([{ on: true }]);
});

test('link w tekście otwiera telefon, nie widok', { view }, async (h) => {
  await h.page.locator('#link').scrollIntoViewIfNeeded();
  await h.page.locator('#link').click();
  await expect.poll(() => h.calls('open.url').map((c) => c.params.url)).toEqual(['https://www.instagram.com/tapi']);
  expect(h.page.url()).toBe('https://tapi.local/');
});

/* ── a plain browser ── */

test('przeglądarka: ustawienia i zapisane rzeczy przeżywają odświeżenie', { view, native: false, locale: 'en', path: '/s/BR7K2XQM', storage: { 'shell.siemka': null } }, async (h) => {
  const before = await h.page.evaluate(async () => {
    await bridge.storage.set('x', '1');
    await bridge.vault.setItem('', 'sekret');
    bridge.app.setTheme('dark');
    bridge.app.setLocale('it');
    return [bridge.boot.locale, bridge.boot.opened, bridge.boot.can.push, bridge.scheme()];
  });
  expect(before).toEqual(['en', { from: 'link', url: 'tapi://s/BR7K2XQM' }, 'browser', 'dark']);
  await h.page.reload();
  const after = await h.page.evaluate(async () => [bridge.boot.locale, bridge.boot.theme, bridge.storage.keys(), await bridge.vault.getItem()]);
  after[2] = added(after[2]);
  expect(after).toEqual(['it', 'dark', ['x'], 'sekret']);
});

test('przeglądarka: wibracja i dźwięk, a po wyłączeniu cisza', { view, native: false }, async (h) => {
  await h.page.evaluate(() => {
    window.buzzed = [];
    window.rung = 0;
    navigator.vibrate = (ms) => (buzzed.push(ms), true);
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { rung++; return start.apply(this, args); };
  });
  const play = () => h.page.evaluate(() => bridge.feel.play([{ t: 0, type: 'heavy' }, { t: 0, sound: 'stamp' }, { t: 60, type: 'light', intensity: 0.5 }]));
  await h.tap('#field');
  await play();
  await expect.poll(() => h.page.evaluate(() => [buzzed.length, rung])).toEqual([2, 1]);
  await h.page.evaluate(() => bridge.feel.set({ haptics: false, sounds: false }));
  await play();
  await h.wait(120);
  expect(await h.page.evaluate(() => [buzzed.length, rung])).toEqual([2, 1]);
});

/** Shows a slightly turned, noisy photograph of a code to the page's camera. */
async function holdCode(h, text) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  const cells = Array.from({ length: n * n }, (_, i) => code.isDark(Math.floor(i / n), i % n));
  await h.page.evaluate(([size, dark]) => {
    window.cameraDraw = (paint, w, hh) => {
      paint.fillStyle = '#6f7a70';
      paint.fillRect(0, 0, w, hh);
      paint.save();
      paint.translate(w / 2, hh / 2);
      paint.rotate(0.35);
      const cell = 260 / (size + 8);
      paint.fillStyle = '#e9e4d8';
      paint.fillRect(-130, -130, 260, 260);
      paint.fillStyle = '#23262b';
      dark.forEach((on, i) => {
        if (on) paint.fillRect(-130 + cell * (4 + (i % size)), -130 + cell * (4 + Math.floor(i / size)), cell + 0.4, cell + 0.4);
      });
      paint.restore();
    };
    if (window.cameraOn) return;
    window.cameraOn = true;
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const paint = canvas.getContext('2d');
      const timer = setInterval(() => cameraDraw(paint, 720, 1280), 60);
      const stream = canvas.captureStream();
      window.cameraTrack = stream.getVideoTracks()[0];
      const stop = cameraTrack.stop.bind(cameraTrack);
      cameraTrack.stop = () => { clearInterval(timer); stop(); };
      return stream;
    };
  }, [n, cells]);
}
const scan = (h, request) =>
  h.page.evaluate((r) => void bridge.camera.scan(r).then((result) => (window.scanned = result)), request);

test('przeglądarka: skaner mija obcy kod, czyta nasz i gasi aparat', { view, native: false, scale: 2 }, async (h) => {
  await holdCode(h, 'https://example.com/obcy');
  await scan(h, { accept: ['https://tapi.app/s/'], accent: '#ff5a1f' });
  const dialog = h.page.getByRole('dialog', { name: 'Zeskanuj kod' });
  await expect(dialog).toContainText('To nie jest kod TAPI');
  await h.wait(250);
  await h.shot('skaner w przeglądarce');
  await holdCode(h, 'HTTPS://TAPI.APP/S/BR7K2XQM');
  await expect.poll(() => h.page.evaluate(() => window.scanned)).toEqual({ status: 'code', text: 'HTTPS://TAPI.APP/S/BR7K2XQM' });
  await expect(dialog).toHaveCount(0);
  expect(await h.page.evaluate(() => cameraTrack.readyState)).toBe('ended');
});

test('przeglądarka: bez zgody na aparat można wpisać kod albo wyjść', { view, native: false, locale: 'en' }, async (h) => {
  await h.page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await scan(h, {});
  await expect(h.page.getByRole('heading')).toHaveText('The camera is off for TAPI');
  await h.tap(h.page.getByRole('button', { name: 'Type the code' }));
  await expect.poll(() => h.page.evaluate(() => window.scanned)).toEqual({ status: 'manual' });
  await scan(h, {});
  await h.page.keyboard.press('Escape');
  await expect.poll(() => h.page.evaluate(() => window.scanned)).toEqual({ status: 'cancelled' });
});

test('plik z tekstem idzie do telefonu w całości, a w przeglądarce się pobiera', { view }, async (h) => {
  const file = { text: '{"imię":"Żółć"}', mime: 'application/json', name: 'tapi-moje-dane' };
  await h.page.evaluate((f) => bridge.shareFile(f), file);
  expect(h.calls('share.file').map((c) => c.params)).toEqual([file]);

  const page = await h.page.context().browser().newPage();
  await page.goto(`file://${view}`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate((f) => bridge.shareFile(f), file)]);
  expect(download.suggestedFilename()).toBe('tapi-moje-dane.json');
  expect(await readFile(await download.path(), 'utf8')).toBe(file.text);
  await page.close();
});

/** A disc on nothing: 40 × 40 px, the corners transparent. */
const disc = (page) => page.evaluate(async () => {
  const canvas = new OffscreenCanvas(40, 40);
  const pen = canvas.getContext('2d');
  pen.fillStyle = 'red';
  pen.arc(20, 20, 15, 0, 7);
  pen.fill();
  return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())];
});
/** Type, size and how solid the corner and the middle are. */
const solid = (page, request) => page.evaluate(async (r) => {
  const photo = await (r ? bridge.getPhoto(r) : window.picked);
  if (photo.status !== 'photo') return photo.status;
  const pen = new OffscreenCanvas(photo.width, photo.height).getContext('2d');
  pen.drawImage(await createImageBitmap(photo.file), 0, 0);
  return [photo.file.type, photo.width, pen.getImageData(0, 0, 1, 1).data[3], pen.getImageData(photo.width / 2, photo.height / 2, 1, 1).data[3]];
}, request);

test('przeglądarka: rzecz bez tła zostaje bez tła, a zwykłe zdjęcie jest JPEG-iem', { view, native: false }, async (h) => {
  const buffer = Buffer.from(await disc(h.page));
  /** A file window opens only after a real touch. */
  const pick = async (request) => {
    await h.page.evaluate((r) => document.addEventListener('click', () => (window.picked = bridge.getPhoto(r)), { once: true }), request);
    const [chooser] = await Promise.all([h.page.waitForEvent('filechooser'), h.page.mouse.click(5, 5)]);
    await chooser.setFiles({ name: 'danie.png', mimeType: 'image/png', buffer });
    return solid(h.page, null);
  };
  expect(await pick({ from: 'library', cut: true, maxEdge: 20 })).toEqual(['image/png', 20, 0, 255]);
  expect(await pick({ from: 'library' })).toEqual(['image/jpeg', 40, 255, 255]);
});

test('przeglądarka: wycinek można wkleić ze schowka, a pusty schowek to nie błąd', { view, native: false }, async (h) => {
  const bytes = await disc(h.page);
  await h.page.evaluate((all) => {
    let items = [new ClipboardItem({ 'image/png': new Blob([new Uint8Array(all)], { type: 'image/png' }) })];
    Object.defineProperty(navigator, 'clipboard', { value: { read: async () => items } });
    window.empty = () => (items = []);
  }, bytes);
  expect(await solid(h.page, { from: 'clipboard', cut: true })).toEqual(['image/png', 40, 0, 255]);
  await h.page.evaluate(() => window.empty());
  expect(await solid(h.page, { from: 'clipboard', cut: true })).toBe('empty');
});

test('kontakt i strona do druku idą do telefonu, a w przeglądarce się pobierają', { view }, async (h) => {
  const contact = { name: 'Pod Żółwiem', address: 'ul. Próbna 1', lat: 50.05, lng: 19.94, phone: '+48 600 100 200', links: { website: null, instagram: null, facebook: null, googleReview: null } };
  const both = async (page) => {
    await page.evaluate((c) => bridge.shareContact(c, { page: 'https://tapi.app/v/zolw' }), contact);
    await page.evaluate(async () => {
      const canvas = new OffscreenCanvas(1748, 2480);
      const pen = canvas.getContext('2d');
      pen.fillStyle = 'green';
      pen.fillRect(100, 100, 400, 200);
      await bridge.sharePdf(await paper.pdfOf(await canvas.convertToBlob(), 'A5'), 'tapi-kod');
    });
  };
  await both(h.page);
  const [file] = h.calls('share.file').map((c) => c.params);
  expect([file.mime, file.name, file.title]).toEqual(['text/vcard', 'pod-zolwiem', 'Pod Żółwiem']);
  expect(file.text).toContain('\r\nTEL;TYPE=WORK,VOICE:+48600100200\r\n');
  expect(Buffer.from(h.calls('share.pdf')[0].params.base64, 'base64').subarray(0, 8).toString()).toBe('%PDF-1.4');

  const page = await h.page.context().browser().newPage();
  await page.goto(`file://${view}`);
  const files = [];
  page.on('download', (download) => files.push(download));
  await both(page);
  await expect.poll(() => files.map((one) => one.suggestedFilename())).toEqual(['pod-zolwiem.vcf', 'tapi-kod.pdf']);
  await files[1].saveAs(join(ARTIFACTS, 'tapi-kod.pdf'));
  await page.close();
});

test('otwarta rozmowa zdejmuje z ekranu blokady tylko swoje powiadomienia', { view }, async (h) => {
  await h.page.evaluate(() => bridge.notify.clear('rozmowa-1'));
  await h.page.evaluate(() => bridge.notify.clear());
  await expect.poll(() => h.calls('notify.clear').map((c) => c.params)).toEqual([{ talkId: 'rozmowa-1' }, {}]);
});

test('każdy moment czatu dochodzi do telefonu z dotykiem i dźwiękiem', { view }, async (h) => {
  const names = ['poszlo', 'przyszlo', 'reakcja', 'glosno', 'konfetti', 'losowanie', 'naklejka'];
  const before = h.calls('feel.play').length;
  // One after another: closer than 60 ms two of them become one.
  await h.page.evaluate(async (all) => {
    for (const name of all) {
      feel(name);
      await new Promise((r) => setTimeout(r, 90));
    }
  }, names);
  await expect.poll(() => h.calls('feel.play').length).toBe(before + names.length);
  for (const { params } of h.calls('feel.play').slice(before)) {
    expect([params.pattern.some((step) => step.type), params.pattern.some((step) => step.sound)]).toEqual([true, true]);
  }
});
