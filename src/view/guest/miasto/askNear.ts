import { open as phone } from '../../feel/bridge';
import { feel, say } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { CITY } from '../../config/business';
import { copy } from './copy';
import { findMe } from './near';

/** Farther from the middle than this is another town. */
const FAR_M = 40_000;

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6_371_000;
}

/** Asks for the place of the person after a tap, says why, and what went wrong. */
export function useAskNear(): () => Promise<boolean> {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  return async () => {
    const words = w.permissions.locationNear;
    // The reason stands on the screen while the system asks.
    const hide = say(words.body);
    const found = await findMe();
    hide();
    if (found.status === 'on') {
      feel('zatrzask');
      const away = metres(found.at, CITY.center);
      if (away > FAR_M) say(t('farAway', { city: CITY.name, distance: f.distance(away) }));
      return true;
    }
    if (found.status === 'denied') say(words.off, { action: w.buttons.openSettings, undo: () => void phone.settings() });
    else say(t(found.status === 'disabled' ? 'nearOff' : 'nearSlow'));
    return false;
  };
}
