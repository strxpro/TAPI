import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, BackHandler, Easing, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ScanRequest, ScanResult } from '../bridge/protocol';
import { playPattern } from './feel';
import { copy } from './phone';

const INK = '#10241F';
const WHITE = '#FFFFFF';
const SUN = '#FFCB1F';
const FADE = 180;
/** How long the frame stays closed on a read code before the scanner leaves. */
const HOLD = 160;
const WRONG = 2200;

/**
 * The camera over the view: a sheet of coloured paper with a window cut in it. It reads codes until one fits, so a stranger's QR on the table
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

  const frame = Math.min(width - 72, height * 0.42, 340);
  const paper = request.accent ?? SUN;
  /** The paper is one frame, so thick that it covers the whole phone: the window can move and breathe as one thing. */
  const cover = Math.max(width, height);
  const blocked = permission !== null && !permission.granted && status !== 'undetermined';
  const askAgain = blocked && permission.canAskAgain;
  const manual = request.manual ?? true;
  const cancel = () => finish({ status: 'cancelled' });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: shown, backgroundColor: blocked || failed ? paper : INK }]} accessibilityViewIsModal onAccessibilityEscape={cancel}>
      <StatusBar style="dark" animated />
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
              width: frame + 2 * cover,
              height: frame + 2 * cover,
              borderWidth: cover,
              borderRadius: cover + R,
              borderColor: paper,
              transform: [
                { translateX: nudge.interpolate({ inputRange: [-1, 1], outputRange: [-18, 18] }) },
                { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) },
                { scale: caught.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) },
              ],
            }}
          />
        </View>
      )}

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <View style={styles.titles}>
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
  root: { justifyContent: 'space-between', overflow: 'hidden' },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingHorizontal: 20 },
  titles: { flex: 1, gap: 8 },
  title: { color: INK, fontSize: 36, lineHeight: 38, fontWeight: '800', letterSpacing: -1.2 },
  hint: { color: INK, fontSize: 17, lineHeight: 23, fontWeight: '500' },
  close: { width: 48, height: 48, borderRadius: 24, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  stroke: { position: 'absolute', width: 19, height: 3, borderRadius: 2, backgroundColor: WHITE },
  bottom: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 20 },
  // The label of the settings does not fit in half a phone.
  stacked: { flexDirection: 'column' },
  pill: { flexGrow: 1, minHeight: 60, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: WHITE },
  filled: { backgroundColor: INK },
  label: { color: INK, fontSize: 17, fontWeight: '700' },
  filledLabel: { color: WHITE },
  pressed: { transform: [{ scale: 0.96 }] },
});

/** The corner of the window. */
const R = 44;
