import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { LatLng } from '../api/contract';
import { groundUnder, GUEST_DARK, GUEST_LIGHT, VEIL } from './colors';
import { copy, CREDIT } from './copy';
import { MapEngine, type EngineEvents } from './engine';
import { fogHoles } from './fog';
import { alongM, formatDistance, lengthM } from './geo';
import { holdGl, useOnScreen } from './gl';
import { KRAKOW } from './krakow';
import './map.css';
import { Markers, Pins, Standing, type OnFrame } from './Pins';
import { TILES_URL, type LabelFont } from './style';
import { ACCENTS } from '../theme/tokens';
import type { CityMapHandle, CityMapProps, MapMotion, MapStatus, Padding } from './types';

const MOTION: MapMotion = {
  flyMs: 900,
  paddingMs: 420,
  pinMs: 260,
  revealMs: 1700,
  routeMs: 700,
  colorMs: 300,
  ease: (t) => 1 - (1 - t) ** 4,
  easeCss: 'cubic-bezier(0.16, 1, 0.3, 1)',
};
const cssVars = (vars: Record<`--${string}`, string | number>): CSSProperties => vars as CSSProperties;
const NO_FOG: LatLng[] = [];
const FONT: LabelFont = { family: "'TAPI Sans', system-ui, sans-serif", weight: 'bold' };

function useSystemReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const change = () => setReduced(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  return reduced;
}

export default function CityMap(props: CityMapProps) {
  const { ref, city = KRAKOW, theme = 'light', labelFont = FONT, locale = 'pl', fog, fogOpacity = VEIL[theme], hold = null, user, route, markers, picker } = props;
  const colors = props.colors ?? (theme === 'dark' ? GUEST_DARK : GUEST_LIGHT);
  const words = copy[locale];
  const system = useSystemReducedMotion();
  const reducedMotion = props.reducedMotion ?? system;
  const motion = useMemo(() => ({ ...MOTION, ...props.motion }), [props.motion]);
  const { top = 0, right = 0, bottom = 0, left = 0 } = props.padding ?? {};
  const padding = useMemo<Padding>(() => ({ top, right, bottom, left }), [top, right, bottom, left]);

  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const wanted = useOnScreen(root).lately && !props.paused;
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const [status, setStatus] = useState<MapStatus>('loading');
  const [lifted, setLifted] = useState(false);

  // Callbacks and first values are read through this, so a new function never rebuilds the map.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const frames = useRef(new Set<() => void>());
  const onFrame = useCallback<OnFrame>((run) => {
    frames.current.add(run);
    run();
    return () => void frames.current.delete(run);
  }, []);

  const changeStatus = useCallback((next: MapStatus) => {
    setStatus(next);
    latest.current.onStatus?.(next);
  }, []);

  /** Where the map was when it gave its context back. */
  const lastView = useRef<(LatLng & { zoom: number }) | null>(null);
  /** Calls that came before the map did; `null` = it never will. */
  const waiting = useRef(new Set<(engine: MapEngine | null) => void>());
  const now = useRef<MapEngine | null>(null);

  const first = { colors, labelFont, motion, reducedMotion, padding, label: words.map, fogOpacity: fog === undefined || picker ? null : fogOpacity };
  const looks = useRef(first);
  useLayoutEffect(() => {
    looks.current = first;
  });
  useEffect(() => {
    const canvas = box.current;
    if (!canvas || !wanted) return;
    const { labelFont: font, ...options } = looks.current;
    const { quality = 'high', tilesUrl = TILES_URL } = latest.current;
    const events: EngineEvents = {
      frame: () => {
        for (const run of [...frames.current]) run();
      },
      status: changeStatus,
      tap: (at) => {
        // In the picker a tap brings that point under the pin.
        if (latest.current.picker) void made?.flyTo(at, { zoom: made.map.getZoom() });
        latest.current.onTap?.(at);
      },
      longPress: (at) => latest.current.onLongPress?.(at),
      moveStart: () => latest.current.picker && setLifted(true),
      move: (view) => {
        setLifted(false);
        latest.current.onMove?.(view);
        latest.current.picker?.onPick(view.center);
      },
    };
    let made: MapEngine | null = null;
    return holdGl({
      take() {
        try {
          made = new MapEngine({ container: canvas, city, start: lastView.current ?? latest.current.start, quality, tilesUrl, font, ...options }, events);
        } catch {
          changeStatus('none');
          for (const go of waiting.current) go(null);
          waiting.current.clear();
          return;
        }
        now.current = made;
        changeStatus('loading');
        setEngine(made);
      },
      drop() {
        if (!made) return;
        lastView.current = { ...made.center(), zoom: made.map.getZoom() };
        now.current = null;
        setEngine(null);
        made.destroy();
        made = null;
      },
    });
    // The city, the quality and the address are read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  useEffect(() => {
    const calls = waiting.current;
    return () => {
      for (const go of calls) go(null);
      calls.clear();
    };
  }, []);

  useEffect(() => {
    if (!engine) return;
    engine.motion = motion;
    engine.reducedMotion = reducedMotion;
  }, [engine, motion, reducedMotion]);
  useEffect(() => engine?.setLook(colors, labelFont), [engine, colors, labelFont]);
  useEffect(() => engine?.setPadding(padding), [engine, padding]);
  useEffect(() => engine?.setRoute(route ?? null), [engine, route]);

  const picking = Boolean(picker);
  const holes = useMemo(() => (fog === undefined ? NO_FOG : fogHoles(fog)), [fog]);
  const cloud = fog === undefined || picking ? null : fogOpacity;
  useEffect(() => engine?.setFog(holes, hold, cloud), [engine, holes, hold, cloud]);

  const handle = useMemo<CityMapHandle>(() => {
    const ready = () =>
      now.current ? Promise.resolve(now.current) : new Promise<MapEngine | null>((resolve) => void waiting.current.add(resolve));
    return {
      flyTo: async (at, target) => (await ready())?.flyTo(at, target) ?? 'interrupted',
      fit: async (points, target) => (await ready())?.fit(points, target) ?? 'interrupted',
      reveal: async (at) => (await ready())?.reveal(at),
      center: () => now.current?.center() ?? lastView.current ?? city.center,
      zoom: () => now.current?.map.getZoom() ?? lastView.current?.zoom ?? city.zoom,
      look: (view) => {
        if (now.current) now.current.look(view);
        else if (view) lastView.current = view;
      },
      point: (at) => now.current?.project(at) ?? null,
    };
  }, [city]);
  useImperativeHandle(ref, () => handle, [handle]);
  // After the effects above: whoever waited finds the fog and the padding already in place.
  useEffect(() => {
    if (!engine) return;
    for (const go of waiting.current) go(engine);
    waiting.current.clear();
    latest.current.onReady?.(handle);
  }, [engine, handle]);

  const routeLabel = useMemo(() => {
    if (!route || route.points.length < 2) return null;
    const length = lengthM(route.points);
    const text = route.kind === 'straight' ? `${formatDistance(length, locale)} ${words.straight}` : route.label;
    return text ? { text, at: alongM(route.points, length / 2).at } : null;
  }, [route, locale, words]);

  const overlay = engine && { engine, onFrame };
  return (
    <div
      ref={root}
      className={`tmap ${props.className ?? ''}`}
      data-theme={theme}
      data-status={status}
      style={{
        ...cssVars({
          '--tmap-land': groundUnder(colors, fog === undefined ? null : fogOpacity),
          '--tmap-ink': colors.labelDistrict,
          '--tmap-user': ACCENTS.kobalt.hex,
          '--tmap-halo': colors.labelHalo,
          '--tmap-ms': `${reducedMotion ? 0 : motion.pinMs}ms`,
          '--tmap-ease': motion.easeCss,
          '--tmap-top': `${top}px`,
          '--tmap-right': `${right}px`,
          '--tmap-bottom': `${bottom}px`,
          '--tmap-left': `${left}px`,
        }),
        ...props.style,
      }}
    >
      <div ref={box} className="tmap-canvas" />

      {overlay && user && (
        <Standing {...overlay} at={user} className="tmap-user" scale>
          {user.accuracyM !== undefined && user.accuracyM > 15 && <span className="tmap-accuracy" style={cssVars({ '--radius': user.accuracyM })} />}
          <span className="tmap-dot" role="img" aria-label={words.you} />
        </Standing>
      )}
      {overlay && !picking && (
        <Pins
          {...overlay}
          locale={locale}
          pins={props.pins}
          selectedId={props.selectedId}
          pinSpace={props.pinSpace}
          renderPin={props.renderPin}
          pinAnchor={props.pinAnchor}
          onPin={props.onPin}
          onGroup={props.onGroup}
        />
      )}
      {overlay && markers && <Markers {...overlay} markers={markers} />}
      {overlay && routeLabel && (
        <Standing {...overlay} at={routeLabel.at} className="tmap-route">
          <span className="tmap-route-label">{routeLabel.text}</span>
        </Standing>
      )}

      {picker && status !== 'none' && (
        <div className="tmap-picker" data-lifted={lifted || undefined}>
          <span className="tmap-picker-shadow" />
          <div className="tmap-picker-pin">{picker.render ? picker.render(lifted) : <span className="tmap-drop" />}</div>
          <p className="tmap-picker-hint">{words.pick}</p>
        </div>
      )}

      {status === 'none' ? (
        <p className="tmap-none">{words.unsupported}</p>
      ) : (
        <div className="tmap-frame"><div className="tmap-foot">
          {status === 'sketch' && <span className="tmap-note" role="status">{words.sketch}</span>}
          <span className="tmap-credit">
            {CREDIT.map(({ text, url }) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  if (!props.onLink) return;
                  event.preventDefault();
                  props.onLink(url);
                }}
              >
                {text}
              </a>
            ))}
          </span>
        </div></div>
      )}
    </div>
  );
}
