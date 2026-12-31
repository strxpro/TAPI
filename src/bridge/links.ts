/** Which addresses the app trusts. Everything not named here is refused. */
import { ORIGIN } from './protocol';

const OWN = new RegExp(`^${ORIGIN.replace(/\./g, '\\.')}(?:[/?#]|$)`, 'i');

/** Our own document, the only thing that may load in the WebView or talk to the phone. */
export const isOwnDocument = (url: string): boolean => OWN.test(url);

const HOST = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9](?::\d{1,5})?(?:[/?#]|$)/i;
/** A plain number. Codes such as *#06# or *21*…# must never reach the dialler. */
const PHONE = /^tel:\+?[0-9][0-9 ().-]{1,22}$/i;
const MAIL = /^mailto:[^\s@?&,;]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}(?:\?[^\s]*)?$/i;

/** May this leave the app? https to a real host name (no user info, no IP), tel, mailto. */
export function isAllowedOutside(url: string): boolean {
  if (url.length > 2048 || /[\s\\<>"\u0000-\u001f\u007f]/.test(url.replace(/^tel:.*/i, ''))) return false;
  if (isOwnDocument(url)) return false;
  return HOST.test(url) || PHONE.test(url) || MAIL.test(url);
}

/** The bare address of a letter, for a phone without a mail app. */
export function mailOf(url: string): string | null {
  const address = /^mailto:([^?]+)/i.exec(url)?.[1];
  return address === undefined ? null : decodeURIComponent(address);
}

/** Directions on foot. Both are ordinary https links that the maps app takes over. */
export function mapsUrl(platform: 'ios' | 'android' | 'web', lat: number, lng: number): string {
  const point = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return platform === 'ios'
    ? `https://maps.apple.com/?daddr=${point}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=walking`;
}

/** How a trip to the page of Google or Apple ends: our address, a word only the view knows, and what they say. */
const WORD = '[A-Za-z0-9_-]{20,64}';
const HOME = '(?:tapi:\\/\\/|exps?:\\/\\/[^?#]+?\\/--\\/)auth\\/';
const RETURN = new RegExp(`^${HOME}(${WORD})(\\?[^#]*)?(?:#.*)?$`, 'i');

/** "tapi://auth/<word>?code=…", whoever opened us with it: whether the word is ours is decided by the view. `null` = something else. */
export function loginReturn(url: string | null): string | null {
  if (!url || url.length > 4096) return null;
  const [, word, answer] = RETURN.exec(url) ?? [];
  return word ? `tapi://auth/${word}${answer ?? ''}` : null;
}

/**
 * The part of our return address before the word, from what Expo makes for this build. `null` in Expo Go on a home network:
 * the sign-in server sends nobody back to a bare number such as 192.168.0.5. Through `expo start --tunnel` it does.
 */
export function loginHome(made: string): string | null {
  if (!new RegExp(`^${HOME}$`, 'i').test(made)) return null;
  const host = /^exps?:\/\/(\[|[^/:]+)/i.exec(made)?.[1];
  return host === '[' || (host && /^[\d.]+$/.test(host)) ? null : made;
}

/** Only our own address, and with a word at the end. */
export const isLoginBack = (address: string, home: string | null): boolean =>
  home !== null && address.startsWith(home) && new RegExp(`^${WORD}$`).test(address.slice(home.length));

/**
 * Turns any address the system opened us with into "tapi://<letter>/<code>".
 * Expo Go wraps it: exp://192.168.0.5:8081/--/s/BR7K2XQM, and a hosted project may have a folder or a channel
 * before the "--". `null` = nothing for the view.
 * What the letter means is decided by `parseLink` in the data contract.
 */
export function openedLink(url: string | null): string | null {
  if (!url) return null;
  const match =
    /^(?:tapi:\/\/|https:\/\/(?:www\.)?tapi\.app\/|exps?:\/\/[^?#]+?(?:\?[^#]*?)?\/--\/)([a-z])\/([a-z0-9_-]{1,80})\/?(?:[?#].*)?$/i.exec(url);
  return match ? `tapi://${match[1]?.toLowerCase()}/${match[2]}` : null;
}
