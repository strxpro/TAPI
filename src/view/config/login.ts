/**
 * The buttons „Google” and „Apple” beside the e-mail in the real app. One place, and both wait for the keys of the owner:
 * docs/LOGOWANIE.md says step by step what to set up. Turn one on here only after its switch in Supabase is on.
 * The demo shows both without any keys and says that they lead to sample accounts.
 */
import type { Provider } from '../api/contract';

export const LOGIN: Readonly<Record<Provider, boolean>> = { google: false, apple: false };

/**
 * What may be drawn, in the order of the phone. The App Store (4.8) takes no iPhone app with Google alone: until Apple is on,
 * an iPhone shows neither.
 */
export function providersFor(platform: 'ios' | 'android' | 'web', on: Readonly<Record<Provider, boolean>> = LOGIN): readonly Provider[] {
  if (platform === 'ios') return on.apple ? (on.google ? ['apple', 'google'] : ['apple']) : [];
  return (['google', 'apple'] as const).filter((provider) => on[provider]);
}

/** The sample account of the demo, chosen in the „Pokaz” sheet: points, friends, two venues and the TAPI panel. A new account has none of it. */
export const SAMPLE_OWNER = 'pokaz@tapi.app';
