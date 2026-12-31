/** What a browser says about itself, down to a kind of a device. The database does the same in `private.device_of`. */
import type { Device } from './contract';

/** Pages opened inside somebody else's app look like our own app, but they are a browser. */
const FOREIGN = /Instagram|FBA[NV]|Messenger|Snapchat|TikTok|musical_ly|Line\//;

export function deviceOf(userAgent: string): Pick<Device, 'type' | 'app'> {
  const has = (pattern: RegExp): boolean => pattern.test(userAgent);
  // Safari and every browser on iOS sign themselves; a bare web view, which is what TAPI runs in, does not.
  const app = !has(FOREIGN) && (has(/; wv\)/) || (has(/iPhone|iPad|iPod|Macintosh/) && has(/AppleWebKit/) && !has(/Safari\/|CriOS|FxiOS|EdgiOS/)));
  return {
    type: has(/iPhone|iPod/) ? 'iphone' : has(/iPad/) || (app && has(/Macintosh/)) ? 'ipad' : has(/Android/) ? 'android' : has(/Windows|Macintosh|X11|CrOS/) ? 'computer' : 'other',
    app,
  };
}
