/** Voice messages: with a phone behind the bridge, and with the real recorder and player of a browser. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect, test } from './harness.mjs';

const view = join(ARTIFACTS, 'bridge-voice.html');
const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/bridge/voice.tsx', `--out=${view}`], { encoding: 'utf8' });
if (built.status) throw new Error(built.stderr);

/** The first bytes of an m4a, enough to be recognised. */
const M4A = Buffer.from([0, 0, 0, 28, ...Buffer.from('ftypM4A '), 0, 0, 0, 0]).toString('base64');
const refuse = (code) => () => { throw Object.assign(new Error('nie'), { code }); };

/** A phone that records until it is told to stop. `h.emit` plays the microphone. */
function phone(answers = {}) {
  let end;
  const result = new Promise((resolve) => (end = resolve));
  const native = {
    'voice.start': { status: 'recording' },
    'voice.result': () => result,
    'voice.stop': () => (end({ status: 'recorded', base64: M4A, mime: 'audio/mp4', ms: 2400, ending: 'stopped' }), null),
    'voice.cancel': () => (end({ status: 'cancelled' }), null),
    ...answers,
  };
  return { native, end: (value) => end(value) };
}
const mic = (h) => h.page.locator('#mic');
const ends = (h) => h.page.evaluate(() => window.ends);
const words = (h) => h.page.locator('p');

const said = phone();
test('telefon: przytrzymanie nagrywa, poziomy idą na żywo, plik i fala są gotowe do wysłania', { view, native: said.native }, async (h) => {
  const finger = await h.finger('#mic');
  await expect.poll(() => h.calls('voice.').map((c) => c.method)).toEqual(['voice.start', 'voice.result']);
  await expect(mic(h)).toHaveAttribute('data-state', 'starting');
  await h.emit('voice', { level: 0, seconds: 0 });
  await expect(mic(h)).toHaveAttribute('data-state', 'recording');
  for (let i = 1; i <= 30; i++) await h.emit('voice', { level: i, seconds: i * 0.08 });
  await expect(h.page.locator('output')).toHaveText('2.4 s, 30');
  await finger.up();
  await expect.poll(() => ends(h).then((all) => all.length)).toBe(1);
  const [end] = await ends(h);
  expect({ ...end, wave: undefined }).toEqual({ status: 'recorded', file: 'audio/mp4', seconds: 2, wave: undefined, ending: 'stopped' });
  expect([end.wave.length, end.wave.at(-1), end.wave[0] < 10]).toEqual([48, 100, true]);
  await expect(mic(h)).toHaveAttribute('data-state', 'idle');
});

test('telefon: szybkie stuknięcie zdąży powiedzieć „stop”, zanim ekran się przerysuje', { view, native: phone({ 'voice.result': { status: 'short' } }).native }, async (h) => {
  await h.page.evaluate(() => {
    const button = document.getElementById('mic');
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await expect(words(h)).toHaveText(/Za krótko/);
  // „result” is asked only after the phone has answered „start”; „stop” does not wait for that.
  expect(h.calls('voice.').map((c) => c.method).slice(0, 2)).toEqual(['voice.start', 'voice.stop']);
});

for (const [name, answers, text] of [
  ['odmowa', { 'voice.start': { status: 'denied', permission: 'denied' } }, 'Żeby nagrać głosówkę, pozwól TAPI na mikrofon.'],
  ['odmowa na stałe', { 'voice.start': { status: 'denied', permission: 'blocked' } }, /^Mikrofon jest wyłączony dla TAPI/],
  ['trwa rozmowa', { 'voice.start': refuse('failed') }, /spróbuj po niej/],
  ['nie ma czym', { 'voice.start': refuse('unavailable') }, /Napisz wiadomość/],
  ['plik, który nie jest nagraniem', { 'voice.result': { status: 'recorded', base64: 'PHN2Zz4=', mime: 'audio/mp4', ms: 3000, ending: 'stopped' } }, /Mikrofon nie odpowiada/],
  ['przerwane połączeniem', { 'voice.result': { status: 'recorded', base64: M4A, mime: 'audio/mp4', ms: 3000, ending: 'interrupted' } }, /To, co już nagrane, zostało/],
]) {
  test(`telefon: ${name}, jedno zdanie i mikrofon gotowy od nowa`, { view, native: phone(answers).native }, async (h) => {
    await h.tap('#mic');
    await expect(words(h)).toHaveText(text);
    await expect(mic(h)).toHaveAttribute('data-state', 'idle');
  });
}

const left = phone();
test('telefon: wyjście z ekranu w trakcie wyrzuca nagranie', { view, native: left.native }, async (h) => {
  await h.finger('#mic');
  await h.emit('voice', { level: 0, seconds: 0 });
  await h.page.evaluate(() => leave());
  await expect.poll(() => h.calls('voice.cancel').length).toBe(1);
  expect(await ends(h)).toEqual([]);
});

/* ─── a browser with a singing microphone: the recorder, the file and the player are real ─── */

const sing = (h) => h.page.evaluate(() => {
  navigator.mediaDevices.getUserMedia = async () => {
    const context = new AudioContext();
    const voice = context.createOscillator();
    const breath = context.createOscillator();
    const loudness = context.createGain();
    const depth = context.createGain();
    voice.frequency.value = 220;
    breath.frequency.value = 1.5;
    loudness.gain.value = 0.25;
    depth.gain.value = 0.24;
    breath.connect(depth).connect(loudness.gain);
    const out = context.createMediaStreamDestination();
    voice.connect(loudness).connect(out);
    voice.start();
    breath.start();
    window.track = out.stream.getAudioTracks()[0];
    return out.stream;
  };
});

test('przeglądarka: nagranie, fala, odtworzenie z postępem, przewijanie i prędkość', { view, native: false }, async (h) => {
  await sing(h);
  const finger = await h.finger('#mic');
  await expect(mic(h)).toHaveAttribute('data-state', 'recording');
  await h.wait(2600);
  await finger.up();
  await expect.poll(() => ends(h).then((all) => all.length)).toBe(1);
  const [end] = await ends(h);
  expect([end.status, end.ending, end.seconds, end.wave.length]).toEqual(['recorded', 'stopped', 3, 48]);
  expect(['audio/mp4', 'audio/webm']).toContain(end.file);
  expect([Math.max(...end.wave), Math.min(...end.wave) < 80]).toEqual([100, true]);
  expect(await h.page.evaluate(() => track.readyState)).toBe('ended');

  const row = h.page.locator('li');
  await h.tap(row.getByRole('button', { name: 'Odtwórz' }));
  await expect(row).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => Number(await row.getAttribute('data-at'))).toBeGreaterThan(0.4);
  await h.shot('głosówka w przeglądarce');
  await h.tap(row.getByRole('button', { name: 'Pauza' }));
  await expect(row).toHaveAttribute('data-state', 'paused');
  const stopped = Number(await row.getAttribute('data-at'));
  await h.wait(300);
  expect(Number(await row.getAttribute('data-at'))).toBe(stopped);

  await h.tap(row.getByRole('button', { name: '1×' }));
  await h.tap(row.getByRole('button', { name: '1.5×' }));
  await expect(row.getByRole('button', { name: '2×' })).toBeVisible();
  await h.page.evaluate(() => { window.over = []; voice.player.onEnd((key) => over.push(key)); voice.player.seek(1); });
  await expect(row).toHaveAttribute('data-at', '1.0');
  const from = Date.now();
  await h.tap(row.getByRole('button', { name: 'Odtwórz' }));
  await expect(row).toHaveAttribute('data-state', 'idle', { timeout: 5000 });
  expect(Date.now() - from).toBeLessThan(1900);
  expect(await h.page.evaluate(() => over)).toEqual(['row-0']);
  await h.page.reload();
  expect(await h.page.evaluate(() => voice.player.view().rate)).toBe(2);
});

test('przeglądarka: gra jedno nagranie naraz, a mikrofon ucisza odtwarzanie', { view, native: false }, async (h) => {
  await sing(h);
  for (let i = 0; i < 2; i++) {
    const finger = await h.finger('#mic');
    await expect(mic(h)).toHaveAttribute('data-state', 'recording');
    await h.wait(1500);
    await finger.up();
    await expect(h.page.locator('li')).toHaveCount(i + 1);
  }
  const [first, second] = [h.page.locator('li').nth(0), h.page.locator('li').nth(1)];
  await h.tap(first.getByRole('button', { name: 'Odtwórz' }));
  await expect(first).toHaveAttribute('data-state', 'playing');
  const drawn = await second.getAttribute('data-drawn');
  await h.wait(400);
  expect(await second.getAttribute('data-drawn')).toBe(drawn);
  await h.tap(second.getByRole('button', { name: 'Odtwórz' }));
  await expect(second).toHaveAttribute('data-state', 'playing');
  await expect(first).toHaveAttribute('data-state', 'idle');
  const finger = await h.finger('#mic');
  await expect(second).toHaveAttribute('data-state', 'paused');
  await finger.up();
});

test('przeglądarka: przerwany mikrofon zostawia to, co nagrane; wyrzucone znika', { view, native: false }, async (h) => {
  await sing(h);
  await h.finger('#mic');
  await expect(mic(h)).toHaveAttribute('data-state', 'recording');
  await h.wait(1400);
  await h.page.evaluate(() => { track.stop(); track.dispatchEvent(new Event('ended')); });
  await expect.poll(() => ends(h).then((all) => all.map((one) => one.ending))).toEqual(['interrupted']);
  await expect(h.page.locator('li')).toHaveCount(1);
  await h.page.evaluate(() => { window.thrown = voice.recordVoice(); });
  await h.wait(600);
  expect(await h.page.evaluate(() => { thrown.cancel(); return thrown.done; })).toEqual({ status: 'cancelled' });
});

test('przeglądarka: odmowa, brak mikrofonu i stara przeglądarka mówią to wprost', { view, native: false, locale: 'en' }, async (h) => {
  const say = (name) => h.page.evaluate((n) => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', n)); }, name);
  await say('NotAllowedError');
  await h.tap('#mic');
  await expect(words(h)).toHaveText(/let TAPI use the microphone|blocking the microphone/);
  await say('NotFoundError');
  await h.tap('#mic');
  await expect(words(h)).toHaveText('You can’t record your voice here. Type a message instead.');
  await say('NotReadableError');
  await h.tap('#mic');
  await expect(words(h)).toHaveText(/isn’t responding/);
  await h.page.addInitScript(() => { delete window.MediaRecorder; });
  await h.page.reload();
  await expect(h.page.locator('#cancel')).toBeVisible();
  await expect(mic(h)).toHaveCount(0);
  expect(await h.page.evaluate(() => voice.recordVoice().done)).toEqual({ status: 'unavailable' });
});

test('nagranie, którego nie da się odtworzyć, mówi to i pozwala spróbować znowu', { view, native: false, allowErrors: true }, async (h) => {
  await h.page.evaluate(() => { const zly = URL.createObjectURL(new Blob(['to nie jest dźwięk'])); voice.player.play('a', zly); });
  await expect.poll(() => h.page.evaluate(() => voice.player.view().state)).toBe('failed');
  await h.page.evaluate(() => voice.player.stop());
  expect(await h.page.evaluate(() => voice.player.view())).toEqual({ key: null, state: 'idle', at: 0, rate: 1 });
});
