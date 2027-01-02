/**
 * The phone, as the view sees it. Inside the app every call goes to `src/native`; in a browser
 * `browser.ts` does the same with what the web offers, so screens never ask where they run.
 * What each call takes and returns is written in `src/bridge/protocol.ts`.
 *
 * Importing this file sets CSS variables on <html> and keeps them current:
 *   --safe-top --safe-right --safe-bottom --safe-left   the notch, the home bar
 *   --kb      height of the keyboard; the page does not shrink, lift what has to stay visible
 *   --kb-ms   how long the keyboard slides; pair it with cubic-bezier(.17,.59,.4,.77)
 * and `data-platform="ios | android | web"`.
 */
import {
  BOOT_ID,
  BridgeError,
  type Boot,
  type BridgeErrorCode,
  type EventName,
  type Events,
  type FeelSettings,
  type Insets,
  type LocationResult,
  type Locale,
  type Method,
  type Opened,
  type ParamsOf,
  type Permission,
  type PhotoRequest,
  type Probe,
  type PushToken,
  type Reminder,
  type ResultOf,
  type ScanRequest,
  type ScanResult,
  type ScheduleResult,
  type Theme,
} from '../../bridge/protocol';
import { fileNameOf, vcardOf, type Contact, type ContactMore } from './vcard';
import type { Pattern } from '../../bridge/pattern';
import { FEEL_EVERY, Pacer } from '../../bridge/rules';
import { browserBoot, browserHandlers, connectBrowser } from './browser';

export type { HapticStep, HapticType, Pattern, SoundName, SoundStep, Step } from '../../bridge/pattern';
export type * from '../../bridge/protocol';
export { BridgeError };

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
    __tapiReply?: (id: number, ok: boolean, data: unknown) => void;
    __tapiEmit?: <E extends EventName>(name: E, payload: Events[E]) => void;
  }
}

const host = window.ReactNativeWebView;
const bootText = document.getElementById(BOOT_ID)?.textContent;
/** Inside the app? */
export const native = host !== undefined && Boolean(bootText);
/** Everything known before the first frame. Live values: `insets()`, `scheme()`, `feel.settings()`. */
export const boot: Boot = native && bootText ? (JSON.parse(bootText) as Boot) : browserBoot();

/* ─────────────────────────────────────────────────────────────── the wire ── */

let lastId = 0;
const pending = new Map<number, { resolve: (data: unknown) => void; reject: (error: BridgeError) => void }>();

/** A person is deciding something on the other side: there is no "too long". */
const PATIENT: readonly Method[] = ['camera.scan', 'photo.get', 'film.get', 'voice.start', 'voice.result', 'notify.ask', 'share.text', 'share.file', 'share.image', 'share.pdf', 'open.url', 'location.get', 'login.open'];
const LIMIT = 15_000;

window.__tapiReply = (id, ok, data) => {
  const call = pending.get(id);
  if (!call) return;
  pending.delete(id);
  if (ok) call.resolve(data);
  else {
    const { code, message } = data as { code: BridgeErrorCode; message: string };
    call.reject(new BridgeError(code, message));
  }
};

/** Asks the phone. Rejects with BridgeError. */
export function call<M extends Method>(method: M, params: ParamsOf<M>): Promise<ResultOf<M>> {
  if (!native || !host) {
    return new Promise((resolve) => {
      const run = browserHandlers[method] as (params: ParamsOf<M>) => ResultOf<M> | Promise<ResultOf<M>>;
      resolve(run(params));
    });
  }
  return new Promise<ResultOf<M>>((resolve, reject) => {
    const id = ++lastId;
    const timer = PATIENT.includes(method)
      ? undefined
      : setTimeout(() => {
          pending.delete(id);
          reject(new BridgeError('timeout', method));
        }, LIMIT);
    pending.set(id, {
      resolve: (data) => {
        clearTimeout(timer);
        resolve(data as ResultOf<M>);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
    host.postMessage(JSON.stringify({ type: 'tapi/call', id, method, params }));
  });
}

/** Tells the phone something and does not wait. The fast way, for anything a finger should feel. */
export function send<M extends Method>(method: M, params: ParamsOf<M>): void {
  if (native && host) host.postMessage(JSON.stringify({ type: 'tapi/call', method, params }));
  else void call(method, params).catch(() => {});
}

/* ───────────────────────────────────────────────────────────────── events ── */

type Listener<E extends EventName> = (payload: Events[E]) => void;
const listeners = new Map<EventName, Set<Listener<never>>>();
/** Links wait here until somebody is ready to open them. */
let unopened: Opened[] = boot.opened ? [boot.opened] : [];
/** Returns from Google or Apple wait for the engine in the same way. */
let unheard: Events['login'][] = [];

export function on<E extends EventName>(name: E, listener: Listener<E>): () => void {
  const all = listeners.get(name) ?? new Set();
  listeners.set(name, all);
  all.add(listener as Listener<never>);
  if (name === 'opened' && unopened.length) {
    const events = unopened;
    unopened = [];
    queueMicrotask(() => events.forEach((event) => (listener as Listener<'opened'>)(event)));
  }
  if (name === 'login' && unheard.length) {
    const events = unheard;
    unheard = [];
    queueMicrotask(() => events.forEach((event) => (listener as Listener<'login'>)(event)));
  }
  return () => void all.delete(listener as Listener<never>);
}

window.__tapiEmit = (name, payload) => {
  const all = listeners.get(name);
  if (all?.size) [...all].forEach((listener) => (listener as Listener<typeof name>)(payload));
  else if (name === 'opened') unopened.push(payload as Opened);
  else if (name === 'login') unheard.push(payload as Events['login']);
};

/* ──────────────────────────────────────────────────── screen, notch, keys ── */

const root = document.documentElement;
root.dataset.platform = boot.platform;

let insetsNow = boot.insets;
export const insets = (): Insets => insetsNow;
function setInsets(next: Insets): void {
  insetsNow = next;
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    // The browser fills in its own numbers, the app is told them.
    root.style.setProperty(`--safe-${side}`, native ? `${next[side]}px` : `env(safe-area-inset-${side}, 0px)`);
  }
}
setInsets(insetsNow);
on('insets', setInsets);

let schemeNow = boot.scheme;
export const scheme = (): 'light' | 'dark' => schemeNow;
on('scheme', (event) => {
  schemeNow = event.scheme;
});

let fullWidth = window.innerWidth;
let fullHeight = window.innerHeight;
/** What the phone says, before subtracting what the window already gave up. */
let keysNow = 0;
let keyboardNow = 0;
/** Height of the keyboard in CSS pixels, 0 when hidden. */
export const keyboard = (): number => keyboardNow;
root.style.setProperty('--kb', '0px');
root.style.setProperty('--kb-ms', '250ms');

function placeKeyboard(): void {
  // Some Androids shrink the window themselves, before or after they tell us. Only what is still covered counts.
  const shrunk = native ? Math.max(0, fullHeight - window.innerHeight) : 0;
  const next = Math.max(0, keysNow - shrunk);
  if (next === keyboardNow) return;
  keyboardNow = next;
  root.style.setProperty('--kb', `${next}px`);
}
on('keyboard', ({ height, ms }) => {
  keysNow = height;
  root.style.setProperty('--kb-ms', `${ms || 180}ms`);
  placeKeyboard();
  if (keysNow) setTimeout(revealFocused, (ms || 180) + 30);
});
window.addEventListener('resize', () => {
  fullHeight = window.innerWidth === fullWidth ? Math.max(fullHeight, window.innerHeight) : window.innerHeight;
  fullWidth = window.innerWidth;
  placeKeyboard();
});

/** Scrolls the list a focused field lies in, never the page itself: the page must not move. */
function revealFocused(): void {
  const field = document.activeElement;
  if (!(field instanceof HTMLElement) || !field.matches('input, textarea, [contenteditable]')) return;
  const hidden = field.getBoundingClientRect().bottom + 16 - (window.innerHeight - keyboardNow);
  if (hidden <= 0) return;
  for (let box = field.parentElement; box && box !== document.body; box = box.parentElement) {
    if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY)) {
      box.scrollBy({ top: hidden, behavior: 'smooth' });
      return;
    }
  }
}

let coveredNow = false;
/**
 * The camera lies over the whole view. Whoever draws stops and lets go of what is heavy; `on('covered', …)` says when
 * it begins and ends, and `html[data-covered]` stands for the same time.
 */
export const covered = (): boolean => coveredNow;
// First in the line, so every other listener already sees the new answer.
on('covered', (event) => {
  coveredNow = event.covered;
  root.toggleAttribute('data-covered', coveredNow);
});

/* ─────────────────────────────────────────────────────────── Android back ── */

const backStack: (() => void)[] = [];
/** Whatever opened last closes first. Returns the way to take it off the stack. */
export function onBack(close: () => void): () => void {
  backStack.push(close);
  return () => {
    const at = backStack.lastIndexOf(close);
    if (at >= 0) backStack.splice(at, 1);
  };
}
on('back', () => {
  const close = backStack.at(-1);
  if (close) close();
  else send('app.leave', {});
});

/* ───────────────────────────────────────────────────────── links in texts ── */

document.addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  const href = link?.getAttribute('href');
  if (!href || !/^(https:|tel:|mailto:)/i.test(href) || event.defaultPrevented) return;
  event.preventDefault();
  send('open.url', { url: href });
});

/* ─────────────────────────────────────────────────────────── the services ── */

export const app = {
  /** The first real screen is on. Until then the splash covers everything. */
  ready: () => send('app.ready', {}),
  chrome: (look: { statusBar?: 'light' | 'dark'; background?: string }) => send('app.chrome', look),
  setTheme: (theme: Theme) => send('app.theme', { theme }),
  setLocale: (locale: Locale) => send('app.locale', { locale }),
  restart: () => send('app.restart', {}),
  /** For „Sprawdź płynność” only. */
  probe: (): Promise<Probe> => call('app.probe', {}),
};

let feelNow = boot.feel;
let holds = 0;
/** The one of two that says more, for example a stamp against a tooth, waits; of two equal ones the newer. */
const pacer = new Pacer<{ pattern: Pattern; at: number }>(FEEL_EVERY, {
  send: (one) => send('feel.play', one),
  now: () => performance.now(),
  wait: (ms, then) => void setTimeout(then, ms),
  outranks: (newer, older) => newer.pattern.length >= older.pattern.length,
});
/** Touch and sound. The switches are remembered by the phone and obeyed there. */
export const feel = {
  play: (pattern: Pattern) => {
    if (feelNow.haptics || feelNow.sounds) pacer.offer({ pattern, at: Date.now() });
  },
  /** For a pattern under a finger that may lift early: call the returned function and it goes silent. */
  hold(pattern: Pattern): () => void {
    const id = `hold-${++holds}`;
    pacer.passed();
    send('feel.play', { pattern, id });
    return () => send('feel.stop', { id });
  },
  stop() {
    pacer.forget();
    send('feel.stop', {});
  },
  settings: (): FeelSettings => feelNow,
  async set(change: Partial<FeelSettings>): Promise<void> {
    feelNow = { ...feelNow, ...change };
    feelNow = await call('feel.settings', change);
  },
};

const saved = new Map(Object.entries(boot.storage));
/** Small things to remember, readable at once. Survives restarts; not for secrets. */
export const storage = {
  get: (key: string): string | null => saved.get(key) ?? null,
  /** Resolves when it is really written. */
  set(key: string, value: string | null): Promise<null> {
    if (value === null) saved.delete(key);
    else saved.set(key, value);
    return call('storage.set', { key, value });
  },
  keys: (): string[] => [...saved.keys()],
};

/** The session, in the phone's keychain. Has the shape supabase-js asks for: `auth: { storage: vault }`. */
export const vault = {
  getItem: () => call('vault.get', { key: 'session' }),
  setItem: async (_: string, value: string) => void (await call('vault.set', { key: 'session', value })),
  removeItem: async () => void (await call('vault.set', { key: 'session', value: null })),
};

/** The page of Google or Apple, for the engine only: screens use `useProviders` from `api`. */
export const login = {
  /** `null`: nobody can be sent back to this build. */
  back: boot.loginBack ?? null,
  open: (url: string, back: string) => call('login.open', { url, back }),
  close: () => send('login.close', {}),
  /** The secret of a trip under way. In the keychain: Android may close the whole app meanwhile. */
  trip: {
    get: () => call('vault.get', { key: 'login' }),
    set: (value: string | null) => call('vault.set', { key: 'login', value }),
  },
};

export const camera = {
  /** Explain first why; the system asks for permission over the scanner. */
  scan: (request: ScanRequest = {}): Promise<ScanResult> => call('camera.scan', request),
  close: () => send('camera.close', {}),
  permission: (): Promise<Permission> => call('camera.permission', {}),
};

export type Photo =
  | { status: 'photo'; file: Blob; width: number; height: number }
  | { status: 'cancelled' }
  | { status: 'empty' }
  | { status: 'denied'; permission: Permission };

/**
 * One photo, already small and without its place and time. `file` goes to `api.media.upload`. With `cut` it is a thing
 * without its background and stays transparent. `empty`: nothing to paste from the clipboard.
 */
export async function getPhoto(request: PhotoRequest): Promise<Photo> {
  const result = await call('photo.get', request);
  if (result.status !== 'photo') return result;
  const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
  return { status: 'photo', file: new Blob([bytes], { type: result.mime }), width: result.width, height: result.height };
}

export const location = {
  permission: (): Promise<Permission> => call('location.permission', {}),
  get: (request: ParamsOf<'location.get'> = {}): Promise<LocationResult> => call('location.get', request),
};

export const notify = {
  permission: (): Promise<Permission> => call('notify.permission', {}),
  ask: (): Promise<Permission> => call('notify.ask', {}),
  token: (): Promise<PushToken> => call('notify.token', {}),
  schedule: (reminder: Reminder): Promise<ScheduleResult> => call('notify.schedule', reminder),
  cancel: (...ids: string[]) => send('notify.cancel', { ids }),
  cancelAll: () => send('notify.cancel', {}),
  badge: (count: number) => send('notify.badge', { count }),
  /** Everything on the lock screen, or what one conversation left there: call it when that conversation opens. */
  clear: (talkId?: string) => send('notify.clear', talkId ? { talkId } : {}),
};

export const share = (content: ParamsOf<'share.text'>) => call('share.text', content);
async function base64Of(file: Blob): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new BridgeError('failed', 'the file cannot be read'));
    reader.readAsDataURL(file);
  });
  return url.slice(url.indexOf(',') + 1);
}
/** Saves or sends a text as a file. Closing the sheet is neither success nor error. */
export const shareFile = (file: ParamsOf<'share.file'>) => call('share.file', file);
export async function shareImage(image: Blob, name: string, title?: string): Promise<void> {
  const mime = image.type === 'image/png' ? 'image/png' : 'image/jpeg';
  await call('share.image', { base64: await base64Of(image), mime, name, ...(title ? { title } : {}) });
}
/** A page to print: `pdfOf` in `paper.ts` makes it from a picture. */
export async function sharePdf(page: Blob, name: string, title?: string): Promise<void> {
  await call('share.pdf', { base64: await base64Of(page), name, ...(title ? { title } : {}) });
}
/** The venue as a contact, through the phone's own sheet. The name of the file comes from the name of the venue. */
export const shareContact = (contact: Contact, more?: ContactMore) => call('share.file', { text: vcardOf(contact, more), mime: 'text/vcard', name: fileNameOf(contact.name), title: contact.name.slice(0, 200) });
export const copyText = (text: string) => call('clipboard.set', { text });

export const open = {
  url: (url: string, inside = false) => call('open.url', { url, inside }),
  phone: (number: string) => call('open.url', { url: `tel:${number.replace(/[^\d+]/g, '')}` }),
  maps: (lat: number, lng: number) => call('open.maps', { lat, lng }),
  settings: () => call('open.settings', {}),
};

export const askForReview = () => call('review.ask', {});

/** Listening for a shaken phone: `on('shake', …)` while it is on. 'unavailable': a finger and a button have to do. */
export const motion = {
  watch: (request: ParamsOf<'motion.watch'>) => call('motion.watch', request),
};

/** While the staff reads a code from this screen: bright and awake. Call the result when leaving. */
export function holdScreen(): () => void {
  send('screen.hold', { awake: true, bright: true });
  return () => send('screen.hold', { awake: false, bright: false });
}

if (!native) connectBrowser((name, payload) => window.__tapiEmit?.(name, payload));
