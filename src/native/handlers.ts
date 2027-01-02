import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as StoreReview from 'expo-store-review';
import * as SystemUI from 'expo-system-ui';
import * as WebBrowser from 'expo-web-browser';
import { Camera } from 'expo-camera';
import { Appearance, BackHandler, Linking, Share } from 'react-native';
import { isAllowedOutside, isLoginBack, mailOf, mapsUrl } from '../bridge/links';
import {
  BridgeError,
  FILM_PART,
  TEXT_FILES,
  type Calls,
  type EventName,
  type Events,
  type Method,
  type ParamsOf,
  type ResultOf,
  type ScanRequest,
  type ScanResult,
  type TextMime,
} from '../bridge/protocol';
import { changeFeel, playPattern, stopPattern, warmUpFeel } from './feel';
import { dropFilm, filmPart, getFilm } from './film';
import { getLocation, locationPermission } from './location';
import { closeLogin, LOGIN_HOME, openLogin } from './login';
import { watchMotion } from './motion';
import { askToNotify, cancel, clearDelivered, nameChannels, notifyPermission, pushToken, schedule, setBadge } from './notifications';
import { can, permission, PLATFORM } from './phone';
import { getPhoto } from './photo';
import { probe } from './probe';
import { holdScreen } from './screen';
import { getSecret, isVaultKey, setItem, setPrefs, setSecret } from './store';
import { voice, voicePermission } from './voice';

/** What only the component on the screen can do. */
export interface Stage {
  ready(): void;
  setChrome(look: { statusBar?: 'light' | 'dark'; background?: string }): void;
  restart(): void;
  scan(request: ScanRequest): Promise<ScanResult>;
  closeScanner(): void;
  emit<E extends EventName>(name: E, payload: Events[E]): void;
}

/**
 * The view is ours, but it shows texts written by strangers. Everything that reaches the system
 * is checked again here, so a hole in the view does not become a hole in the phone.
 */
function check(condition: boolean, what: string): asserts condition {
  if (!condition) throw new BridgeError('invalid', what);
}
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const oneOf = <T extends string>(value: unknown, all: readonly T[]): value is T => all.includes(value as T);
const isNumber = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const optional = <T>(value: T | undefined, test: (value: T) => boolean) => value === undefined || test(value);

const isBase64 = (value: unknown): value is string => isText(value, 12_000_000) && /^[A-Za-z0-9+/]+=*$/.test(value);
const TEXT_MIMES = Object.keys(TEXT_FILES) as TextMime[];
const TEXT_UTI: Record<TextMime, string> = { 'application/json': 'public.json', 'text/plain': 'public.plain-text', 'text/csv': 'public.comma-separated-values-text', 'text/vcard': 'public.vcard' };

/** Makes a file, opens the sheet with „Zapisz” and other apps, removes the file. */
async function shareFile(name: string, title: string | undefined, as: { mimeType: string; UTI: string }, fill: (file: File) => void | Promise<void>): Promise<null> {
  check(/^[\w-]{1,60}\.[a-z]{3,4}$/.test(name) && optional(title, (v) => isText(v, 200)), 'name');
  const file = new File(Paths.cache, name);
  const remove = () => {
    if (file.exists) file.delete();
  };
  file.create({ overwrite: true });
  try {
    await fill(file);
    await Sharing.shareAsync(file.uri, { ...as, dialogTitle: title });
  } finally {
    // It may hold personal data, so it does not stay. Android answers before the other app has read it.
    if (PLATFORM === 'ios') remove();
    else setTimeout(remove, 120_000);
  }
  return null;
}

type Handlers = { [M in Method]: (params: ParamsOf<M>, stage: Stage) => Promise<ResultOf<M>> | ResultOf<M> };

const handlers: Handlers = {
  'app.ready'(_, stage) {
    stage.ready();
    void warmUpFeel().catch(() => {});
    return null;
  },
  async 'app.chrome'({ statusBar, background }, stage) {
    check(optional(statusBar, (v) => oneOf(v, ['light', 'dark'])) && optional(background, isColor), 'chrome');
    stage.setChrome({ ...(statusBar ? { statusBar } : {}), ...(background ? { background } : {}) });
    if (background) await SystemUI.setBackgroundColorAsync(background);
    return null;
  },
  async 'app.theme'({ theme }) {
    check(oneOf(theme, ['system', 'light', 'dark']), 'theme');
    Appearance.setColorScheme(theme === 'system' ? 'unspecified' : theme);
    await setPrefs({ theme });
    return null;
  },
  async 'app.locale'({ locale }) {
    check(oneOf(locale, ['pl', 'en', 'it']), 'locale');
    await setPrefs({ locale });
    if ((await notifyPermission()) === 'granted') await nameChannels();
    return null;
  },
  'app.leave'() {
    if (PLATFORM === 'android') BackHandler.exitApp();
    return null;
  },
  'app.restart'(_, stage) {
    stage.restart();
    return null;
  },
  'app.probe': probe.read,

  'feel.play'({ pattern, id, at }) {
    check(optional(id, (v) => isText(v, 64)) && optional(at, (v) => typeof v === 'number') && playPattern(pattern, id, at), 'pattern');
    return null;
  },
  'feel.stop'({ id }) {
    stopPattern(id);
    return null;
  },
  'feel.settings'({ haptics, sounds }) {
    const isSwitch = (v: boolean) => typeof v === 'boolean';
    check(optional(haptics, isSwitch) && optional(sounds, isSwitch), 'settings');
    return changeFeel({ ...(haptics === undefined ? {} : { haptics }), ...(sounds === undefined ? {} : { sounds }) });
  },

  async 'storage.set'({ key, value }) {
    check(isText(key, 200) && key !== '' && (value === null || isText(value, 4_000_000)), 'storage');
    await setItem(key, value);
    return null;
  },
  'vault.get'({ key }) {
    check(isVaultKey(key), 'vault key');
    return getSecret(key);
  },
  async 'vault.set'({ key, value }) {
    check(isVaultKey(key) && (value === null || isText(value, 100_000)), 'vault');
    await setSecret(key, value);
    return null;
  },

  'camera.scan'(request, stage) {
    const { title, hint, wrong, accept, accent, at } = request;
    check([title, hint, wrong].every((v) => optional(v, (t) => isText(t, 200))), 'scanner texts');
    check(optional(accept, (list) => Array.isArray(list) && list.every((v) => isText(v, 200))) && optional(accent, isColor) && optional(at, (v) => typeof v === 'number'), 'scanner');
    return stage.scan(request);
  },
  'camera.close'(_, stage) {
    stage.closeScanner();
    return null;
  },
  'camera.permission': async () => permission(await Camera.getCameraPermissionsAsync()),
  'photo.get'(request) {
    const { from, maxEdge, quality } = request;
    check(oneOf(from, ['camera', 'library', 'clipboard']) && optional(maxEdge, (v) => isNumber(v, 64, 4096)) && optional(quality, (v) => isNumber(v, 0.1, 1)), 'photo');
    return getPhoto(request);
  },

  'film.get'(request) {
    const { from, seconds, sourceSeconds, sourceBytes } = request;
    check(oneOf(from, ['camera', 'library']) && isNumber(seconds, 1, 120) && isNumber(sourceSeconds, 1, 600) && isNumber(sourceBytes, 1, 200_000_000), 'film');
    return getFilm(request);
  },
  'film.part'({ id, at, length }) {
    check(isText(id, 64) && isNumber(at, 0, 200_000_000) && isNumber(length, 1, FILM_PART), 'film part');
    return filmPart(id, at, length);
  },
  async 'film.drop'({ id }) {
    check(isText(id, 64), 'film');
    await dropFilm(id);
    return null;
  },

  'voice.permission': voicePermission,
  'voice.start': (_, stage) => voice.start((moment) => stage.emit('voice', moment)),
  'voice.result': () => voice.result(),
  'voice.stop'() {
    voice.stop();
    return null;
  },
  'voice.cancel'() {
    voice.cancel();
    return null;
  },

  'location.permission': locationPermission,
  'location.get'(request) {
    const { maxAgeMs, timeoutMs } = request;
    check(optional(maxAgeMs, (v) => isNumber(v, 0, 86_400_000)) && optional(timeoutMs, (v) => isNumber(v, 1000, 60_000)), 'location');
    return getLocation(request);
  },

  'notify.permission': notifyPermission,
  'notify.ask': askToNotify,
  'notify.token': () => pushToken(),
  'notify.schedule'(reminder) {
    const { id, title, body, at, topic } = reminder;
    check(isText(id, 100) && id !== '' && isText(title, 200) && isText(body, 500) && !Number.isNaN(Date.parse(at)), 'reminder');
    check(oneOf(topic, ['bookings', 'points', 'social']), 'topic');
    return schedule(reminder);
  },
  async 'notify.cancel'({ ids }) {
    check(optional(ids, (list) => Array.isArray(list) && list.every((v) => isText(v, 100))), 'ids');
    await cancel(ids);
    return null;
  },
  async 'notify.badge'({ count }) {
    check(isNumber(count, 0, 9999), 'badge');
    await setBadge(count);
    return null;
  },
  async 'notify.clear'({ talkId }) {
    check(optional(talkId, (v) => isText(v, 100) && v !== ''), 'talkId');
    await clearDelivered(talkId);
    return null;
  },

  async 'share.text'({ text = '', url, title }) {
    check(isText(text, 5000) && optional(url, isAllowedOutside) && optional(title, (v) => isText(v, 200)), 'share');
    check(text !== '' || url !== undefined, 'nothing to share');
    // iPhone shows a link preview only for a link given separately; Android knows nothing but text.
    const content =
      PLATFORM === 'ios' && url ? { url, ...(text ? { message: text } : {}) } : { message: [text, url].filter(Boolean).join('\n') };
    const { action } = await Share.share(content, { subject: title, dialogTitle: title });
    return { shared: action !== Share.dismissedAction };
  },
  async 'share.file'({ text, mime, name, title }) {
    check(oneOf(mime, TEXT_MIMES) && isText(text, 2_000_000) && text !== '', 'file');
    return shareFile(`${name}.${TEXT_FILES[mime]}`, title, { mimeType: mime, UTI: TEXT_UTI[mime] }, (file) => file.write(text));
  },
  async 'share.image'({ base64, mime, name, title }) {
    check(oneOf(mime, ['image/png', 'image/jpeg']) && isBase64(base64), 'image');
    const png = mime === 'image/png';
    return shareFile(`${name}.${png ? 'png' : 'jpg'}`, title, { mimeType: mime, UTI: png ? 'public.png' : 'public.jpeg' }, (file) => file.write(base64, { encoding: 'base64' }));
  },
  async 'share.pdf'({ base64, name, title }) {
    check(isBase64(base64), 'pdf');
    return shareFile(`${name}.pdf`, title, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }, (file) => file.write(base64, { encoding: 'base64' }));
  },
  async 'clipboard.set'({ text }) {
    check(isText(text, 5000), 'text');
    await Clipboard.setStringAsync(text);
    return null;
  },

  async 'open.url'({ url, inside = false }) {
    check(typeof url === 'string' && isAllowedOutside(url), 'address not allowed');
    if (inside && /^https:/i.test(url)) await WebBrowser.openBrowserAsync(url);
    else {
      await Linking.openURL(url).catch(async (error: unknown) => {
        // Many iPhones have no mail app set up. The address to copy or send on is better than a dead button.
        const address = mailOf(url);
        if (!address) throw error;
        await Share.share({ message: address });
      });
    }
    return null;
  },
  async 'login.open'({ url, back }, stage) {
    check(typeof url === 'string' && /^https:/i.test(url) && isAllowedOutside(url), 'address not allowed');
    check(typeof back === 'string' && isLoginBack(back, LOGIN_HOME), 'return address');
    const returned = await openLogin(url, back);
    // The view may have been killed under the window: the event waits for the next one, an answer would be lost.
    if (returned) stage.emit('login', { url: returned });
    return { status: returned ? 'returned' : 'closed' };
  },
  'login.close'() {
    closeLogin();
    return null;
  },
  async 'open.maps'({ lat, lng }) {
    check(isNumber(lat, -90, 90) && isNumber(lng, -180, 180), 'place');
    await Linking.openURL(mapsUrl(PLATFORM, lat, lng));
    return null;
  },
  async 'open.settings'() {
    await Linking.openSettings();
    return null;
  },

  async 'review.ask'() {
    if (!(await StoreReview.hasAction())) return { asked: false };
    await StoreReview.requestReview();
    return { asked: true };
  },
  'motion.watch'({ on }, stage) {
    check(typeof on === 'boolean', 'motion');
    return watchMotion(on ? (force) => stage.emit('shake', { force }) : null);
  },
  async 'screen.hold'({ awake, bright }) {
    await holdScreen({ ...(awake === undefined ? {} : { awake }), ...(bright === undefined ? {} : { bright }) });
    return null;
  },
};

/** Runs one call. Rejects with BridgeError or whatever the system threw. */
export async function handle(method: string, params: Record<string, unknown>, stage: Stage): Promise<unknown> {
  if (!Object.hasOwn(handlers, method)) throw new BridgeError('unavailable', `unknown method ${method}`);
  // The table above is typed per method; a message from outside is not. Each handler checks its own.
  const run = handlers[method as Method] as (params: Calls[Method]['params'], stage: Stage) => unknown;
  return run(params as Calls[Method]['params'], stage);
}
