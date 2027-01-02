import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, BackHandler, Easing, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ScanRequest, ScanResult } from '../bridge/protocol';
import { playPattern } from './feel';
import { copy } from './phone';

const INK = '#1C1626';
const WHITE = '#FFFFFF';
const SUN = '#FFCB1F';
/** The papers of the city: the trail of the ball and the rings that run out of a read code. */
const TRAIL = ['#FF6F43', '#FF9CC9', '#AB9BFF', '#5CC3F8', '#BAEA4A'];
const FADE = 180;
/** How long the window hugs a read code before the scanner leaves. */
const HOLD = 420;
const WRONG = 2200;
/** One way of the ball round the window. */
const LAP = 2800;

/**
 * The camera fills the phone; round a clear window lies coloured glass, and the ball of the welcome runs along its edge.
 * Nothing has to be pressed: the first code that fits is read, the window jumps onto it and the scanner leaves. A
 * stranger's QR on the table does not end the scan. It answers exactly once.
 */
interface Props {
  request: ScanRequest;
  /** At once, so the view can ask the server while the camera is still fading out. */
  onResult: (result: ScanResult) => void;
  /** The scanner is invisible now and can be removed. */
  onGone: () => void;
}

export function Scanner({ request, onResult, onGone }: Props) {
  const text = copy();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [permission, ask, look] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [got, setGot] = useState(false);
  const [still, setStill] = useState(true);

  const shown = useRef(new Animated.Value(0)).current;
  const breath = useRef(new Animated.Value(0)).current;
  const lap = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const hug = useRef({ x: new Animated.Value(0), y: new Animated.Value(0), size: new Animated.Value(1) }).current;
  const nudge = useRef(new Animated.Value(0)).current;

  const finished = useRef(false);
  const refused = useRef({ text: '', at: 0 });
  const wrongTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const finish = useCallback(
    (result: ScanResult, wait = 0) => {
      if (finished.current) return;
      finished.current = true;
      onResult(result);
      Animated.timing(shown, { toValue: 0, duration: FADE, delay: wait, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(onGone);
    },
    [onGone, onResult, shown],
  );

  useEffect(() => {
    Animated.timing(shown, { toValue: 1, duration: FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      finish({ status: 'cancelled' });
      return true;
    });
    let loop: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || finished.current) return;
      const half = (toValue: number) => Animated.timing(breath, { toValue, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
      setStill(false);
      loop = Animated.parallel([
        Animated.loop(Animated.sequence([half(1), half(0)])),
        Animated.loop(Animated.timing(lap, { toValue: 1, duration: LAP, easing: Easing.linear, useNativeDriver: true })),
      ]);
      loop.start();
    });
    return () => {
      back.remove();
      loop?.stop();
      clearTimeout(wrongTimer.current);
    };
  }, [breath, finish, lap, shown]);

  const status = permission?.status;
  useEffect(() => {
    if (status === 'undetermined') void ask();
  }, [ask, status]);
  useEffect(() => {
    // Back from the phone's settings, perhaps with the camera switched on.
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') void look();
    });
    return () => active.remove();
  }, [look]);

  const frame = Math.min(width - 80, height * 0.4, 320);
  const onCode = ({ data, bounds }: BarcodeScanningResult) => {
    if (finished.current || !data) return;
    const { accept } = request;
    if (accept && !accept.some((start) => data.toLowerCase().startsWith(start.toLowerCase()))) {
      // The camera reports the same code many times a second.
      const now = Date.now();
      if (refused.current.text === data && now - refused.current.at < WRONG) return;
      refused.current = { text: data, at: now };
      playPattern([{ t: 0, type: 'warning' }]);
      AccessibilityInfo.announceForAccessibility(request.wrong ?? text.wrongCode);
      setWrong(true);
      nudge.setValue(1);
      Animated.spring(nudge, { toValue: 0, speed: 40, bounciness: 18, useNativeDriver: true }).start();
      clearTimeout(wrongTimer.current);
      wrongTimer.current = setTimeout(() => setWrong(false), WRONG);
      return;
    }
    // From here and not from the view: the hand feels it in the frame the code was read.
    playPattern([{ t: 0, type: 'rigid' }, { t: 70, type: 'soft' }]);
    setGot(true);
    const { origin, size } = bounds;
    const [x, y] = [origin.x + size.width / 2 - width / 2, origin.y + size.height / 2 - height * MIDDLE];
    // Some phones do not say where the code is: then the window only closes a little where it stands.
    const known = size.width > 8 && Math.abs(x) < width / 2 && Math.abs(y) < height * 0.6;
    const jump = (value: Animated.Value, toValue: number) => Animated.spring(value, { toValue, speed: 26, bounciness: 9, useNativeDriver: true });
    Animated.parallel([
      jump(hug.x, known ? x : 0),
      jump(hug.y, known ? y : 0),
      jump(hug.size, known ? Math.min(1.1, Math.max(0.3, (Math.max(size.width, size.height) * 1.24) / frame)) : 0.86),
      Animated.timing(burst, { toValue: 1, duration: HOLD + FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
    finish({ status: 'code', text: data }, HOLD);
  };

  const paper = request.accent ?? SUN;
  /** The glass is one frame, so thick that it covers the whole phone also when the window is small and in a corner. */
  const cover = Math.max(width, height) * 2.4;
  const blocked = permission !== null && !permission.granted && status !== 'undetermined';
  const askAgain = blocked && permission.canAskAgain;
  const manual = request.manual ?? true;
  const cancel = () => finish({ status: 'cancelled' });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: shown, backgroundColor: blocked || failed ? paper : INK }]} accessibilityViewIsModal onAccessibilityEscape={cancel}>
      <StatusBar style={blocked || failed ? 'dark' : 'light'} animated />
      {permission?.granted && !failed && (
        <CameraView
          style={[StyleSheet.absoluteFill, { opacity: ready ? 1 : 0 }]}
          facing="back"
          mute
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={onCode}
          onCameraReady={() => setReady(true)}
          onMountError={() => setFailed(true)}
        />
      )}

      {!blocked && !failed && (
        <View style={[styles.middle, { top: height * MIDDLE, left: width / 2 }]} pointerEvents="none">
          <Animated.View
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ translateX: hug.x }, { translateY: hug.y }, { translateX: nudge.interpolate({ inputRange: [-1, 1], outputRange: [-18, 18] }) }, { scale: hug.size }],
            }}
          >
            <View style={[styles.glass, { width: frame + 2 * cover, height: frame + 2 * cover, borderWidth: cover, borderRadius: cover + frame * ROUND, borderColor: paper }]} />
            {TRAIL.map((colour, n) => <Ring key={colour} colour={colour} n={n} size={frame * OUTER} burst={burst} />)}
            <Animated.View style={{ position: 'absolute', transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }] }}>
              <Corners size={frame * OUTER} />
            </Animated.View>
            {!got && !still && <Runner size={frame * OUTER} lap={lap} />}
          </Animated.View>
        </View>
      )}

      <View style={[styles.top, got && styles.gone, { paddingTop: insets.top + 10 }]} pointerEvents={got ? 'none' : 'box-none'}>
        <View style={[styles.titles, (blocked || failed) && styles.bare]}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            {blocked ? text.noCamera : (request.title ?? text.scanTitle)}
          </Text>
          <Text style={styles.hint} maxFontSizeMultiplier={1.4}>
            {blocked ? text.noCameraWhy : failed ? text.cameraFailed : wrong ? (request.wrong ?? text.wrongCode) : (request.hint ?? text.scanHint)}
          </Text>
        </View>
        <Pressable onPress={cancel} accessibilityRole="button" accessibilityLabel={text.close} hitSlop={8} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <View style={[styles.stroke, { transform: [{ rotate: '45deg' }] }]} />
          <View style={[styles.stroke, { transform: [{ rotate: '-45deg' }] }]} />
        </Pressable>
      </View>

      <View pointerEvents={got ? 'none' : 'box-none'} style={[styles.bottom, blocked && styles.stacked, got && styles.gone, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        {blocked ? (
          <Pill label={askAgain ? text.allowCamera : text.openSettings} filled onPress={() => void (askAgain ? ask() : Linking.openSettings())} />
        ) : (
          !failed && <Pill label={text.torch} filled={torch} selected={torch} onPress={() => setTorch(!torch)} />
        )}
        {manual && <Pill label={text.typeCode} onPress={() => finish({ status: 'manual' })} />}
      </View>
    </Animated.View>
  );
}

/** Where the middle of the window is, as a part of the height. */
const MIDDLE = 0.52;
/** The corner of the window, and how much further out its edge marks run, as a part of the window. */
const ROUND = 0.22;
const OUTER = 1.07;
const LINE = 9;
const BALL = 19;

/** The way round the window as `transform` samples: the middle of the line, and which way it goes there. */
function wayRound(size: number) {
  const r = size * ROUND;
  const side = size - 2 * r;
  const arc = (Math.PI / 2) * r;
  const quarter = side + arc;
  const steps = 72;
  const at = Array.from({ length: steps + 1 }, (_, i) => {
    const s = (i / steps) * 4 * quarter;
    const turn = Math.min(3, Math.floor(s / quarter));
    const rest = s - turn * quarter;
    const bow = Math.max(0, rest - side) / r;
    // One side and its corner, as if it were the top one; the others are the same, turned.
    const x = -side / 2 + Math.min(rest, side) + r * Math.sin(bow);
    const y = -size / 2 + r * (1 - Math.cos(bow));
    const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn]!;
    return { x: x * cos! - y * sin!, y: x * sin! + y * cos!, deg: turn * 90 + (bow * 180) / Math.PI };
  });
  return { inputRange: at.map((_, i) => i / steps), at, long: 4 * quarter };
}

/** The ball twice, on opposite sides; behind each every paper of the city leaves its trace. */
function Runner({ size, lap }: { size: number; lap: Animated.Value }) {
  const pieces = useMemo(() => {
    const { inputRange, at, long } = wayRound(size);
    // Two short pieces of every colour, so the trail bends in the corners.
    const dash = long * 0.0165;
    const colours = TRAIL.flatMap((colour) => [colour, colour]);
    const put = (behind: number) => {
      const where = Animated.modulo(Animated.add(lap, 2 - behind), 1);
      return [
        { translateX: where.interpolate({ inputRange, outputRange: at.map(({ x }) => x) }) },
        { translateY: where.interpolate({ inputRange, outputRange: at.map(({ y }) => y) }) },
        { rotate: where.interpolate({ inputRange, outputRange: at.map(({ deg }) => `${deg}deg`) }) },
      ];
    };
    return [0, 0.5].flatMap((from) => [
      ...colours.map((colour, n) => ({ key: `${from}-${n}`, style: { width: dash + LINE, height: LINE, borderRadius: LINE / 2, backgroundColor: colour }, transform: put(from + 0.022 + n * 0.0165) })).reverse(),
      { key: `${from}`, style: { width: BALL, height: BALL, borderRadius: BALL / 2, backgroundColor: INK }, transform: put(from) },
    ]);
  }, [lap, size]);
  return <>{pieces.map(({ key, style, transform }) => <Animated.View key={key} style={[styles.piece, style, { transform }]} />)}</>;
}

function Ring({ colour, n, size, burst }: { colour: string; n: number; size: number; burst: Animated.Value }) {
  const from = n * 0.08;
  const to = from + 0.68;
  return (
    <Animated.View
      style={[styles.piece, {
        width: size + LINE,
        height: size + LINE,
        borderRadius: size * ROUND + LINE / 2,
        borderWidth: LINE,
        borderColor: colour,
        opacity: burst.interpolate({ inputRange: [from, from + 0.01, from + 0.48, to], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
        transform: [{ scale: burst.interpolate({ inputRange: [from, to], outputRange: [1, 1.5 + n * 0.42], extrapolate: 'clamp' }) }],
      }]}
    />
  );
}

function Corners({ size }: { size: number }) {
  const side = size * 0.335 + LINE / 2;
  const box = { width: side, height: side };
  return (
    <View style={{ width: size + LINE, height: size + LINE }}>
      {CORNERS.map(({ round, ...corner }, i) => <View key={i} style={[styles.corner, box, corner, { [round]: size * ROUND + LINE / 2 }]} />)}
      {(['top', 'bottom'] as const).flatMap((y) => (['left', 'right'] as const).flatMap((x) => [
        <View key={`${y}${x}-`} style={[styles.end, { [y]: 0, [x]: side - LINE / 2 }]} />,
        <View key={`${y}${x}|`} style={[styles.end, { [y]: side - LINE / 2, [x]: 0 }]} />,
      ]))}
    </View>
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
  /**
   * `overflow`: only a view that clips gets its border from the graphics chip (`invalidateLayer` in RCTViewComponentView.mm).
   * Any other is painted by the processor into a picture as big as its border: here 12 600 × 12 600 pixels, over 600 MB.
   */
  glass: { position: 'absolute', opacity: 0.3, overflow: 'hidden' },
  piece: { position: 'absolute', overflow: 'hidden' },
  corner: { position: 'absolute', borderColor: WHITE },
  end: { position: 'absolute', width: LINE, height: LINE, borderRadius: LINE / 2, backgroundColor: WHITE },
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

const CORNERS = [
  { top: 0, left: 0, borderTopWidth: LINE, borderLeftWidth: LINE, round: 'borderTopLeftRadius' },
  { top: 0, right: 0, borderTopWidth: LINE, borderRightWidth: LINE, round: 'borderTopRightRadius' },
  { bottom: 0, left: 0, borderBottomWidth: LINE, borderLeftWidth: LINE, round: 'borderBottomLeftRadius' },
  { bottom: 0, right: 0, borderBottomWidth: LINE, borderRightWidth: LINE, round: 'borderBottomRightRadius' },
] as const;
