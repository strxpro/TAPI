import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { memo, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Appearance, AppState, BackHandler, Dimensions, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { isAllowedOutside, isOwnDocument, loginReturn, openedLink } from '../bridge/links';
import {
  BridgeError,
  emitScript,
  ORIGIN,
  parseCall,
  replyScript,
  withBoot,
  type Boot,
  type EventName,
  type Events,
  type Insets,
  type Opened,
  type ScanResult,
} from '../bridge/protocol';
import { Mailbox } from '../bridge/rules';
import { stopPattern } from './feel';
import { handle, type Stage } from './handlers';
import { firstOpened, watchNotifications } from './notifications';
import { copy, describePhone, PLATFORM, scheme } from './phone';
import { watchMotion } from './motion';
import { probe } from './probe';
import { Scanner, type Scan } from './Scanner';
import { holdScreen, screenActive } from './screen';
import { getPrefs, loadStore } from './store';
import { voice } from './voice';
import { GOOGLE_PAGE } from '../view/config/google';

const VIEW: number = require('../../assets/app.html');
/** The two colours of the splash (app.json): the first picture of the view stands on the same one. */
const SUN = '#FFD335';
const INK = '#1C1626';
const splash = (): Chrome => (scheme() === 'dark' ? { statusBar: 'light', background: INK } : { statusBar: 'dark', background: SUN });
interface Chrome {
  statusBar: 'light' | 'dark';
  background: string;
}
/** A view that never says `app.ready` is still better than an endless splash. */
const PATIENCE = 1500;
/** The view shows its first picture at once. This long without it, and it has got stuck: it is opened anew, and the second time we say so. */
const STUCK = 12_000;
/** The document lies on the phone; only the very first start may have to bring it. */
const READING = 45_000;
/** The document stands on the screen for so long: its text is not needed any more. */
const SETTLED = 5000;
/** More restarts than that within a minute: it is broken, not unlucky. */
const MAX_RESTARTS = 3;

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 220 });

let html: Promise<string> | undefined;
function readView(): Promise<string> {
  html ??= Asset.fromModule(VIEW)
    .downloadAsync()
    .then(({ localUri }) => {
      if (!localUri) throw new Error('assets/app.html has no local copy');
      return new File(localUri).text();
    });
  html.catch(() => {
    html = undefined;
  });
  return html;
}
/** Nothing may be waited for without end: the splash would lie over everything for good. */
function inTime<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what}: nothing after ${ms} ms`)), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

async function firstLink(): Promise<Opened | null> {
  const tapped = firstOpened();
  if (tapped) return tapped;
  const url = openedLink(await Linking.getInitialURL());
  return url ? { from: 'link', url } : null;
}
/** Android closed the whole app under the page of Google or Apple, and the way back opened it again. */
const firstLogin = async (): Promise<string | null> => loginReturn(await Linking.getInitialURL());

/** The package's default type parameter turns the props into `never`. */
type Web = WebView<object>;
type Source = { html: string; baseUrl: string } | { uri: string };
type Page = { run: number; source: Source };

export function Shell() {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<Page | null>(null);
  const [broken, setBroken] = useState(false);
  const [chrome, setChrome] = useState(splash);
  const [scan, setScan] = useState<Scan | null>(null);
  const scans = useRef(0);
  /** The scanner hides the whole view, and nobody draws the view under it. */
  const [covered, setCovered] = useState(false);
  const told = useRef(false);

  const web = useRef<Web>(null);
  /** The view on the screen has called `app.ready` and listens to events. */
  const ready = useRef(false);
  const [mail] = useState(() => new Mailbox());
  const [logins] = useState(() => new Mailbox<Events['login']>());
  const insetsNow = useRef<Insets>(insets);
  const answer = useRef<((result: ScanResult) => void) | null>(null);
  const restarts = useRef<number[]>([]);
  /** Runs until the view on the screen says `app.ready`. */
  const stuck = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stuckBefore = useRef(false);
  /** Waits to let go of the text of the document. */
  const letGo = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The view died in the background. It comes back together with the user. */
  const revive = useRef(false);

  const emit = useCallback(<E extends EventName>(name: E, payload: Events[E]) => {
    if (ready.current) {
      web.current?.injectJavaScript(emitScript(name, payload));
      if (name === 'opened') mail.handedOver(payload as Opened, Date.now());
      if (name === 'login') logins.handedOver(payload as Events['login'], Date.now());
    } else if (name === 'opened') mail.keep(payload as Opened);
    else if (name === 'login') logins.keep(payload as Events['login']);
  }, [mail, logins]);

  const cover = useCallback((now: boolean) => {
    setCovered(now);
    if (told.current === now) return;
    told.current = now;
    emit('covered', { covered: now });
  }, [emit]);

  const answerScan = useCallback((result: ScanResult) => {
    // First it may draw again, then it hears what was read: the scanner lies over it for a moment longer.
    cover(false);
    answer.current?.(result);
    answer.current = null;
  }, [cover]);

  const open = useCallback(async (start: Boot['start']) => {
    ready.current = false;
    clearTimeout(stuck.current);
    clearTimeout(letGo.current);
    stopPattern();
    voice.cancel();
    void watchMotion(null);
    void holdScreen({ awake: false, bright: false });
    setScan(null);
    setCovered(false);
    told.current = false;
    answer.current = null;
    try {
      const cold = start === 'cold';
      const [document, storage, opened, login] = await inTime(
        Promise.all([readView(), loadStore(), cold ? firstLink() : null, cold ? firstLogin() : null]),
        READING, 'the start',
      );
      if (login) logins.keep({ url: login });
      const { theme } = getPrefs();
      if (theme !== 'system') {
        Appearance.setColorScheme(theme);
      }
      const { top, right, bottom, left } = insetsNow.current;
      const boot: Boot = { ...describePhone(), start, insets: { top, right, bottom, left }, storage, opened };
      setBroken(false);
      setPage((before) => ({ run: (before?.run ?? 0) + 1, source: { html: withBoot(document, boot), baseUrl: ORIGIN } }));
    } catch (error) {
      console.error(error);
      html = undefined;
      setBroken(true);
      SplashScreen.hide();
    }
  }, [logins]);

  const recover = useCallback(() => {
    ready.current = false;
    clearTimeout(stuck.current);
    mail.viewLost(Date.now());
    logins.viewLost(Date.now());
    if (AppState.currentState !== 'active') {
      revive.current = true;
      return;
    }
    const now = Date.now();
    restarts.current = [...restarts.current.filter((at) => now - at < 60_000), now];
    if (restarts.current.length > MAX_RESTARTS) {
      setPage(null);
      setBroken(true);
      // It may have died before its first picture, with the splash still over everything.
      SplashScreen.hide();
    } else {
      void open('recovered');
    }
  }, [mail, logins, open]);

  const run = page?.run;
  useEffect(() => {
    if (run === undefined) return;
    stuck.current = setTimeout(() => {
      if (ready.current) return;
      if (stuckBefore.current) {
        stuckBefore.current = false;
        setPage(null);
        setBroken(true);
        SplashScreen.hide();
      } else {
        stuckBefore.current = true;
        recover();
      }
    }, STUCK);
    return () => clearTimeout(stuck.current);
  }, [run, recover]);

  useEffect(() => {
    void open('cold');
  }, [open]);

  const { top, right, bottom, left } = insets;
  useEffect(() => {
    insetsNow.current = { top, right, bottom, left };
    emit('insets', insetsNow.current);
  }, [emit, top, right, bottom, left]);

  useEffect(() => {
    const keyboard = (height: number, ms: number) => emit('keyboard', { height: Math.max(0, Math.round(height)), ms });
    const listeners = [
      ...(PLATFORM === 'ios'
        ? [
            Keyboard.addListener('keyboardWillChangeFrame', ({ endCoordinates, duration }) =>
              keyboard(Dimensions.get('screen').height - endCoordinates.screenY, duration),
            ),
          ]
        : [
            // Android reports the keyboard without the navigation bar it also covers, and only once it is up.
            Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => keyboard(endCoordinates.height + insetsNow.current.bottom, 0)),
            Keyboard.addListener('keyboardDidHide', () => keyboard(0, 0)),
          ]),
      Appearance.addChangeListener(() => emit('scheme', { scheme: scheme() })),
      AppState.addEventListener('change', (state) => {
        // 'inactive' is only a pulled-down notification centre or the app switcher.
        if (state === 'inactive') return;
        const active = state === 'active';
        screenActive(active);
        if (!active) {
          stopPattern();
          voice.interrupt();
        }
        if (active && revive.current) {
          revive.current = false;
          void open('recovered');
        } else {
          emit('active', { active });
        }
      }),
      Linking.addEventListener('url', ({ url }) => {
        const link = openedLink(url);
        const login = loginReturn(url);
        if (link) emit('opened', { from: 'link', url: link });
        if (login) emit('login', { url: login });
      }),
      BackHandler.addEventListener('hardwareBackPress', () => {
        if (!ready.current) return false;
        emit('back', {});
        return true;
      }),
      { remove: watchNotifications(emit) },
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, [emit, open]);

  const stage = useRef<Stage>(undefined);
  stage.current = {
    ready() {
      ready.current = true;
      stuckBefore.current = false;
      clearTimeout(stuck.current);
      SplashScreen.hide();
      probe.started();
      mail.take().forEach((event) => emit('opened', event));
      logins.take().forEach((event) => emit('login', event));
    },
    setChrome: (look) => setChrome((before) => ({ ...before, ...look })),
    restart: () => void open('restarted'),
    scan: (request) =>
      new Promise((resolve) => {
        answerScan({ status: 'cancelled' });
        Keyboard.dismiss();
        answer.current = resolve;
        setScan({ id: ++scans.current, request });
        cover(true);
      }),
    closeScanner() {
      answerScan({ status: 'cancelled' });
      setScan(null);
    },
    emit,
  };

  const onMessage = useCallback(({ nativeEvent }: WebViewMessageEvent) => {
    if (!isOwnDocument(nativeEvent.url)) return;
    const call = parseCall(nativeEvent.data);
    if (!call || !stage.current) return;
    const { id, method, params } = call;
    const asker = web.current;
    // An answer for a document that is gone would hit an unrelated call with the same number.
    const reply = (ok: boolean, data: unknown) => {
      if (id !== null && web.current === asker) asker?.injectJavaScript(replyScript(id, ok, data));
    };
    handle(method, params, stage.current).then(
      (result) => reply(true, result),
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (__DEV__ || id === null) console.warn(`${method}: ${message}`);
        reply(false, { code: error instanceof BridgeError ? error.code : 'failed', message });
      },
    );
  }, []);

  const onLoaded = useCallback(() => {
    setTimeout(() => {
      if (!ready.current) SplashScreen.hide();
    }, PATIENCE);
    if (PLATFORM !== 'ios') return;
    // The text of the document, over 6 MB, would stay in the script, in the props and in the WebView until the end. The
    // address of what is already on the screen takes its place: `visitSource` of react-native-webview does nothing for
    // it, and if it ever tried, `onShouldStartLoadWithRequest` below refuses. React keeps the props before these for
    // one more render, hence twice. After a crash the document is read from the phone again.
    const address = () => setPage((now) => now && { ...now, source: { uri: `${ORIGIN}/` } });
    clearTimeout(letGo.current);
    letGo.current = setTimeout(() => {
      html = undefined;
      address();
      letGo.current = setTimeout(address, PATIENCE);
    }, SETTLED);
  }, []);

  const onGone = useCallback((id: number) => setScan((now) => (now?.id === id ? null : now)), []);

  const scanning = scan !== null;
  return (
    <View style={[styles.fill, { backgroundColor: chrome.background }]}>
      <StatusBar style={chrome.statusBar} animated />
      {page && (
        // Not `display: 'none'`: it would make the document 0 × 0 and lay it out twice.
        <View style={[styles.fill, covered && styles.covered]} accessibilityElementsHidden={scanning} importantForAccessibility={scanning ? 'no-hide-descendants' : 'auto'}>
          <Document key={page.run} web={web} source={page.source} onMessage={onMessage} onLoaded={onLoaded} onLost={recover} />
        </View>
      )}
      <Scanner scan={scan} onResult={answerScan} onGone={onGone} />
      {broken && <Broken onRetry={() => void open('restarted')} />}
    </View>
  );
}

interface DocumentProps {
  web: RefObject<Web | null>;
  source: Source;
  onMessage: (event: WebViewMessageEvent) => void;
  onLoaded: () => void;
  onLost: () => void;
}

/** Memoized: a new render would send the whole document through the native bridge once more. */
const Document = memo(function Document({ web, source, onMessage, onLoaded, onLost }: DocumentProps) {
  const loading = useRef(true);

  const leave = (url: string) => {
    if (isAllowedOutside(url)) void Linking.openURL(url).catch(() => {});
  };

  return (
    <WebView<object>
      ref={web}
      source={source}
      style={styles.web}
      containerStyle={styles.fill}
      onMessage={onMessage}
      onLoadEnd={() => {
        loading.current = false;
        onLoaded();
      }}
      // Everything goes through the handler below: the list would pass any other scheme straight to the system.
      originWhitelist={ANYTHING}
      onShouldStartLoadWithRequest={({ url, isTopFrame, navigationType }) => {
        if (url === 'about:blank') return true;
        if (isOwnDocument(url)) {
          // The first load is ours. Later only jumps to #anchors: there is no server behind this address.
          return (loading.current && navigationType !== 'click') || url.includes('#');
        }
        // The one frame there is: the card that Google draws. The document's CSP allows no other.
        if (url === GOOGLE_PAGE && isTopFrame !== true) return true;
        // Android does not say which frame it is.
        if (isTopFrame !== false) leave(url);
        return false;
      }}
      onOpenWindow={({ nativeEvent }) => leave(nativeEvent.targetUrl)}
      onNavigationStateChange={({ url }) => {
        // Android gives up waiting for the handler after 250 ms and loads the page. Back to ours at once.
        if (url && url !== 'about:blank' && !url.startsWith('data:') && !isOwnDocument(url)) onLost();
      }}
      onContentProcessDidTerminate={onLost}
      onRenderProcessGone={onLost}
      onError={onLost}
      renderError={() => <View />}
      webviewDebuggingEnabled={__DEV__}
      // A still page: it does not bounce, zoom, preview links or guess phone numbers.
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      setBuiltInZoomControls={false}
      textZoom={100}
      allowsLinkPreview={false}
      dataDetectorTypes="none"
      allowsBackForwardNavigationGestures={false}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      // Insets and the keyboard are handled by the view, from the numbers it is given.
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      hideKeyboardAccessoryView
      keyboardDisplayRequiresUserAction={false}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      // The camera, the place and files are asked for through the bridge only.
      mediaCapturePermissionGrantType="deny"
      geolocationEnabled={false}
      allowFileAccess={false}
      mixedContentMode="never"
      thirdPartyCookiesEnabled={false}
      saveFormDataDisabled
      setSupportMultipleWindows={false}
    />
  );
});

function Broken({ onRetry }: { onRetry: () => void }) {
  const text = copy();
  return (
    <View style={styles.broken}>
      <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
        {text.brokenTitle}
      </Text>
      <Text style={styles.text} maxFontSizeMultiplier={1.6}>{text.brokenText}</Text>
      <Pressable onPress={onRetry} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.label} maxFontSizeMultiplier={1.4}>{text.retry}</Text>
      </Pressable>
    </View>
  );
}

const ANYTHING = ['*'];

const styles = StyleSheet.create({
  fill: { flex: 1 },
  covered: { opacity: 0 },
  web: { flex: 1, backgroundColor: 'transparent' },
  broken: { ...StyleSheet.absoluteFill, backgroundColor: SUN, justifyContent: 'flex-end', padding: 24, paddingBottom: 56, gap: 8 },
  title: { color: INK, fontSize: 36, lineHeight: 38, fontWeight: '800', letterSpacing: -1.2 },
  text: { color: INK, fontSize: 17, lineHeight: 24, fontWeight: '500', marginBottom: 20 },
  button: { minHeight: 60, borderRadius: 22, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  pressed: { transform: [{ scale: 0.97 }] },
});
