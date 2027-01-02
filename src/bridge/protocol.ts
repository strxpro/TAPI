/**
 * The bridge between the view (a web document) and the phone. Both sides import this file:
 * `src/native` answers, `src/view/feel/bridge.ts` asks. No imports from either side here.
 *
 * Wire format
 *   view → phone   ReactNativeWebView.postMessage(JSON { type: 'tapi/call', id?, method, params })
 *                  without `id` nobody waits for an answer
 *   phone → view   __tapiReply(id, ok, data)      data = the result, or { code, message }
 *                  __tapiEmit(name, payload)
 *   at the start   <script type="application/json" id="tapi-boot">, put into the document
 *                  before it loads, so the first frame already knows everything in `Boot`
 */
import type { Pattern } from './pattern';
import type { VoiceEnding, VoiceMime } from './voice';

/** The document is loaded under this address. It gives it a stable origin; nothing is served there. */
export const ORIGIN = 'https://tapi.local';

export type Locale = 'pl' | 'en' | 'it';
export type Theme = 'system' | 'light' | 'dark';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface FeelSettings {
  haptics: boolean;
  sounds: boolean;
}

/**
 * Why the app was opened or woken up.
 *  link          a stand touched with the phone, a shared link: `url` is always "tapi://<letter>/<code>"
 *  notification  a tapped notification: `link` is what the sender put in `data.link`
 */
export type Opened =
  | { from: 'link'; url: string }
  | { from: 'notification'; link: unknown };

export interface Capabilities {
  /** 'expo_go': Expo Go on Android cannot receive pushes. 'emulator': no push service there. */
  push: 'yes' | 'expo_go' | 'emulator' | 'browser';
  /** Local reminders (`notify.schedule`). */
  reminders: boolean;
  /**
   * 'system': touching a stand opens the app by itself, the phone reads the chip, also in the background.
   * 'none': Expo Go and phones in a browser. The stand's web page opens instead, use the camera.
   */
  nfc: 'system' | 'none';
  haptics: boolean;
  camera: boolean;
  /** There is something to record a voice with. `false`: do not draw the microphone at all. */
  voice: boolean;
}

export interface Boot {
  platform: 'ios' | 'android' | 'web';
  appVersion: string;
  expoGo: boolean;
  /** 'recovered': the system killed the view in the background. Show the last screen, skip the intro. */
  start: 'cold' | 'recovered' | 'restarted';
  insets: Insets;
  /** Chosen in the app, otherwise the language of the phone, otherwise English. */
  locale: Locale;
  region: string | null;
  uses24h: boolean;
  timeZone: string | null;
  /** The choice of the user… */
  theme: Theme;
  /** …and what it means right now. */
  scheme: 'light' | 'dark';
  feel: FeelSettings;
  /** Everything saved with `storage.set`. */
  storage: Record<string, string>;
  opened: Opened | null;
  can: Capabilities;
  /**
   * Where the pages of Google and Apple send the person back, for example "tapi://auth/". The view adds a word of its own.
   * Missing or `null`: nobody can be sent back to this build, so there are no such buttons.
   */
  loginBack?: string | null;
}

/* ──────────────────────────────────────────────────────────── phone → view ── */

export interface Events {
  insets: Insets;
  /** `height`: how much of the screen's bottom it covers. `ms`: how long it slides. */
  keyboard: { height: number; ms: number };
  scheme: { scheme: 'light' | 'dark' };
  /** Going to the background and coming back. */
  active: { active: boolean };
  /** Android back. Answer with `app.leave` when there is nowhere to go back to. */
  back: Record<string, never>;
  opened: Opened;
  /** Back from the page of Google or Apple: always "tapi://auth/<word>?…". The same one can come twice, or from a stranger. */
  login: { url: string };
  /** A notification that arrived while the app is open. The system shows nothing, the view should. */
  notification: { title: string; body: string; link: unknown };
  /** The push address of this phone changed: send it to `push.register` again. */
  pushToken: { token: string };
  /** While a voice is being recorded, every `VOICE.everyMs`: how loud it is now (0–100) and how long it has been. */
  voice: { level: number; seconds: number };
  /** The camera lies over the whole view: nothing that is drawn can be seen. `false` comes while it is still going away. */
  covered: { covered: boolean };
  /** The phone has been shaken: once for each time. `force` 0–1. Comes only after `motion.watch`. */
  shake: { force: number };
}
export type EventName = keyof Events;

/* ──────────────────────────────────────────────────────────── view → phone ── */

/**
 *  granted
 *  undetermined  not asked yet: explain on the screen why, then ask
 *  denied        refused, but the system lets us ask again
 *  blocked       refused for good: only the phone's settings help (`open.settings`)
 */
export type Permission = 'granted' | 'undetermined' | 'denied' | 'blocked';

export interface ScanRequest {
  title?: string;
  hint?: string;
  /** Only codes starting with one of these count (capitals do not matter). Left out = any QR code. */
  accept?: string[];
  /** What to say about any other code. */
  wrong?: string;
  /** Shows "type the code". Default true. */
  manual?: boolean;
  /** The paper round the window of the camera, "#rrggbb". Dark letters lie on it, so a light one. */
  accent?: string;
  /** When the finger asked for it, `Date.now()`: for `app.probe` only. */
  at?: number;
}
export type ScanResult =
  | { status: 'code'; text: string }
  /** The user wants to type the code: open the view's own keyboard. */
  | { status: 'manual' }
  | { status: 'cancelled' };

export interface PhotoRequest {
  /** `clipboard`: a picture copied in another app, for example a dish the iPhone has lifted off its background. */
  from: 'camera' | 'library' | 'clipboard';
  /** Longest side after resizing. Default 1600. */
  maxEdge?: number;
  /** JPEG quality 0–1. Default 0.78. */
  quality?: number;
  /** Lets the user crop to a square, for avatars. */
  square?: boolean;
  /** A thing without its background: comes as PNG and stays transparent. `quality` and `square` do nothing then. */
  cut?: boolean;
}
export type PhotoResult =
  | { status: 'photo'; base64: string; mime: 'image/jpeg' | 'image/png'; width: number; height: number }
  | { status: 'cancelled' }
  /** The clipboard holds no picture, or the person did not let the app look. The iPhone does not say which. */
  | { status: 'empty' }
  | { status: 'denied'; permission: Permission };

export interface FilmRequest {
  /** The library offers photos and films together: a photo comes back as `photo`, ready like from `photo.get`. */
  from: 'camera' | 'library';
  /** The longest recording. The system's camera stops by itself. */
  seconds: number;
  /** The longest and the heaviest film from the library the view will take. */
  sourceSeconds: number;
  sourceBytes: number;
}
/** One piece of a film. Divisible by three, so the pieces of base64 have no ends in the middle. A megabyte is 10–16 ms of work for the view. */
export const FILM_PART = 1_048_575;
/** A film is too big for one answer: it waits in the phone under `id` and comes in pieces. */
export type FilmResult =
  | { status: 'film'; id: string; bytes: number; mime: string }
  | Extract<PhotoResult, { status: 'photo' | 'cancelled' | 'denied' }>
  | { status: 'too_long' }
  | { status: 'too_big' };

/** Endings of the files `share.file` makes. */
export const TEXT_FILES = { 'application/json': 'json', 'text/plain': 'txt', 'text/csv': 'csv', 'text/vcard': 'vcf' } as const;
export type TextMime = keyof typeof TEXT_FILES;

export type VoiceStart = { status: 'recording' } | { status: 'denied'; permission: Permission };
/** The phone keeps no copy: what is not sent is gone. */
export type VoiceResult =
  | { status: 'recorded'; base64: string; mime: VoiceMime; ms: number; ending: VoiceEnding }
  /** A finger that slipped, nothing worth sending. */
  | { status: 'short' }
  | { status: 'cancelled' };

export interface Position {
  lat: number;
  lng: number;
  accuracyM: number;
  at: string;
}
export type LocationResult =
  | ({ status: 'ok' } & Position)
  | { status: 'denied'; permission: Permission }
  /** Location is switched off for the whole phone. */
  | { status: 'off' }
  | { status: 'timeout' };

export type PushToken =
  | { token: string; platform: 'ios' | 'android' }
  | { token: null; reason: 'permission' | 'expo_go' | 'emulator' | 'browser' | 'offline' | 'not_configured'; detail?: string };

/** Android channel, the user can silence each one in the phone's settings. Same names as `NotifyTopic`. */
export type Topic = 'bookings' | 'points' | 'social';

export interface Reminder {
  /** Scheduling the same id again replaces it. */
  id: string;
  title: string;
  body: string;
  /** ISO time in the future. */
  at: string;
  topic: Topic;
  /** Comes back in `opened` when the reminder is tapped. */
  link?: unknown;
}
export type ScheduleResult = { status: 'scheduled' } | { status: 'denied'; permission: Permission } | { status: 'past' };

/** What „Sprawdź płynność” can only learn from the phone. `null`: this phone does not say. */
export interface Probe {
  /** From the first line of our code to the first screen, ms. */
  startMs: number | null;
  /** The last openings of the camera, the newest first, in ms from the finger. `pictureMs` is missing when it was closed before. */
  scans: { screenMs: number; pictureMs: number | null; warm: boolean }[];
  /** All the memory of the phone, MB. An iPhone does not tell an app how much of it the app takes. */
  phoneMb: number | null;
  /** The memory of our script on the phone's side, MB. */
  scriptMb: number | null;
  /** „iPhone 15 Pro”, „iOS 20.1”. */
  model: string | null;
  system: string | null;
}

type Nothing = Record<string, never>;
type Call<P, R> = { params: P; result: R };

export interface Calls {
  /** The first real screen is drawn: takes the splash away. */
  'app.ready': Call<Nothing, null>;
  /** Clock and battery colour, and the colour behind the view (seen while it restarts). */
  'app.chrome': Call<{ statusBar?: 'light' | 'dark'; background?: string }, null>;
  'app.theme': Call<{ theme: Theme }, null>;
  /** Language of the native parts: scanner, notification channels. Remembered. */
  'app.locale': Call<{ locale: Locale }, null>;
  /** Android: closes the app like the system would. iPhone: does nothing. */
  'app.leave': Call<Nothing, null>;
  /** Loads the view again, e.g. after signing out or an error nobody can recover from. */
  'app.restart': Call<Nothing, null>;
  'app.probe': Call<Nothing, Probe>;

  /** `id` names a pattern that may have to be stopped, e.g. a hold the user lets go of. */
  /** `at`: when it was sent, `Date.now()`. One tap that comes too late is left out. */
  'feel.play': Call<{ pattern: Pattern; id?: string; at?: number }, null>;
  'feel.stop': Call<{ id?: string }, null>;
  'feel.settings': Call<Partial<FeelSettings>, FeelSettings>;

  /** `null` removes. Not for secrets. */
  'storage.set': Call<{ key: string; value: string | null }, null>;
  /** Keychain / Keystore, gone after uninstalling. For the session only. */
  'vault.get': Call<{ key: string }, string | null>;
  'vault.set': Call<{ key: string; value: string | null }, null>;

  /** Asks for the camera by itself; explain why before calling. */
  'camera.scan': Call<ScanRequest, ScanResult>;
  'camera.close': Call<Nothing, null>;
  'camera.permission': Call<Nothing, Permission>;
  'photo.get': Call<PhotoRequest, PhotoResult>;
  /** Records or picks a film with the system's own screens. The one before is forgotten. */
  'film.get': Call<FilmRequest, FilmResult>;
  /** `length` bytes from `at`, at most `FILM_PART`. */
  'film.part': Call<{ id: string; at: number; length: number }, { base64: string }>;
  /** The view has it whole, or does not want it. */
  'film.drop': Call<{ id: string }, null>;

  'voice.permission': Call<Nothing, Permission>;
  /**
   * Starts the microphone, one recording at a time. Asks for permission by itself, the first time only.
   * 'unavailable': nothing to record with. 'failed': the system did not give the microphone, e.g. during a call.
   */
  'voice.start': Call<Nothing, VoiceStart>;
  /** Waits for the end of the recording that has just started, whatever ends it. */
  'voice.result': Call<Nothing, VoiceResult>;
  /** Ends it and lets `voice.result` answer. */
  'voice.stop': Call<Nothing, null>;
  /** Ends it and throws it away. */
  'voice.cancel': Call<Nothing, null>;

  'location.permission': Call<Nothing, Permission>;
  /** One reading, only while the app is open. Asks for permission by itself. */
  'location.get': Call<{ precise?: boolean; maxAgeMs?: number; timeoutMs?: number }, LocationResult>;

  'notify.permission': Call<Nothing, Permission>;
  'notify.ask': Call<Nothing, Permission>;
  /** Never asks for permission. */
  'notify.token': Call<Nothing, PushToken>;
  'notify.schedule': Call<Reminder, ScheduleResult>;
  /** Without `ids`: every reminder. */
  'notify.cancel': Call<{ ids?: string[] }, null>;
  'notify.badge': Call<{ count: number }, null>;
  /** Clears what lies on the lock screen. With `talkId`: only what came from this conversation. */
  'notify.clear': Call<{ talkId?: string }, null>;

  /** `shared` is false when closed without sharing. Android cannot tell and always says true. */
  'share.text': Call<{ text?: string; url?: string; title?: string }, { shared: boolean }>;
  /** A file made from text: the person's own data, the terms, a contact. At most 2,000,000 characters. The ending comes from `mime`. */
  'share.file': Call<{ text: string; mime: TextMime; name: string; title?: string }, null>;
  'share.image': Call<{ base64: string; mime: 'image/png' | 'image/jpeg'; name: string; title?: string }, null>;
  /** A page to print. */
  'share.pdf': Call<{ base64: string; name: string; title?: string }, null>;
  'clipboard.set': Call<{ text: string }, null>;

  /** https, tel and mailto only. `inside`: a browser sheet over the app instead of leaving it. */
  'open.url': Call<{ url: string; inside?: boolean }, null>;
  /**
   * The page of Google or Apple in the system's sign-in window, which shares the browser's cookies and shows us nothing of what
   * is typed there. `back`: `Boot.loginBack` and the word. Answers when the window is gone; where it ended comes as the event `login`.
   */
  'login.open': Call<{ url: string; back: string }, { status: 'returned' | 'closed' }>;
  'login.close': Call<Nothing, null>;
  /** Walking directions in the phone's own maps. */
  'open.maps': Call<{ lat: number; lng: number }, null>;
  /** This app in the phone's settings. */
  'open.settings': Call<Nothing, null>;

  /** `asked`: the system was asked. It decides alone whether anything shows, and does not tell. */
  'review.ask': Call<Nothing, { asked: boolean }>;
  /**
   * Listens for shaking (the event `shake`) until told to stop. Only while the thing to shake is on the screen; in the
   * background the sensor is off by itself. Nobody is asked for anything inside the app; a browser may ask, so call it
   * from a touch there. 'unavailable': a finger and a button have to do.
   */
  'motion.watch': Call<{ on: boolean }, 'granted' | 'unavailable'>;
  /** While a code is shown to the staff: no sleep, full brightness. Undone in the background. */
  'screen.hold': Call<{ awake?: boolean; bright?: boolean }, null>;
}
export type Method = keyof Calls;
export type ParamsOf<M extends Method> = Calls[M]['params'];
export type ResultOf<M extends Method> = Calls[M]['result'];

/**
 *  invalid      wrong parameters: a bug
 *  unavailable  this phone or this build cannot do it
 *  timeout      no answer
 *  failed       the system refused, `message` says why (for the log, not for the user)
 */
export type BridgeErrorCode = 'invalid' | 'unavailable' | 'timeout' | 'failed';

export class BridgeError extends Error {
  override readonly name = 'BridgeError';
  constructor(readonly code: BridgeErrorCode, message: string) {
    super(message);
  }
}

export interface CallMessage {
  id: number | null;
  method: string;
  params: Record<string, unknown>;
}

export const BOOT_ID = 'tapi-boot';

/** Puts the start data into the document. A data block, not a script: the page's CSP does not mind. */
export function withBoot(html: string, boot: Boot): string {
  const json = JSON.stringify(boot).replace(/</g, '\\u003c');
  const at = html.indexOf('<div id="root">');
  if (at < 0) throw new Error('assets/app.html: #root is missing');
  return `${html.slice(0, at)}<script type="application/json" id="${BOOT_ID}">${json}</script>\n${html.slice(at)}`;
}

/** Reads a message from the view. `null` = not ours, ignore it. */
export function parseCall(raw: string): CallMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { type, id, method, params } = value as Record<string, unknown>;
  if (type !== 'tapi/call' || typeof method !== 'string') return null;
  if (id !== undefined && !(typeof id === 'number' && Number.isSafeInteger(id))) return null;
  if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) return null;
  return { id: id ?? null, method, params: (params as Record<string, unknown> | undefined) ?? {} };
}

export const replyScript = (id: number, ok: boolean, data: unknown): string =>
  `window.__tapiReply&&__tapiReply(${id},${ok},${JSON.stringify(data ?? null)});true;`;

export const emitScript = <E extends EventName>(name: E, payload: Events[E]): string =>
  `window.__tapiEmit&&__tapiEmit(${JSON.stringify(name)},${JSON.stringify(payload)});true;`;
