/**
 * CityMap alone on a page, for tests/e2e/map.spec.mjs. The address says what to show:
 *   ?theme=dark&fog=1&pins=60&route=1&user=1&picker=1&sheet=300&zoom=15
 * `window.lab` is the handle plus a list of everything the map has reported.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { LatLng, VenuePin } from '../../../src/view/api/contract';
import { fogCell } from '../../../src/view/config/business';
import { CityMap, NEUTRAL_DARK, NEUTRAL_LIGHT, type CityMapHandle } from '../../../src/view/map';

const query = new URLSearchParams(location.search);
const number = (name: string, otherwise = 0) => Number(query.get(name) ?? otherwise);

declare global {
  interface Window {
    lab: {
      map: () => CityMapHandle | null;
      log: [string, unknown][];
      set: (change: Partial<{ dark: boolean; sheet: number; visited: LatLng[]; hold: LatLng | null; selected: string | null; route: boolean }>) => void;
    };
  }
}

let seed = 11;
const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
const pins: VenuePin[] = Array.from({ length: number('pins') }, (_, i) => ({
  id: `p${i}`,
  name: `Lokal testowy ${i + 1}`,
  kind: 'cafe',
  lat: 50.051 + (random() + random() - 1) * 0.016,
  lng: 19.945 + (random() + random() - 1) * 0.026,
  open: random() > 0.4,
  offer: random() > 0.7,
  sponsored: i === 3,
  visited: random() > 0.75,
}));
// Three in one building: they can never part.
if (query.has('tower')) for (const pin of pins.slice(0, 3)) Object.assign(pin, { lat: 50.0525, lng: 19.9465 });

const VISITED: LatLng[] = [{ lat: 50.0515, lng: 19.9455 }, { lat: 50.0532, lng: 19.9495 }, { lat: 50.0612, lng: 19.9373 }];
const log: [string, unknown][] = [];
const note = (name: string) => (value: unknown) => void log.push([name, value]);
const font = { family: 'system-ui, sans-serif', weight: 'semibold' as const };

function Lab() {
  const handle = useRef<CityMapHandle>(null);
  const [state, setState] = useState({
    dark: query.get('theme') === 'dark',
    sheet: number('sheet'),
    visited: query.get('fog') === 'none' ? [] : VISITED,
    hold: null as LatLng | null,
    selected: query.get('selected'),
    route: query.has('route'),
  });
  window.lab = { map: () => handle.current, log, set: useCallback((change) => setState((now) => ({ ...now, ...change })), []) };
  const fog = useMemo(
    () => ({ cells: state.visited.map((p) => fogCell(p.lat, p.lng)), places: state.visited.map((p, i) => ({ ...p, venueId: `v${i}`, visits: 1, lastAt: '2026-01-01T12:00:00Z' })) }),
    [state.visited],
  );
  const padding = useMemo(() => ({ top: number('top'), bottom: state.sheet }), [state.sheet]);
  const route = useMemo(
    () => (state.route ? { kind: 'straight' as const, points: [{ lat: 50.0498, lng: 19.9428 }, { lat: 50.0521, lng: 19.9468 }, { lat: 50.0535, lng: 19.9462 }] } : null),
    [state.route],
  );
  return (
    <CityMap
      ref={handle}
      style={{ position: 'fixed', inset: 0, font: '16px system-ui' }}
      colors={state.dark ? NEUTRAL_DARK : NEUTRAL_LIGHT}
      labelFont={font}
      start={query.has('zoom') ? { lat: 50.0515, lng: 19.9455, zoom: number('zoom') } : undefined}
      pins={pins}
      selectedId={state.selected}
      onPin={(pin) => (note('pin')(pin.id), window.lab.set({ selected: pin.id }))}
      onGroup={(group) => note('group')(group.map((p) => p.id))}
      fog={query.has('fog') ? fog : undefined}
      hold={state.hold}
      route={route}
      user={query.has('user') ? { lat: 50.0498, lng: 19.9428, accuracyM: 60 } : null}
      padding={padding}
      picker={query.has('picker') ? { onPick: note('pick') } : null}
      onTap={note('tap')}
      onLongPress={note('longPress')}
      onMove={note('move')}
      onStatus={note('status')}
    />
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Lab />);
