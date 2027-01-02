import { Accelerometer } from 'expo-sensors';
import { AppState } from 'react-native';
import { SHAKE_EVERY, ShakeMeter } from '../bridge/shake';

/** Who waits for a shake. `null`: nobody, and the sensor is off. */
let listener: ((force: number) => void) | null = null;
let sensor: { remove(): void } | null = null;

/** The sensor runs only while somebody waits and the app is on the screen. */
function apply(): void {
  const on = listener !== null && AppState.currentState === 'active';
  if (on === (sensor !== null)) return;
  sensor?.remove();
  sensor = null;
  if (!on) return;
  const meter = new ShakeMeter();
  Accelerometer.setUpdateInterval(SHAKE_EVERY);
  // The clock of the sensor, in seconds: readings that waited for a busy script keep their distance.
  sensor = Accelerometer.addListener(({ x, y, z, timestamp }) => {
    const force = meter.read({ x, y, z }, timestamp * 1000);
    if (force !== null) listener?.(force);
  });
}
AppState.addEventListener('change', apply);

/** The accelerometer itself needs no permission on either system. */
export async function watchMotion(next: ((force: number) => void) | null): Promise<'granted' | 'unavailable'> {
  listener = next;
  apply();
  if (!next || (await Accelerometer.isAvailableAsync().catch(() => false))) return 'granted';
  listener = null;
  apply();
  return 'unavailable';
}
