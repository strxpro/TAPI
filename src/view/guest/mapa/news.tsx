/** Quarters that came out of the fog since the map was last looked at: they open in front of the guest, in a burst of light. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Fog, Id } from '../../api/contract';
import { fogCell } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { feel, PinShape, say } from '../../kit';
import { distanceM, type CityMapHandle, type MapMarker } from '../../map';
import { calm } from '../../motion';
import { copy } from './copy';

const KEY = 'tapi.map.seen';
/** Only so many fly up at once; the rest is simply open. */
const AT_ONCE = 5;
/** So close that an open quarter is a good part of the screen; and how far around it the others are still seen, m. */
const CLOSE = 14.3;
const AROUND_M = 1500;
const BURST_MS = 1500;

/** Which cells this person has already seen open. A second person on the phone starts from their own. */
export function freshCells(note: string | null, me: Id, cells: readonly string[]): string[] {
  let seen: unknown;
  try {
    const kept = JSON.parse(note ?? 'null') as { me?: unknown; cells?: unknown } | null;
    if (kept?.me === me) seen = kept.cells;
  } catch {
    // Written by an older version: everything is new once.
  }
  const known = new Set(Array.isArray(seen) ? seen : []);
  return [...new Set(cells)].filter((cell) => !known.has(cell));
}

interface News {
  /** What the map draws: without the new places until their moment comes. */
  fog: Fog | null;
  bursts: MapMarker[];
  /** Something is still to be shown: whoever wants to say something else waits. */
  busy: boolean;
}

export function useNews(fog: Fog | undefined, me: Id | null, { ready, map }: { ready: boolean; map: RefObject<CityMapHandle | null> }): News {
  const t = useT(copy);
  const fresh = useMemo(() => (fog && me ? freshCells(storage.get(KEY), me, fog.cells) : []), [fog, me]);
  /** Cells whose light has already been shown on this visit. */
  const [told, setTold] = useState<ReadonlySet<string>>(new Set());
  const [bursts, setBursts] = useState<MapMarker[]>([]);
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
        feel('mgla');
        if (!calm()) setBursts(places.map((place, i) => ({ id: `burst-${place.venueId}`, lat: place.lat, lng: place.lng, node: <Burst delay={i * 170} /> })));
        await Promise.all(places.map((place, i) => new Promise((go) => setTimeout(go, i * 170)).then(() => map.current?.reveal(place))));
      }
      void storage.set(KEY, JSON.stringify({ me, cells: fog.cells }));
      if (!alive.current) return;
      setTold((before) => new Set([...before, ...waiting]));
      say(t('found', { count: waiting.length }), { icon: 'sparks' });
      busy.current = false;
      setTimeout(() => alive.current && setBursts([]), BURST_MS);
    })();
  }, [ready, fog, me, waiting, map, t]);

  const shown = useMemo(() => {
    if (!fog) return null;
    if (!waiting.length) return fog;
    const hidden = new Set(waiting);
    return { ...fog, cells: fog.cells.filter((cell) => !hidden.has(cell)), places: fog.places.filter((place) => !hidden.has(fogCell(place.lat, place.lng))) };
  }, [fog, waiting]);
  return { fog: shown, bursts, busy: waiting.length > 0 || bursts.length > 0 };
}

const Burst = ({ delay }: { delay: number }) => (
  <span className="burst" aria-hidden="true" style={{ '--wait': `${delay}ms` } as React.CSSProperties}>
    {[0, 1, 2].map((i) => <PinShape key={i} size={120} frame={0.07} />)}
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <i key={i} style={{ rotate: `${i * 45 + 22}deg` }} />)}
  </span>
);
