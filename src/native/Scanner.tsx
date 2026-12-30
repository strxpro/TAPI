import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, BackHandler, Easing, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ScanRequest, ScanResult } from '../bridge/protocol';
import { playPattern } from './feel';
import { copy } from './phone';

const INK = '#F4F2ED';
const NIGHT = '#14161A';
const MINT = '#57C39F';
const FADE = 180;
/** How long the frame stays closed on a read code before the scanner leaves. */
const HOLD = 160;
const WRONG = 2200;

/**
 * The camera over the view. It reads codes until one fits, so a stranger's QR on the table
 * does not end the scan. It answers exactly once.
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

  const shown = useRef(new Animated.Value(0)).current;
  const breath = useRef(new Animated.Value(0)).current;
  const caught = useRef(new Animated.Value(0)).current;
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
      loop = Animated.loop(Animated.sequence([half(1), half(0)]));
      loop.start();
    });
    return () => {
      back.remove();
      loop?.stop();
      clearTimeout(wrongTimer.current);
    };
  }, [breath, finish, shown]);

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

  const onCode = ({ data }: BarcodeScanningResult) => {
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
    Animated.spring(caught, { toValue: 1, speed: 30, bounciness: 10, useNativeDriver: true }).start();
    finish({ status: 'code', text: data }, HOLD);
  };

  const frame = Math.min(width - 96, height * 0.4, 300);
  const accent = request.accent ?? MINT;
  const blocked = permission !== null && !permission.granted && status !== 'undetermined';
  const askAgain = blocked && permission.canAskAgain;
  const manual = request.manual ?? true;
  const cancel = () => finish({ status: 'cancelled' });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: shown }]} accessibilityViewIsModal onAccessibilityEscape={cancel}>
      <StatusBar style="light" animated />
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
        <View style={styles.middle} pointerEvents="none">
          <Animated.View
            style={{
              width: frame,
              height: frame,
              transform: [
                { translateX: nudge.interpolate({ inputRange: [-1, 1], outputRange: [-18, 18] }) },
                { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) },
                { scale: caught.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) },
              ],
            }}
          >
            {CORNERS.map((corner, i) => (
              <View key={i} style={[styles.corner, corner, { borderColor: accent }]} />
            ))}
          </Animated.View>
        </View>
      )}

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <View style={styles.titles}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            {blocked ? text.noCamera : (request.title ?? text.scanTitle)}
          </Text>
          <Text style={[styles.hint, wrong && styles.wrong]} maxFontSizeMultiplier={1.4}>
            {blocked ? text.noCameraWhy : failed ? text.cameraFailed : wrong ? (request.wrong ?? text.wrongCode) : (request.hint ?? text.scanHint)}
          </Text>
        </View>
        <Pressable onPress={cancel} accessibilityRole="button" accessibilityLabel={text.close} hitSlop={8} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <View style={[styles.stroke, { transform: [{ rotate: '45deg' }] }]} />
          <View style={[styles.stroke, { transform: [{ rotate: '-45deg' }] }]} />
        </Pressable>
      </View>

      <View style={[styles.bottom, blocked && styles.stacked, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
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
  root: { backgroundColor: NIGHT, justifyContent: 'space-between' },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 52, height: 52 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingHorizontal: 20, paddingBottom: 24, backgroundColor: 'rgba(20,22,26,0.55)' },
  titles: { flex: 1, gap: 4 },
  title: { color: INK, fontSize: 26, lineHeight: 31, fontWeight: '600', letterSpacing: -0.6 },
  hint: { color: INK, opacity: 0.8, fontSize: 16, lineHeight: 22 },
  wrong: { opacity: 1, fontWeight: '700' },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(244,242,237,0.16)', alignItems: 'center', justifyContent: 'center' },
  stroke: { position: 'absolute', width: 18, height: 2.5, borderRadius: 2, backgroundColor: INK },
  bottom: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 20, backgroundColor: 'rgba(20,22,26,0.55)' },
  // The label of the settings does not fit in half a phone.
  stacked: { flexDirection: 'column' },
  pill: { flexGrow: 1, minHeight: 56, borderRadius: 16, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(244,242,237,0.16)' },
  filled: { backgroundColor: INK },
  label: { color: INK, fontSize: 16, fontWeight: '600' },
  filledLabel: { color: NIGHT },
  pressed: { transform: [{ scale: 0.96 }] },
});

const R = 26;
const W = 4;
const CORNERS = [
  { top: 0, left: 0, borderTopWidth: W, borderLeftWidth: W, borderTopLeftRadius: R },
  { top: 0, right: 0, borderTopWidth: W, borderRightWidth: W, borderTopRightRadius: R },
  { bottom: 0, left: 0, borderBottomWidth: W, borderLeftWidth: W, borderBottomLeftRadius: R },
  { bottom: 0, right: 0, borderBottomWidth: W, borderRightWidth: W, borderBottomRightRadius: R },
] as const;
