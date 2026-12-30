import * as Location from 'expo-location';
import type { LocationResult, Permission } from '../bridge/protocol';
import { placeRefusal } from '../bridge/rules';
import { permission } from './phone';

export const locationPermission = async (): Promise<Permission> => permission(await Location.getForegroundPermissionsAsync());

const reading = ({ coords, timestamp }: Location.LocationObject): LocationResult => ({
  status: 'ok',
  lat: coords.latitude,
  lng: coords.longitude,
  // Unknown accuracy must not pass for a good one.
  accuracyM: coords.accuracy ?? 5000,
  at: new Date(timestamp).toISOString(),
});

export async function getLocation({ precise = false, maxAgeMs = 60_000, timeoutMs = 12_000 }: { precise?: boolean; maxAgeMs?: number; timeoutMs?: number }): Promise<LocationResult> {
  const on = await Location.hasServicesEnabledAsync();
  const refusal = placeRefusal(on, on ? permission(await Location.requestForegroundPermissionsAsync()) : 'undetermined');
  if (refusal) return refusal;

  const known = maxAgeMs > 0 ? await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs, requiredAccuracy: precise ? 50 : 500 }) : null;
  if (known) return reading(known);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<LocationResult>((resolve) => {
    timer = setTimeout(() => resolve({ status: 'timeout' }), timeoutMs);
  });
  const fresh = Location.getCurrentPositionAsync({
    accuracy: precise ? Location.Accuracy.High : Location.Accuracy.Balanced,
    mayShowUserSettingsDialog: false,
  }).then(reading);
  // Whoever loses the race may still fail later, with nobody listening.
  fresh.catch(() => {});
  try {
    return await Promise.race([fresh, late]);
  } finally {
    clearTimeout(timer);
  }
}
