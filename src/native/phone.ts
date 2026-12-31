import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { getCalendars, getLocales } from 'expo-localization';
import type { PermissionResponse } from 'expo';
import { Appearance, Platform } from 'react-native';
import { COPY } from '../bridge/copy';
import type { Boot, Capabilities, Locale, Permission } from '../bridge/protocol';
import { LOGIN_HOME } from './login';
import { getPrefs } from './store';

export const PLATFORM = Platform.OS === 'ios' ? 'ios' : 'android';
export const EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const can: Capabilities = {
  push: !Device.isDevice ? 'emulator' : EXPO_GO && PLATFORM === 'android' ? 'expo_go' : 'yes',
  reminders: true,
  nfc: EXPO_GO ? 'none' : 'system',
  haptics: Device.isDevice,
  camera: Device.isDevice,
  voice: true,
};

export function locale(): Locale {
  const spoken = getPrefs().locale ?? getLocales()[0].languageCode;
  return spoken === 'pl' || spoken === 'it' ? spoken : 'en';
}
export const copy = () => COPY[locale()];

export const scheme = (): 'light' | 'dark' => (Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');

export function permission({ granted, status, canAskAgain }: PermissionResponse): Permission {
  if (granted) return 'granted';
  if (status === 'undetermined') return 'undetermined';
  return canAskAgain ? 'denied' : 'blocked';
}

/** The part of the start data that comes from the phone itself. */
export function describePhone(): Pick<Boot, 'platform' | 'appVersion' | 'expoGo' | 'locale' | 'region' | 'uses24h' | 'timeZone' | 'theme' | 'scheme' | 'feel' | 'can' | 'loginBack'> {
  const calendar = getCalendars()[0];
  return {
    platform: PLATFORM,
    appVersion: Constants.expoConfig?.version ?? '',
    expoGo: EXPO_GO,
    locale: locale(),
    region: getLocales()[0].regionCode,
    uses24h: calendar.uses24hourClock ?? true,
    timeZone: calendar.timeZone,
    theme: getPrefs().theme,
    scheme: scheme(),
    feel: getPrefs().feel,
    can,
    loginBack: LOGIN_HOME,
  };
}
