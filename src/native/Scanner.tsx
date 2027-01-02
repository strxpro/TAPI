import { useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, BackHandler, Easing, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ScanRequest, ScanResult } from '../bridge/protocol';
import { playPattern } from './feel';
import { Ball, Corners, Glass, MIDDLE, Plate, Rings, type Spot } from './Frame';
import { FADE, Lens } from './Lens';
import { copy, PLATFORM } from './phone';
import { probe } from './probe';

const INK = '#1C1626';
const WHITE = '#FFFFFF';
const SUN = '#FFCB1F';
/** How long the window hugs a read code before the scanner leaves. */
const HOLD = 420;
const WRONG = 2200;
/** The camera stays built that long for the next time, but it does not run. Android cannot keep one without running it. */
const WARM = PLATFORM === 'ios' ? 75_000 : 0;

export interface Scan {
  id: number;
  request: ScanRequest;
}

interface Props {
  /** `null`: nothing to see, perhaps a camera that sleeps. */
  scan: Scan | null;
  /** At once, so the view can ask the server while the camera is still fading out. Exactly once for a scan. */
  onResult: (result: ScanResult) => void;
  /** The scanner is invisible now and can be removed. */
  onGone: (id: number) => void;
}

/** What has happened in one scan. */
interface Course {
  id: number;
  torch: boolean;
  failed: boolean;
  wrong: boolean;
  got: Spot | null;
  leaving: boolean;
}
const FRESH: Omit<Course, 'id'> = { torch: false, failed: false, wrong: false, got: null, leaving: false };

/**
 * In the frame of the touch there is paper of the colour of the tab, a window, a title and „Wpisz kod”: nothing but
 * plain views. Only after that frame the camera is built, and its picture comes in softly over the whole phone. Nothing
 * has to be pressed: the first code that fits is read, the window jumps onto it and the scanner leaves. A stranger's QR
 * on the table does not end the scan.
 */
export function Scanner({ scan, onResult, onGone }: Props) {
  const { width, height } = useWindowDimensions();
  const [permission, ask, look] = useCameraPermissions();
  const [course, setCourse] = useState<Course>({ id: 0, ...FRESH });
  const [lens, setLens] = useState(false);
  /** What the camera sees is on the screen. */
  const [picture, setPicture] = useState(false);
  const [still, setStill] = useState(false);

  const id = scan?.id ?? 0;
  const now = course.id === id ? course : FRESH;
  const change = useCallback((part: Partial<Omit<Course, 'id'>>) => {
    // A word about a scan that is over does not touch the next one.
    setCourse((before) => (before.id > id ? before : { ...(before.id === id ? before : { id, ...FRESH }), ...part }));
  }, [id]);

  const finished = useRef(0);
  const refused = useRef({ text: '', at: 0 });
  const timers = useRef<{ wrong?: ReturnType<typeof setTimeout>; leave?: ReturnType<typeof setTimeout> }>({});
  const nudge = useRef(new Animated.Value(0)).current;

  const finish = useCallback((result: ScanResult, wait = 0) => {
    if (finished.current === id) return;
    finished.current = id;
    onResult(result);
    if (wait) timers.current.leave = setTimeout(() => change({ leaving: true }), wait);
    else change({ leaving: true });
  }, [change, id, onResult]);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const listeners = [
      AccessibilityInfo.addEventListener('reduceMotionChanged', setStill),
      AppState.addEventListener('change', (state) => {
        // Back from the phone's settings, perhaps with the camera switched on.
        if (state === 'active') void look();
      }),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, [look]);

  useLayoutEffect(() => {
    if (!id) return;
    const { leave, wrong } = timers.current;
    clearTimeout(leave);
    clearTimeout(wrong);
    refused.current = { text: '', at: 0 };
    probe.screen(scan?.request.at, lens);
    // Only a new scan: what the camera does in the meantime is not another one.
  }, [id]);

  const granted = permission?.granted ?? false;
  const undecided = permission?.status === 'undetermined';
  useEffect(() => {
    if (id && undecided) void ask();
  }, [ask, id, undecided]);

  // The light screen first. Building a camera stops the phone for a moment, and by then there is nothing left to wait for.
  const wanted = id !== 0 && granted && !now.failed;
  useEffect(() => {
    if (wanted && !lens) {
      let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setLens(true))));
      return () => cancelAnimationFrame(frame);
    }
    if (wanted || !lens) return;
    if (now.failed || !granted) return setLens(false);
    const timer = setTimeout(() => setLens(false), Math.max(WARM, FADE));
    const away = AppState.addEventListener('change', (state) => {
      if (state === 'background') setLens(false);
    });
    return () => {
      clearTimeout(timer);
      away.remove();
    };
  }, [granted, lens, now.failed, wanted]);

  const frame = Math.min(width - 80, height * 0.4, 320);
  const read = useRef<(code: BarcodeScanningResult) => void>(undefined);
  read.current = ({ data, bounds }) => {
    if (!scan || finished.current === id || !data) return;
    const { accept, wrong } = scan.request;
    if (accept && !accept.some((start) => data.toLowerCase().startsWith(start.toLowerCase()))) {
      // The camera reports the same code many times a second.
      const at = Date.now();
      if (refused.current.text === data && at - refused.current.at < WRONG) return;
      refused.current = { text: data, at };
      playPattern([{ t: 0, type: 'warning' }]);
      AccessibilityInfo.announceForAccessibility(wrong ?? copy().wrongCode);
      change({ wrong: true });
      nudge.setValue(1);
      Animated.spring(nudge, { toValue: 0, speed: 40, bounciness: 18, useNativeDriver: true }).start();
      clearTimeout(timers.current.wrong);
      timers.current.wrong = setTimeout(() => change({ wrong: false }), WRONG);
      return;
    }
    // From here and not from the view: the hand feels it in the frame the code was read.
    playPattern([{ t: 0, type: 'rigid' }, { t: 70, type: 'soft' }]);
    const { origin, size } = bounds;
    const [x, y] = [origin.x + size.width / 2 - width / 2, origin.y + size.height / 2 - height * MIDDLE];
    // Some phones do not say where the code is: then the window only closes a little where it stands.
    const known = size.width > 8 && Math.abs(x) < width / 2 && Math.abs(y) < height * 0.6;
    change({ got: known ? { x, y, scale: Math.min(1.1, Math.max(0.3, (Math.max(size.width, size.height) * 1.24) / frame)) } : { x: 0, y: 0, scale: 0.86 } });
    finish({ status: 'code', text: data }, HOLD);
  };
  const onCode = useCallback((code: BarcodeScanningResult) => read.current?.(code), []);
  const onPicture = useCallback((here: boolean) => {
    if (here) probe.picture();
    setPicture(here);
  }, []);
  const onFailed = useCallback(() => change({ failed: true }), [change]);

  /** One for every scan: a value the phone has faded out does not come back in the same frame. */
  const shown = useMemo(() => new Animated.Value(id ? 1 : 0), [id]);
  const paper = scan?.request.accent ?? SUN;
  const blocked = permission !== null && !granted && !undecided;
  const bare = blocked || now.failed;

  return (
    <>
      {scan && (
        <Animated.View key={`ground-${id}`} style={[StyleSheet.absoluteFill, { backgroundColor: paper, opacity: shown }]}>
          {!bare && <View style={[styles.middle, { top: height * MIDDLE, left: width / 2 }]}><Plate size={frame} /></View>}
        </Animated.View>
      )}
      {lens && <Lens key="lens" state={!scan || now.leaving || bare ? 'off' : now.got ? 'held' : 'on'} torch={now.torch} onCode={onCode} onPicture={onPicture} onFailed={onFailed} />}
      {scan && (
        <Session
          key={`scan-${id}`}
          request={scan.request}
          course={now}
          picture={picture}
          frame={frame}
          paper={paper}
          shown={shown}
          nudge={nudge}
          still={still}
          blocked={blocked}
          onAllow={blocked && permission.canAskAgain ? () => void ask() : null}
          onTorch={() => change({ torch: !now.torch })}
          onFinish={finish}
          onGone={() => onGone(id)}
        />
      )}
    </>
  );
}

interface SessionProps {
  request: ScanRequest;
  course: Omit<Course, 'id'>;
  picture: boolean;
  frame: number;
  paper: string;
  shown: Animated.Value;
  nudge: Animated.Value;
  still: boolean;
  blocked: boolean;
  /** `null`: only the settings of the phone can change it. */
  onAllow: (() => void) | null;
  onTorch: () => void;
  onFinish: (result: ScanResult) => void;
  onGone: () => void;
}

/** What lies over the camera: the window, the title and the buttons. */
function Session({ request, course: { torch, failed, wrong, got, leaving }, picture, frame, paper, shown, nudge, still, blocked, onAllow, onTorch, onFinish, onGone }: SessionProps) {
  const text = copy();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hug = useRef({ x: new Animated.Value(0), y: new Animated.Value(0), scale: new Animated.Value(1), glass: new Animated.Value(1) }).current;
  const gone = useRef(onGone);
  gone.current = onGone;
  const cancel = useRef(() => {});
  cancel.current = () => onFinish({ status: 'cancelled' });

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      cancel.current();
      return true;
    });
    return () => back.remove();
  }, []);
  useEffect(() => {
    // The window wakes up with the picture and not before: while the camera is being built the phone stands still.
    if (picture && !still) Animated.spring(hug.scale, { toValue: 1, velocity: 1.4, speed: 16, bounciness: 8, useNativeDriver: true }).start();
  }, [hug, picture, still]);
  useEffect(() => {
    if (!got) return;
    const jump = (value: Animated.Value, toValue: number) => Animated.spring(value, { toValue, speed: 26, bounciness: 9, useNativeDriver: true });
    Animated.parallel([
      jump(hug.x, got.x),
      jump(hug.y, got.y),
      jump(hug.scale, got.scale),
      Animated.timing(hug.glass, { toValue: 0, duration: FADE, useNativeDriver: true }),
    ]).start();
  }, [got, hug]);
  useEffect(() => {
    if (leaving) Animated.timing(shown, { toValue: 0, duration: FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => gone.current());
  }, [leaving, shown]);

  const bare = blocked || failed;
  const middle = [styles.middle, { top: height * MIDDLE, left: width / 2 }];

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: shown }]} accessibilityViewIsModal onAccessibilityEscape={() => cancel.current()}>
      <StatusBar style={picture && !bare ? 'light' : 'dark'} animated />
      {!bare && (
        <>
          <Animated.View style={[middle, { opacity: hug.glass }]} pointerEvents="none">
            <Glass size={frame} width={width} height={height} colour={paper} />
          </Animated.View>
          <Animated.View
            style={[middle, { transform: [{ translateX: hug.x }, { translateY: hug.y }, { translateX: nudge.interpolate({ inputRange: [-1, 1], outputRange: [-18, 18] }) }, { scale: hug.scale }] }]}
            pointerEvents="none"
          >
            {got && <Rings size={frame} ms={HOLD + FADE} />}
            <Corners size={frame} />
            {picture && !got && !still && <Ball size={frame} />}
          </Animated.View>
        </>
      )}

      <View style={[styles.top, got && styles.gone, { paddingTop: insets.top + 10 }]} pointerEvents={got ? 'none' : 'box-none'}>
        <View style={[styles.titles, bare && styles.bare]}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            {blocked ? text.noCamera : (request.title ?? text.scanTitle)}
          </Text>
          <Text style={styles.hint} maxFontSizeMultiplier={1.4}>
            {blocked ? text.noCameraWhy : failed ? text.cameraFailed : wrong ? (request.wrong ?? text.wrongCode) : (request.hint ?? text.scanHint)}
          </Text>
        </View>
        <Pressable onPress={() => cancel.current()} accessibilityRole="button" accessibilityLabel={text.close} hitSlop={8} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <View style={[styles.stroke, { transform: [{ rotate: '45deg' }] }]} />
          <View style={[styles.stroke, { transform: [{ rotate: '-45deg' }] }]} />
        </Pressable>
      </View>

      <View pointerEvents={got ? 'none' : 'box-none'} style={[styles.bottom, blocked && styles.stacked, got && styles.gone, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        {blocked ? (
          <Pill label={onAllow ? text.allowCamera : text.openSettings} filled onPress={onAllow ?? (() => void Linking.openSettings())} />
        ) : (
          !failed && <Pill label={text.torch} filled={torch} selected={torch} onPress={onTorch} />
        )}
        {(request.manual ?? true) && <Pill label={text.typeCode} onPress={() => onFinish({ status: 'manual' })} />}
      </View>
    </Animated.View>
  );
}

function Pill({ label, onPress, filled = false, selected }: { label: string; onPress: () => void; filled?: boolean; selected?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        playPattern([{ t: 0, type: 'light' }]);
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [styles.pill, filled && styles.filled, pressed && styles.pressed]}
    >
      <Text style={[styles.label, filled && styles.filledLabel]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { justifyContent: 'space-between', overflow: 'hidden' },
  /** A point, not a box: everything about the window is laid round it. */
  middle: { position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16 },
  gone: { opacity: 0 },
  titles: { flexShrink: 1, maxWidth: 300, gap: 4, borderRadius: 28, backgroundColor: WHITE, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16 },
  bare: { backgroundColor: 'transparent', paddingHorizontal: 4 },
  title: { color: INK, fontSize: 28, lineHeight: 31, fontWeight: '800', letterSpacing: -0.9 },
  hint: { color: INK, fontSize: 17, lineHeight: 22, fontWeight: '500' },
  close: { width: 52, height: 52, borderRadius: 26, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  stroke: { position: 'absolute', width: 20, height: 3, borderRadius: 2, backgroundColor: WHITE },
  bottom: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 20 },
  // The label of the settings does not fit in half a phone.
  stacked: { flexDirection: 'column' },
  pill: { minHeight: 56, borderRadius: 28, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: WHITE },
  filled: { backgroundColor: INK },
  label: { color: INK, fontSize: 17, fontWeight: '700' },
  filledLabel: { color: WHITE },
  pressed: { transform: [{ scale: 0.96 }] },
});
