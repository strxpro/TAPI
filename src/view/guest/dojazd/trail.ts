/** The streets of the town out of the map that the app carries, and the way over them. Opened when somebody asks for a way, then kept. */
import { useEffect, useMemo, useState } from 'react';
import type { LatLng, TownId } from '../../api/contract';
import { miniOf } from '../../map/minis';
import type { Mini } from '../../map/mini';
import { findWay, openStreetsSoftly, type Gait, type Streets, type Way } from '../../map/streets';

export interface Known {
  mini: Mini;
  streets: Streets;
}
const KEPT = 2;
const known = new Map<TownId, Promise<Known | null>>();

export function streetsOf(town: TownId): Promise<Known | null> {
  let coming = known.get(town);
  if (!coming) {
    coming = miniOf(town).then(async (pack) => (pack ? { mini: pack.mini, streets: await openStreetsSoftly(pack.data) } : null)).catch(() => null);
    known.set(town, coming);
    for (const id of known.keys()) if (known.size > KEPT && id !== town) known.delete(id);
    // A pack that did not open may open next time.
    void coming.then((made) => made ?? known.delete(town));
  }
  return coming;
}

/**
 * - `opening`  the streets are on their way
 * - `way`      here it is
 * - `far`      one of the ends is beyond our streets, or no way joins them
 */
export type Found = { state: 'opening'; known: null; way: null } | { state: 'way'; known: Known; way: Way } | { state: 'far'; known: Known | null; way: null };

export function useStreets(town: TownId): Known | null | undefined {
  const [made, setMade] = useState<{ town: TownId; known: Known | null }>();
  useEffect(() => {
    let here = true;
    void streetsOf(town).then((known) => here && setMade({ town, known }));
    return () => void (here = false);
  }, [town]);
  return made?.town === town ? made.known : undefined;
}

export function useWay(town: TownId, from: LatLng, to: LatLng, gait: Gait): Found {
  const known = useStreets(town);
  return useMemo((): Found => {
    if (known === undefined) return { state: 'opening', known: null, way: null };
    const way = known && findWay(known.streets, from, to, gait);
    return known && way ? { state: 'way', known, way } : { state: 'far', known, way: null };
  // The places, not the objects that carry them.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [known, from.lat, from.lng, to.lat, to.lng, gait]);
}
