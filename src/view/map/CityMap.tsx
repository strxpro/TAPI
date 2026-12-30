import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { LatLng } from '../api/contract';
import { copy, CREDIT } from './copy';
import { MapEngine, type EngineEvents } from './engine';
import { fogHoles } from './fog';
import { alongM, formatDistance, lengthM } from './geo';
import { KRAKOW } from './krakow';
import './map.css';
import { Markers, Pins, Standing, type OnFrame } from './Pins';
import { TILES_URL } from './style';
import type { CityMapProps, MapMotion, MapStatus, Padding } from './types';

const MOTION: MapMotion = {
  flyMs: 900,
  paddingMs: 420,
  pinMs: 260,
  revealMs: 1700,
  routeMs: 700,
  colorMs: 300,
  ease: (t) => 1 - (1 - t) ** 4,
  easeCss: 'cubic-bezier(.22, 1, .36, 1)',
};
const cssVars = (vars: Record<`--${string}`, string | number>): CSSProperties => vars as CSSProperties;
const NO_FOG: LatLng[] = [];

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
  const { ref, city = KRAKOW, colors, labelFont, locale = 'pl', fog, fogOpacity = 0.9, hold = null, user, route, markers, picker } = props;
  const words = copy[locale];
  const system = useSystemReducedMotion();
  const reducedMotion = props.reducedMotion ?? system;
  const motion = useMemo(() => ({ ...MOTION, ...props.motion }), [props.motion]);
  const { top = 0, right = 0, bottom = 0, left = 0 } = props.padding ?? {};
  const padding = useMemo<Padding>(() => ({ top, right, bottom, left }), [top, right, bottom, left]);

  const box = useRef<HTMLDivElement>(null);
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

  const first = useRef({ colors, labelFont, motion, reducedMotion, padding, label: words.map, fogOpacity: fog === undefined ? null : fogOpacity });
  useEffect(() => {
    if (!box.current) return;
    const { labelFont: font, ...options } = first.current;
    const { start, quality = 'high', tilesUrl = TILES_URL } = latest.current;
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
      moveStart: () => setLifted(true),
      move: (view) => {
        setLifted(false);
        latest.current.onMove?.(view);
        latest.current.picker?.onPick(view.center);
      },
    };
    let made: MapEngine | null = null;
    try {
      made = new MapEngine({ container: box.current, city, start, quality, tilesUrl, font, ...options }, events);
    } catch {
      changeStatus('none');
      return;
    }
    setEngine(made);
    return () => {
      setEngine(null);
      made?.destroy();
    };
    // One map for the life of the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  useImperativeHandle(
    ref,
    () => ({
      flyTo: async (at, target) => (engine ? engine.flyTo(at, target) : 'interrupted'),
      fit: async (points, target) => (engine ? engine.fit(points, target) : 'interrupted'),
      reveal: async (at) => engine?.reveal(at),
      center: () => engine?.center() ?? city.center,
      zoom: () => engine?.map.getZoom() ?? city.zoom,
    }),
    [engine, city],
  );

  const routeLabel = useMemo(() => {
    if (!route || route.points.length < 2) return null;
    const length = lengthM(route.points);
    const text = route.kind === 'straight' ? `${formatDistance(length, locale)} ${words.straight}` : route.label;
    return text ? { text, at: alongM(route.points, length / 2).at } : null;
  }, [route, locale, words]);

  const overlay = engine && { engine, onFrame };
  return (
    <div
      className={`tmap ${props.className ?? ''}`}
      data-status={status}
      style={{
        ...cssVars({
          '--tmap-land': colors.land,
          '--tmap-ink': colors.labelDistrict,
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
        <div className="tmap-foot">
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
        </div>
      )}
    </div>
  );
}
