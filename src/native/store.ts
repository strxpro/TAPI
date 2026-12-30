import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { FeelSettings, Locale, Theme } from '../bridge/protocol';

/** What the shell itself has to know before the view starts. */
export interface Prefs {
  locale: Locale | null;
  theme: Theme;
  feel: FeelSettings;
}
const DEFAULTS: Prefs = { locale: null, theme: 'system', feel: { haptics: true, sounds: true } };

const PREFS = 'shell';
const VIEW = 'view:';
const VAULT = 'vault.';
/** The only secrets the app has. A fixed list, so an uninstalled app leaves nothing behind. */
const VAULT_KEYS: readonly string[] = ['session'];

let prefs = DEFAULTS;
export const getPrefs = (): Prefs => prefs;

export async function setPrefs(change: Partial<Prefs>): Promise<void> {
  prefs = { ...prefs, ...change };
  await AsyncStorage.setItem(PREFS, JSON.stringify(prefs));
}

/** Reads everything once, at the start and before every restart of the view. */
export async function loadStore(): Promise<Record<string, string>> {
  const keys = await AsyncStorage.getAllKeys();
  const storage: Record<string, string> = {};
  let saved: string | null = null;
  for (const [key, value] of await AsyncStorage.multiGet([...keys])) {
    if (key === PREFS) saved = value;
    else if (value !== null && key.startsWith(VIEW)) storage[key.slice(VIEW.length)] = value;
  }
  if (saved !== null) {
    prefs = { ...DEFAULTS, ...(JSON.parse(saved) as Partial<Prefs>) };
  } else {
    // First start. The iPhone's keychain outlives the app: a session left by the previous owner
    // of the phone must not sign anybody in.
    await Promise.all(VAULT_KEYS.map((key) => SecureStore.deleteItemAsync(VAULT + key)));
    await setPrefs({});
  }
  return storage;
}

export const setItem = (key: string, value: string | null): Promise<void> =>
  value === null ? AsyncStorage.removeItem(VIEW + key) : AsyncStorage.setItem(VIEW + key, value);

/** Never leaves this phone, not even in a backup. */
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const isVaultKey = (key: string): boolean => VAULT_KEYS.includes(key);
export const getSecret = (key: string): Promise<string | null> => SecureStore.getItemAsync(VAULT + key, OPTIONS);
export const setSecret = (key: string, value: string | null): Promise<void> =>
  value === null ? SecureStore.deleteItemAsync(VAULT + key, OPTIONS) : SecureStore.setItemAsync(VAULT + key, value, OPTIONS);
