/**
 * The page of Google or Apple. Never in our WebView: Google refuses that, and the person could not see whose page it is.
 * iPhone: ASWebAuthenticationSession, Android: a Custom Tab. Both belong to the browser, so whoever is signed in there taps once.
 */
import { createURL } from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { loginHome, loginReturn } from '../bridge/links';
import { BridgeError } from '../bridge/protocol';

/** Our return address without its last word. `null`: this build cannot be sent back to (Expo Go on a home network). */
export const LOGIN_HOME: string | null = loginHome(createURL('auth/'));

/** Where it ended, `null` when the window was closed. */
export async function openLogin(url: string, back: string): Promise<string | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, back);
  if (result.type === 'locked') throw new BridgeError('failed', 'another sign-in window is open');
  return result.type === 'success' && 'url' in result ? loginReturn(result.url) : null;
}

export function closeLogin(): void {
  try {
    WebBrowser.dismissAuthSession();
  } catch {
    // An older Android cannot close the tab for us. Whatever comes from it is not expected any more.
  }
}
