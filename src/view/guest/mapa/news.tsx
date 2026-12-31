/** What came out of the ice since the map was last looked at: it breaks in front of the guest. The map makes the sound and the kick. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Fog, Id } from '../../api/contract';
import { fogCell } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { say } from '../../kit';
import { distanceM, type CityMapHandle } from '../../map';
import { copy } from './copy';
import { freshCells } from './fresh';

const KEY = 'tapi.map.seen';
/** Only so many fly up at once; the rest is simply open. */
const AT_ONCE = 5;
/** So close that an open quarter is a good part of the screen; and how far around it the others are still seen, m. */
const CLOSE = 14.3;
const AROUND_M = 1500;

interface News {
  /** What the map draws: without the new places until their moment comes. */
  fog: Fog | null;
  /** Something is still to be shown: whoever wants to say something else waits. */
  busy: boolean;
}

export function useNews(fog: Fog | undefined, me: Id | null, { ready, map }: { ready: boolean; map: RefObject<CityMapHandle | null> }): News {
  const t = useT(copy);
  const fresh = useMemo(() => (fog && me ? freshCells(storage.get(KEY), me, fog.cells) : []), [fog, me]);
  /** Cells whose light has already been shown on this visit. */
  const [told, setTold] = useState<ReadonlySet<string>>(new Set());
  const waiting = useMemo(() => fresh.filter((cell) => !told.has(cell)), [fresh, told]);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  useEffect(() => {
    if (!ready || !fog || !me || !waiting.length || busy.current) return;
    busy.current = true;
    const cells = new Set(waiting);
    const all = fog.places.filter((place) => cells.has(fogCell(place.lat, place.lng))).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    // The last one is the one that is remembered: the map goes there, and what else is new around it opens too.
    const [last] = all;
    const places = last ? all.filter((place) => distanceM(last, place) < AROUND_M).slice(0, AT_ONCE) : [];
    void (async () => {
      const handle = map.current;
      if (last && handle) {
        await handle.flyTo(last, { zoom: CLOSE });
        await Promise.all(places.map((place, i) => new Promise((go) => setTimeout(go, i * 170)).then(() => map.current?.reveal(place))));
      }
      void storage.set(KEY, JSON.stringify({ me, cells: fog.cells }));
      if (!alive.current) return;
      setTold((before) => new Set([...before, ...waiting]));
      say(t('found', { count: waiting.length }), { icon: 'sparks' });
      busy.current = false;
    })();
  }, [ready, fog, me, waiting, map, t]);

  const shown = useMemo(() => {
    if (!fog) return null;
    if (!waiting.length) return fog;
    const hidden = new Set(waiting);
    return { ...fog, cells: fog.cells.filter((cell) => !hidden.has(cell)), places: fog.places.filter((place) => !hidden.has(fogCell(place.lat, place.lng))) };
  }, [fog, waiting]);
  return { fog: shown, busy: waiting.length > 0 };
}
