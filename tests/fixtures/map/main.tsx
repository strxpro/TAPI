/**
 * CityMap alone on a page, for tests/e2e/map.spec.mjs. The address says what to show:
 *   ?theme=dark&fog=1&pins=60&route=1&user=1&picker=1&sheet=300&zoom=15&town=pl-skoczow&live=0&walk=1&lean=1
 * `window.lab` is the handle plus a list of everything the map has reported.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { LatLng } from '../../../src/view/api/contract';
import { fogCell } from '../../../src/view/config/business';
import { CityMap, cityOf, type CityMapHandle, type MapPin, type Tone } from '../../../src/view/map';
import { HOURS, type Hour } from '../../../src/view/map/hours';

const query = new URLSearchParams(location.search);
const number = (name: string, otherwise = 0) => Number(query.get(name) ?? otherwise);

declare global {
  interface Window {
    lab: {
      map: () => CityMapHandle | null;
      log: [string, unknown][];
      set: (change: Partial<{ dark: boolean; sheet: number; visited: LatLng[]; hold: LatLng | null; lean: 0 | 1; selected: string | null; route: boolean; paused: boolean; shown: boolean; walked: LatLng[] }>) => void;
    };
  }
}

let seed = 11;
const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
// Pairs of docs/DESIGN.md.
const TONES: Tone[] = [['#FF9CCB', '#4A0A22'], ['#FFB21A', '#3D1800'], ['#2C36F0', '#FFD9EC'], ['#00573C', '#B4F5A0'], ['#F7DF3E', '#362B00'], ['#1FCDB8', '#002E2A'], ['#5E0B26', '#FFB3C6'], ['#7CC4FF', '#0E1A86'], ['#B7DC45', '#1A3000']]
  .map(([field, ink]) => ({ field, ink }));
const pins: MapPin[] = Array.from({ length: number('pins') }, (_, i) => ({
  id: `p${i}`,
  label: i === 1 && query.has('long') ? 'Restauracja i Winiarnia Pod Złotym Jeleniem nad Potokiem' : `Lokal testowy ${i + 1}`,
  tone: TONES[i % TONES.length],
  lat: 50.051 + (random() + random() - 1) * 0.016,
  lng: 19.945 + (random() + random() - 1) * 0.026,
  state: (['open', 'open', 'closed', 'visited'] as const)[Math.floor(random() * 4)],
  offer: random() > 0.7,
  sponsored: i === 3,
}));
// Three in one building: they can never part.
if (query.has('tower')) for (const pin of pins.slice(0, 3)) Object.assign(pin, { lat: 50.0525, lng: 19.9465 });

const VISITED: LatLng[] = [{ lat: 50.0515, lng: 19.9455 }, { lat: 50.0532, lng: 19.9495 }, { lat: 50.0612, lng: 19.9373 }];
/** Along Krakowska, to the river. */
const WALKED: LatLng[] = [{ lat: 50.0498, lng: 19.9442 }, { lat: 50.0488, lng: 19.9445 }, { lat: 50.0478, lng: 19.9452 }, { lat: 50.0468, lng: 19.9458 }];
const log: [string, unknown][] = [];
const note = (name: string) => (value: unknown) => void log.push([name, value]);

/** Another town than Kraków: only its id matters, the map kept in the app knows the rest. */
const town = query.has('town') ? cityOf({ id: query.get('town') ?? '', lat: 0, lng: 0 }) : undefined;

function Lab() {
  const handle = useRef<CityMapHandle>(null);
  const [state, setState] = useState({
    dark: query.get('theme') === 'dark',
    sheet: number('sheet'),
    visited: query.get('fog') === 'none' ? [] : VISITED,
    hold: null as LatLng | null,
    lean: number('lean') as 0 | 1,
    walked: query.has('walk') ? WALKED : [],
    selected: query.get('selected'),
    route: query.has('route'),
    paused: false,
    shown: true,
  });
  window.lab = { map: () => handle.current, log, set: useCallback((change) => setState((now) => ({ ...now, ...change })), []) };
  const fog = useMemo(
    () => ({ cells: state.visited.map((p) => fogCell(p.lat, p.lng)), places: state.visited.map((p, i) => ({ ...p, venueId: `v${i}`, visits: 1, lastAt: '2026-01-01T12:00:00Z' })) }),
    [state.visited],
  );
  const trail = useMemo(() => (state.walked.length ? [state.walked] : []), [state.walked]);
  const padding = useMemo(() => ({ top: number('top'), bottom: state.sheet }), [state.sheet]);
  const route = useMemo(
    () => (state.route ? { kind: 'straight' as const, points: [{ lat: 50.0498, lng: 19.9428 }, { lat: 50.0521, lng: 19.9468 }, { lat: 50.0535, lng: 19.9462 }] } : null),
    [state.route],
  );
  return (
    <CityMap
      ref={handle}
      style={{ position: 'fixed', inset: 0, font: '16px Anybody, system-ui', display: state.shown ? undefined : 'none' }}
      theme={state.dark ? 'dark' : 'light'}
      paused={state.paused}
      colors={query.has('hour') ? HOURS[query.get('hour') as Hour] : undefined}
      city={town}
      {...(query.has('lean') && { lean: state.lean })}
      live={query.get('live') !== '0'}
      start={query.has('zoom') ? { ...(town?.center ?? { lat: 50.0515, lng: 19.9455 }), zoom: number('zoom') } : undefined}
      pins={pins}
      selectedId={state.selected}
      onPin={(pin) => (note('pin')(pin.id), window.lab.set({ selected: pin.id }))}
      onGroup={(group) => note('group')(group.map((p) => p.id))}
      fog={query.has('fog') ? fog : undefined}
      hold={state.hold}
      trail={trail}
      route={route}
      user={query.has('user') ? { lat: 50.0498, lng: 19.9428, accuracyM: 60 } : null}
      padding={padding}
      picker={query.has('picker') ? { onPick: note('pick') } : null}
      onTap={note('tap')}
      onLongPress={note('longPress')}
      onMove={note('move')}
      onStatus={note('status')}
      onReady={() => note('ready')(true)}
    />
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Lab />);
