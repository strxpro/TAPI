/**
 * The phone's side of the bridge for a plain browser: `npm run demo` and a stand opened by a guest
 * without the app. It answers the same calls with what the web offers and says plainly what it cannot do.
 */
import { isAllowedOutside, loginReturn, mapsUrl, openedLink } from '../../bridge/links';
import { PatternPlayer, readPattern, type HapticStep, type SoundName } from '../../bridge/pattern';
import {
  BridgeError,
  TEXT_FILES,
  type Boot,
  type EventName,
  type Events,
  type FeelSettings,
  type Locale,
  type Method,
  type ParamsOf,
  type Permission,
  type PhotoRequest,
  type PhotoResult,
  type ResultOf,
  type Theme,
} from '../../bridge/protocol';
import { SHAKE_EVERY, ShakeMeter } from '../../bridge/shake';
import type { Booth } from '../../bridge/voice';

/** Our own entries, hidden from `storage`. */
const PREFS = '~shell';
const VAULT = '~vault.';

interface Prefs {
  locale: Locale | null;
  theme: Theme;
  feel: FeelSettings;
}
let prefs: Prefs = { locale: null, theme: 'system', feel: { haptics: true, sounds: true } };

/** Throws when the browser forbids storage altogether; the first read decides whether we use it. */
let store: Storage | null = null;
const memory = new Map<string, string>();
const read = (key: string): string | null => (store ? store.getItem(key) : (memory.get(key) ?? null));
function write(key: string, value: string | null): void {
  if (!store) {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  } else if (value === null) store.removeItem(key);
  else store.setItem(key, value);
}
function savePrefs(change: Partial<Prefs>): void {
  prefs = { ...prefs, ...change };
  write(PREFS, JSON.stringify(prefs));
}

const dark = matchMedia('(prefers-color-scheme: dark)');
const scheme = (): 'light' | 'dark' => (prefs.theme === 'system' ? (dark.matches ? 'dark' : 'light') : prefs.theme);

function language(): Locale {
  if (prefs.locale) return prefs.locale;
  const spoken = navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find((tag) => tag === 'pl' || tag === 'it' || tag === 'en');
  return spoken === 'pl' || spoken === 'it' ? spoken : 'en';
}

/** An insecure page has no microphone to ask for, an old browser nothing to record with. */
const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';

export function browserBoot(): Boot {
  const storage: Record<string, string> = {};
  try {
    store = window.localStorage;
    for (const key of Object.keys(store)) if (!key.startsWith('~')) storage[key] = store.getItem(key) ?? '';
    const saved = store.getItem(PREFS);
    if (saved) prefs = { ...prefs, ...(JSON.parse(saved) as Partial<Prefs>) };
  } catch {
    store = null;
  }
  const format = new Intl.DateTimeFormat(navigator.language, { hour: 'numeric' }).resolvedOptions();
  const url = openedLink(`https://tapi.app${window.location.pathname}`);
  return {
    platform: 'web',
    appVersion: '',
    expoGo: false,
    start: 'cold',
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    locale: language(),
    region: new Intl.Locale(navigator.language).region ?? null,
    uses24h: format.hour12 !== true,
    timeZone: format.timeZone,
    theme: prefs.theme,
    scheme: scheme(),
    feel: prefs.feel,
    storage,
    opened: url ? { from: 'link', url } : null,
    can: {
      push: 'browser',
      reminders: false,
      nfc: 'none',
      haptics: 'vibrate' in navigator,
      camera: Boolean(navigator.mediaDevices?.getUserMedia),
      voice: canRecord(),
    },
    loginBack: /^https?:$/.test(window.location.protocol) ? `${window.location.origin}${window.location.pathname}?auth=` : null,
  };
}

/** Here the page of Google or Apple takes the place of the whole app, and coming back starts it again with an answer in the address. */
function backFromLogin(): string | null {
  const answer = new URLSearchParams(window.location.search);
  const word = answer.get('auth');
  if (word === null) return null;
  answer.delete('auth');
  // A code stays neither in the history nor in what somebody copies.
  window.history.replaceState(window.history.state, '', window.location.pathname);
  return loginReturn(`tapi://auth/${word}?${answer}`);
}

type Emit = <E extends EventName>(name: E, payload: Events[E]) => void;
let emit: Emit = () => {};

export function connectBrowser(to: Emit): void {
  emit = to;
  dark.addEventListener('change', () => {
    if (prefs.theme === 'system') emit('scheme', { scheme: scheme() });
  });
  window.addEventListener('pointerdown', () => void loadSynth().catch(() => {}), { once: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    const active = document.visibilityState === 'visible';
    if (!active) player.stop();
    emit('active', { active });
    void keepAwake();
  });
  const visible = window.visualViewport;
  visible?.addEventListener('resize', () => {
    // Pinch zoom also resizes it. A keyboard takes a large piece from the bottom.
    const covered = visible.scale > 1.01 ? 0 : window.innerHeight - visible.height;
    emit('keyboard', { height: covered > 120 ? Math.round(covered) : 0, ms: 0 });
  });
  const login = backFromLogin();
  if (login) emit('login', { url: login });
}

/* ───────────────────────────────────────────────────────── touch and sound ── */

/** A phone in a browser only knows "motor on for n ms". */
const BUZZ: Record<HapticStep['type'], number | number[]> = {
  selection: 6,
  light: 9,
  soft: 10,
  medium: 14,
  rigid: 12,
  heavy: 22,
  success: [14, 90, 24],
  warning: [24, 110, 14],
  error: [22, 60, 22, 60, 22],
};

let audio: AudioContext | undefined;
const samples = new Map<string, AudioBuffer>();
let turn = 0;
const ringing = new Set<{ name: SoundName; gain: GainNode; source: AudioBufferSourceNode }>();

/** The phone has its own files, so the recipes are fetched only here, when the first finger comes down. */
let synth: typeof import('../../bridge/synth') | undefined;
let fetching: Promise<void> | undefined;
const loadSynth = () => (fetching ??= import('../../bridge/synth').then((module) => void (synth = module)));

const recordings = new Map<SoundName, AudioBuffer>();
async function loadRecordings(to: AudioContext): Promise<void> {
  const { RECORDINGS } = await import('./recorded');
  await Promise.all(
    Object.entries(RECORDINGS).map(async ([name, text]) => {
      const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
      const buffer = await to.decodeAudioData(bytes.buffer).catch(() => null);
      if (buffer) recordings.set(name as SoundName, buffer);
    }),
  );
}

/** Browsers refuse sound and touch, with an error in the console, until the first tap on the page. */
const touched = () => navigator.userActivation?.hasBeenActive ?? true;

function ring(name: SoundName, volume: number): void {
  if (!audio) {
    audio = new AudioContext();
    void loadRecordings(audio);
  }
  if (audio.state !== 'running') void audio.resume();
  if (!synth) {
    const asked = performance.now();
    // The very first sound may wait for its recipe, but not long: then it belongs to nothing any more.
    void loadSynth().then(() => performance.now() - asked < 150 && ring(name, volume), () => {});
    return;
  }
  const { RATE, render, VARIANTS } = synth;
  // Until the recordings are read, their computed twins play.
  const face = ++turn % (VARIANTS[name] ?? 1);
  const key = `${name}${face}`;
  let buffer = recordings.get(name) ?? samples.get(key);
  if (!buffer) {
    const data = render(name, face);
    buffer = audio.createBuffer(1, data.length, RATE);
    buffer.copyToChannel(data, 0);
    samples.set(key, buffer);
  }
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  gain.gain.value = volume;
  source.connect(gain).connect(audio.destination);
  const voice = { name, gain, source };
  ringing.add(voice);
  source.onended = () => ringing.delete(voice);
  source.start();
}

const player = new PatternPlayer({
  now: () => performance.now(),
  wait(ms, then) {
    const timer = setTimeout(then, ms);
    return () => clearTimeout(timer);
  },
  haptic({ type, intensity = 1 }) {
    if (!prefs.feel.haptics || !('vibrate' in navigator) || !touched()) return;
    const buzz = BUZZ[type];
    navigator.vibrate(typeof buzz === 'number' ? Math.max(4, Math.round(buzz * intensity)) : buzz);
  },
  sound({ sound, volume = 1 }) {
    if (prefs.feel.sounds && touched()) ring(sound, volume);
  },
  cut(names) {
    if (!audio) return;
    const now = audio.currentTime;
    for (const { name, gain, source } of ringing) {
      if (!names.includes(name)) continue;
      gain.gain.setTargetAtTime(0, now, 0.012);
      source.stop(now + 0.08);
    }
  },
});

/* ──────────────────────────────────────────────────────────── the services ── */

const unavailable = (what: string) => new BridgeError('unavailable', `${what}: not in a browser`);

const permissionOf = async (name: 'camera' | 'geolocation' | 'microphone'): Promise<Permission> => {
  try {
    const { state } = await navigator.permissions.query({ name });
    return state === 'granted' ? 'granted' : state === 'denied' ? 'blocked' : 'undetermined';
  } catch {
    // Some browsers do not let us ask without asking the user.
    return 'undetermined';
  }
};

let recording: Promise<Booth> | undefined;
/** Refused in words before anything is loaded or asked. */
async function booth(): Promise<Booth> {
  if (!canRecord()) throw unavailable('microphone');
  recording ??= import('./browserVoice').then((voice) => voice.booth(() => permissionOf('microphone')));
  return recording;
}

/** The browser asks by itself whether the page may look. Without a picture, or after a „no”, there is nothing. */
async function pasted(): Promise<Blob | undefined> {
  if (!navigator.clipboard?.read) throw unavailable('clipboard');
  const items = await navigator.clipboard.read().catch(() => []);
  for (const item of items) {
    const type = item.types.find((one) => one === 'image/png') ?? item.types.find((one) => one.startsWith('image/'));
    if (type) return item.getType(type);
  }
  return undefined;
}

async function pickFile({ from, cut }: PhotoRequest): Promise<Blob | undefined> {
  const input = document.createElement('input');
  input.type = 'file';
  // Asked for just any picture, an iPhone hands over a JPEG copy, and the lifted thing has a background again.
  input.accept = cut ? 'image/png,image/webp,image/heic' : 'image/*';
  if (from === 'camera') input.setAttribute('capture', 'environment');
  return new Promise((resolve) => {
    input.onchange = () => resolve(input.files?.[0]);
    input.addEventListener('cancel', () => resolve(undefined));
    input.click();
  });
}

async function pickPhoto(request: PhotoRequest): Promise<PhotoResult> {
  const { from, maxEdge, quality, cut = false } = request;
  const square = Boolean(request.square) && !cut;
  const file = from === 'clipboard' ? await pasted() : await pickFile(request);
  return file ? encodePhoto(file, { maxEdge, quality, square, cut }) : { status: from === 'clipboard' ? 'empty' : 'cancelled' };
}

export async function encodePhoto(file: Blob, { maxEdge = 1600, quality = 0.78, square = false, cut = false }: Omit<PhotoRequest, 'from'> = {}): Promise<Extract<PhotoResult, { status: 'photo' }>> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const source = square
    ? { x: (image.width - side) / 2, y: (image.height - side) / 2, width: side, height: side }
    : { x: 0, y: 0, width: image.width, height: image.height };
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const paint = canvas.getContext('2d');
  if (!paint) throw new BridgeError('failed', 'no canvas');
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(image, source.x, source.y, source.width, source.height, 0, 0, canvas.width, canvas.height);
  image.close();
  const mime = cut ? 'image/png' : 'image/jpeg';
  const base64 = canvas.toDataURL(mime, quality).split(',')[1] ?? '';
  return { status: 'photo', base64, mime, width: canvas.width, height: canvas.height };
}

/* ── a shaken phone ── */

let meter: ShakeMeter | null = null;
let readAt = -Infinity;
const G = 9.81;
function feelMotion({ accelerationIncludingGravity: force, timeStamp }: DeviceMotionEvent): void {
  if (!meter || !force || timeStamp - readAt < SHAKE_EVERY - 4) return;
  readAt = timeStamp;
  const shake = meter.read({ x: (force.x ?? 0) / G, y: (force.y ?? 0) / G, z: (force.z ?? 0) / G }, timeStamp);
  if (shake !== null) emit('shake', { force: shake });
}
async function watchMotion(on: boolean): Promise<'granted' | 'unavailable'> {
  window.removeEventListener('devicemotion', feelMotion);
  meter = null;
  // A computer has the event, but no hand that would shake it.
  if (!on || typeof DeviceMotionEvent === 'undefined' || !matchMedia('(pointer: coarse)').matches) return on ? 'unavailable' : 'granted';
  // Safari asks the person, and only right after a touch. The TypeScript library does not know it.
  const { requestPermission } = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
  if (requestPermission && (await requestPermission().catch(() => 'denied')) !== 'granted') return 'unavailable';
  meter = new ShakeMeter();
  window.addEventListener('devicemotion', feelMotion);
  return 'granted';
}

let hold = false;
let lock: WakeLockSentinel | null = null;
/** The browser lets go by itself when the tab is hidden. */
async function keepAwake(): Promise<void> {
  if (!('wakeLock' in navigator)) return;
  if (hold && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen').catch(() => null);
  else {
    await lock?.release();
    lock = null;
  }
}

function openOutside(url: string): null {
  if (!isAllowedOutside(url)) throw new BridgeError('invalid', 'address not allowed');
  if (/^https:/i.test(url)) window.open(url, '_blank', 'noopener');
  else window.location.href = url;
  return null;
}

const nothing = () => null;

/** The share sheet where the browser takes files, a download where it does not. */
async function handOver(file: File): Promise<null> {
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    });
    return null;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return null;
}

export const browserHandlers: { [M in Method]: (params: ParamsOf<M>) => ResultOf<M> | Promise<ResultOf<M>> } = {
  'app.ready': nothing,
  'app.chrome': nothing,
  'app.theme'({ theme }) {
    const before = scheme();
    savePrefs({ theme });
    if (scheme() !== before) emit('scheme', { scheme: scheme() });
    return null;
  },
  'app.locale'({ locale }) {
    savePrefs({ locale });
    return null;
  },
  'app.leave': nothing,
  'app.restart'() {
    window.location.reload();
    return null;
  },
  'app.probe': () => ({ startMs: null, scans: [], phoneMb: null, scriptMb: null, model: null, system: null }),

  'feel.play'({ pattern, id }) {
    const steps = readPattern(pattern);
    if (!steps) throw new BridgeError('invalid', 'pattern');
    player.play(steps, id);
    return null;
  },
  'feel.stop'({ id }) {
    player.stop(id);
    return null;
  },
  'feel.settings'(change) {
    savePrefs({ feel: { ...prefs.feel, ...change } });
    return prefs.feel;
  },

  'storage.set'({ key, value }) {
    if (key.startsWith('~')) throw new BridgeError('invalid', 'reserved key');
    write(key, value);
    return null;
  },
  'vault.get': ({ key }) => read(VAULT + key),
  'vault.set'({ key, value }) {
    write(VAULT + key, value);
    return null;
  },

  // The decoder is loaded with the first scan.
  'camera.scan': async (request) => (await import('./browserScan')).scan(request, language(), (steps) => player.play(steps)),
  async 'camera.close'() {
    (await import('./browserScan')).closeScan();
    return null;
  },
  'camera.permission': () => permissionOf('camera'),
  'photo.get': pickPhoto,
  'film.get': async (request) => (await import('./browserFilm')).get(request, encodePhoto),
  'film.part': async ({ id, at, length }) => (await import('./browserFilm')).part(id, at, length),
  'film.drop': async ({ id }) => (await import('./browserFilm')).drop(id),

  'voice.permission': () => permissionOf('microphone'),
  'voice.start': async () => (await booth()).start((moment) => emit('voice', moment)),
  'voice.result': async () => (await booth()).result(),
  async 'voice.stop'() {
    (await booth()).stop();
    return null;
  },
  async 'voice.cancel'() {
    (await booth()).cancel();
    return null;
  },

  'location.permission': () => permissionOf('geolocation'),
  'location.get': ({ precise = false, maxAgeMs = 60_000, timeoutMs = 12_000 }) =>
    new Promise((resolve) => {
      if (!('geolocation' in navigator)) return resolve({ status: 'off' });
      navigator.geolocation.getCurrentPosition(
        ({ coords, timestamp }) =>
          resolve({
            status: 'ok',
            lat: coords.latitude,
            lng: coords.longitude,
            accuracyM: coords.accuracy,
            at: new Date(timestamp).toISOString(),
          }),
        ({ code }) => resolve(code === 1 ? { status: 'denied', permission: 'blocked' } : code === 3 ? { status: 'timeout' } : { status: 'off' }),
        { enableHighAccuracy: precise, maximumAge: maxAgeMs, timeout: timeoutMs },
      );
    }),

  // Nothing to ask for: `boot.can.push` is 'browser', so no screen should offer it.
  'notify.permission': () => 'blocked',
  'notify.ask': () => 'blocked',
  'notify.token': () => ({ token: null, reason: 'browser' }),
  'notify.schedule': () => ({ status: 'denied', permission: 'blocked' }),
  'notify.cancel': nothing,
  'notify.badge': nothing,
  'notify.clear': nothing,

  async 'share.text'({ text, url, title }) {
    if (!navigator.share) throw unavailable('share');
    try {
      await navigator.share({ ...(text ? { text } : {}), ...(url ? { url } : {}), ...(title ? { title } : {}) });
      return { shared: true };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return { shared: false };
      throw error;
    }
  },
  'share.file': ({ text, mime, name }) => handOver(new File([text], `${name}.${TEXT_FILES[mime]}`, { type: mime })),
  'share.image': ({ base64, mime, name }) =>
    handOver(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], `${name}.${mime === 'image/png' ? 'png' : 'jpg'}`, { type: mime })),
  'share.pdf': ({ base64, name }) => handOver(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], `${name}.pdf`, { type: 'application/pdf' })),
  async 'clipboard.set'({ text }) {
    if (!navigator.clipboard) throw unavailable('clipboard');
    await navigator.clipboard.writeText(text);
    return null;
  },

  'open.url': ({ url }) => openOutside(url),
  'login.open'({ url }) {
    if (!isAllowedOutside(url)) throw new BridgeError('invalid', 'address not allowed');
    window.location.assign(url);
    // This page is on its way out, unless the person comes straight back with the button of the browser.
    return new Promise((resolve) => window.addEventListener('pageshow', () => resolve({ status: 'closed' }), { once: true }));
  },
  'login.close': () => null,
  'open.maps': ({ lat, lng }) => openOutside(mapsUrl('web', lat, lng)),
  'open.settings'() {
    throw unavailable('settings');
  },

  'review.ask': () => ({ asked: false }),
  'motion.watch': ({ on }) => watchMotion(on),
  async 'screen.hold'({ awake }) {
    if (awake !== undefined) hold = awake;
    await keepAwake();
    return null;
  },
};
