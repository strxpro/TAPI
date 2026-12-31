/** Where the guest is. Asked for only by a button; once the phone has been allowed, the dot is right from the start and goes along. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LatLng, Town } from '../../api/contract';
import { location, open } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { feel, say } from '../../kit';
import { sheets } from '../../shell/app';
import { whereNow } from '../miasto/near';
import { copy } from './copy';
import { inTown } from './places';

export type Me = LatLng & { accuracyM: number };
/** A step of the watch: often enough to walk along with, ms. */
const EVERY = 5_000;

export interface Whereabouts {
  me: Me | null;
  busy: boolean;
  /** The button „Pokaż mnie”: why first, then the question of the phone. `null`: nobody was found. */
  ask(): Promise<Me | null>;
}

/** What was known before the map came: the card in the middle is right in the first frame. */
function known(town: Town): Me | null {
  const at = whereNow();
  return at && inTown(at, town) ? { ...at, accuracyM: 50 } : null;
}

export function useMe(town: Town, watching: boolean, every = EVERY): Whereabouts {
  const t = useT(copy);
  const [me, setMe] = useState<Me | null>(() => known(town));
  const [busy, setBusy] = useState(false);
  const read = useCallback(async (quiet: boolean, maxAgeMs: number): Promise<Me | null> => {
    const found = await location.get({ precise: true, maxAgeMs, timeoutMs: 12_000 }).catch(() => ({ status: 'timeout' }) as const);
    if (found.status === 'ok') {
      if (!inTown(found, town)) {
        setMe(null);
        if (!quiet) say(t('away'));
        return null;
      }
      const at = { lat: found.lat, lng: found.lng, accuracyM: found.accuracyM };
      setMe((was) => (was && was.lat === at.lat && was.lng === at.lng && was.accuracyM === at.accuracyM ? was : at));
      return at;
    }
    if (quiet) return null;
    if (found.status === 'timeout') {
      feel('opor');
      say(t('noSignal'));
    } else if (await sheets.ask('where', { off: true })) void open.settings();
    return null;
  }, [town, t]);

  useEffect(() => {
    setMe(known(town));
    void location.permission().then((allowed) => (allowed === 'granted' ? read(true, 120_000) : null), () => null);
  }, [read, town]);
  const seen = me !== null;
  useEffect(() => {
    if (!watching || !seen) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void read(true, every * 0.6), every);
    return () => clearInterval(timer);
  }, [watching, seen, read, every]);

  const asking = useRef(false);
  const ask = useCallback(async () => {
    if (me) return me;
    if (asking.current) return null;
    asking.current = true;
    try {
      const allowed = await location.permission();
      if (allowed === 'blocked') {
        if (await sheets.ask('where', { off: true })) void open.settings();
        return null;
      }
      if (allowed !== 'granted' && !(await sheets.ask('where', { off: false }))) return null;
      setBusy(true);
      return await read(false, 60_000);
    } finally {
      asking.current = false;
      setBusy(false);
    }
  }, [me, read]);
  return { me, busy, ask };
}
