import { CameraView, type BarcodeScanningResult, type BarcodeSettings } from 'expo-camera';
import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { PLATFORM } from './phone';

const QR: BarcodeSettings = { barcodeTypes: ['qr'] };
/** A camera that only slept needs about that long. It does not say when it is awake, and until then it shows its last picture. */
const WAKES = 320;
/** The picture comes and goes softly. */
export const FADE = 180;

interface Props {
  /** `held`: a code has been read, the picture stands still. `off`: nobody sees it, and it does not run. */
  state: 'on' | 'held' | 'off';
  torch: boolean;
  onCode: (code: BarcodeScanningResult) => void;
  /** The picture is on the screen, or is going away. */
  onPicture: (here: boolean) => void;
  onFailed: () => void;
}

/** Only the camera. It outlives the scanner for a while, so the second opening does not build it anew. */
export const Lens = memo(function Lens({ state, torch, onCode, onPicture, onFailed }: Props) {
  const picture = useRef(new Animated.Value(0)).current;
  /** It has run once already. */
  const ran = useRef(false);
  const seen = state !== 'off';

  const show = (toValue: 0 | 1) => Animated.timing(picture, { toValue, duration: FADE, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  const arrive = () => {
    onPicture(true);
    show(1);
  };
  useEffect(() => {
    if (!seen) {
      onPicture(false);
      return show(0);
    }
    if (!ran.current) return;
    const timer = setTimeout(arrive, WAKES);
    return () => clearTimeout(timer);
  }, [seen]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: picture }]} pointerEvents="none">
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        active={state === 'on'}
        // Nobody takes a photo here. Without it the iPhone keeps buffers of 12 million points ready for one.
        {...(PLATFORM === 'ios' && { pictureSize: '1920x1080' })}
        animateShutter={false}
        enableTorch={torch && state === 'on'}
        barcodeScannerSettings={QR}
        onBarcodeScanned={onCode}
        onCameraReady={() => {
          ran.current = true;
          // Closed before the camera was ready: it waits for the next time.
          if (seen) arrive();
        }}
        onMountError={onFailed}
      />
    </Animated.View>
  );
});
