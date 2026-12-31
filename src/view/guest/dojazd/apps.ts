/** The maps of the phone: which make sense here, which one was chosen last, and the way into them. */
import { directionsUrl, iosOf, mapsFor, type MapsApp, type Phone, type Travel } from '../../../bridge/links';
import type { LatLng } from '../../api/contract';
import { boot, open, storage } from '../../feel/bridge';

export type { MapsApp } from '../../../bridge/links';

const KEY = 'tapi.way.app';
/** The only towns of ours that Citymapper has announced. */
const BIG = ['pl-krakow', 'it-bologna'];

/** A page on an iPhone is an iPhone too: its maps open from there just the same. */
export function phone(): Phone {
  const ios = iosOf(navigator.userAgent);
  const system = boot.platform === 'web' ? (ios ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'web') : boot.platform;
  return { system, ...(system === 'ios' && ios && { ios }) };
}
export const appsHere = (travel: Travel, town: string): MapsApp[] => mapsFor(phone(), travel, BIG.includes(town));
/** Chosen before and still good for this way of going. */
export const lastApp = (apps: readonly MapsApp[]): MapsApp | null => apps.find((app) => app === storage.get(KEY)) ?? null;

export async function openMaps(app: MapsApp, to: LatLng & { name: string }, travel: Travel): Promise<void> {
  void storage.set(KEY, app);
  await open.url(directionsUrl(app, to, travel, phone()));
}
