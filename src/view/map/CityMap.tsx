import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { LatLng } from '../api/contract';
import { feel } from '../feel/feel';
import { ACCENTS } from '../theme/tokens';
import { cityOf, KRAKOW } from './cities';
import { groundUnder, GUEST_DARK, GUEST_LIGHT, VEIL } from './colors';
import { copy, CREDIT, CREDIT_OSM } from './copy';
import { storage } from '../feel/bridge';
import { whenCalm } from '../shell/calm';
import type { EngineEvents, MapEngine } from './engine';
import { fogHoles, samePlace } from './fog';
import { alongM, formatDistance, lengthM } from './geo';
import { holdGl, useOnScreen } from './gl';
import type { CameraAt, Ground } from './ground';
import { openPlates, type Ice } from './ice';
import './map.css';
import { hasMini, miniNow, miniOf } from './minis';
import { Markers, Pins, Standing, type OnFrame } from './Pins';
import { StillMap } from './still';
import { TILES_URL, type LabelFont } from './style';
import type { CityMapHandle, CityMapProps, MapMotion, MapStatus, Padding } from './types';

type Code = typeof import('./engine');
/** MapLibre and its worker, about 1 MB: a pack of its own, asked for by the first map that has to move under a finger. */
let code: Code | null = null;
let coming: Promise<Code> | null = null;
export const loadEngine = (): Promise<Code> =>
  (coming ??= import('./engine').then(
    (ready) => (code = ready),
    (error: unknown) => {
      coming = null;
      throw error;
    },
  ));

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
const NO_TRAIL: Ice['trail'] = [];
/** Several places at once break with one kick; the others tap. */
const CRACK_MS = 500;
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

/** A live map nobody needs now waits this long before it gives its memory back. */
const KEEP_MS = 25_000;
/** This phone has not kept up with the model of the town: from then on it gets the lighter one. */
const LITE = 'tapi.map.lite';
const isLite = (): boolean => storage.get(LITE) === '1';
/** Its lighter lean. */
const LESS = 0.62;
/** Waking up the live map waits for so much quiet: so many looks in a row, so many ms apart. */
const QUIET_MS = 150;
const QUIET_TIMES = 5;
/** Closer than this two cameras show the same picture. */
const sameView = (a: CameraAt, b: CameraAt): boolean => Math.abs(a.zoom - b.zoom) < 0.002 && Math.abs(a.lat - b.lat) < 2e-6 && Math.abs(a.lng - b.lng) < 2e-6;
const viewOf = (ground: Ground): CameraAt => ({ ...ground.center(), zoom: ground.zoom() });

export function CityMap(props: CityMapProps) {
  const { ref, theme = 'light', labelFont = FONT, locale = 'pl', fog, fogOpacity = VEIL[theme], hold = null, trail = NO_TRAIL, user, route, markers, picker, live = true, fixed = false, lean: wish } = props;
  const [lite, setLite] = useState(isLite);
  const quality = props.quality ?? (lite ? 'low' : 'high');
  /** The screen has asked for the model, even if it lies flat at the moment. */
  const blocks = wish !== undefined && quality === 'high';
  const lean = (wish ?? 0) * (quality === 'low' ? LESS : 1);
  const city = props.city ?? (props.town ? cityOf(props.town) : KRAKOW);
  const colors = props.colors ?? (theme === 'dark' ? GUEST_DARK : GUEST_LIGHT);
  const words = copy[locale];
  const system = useSystemReducedMotion();
  const reducedMotion = props.reducedMotion ?? system;
  const motion = useMemo(() => ({ ...MOTION, ...props.motion }), [props.motion]);
  const { top = 0, right = 0, bottom = 0, left = 0 } = props.padding ?? {};
  const padding = useMemo<Padding>(() => ({ top, right, bottom, left }), [top, right, bottom, left]);

  const root = useRef<HTMLDivElement>(null);
  const stillBox = useRef<HTMLDivElement>(null);
  const liveBox = useRef<HTMLDivElement>(null);
  /** Pins and all that stands on the ground. It moves with them from one map to the other, so no pin is built twice. */
  const [room] = useState(() => {
    const element = document.createElement('div');
    element.className = 'tmap-room';
    return element;
  });
  // Not needed for a while is not gone: waking it up costs a weak phone more than keeping it.
  const [kept, setKept] = useState(live);
  useEffect(() => {
    if (live) return setKept(true);
    const timer = setTimeout(() => setKept(false), KEEP_MS);
    return () => clearTimeout(timer);
  }, [live]);
  const seen = useOnScreen(root);
  const wanted = seen.lately && !props.paused && kept;
  // A phone that did not keep up gets the lighter map when nobody looks, never under a finger.
  useEffect(() => {
    if (!wanted) setLite(isLite());
  }, [wanted]);
  const [ready, setReady] = useState(code);
  const [ground, setGround] = useState<Ground | null>(null);
  const [engine, setEngine] = useState<MapEngine | null>(null);
  /** The live map has taken over. */
  const [out, setOut] = useState(false);
  const [status, setStatus] = useState<MapStatus>('loading');
  const [lifted, setLifted] = useState(false);

  // Callbacks and first values are read through this, so a new function never rebuilds the map.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const frames = useRef(new Set<() => void>());
  const drawn = useCallback(() => {
    for (const run of [...frames.current]) run();
  }, []);
  const onFrame = useCallback<OnFrame>((run) => {
    frames.current.add(run);
    run();
    return () => void frames.current.delete(run);
  }, []);
  const changeStatus = useCallback((next: MapStatus) => {
    setStatus(next);
    latest.current.onStatus?.(next);
  }, []);

  const picking = Boolean(picker);
  const covered = fog !== undefined && !picking;
  const { center: anchor } = city;
  const places = useMemo(() => fogHoles(fog ?? null).filter((place) => !hold || !samePlace(place, hold)), [fog, hold]);
  const open = useMemo(() => (covered ? openPlates(anchor, places, trail) : null), [covered, anchor, places, trail]);
  const ice = useMemo<Ice | null>(() => (open ? { anchor, opacity: fogOpacity, open, trail } : null), [open, anchor, fogOpacity, trail]);

  const first = { colors, labelFont, ice, motion, reducedMotion, padding, quality, blocks, lean, label: words.map };
  const looks = useRef(first);
  useLayoutEffect(() => {
    looks.current = first;
  });

  /* ── the map kept in the app: there from the first frame ── */

  const still = useRef<StillMap | null>(null);
  const now = useRef<Ground | null>(null);
  /** Which of the two is on top. */
  const side = useRef<{ comeOut(): void; goUnder(): void } | null>(null);
  /** Calls that need the ice; `null` = there will be none. */
  const waiting = useRef(new Set<(engine: MapEngine | null) => void>());
  const put = useCallback((next: Ground) => {
    now.current = next;
    next.surface.append(room);
    setGround(next);
  }, [room]);
  useLayoutEffect(() => {
    const box = stillBox.current;
    if (!box) return;
    const { start } = latest.current;
    const { colors: paint, labelFont: letters, ...options } = looks.current;
    const made: StillMap = new StillMap({
      ...options, box, city, colors: paint, font: letters.family, blocks: latest.current.lean !== undefined, start: { ...(start ?? city.center), zoom: start?.zoom ?? city.zoom },
      on: {
        frame: () => now.current === made && drawn(),
        moved: (byHand) => {
          if (now.current !== made) return;
          setLifted(false);
          latest.current.onMove?.({ center: made.center(), zoom: made.zoom(), byHand });
          latest.current.picker?.onPick(made.center());
        },
        moveStart: () => latest.current.picker && setLifted(true),
        tap: (at) => {
          if (latest.current.picker) void made.flyTo(at, { zoom: made.zoom() });
          latest.current.onTap?.(at);
        },
        longPress: (at) => latest.current.onLongPress?.(at),
      },
    });
    made.hands = !latest.current.fixed;
    still.current = made;
    const known = miniNow(city.id);
    if (known) made.setMini(known.mini);
    else void miniOf(city.id).then((later) => still.current === made && made.setMini(later?.mini ?? null));
    put(made);
    return () => {
      still.current = null;
      made.destroy();
    };
  }, [city, drawn, put]);

  // Before the live map goes away below: what nobody sees is not painted for the last time.
  const looked = useRef(false);
  useLayoutEffect(() => {
    looked.current ||= seen.now;
    if (looked.current) still.current?.rest(!seen.now);
  }, [seen.now, ground]);

  /* ── the live map: made behind it, comes out when it shows the same ── */

  useEffect(() => {
    if (!wanted || ready) return;
    let here = true;
    whenCalm().then(loadEngine).then((loaded) => here && setReady(loaded), () => here && changeStatus('none'));
    return () => {
      here = false;
    };
  }, [wanted, ready, changeStatus]);
  useEffect(() => {
    const box = liveBox.current;
    if (!box || !wanted || !ready) return;
    let made: MapEngine | null = null;
    let isOut = false;
    /** Its picture is complete where it stands. */
    let whole = false;
    let later: ReturnType<typeof setTimeout> | undefined;
    let cracked = -Infinity;
    const inAWhile = (run: () => void, ms: number) => {
      clearTimeout(later);
      later = setTimeout(run, ms);
    };
    /** Comes out only standing in the same place, or the town would jump. */
    const comeOut = () => {
      const below = still.current;
      if (!made || isOut || !whole || !below || latest.current.live === false) return;
      if (below.moving) return inAWhile(comeOut, 80);
      const view = viewOf(below);
      if (!sameView(view, viewOf(made))) {
        whole = false;
        return made.stand(view);
      }
      isOut = true;
      setOut(true);
      now.current = made;
      setGround(made);
      inAWhile(covered, made.motion.colorMs);
    };
    /** The pins stay above the fading picture and change places when nobody can see it. */
    const covered = () => {
      if (!made || !isOut) return;
      if (getComputedStyle(box).opacity !== '1') return inAWhile(covered, 60);
      put(made);
      still.current?.hide(true);
    };
    /** Back to the one below, which shows the same. */
    const goUnder = () => {
      if (!made) return;
      clearTimeout(later);
      const below = still.current;
      if (isOut && below) {
        below.look(viewOf(made));
        below.hide(false);
        put(below);
      }
      isOut = false;
      setOut(false);
    };
    side.current = { comeOut, goUnder };
    const events: EngineEvents = {
      frame: () => isOut && drawn(),
      slow: () => {
        if (latest.current.quality) return;
        void storage.set(LITE, '1');
        made?.coarser();
      },
      complete: () => {
        whole = true;
        comeOut();
      },
      status: changeStatus,
      tap: (at) => {
        // In the picker a tap brings that point under the pin.
        if (latest.current.picker) void made?.flyTo(at, { zoom: made.zoom() });
        latest.current.onTap?.(at);
      },
      longPress: (at) => latest.current.onLongPress?.(at),
      moveStart: () => isOut && latest.current.picker && setLifted(true),
      crack: (what) => {
        if (!isOut) return;
        const hard = what === 'place' && performance.now() - cracked > CRACK_MS;
        if (hard) cracked = performance.now();
        feel(hard ? 'lod' : 'rysa');
      },
      move: (view) => {
        if (!isOut) return;
        setLifted(false);
        latest.current.onMove?.(view);
        latest.current.picker?.onPick(view.center);
      },
    };
    const build = () => {
      const { labelFont: font, ...options } = looks.current;
      const { tilesUrl = TILES_URL } = latest.current;
      whole = false;
      try {
        made = new ready.MapEngine({ ...options, container: box, city, start: still.current ? viewOf(still.current) : latest.current.start, tilesUrl, font }, events);
      } catch {
        changeStatus('none');
        for (const go of waiting.current) go(null);
        waiting.current.clear();
        return;
      }
      changeStatus('loading');
      setEngine(made);
    };
    /** Waking up takes the whole processor for a moment: not under a finger, and not in the middle of a movement. */
    const whenQuiet = (calm = 0) => {
      if (!hasMini(city.id) || calm > QUIET_TIMES) return build();
      inAWhile(() => whenQuiet(still.current?.moving || latest.current.live === false ? 0 : calm + 1), QUIET_MS);
    };
    const leave = holdGl({
      take: whenQuiet,
      drop() {
        clearTimeout(later);
        if (!made) return;
        goUnder();
        setEngine(null);
        made.destroy();
        made = null;
      },
    });
    return () => {
      side.current = null;
      leave();
    };
  }, [wanted, ready, city, changeStatus, drawn, put]);
  useEffect(() => {
    if (live) side.current?.comeOut();
    else side.current?.goUnder();
  }, [live]);
  useEffect(() => {
    const calls = waiting.current;
    return () => {
      for (const go of calls) go(null);
      calls.clear();
    };
  }, []);

  useLayoutEffect(() => {
    for (const map of [still.current, engine]) {
      if (!map) continue;
      map.motion = motion;
      map.reducedMotion = reducedMotion;
      map.setPadding(padding);
      map.setLean(lean);
    }
  }, [ground, engine, motion, reducedMotion, padding, lean]);
  useEffect(() => {
    if (still.current) still.current.hands = !fixed;
  }, [ground, fixed]);
  useEffect(() => still.current?.setLook({ colors, font: labelFont.family, quality, ice, blocks: wish !== undefined }), [ground, colors, labelFont, quality, ice, wish]);
  useEffect(() => engine?.setLook(colors, labelFont), [engine, colors, labelFont]);
  useEffect(() => engine?.setRoute(route ?? null), [engine, route]);

  useEffect(() => engine?.setIce(ice), [engine, ice]);

  /** Lets those who wait for the ice go, once the live map is out. */
  const answer = useRef(() => {});
  const handle = useMemo<CityMapHandle>(() => {
    const here = (): Ground | null => now.current;
    return {
      flyTo: async (at, target) => here()?.flyTo(at, target) ?? 'interrupted',
      fit: async (points, target) => here()?.fit(points, target) ?? 'interrupted',
      reveal: async (at) => {
        const map = await new Promise<MapEngine | null>((resolve) => {
          waiting.current.add(resolve);
          answer.current();
        });
        return map?.reveal(at);
      },
      center: () => here()?.center() ?? latest.current.start ?? city.center,
      zoom: () => here()?.zoom() ?? latest.current.start?.zoom ?? city.zoom,
      look: (view) => here()?.look(view),
      point: (at) => here()?.project(at) ?? null,
      ground: (at) => here()?.unproject(at) ?? null,
      onFrame,
    };
  }, [city, onFrame]);
  useImperativeHandle(ref, () => handle, [handle]);
  // After the effects above: whoever waited finds the ice already in place.
  useEffect(() => {
    answer.current = () => {
      if (!engine || !out) return;
      for (const go of waiting.current) go(engine);
      waiting.current.clear();
    };
    answer.current();
  }, [engine, out]);
  const told = useRef<CityMapHandle | null>(null);
  useEffect(() => {
    if (!ground || told.current === handle) return;
    told.current = handle;
    latest.current.onReady?.(handle);
  }, [ground, handle]);

  const routeLabel = useMemo(() => {
    if (!route || route.points.length < 2) return null;
    const length = lengthM(route.points);
    if (route.label === null) return null;
    const text = route.kind === 'straight' ? `${formatDistance(length, locale)} ${words.straight}` : route.label;
    return text ? { text, at: alongM(route.points, length / 2).at } : null;
  }, [route, locale, words]);

  const overlay = ground && { engine: ground, room, onFrame };
  const mute = status === 'none' && !hasMini(city.id);
  return (
    <div
      ref={root}
      className={`tmap ${props.className ?? ''}`}
      data-theme={theme}
      data-status={status}
      data-live={out || undefined}
      data-fixed={fixed || undefined}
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
      <div ref={stillBox} className="tmap-canvas" />
      <div ref={liveBox} className="tmap-canvas tmap-live" />
      {props.under ? createPortal(<div className="tmap-under">{props.under}</div>, room) : null}

      {overlay && user && (
        <Standing {...overlay} at={user} className="tmap-user" scale>
          {user.accuracyM !== undefined && user.accuracyM > 15 && <span className="tmap-accuracy" style={cssVars({ '--radius': user.accuracyM })} />}
          {props.userNode ? <span className="tmap-me" role="img" aria-label={words.you}>{props.userNode}</span> : <span className="tmap-dot" role="img" aria-label={words.you} />}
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

      {picker && !mute && (
        <div className="tmap-picker" data-lifted={lifted || undefined}>
          <span className="tmap-picker-shadow" />
          <div className="tmap-picker-pin">{picker.render ? picker.render(lifted) : <span className="tmap-drop" />}</div>
          <p className="tmap-picker-hint">{words.pick}</p>
        </div>
      )}

      {mute ? (
        <p className="tmap-none">{words.unsupported}</p>
      ) : (
        <div className="tmap-frame"><div className="tmap-foot">
          {status === 'sketch' && <span className="tmap-note" role="status">{hasMini(city.id) ? words.sketch : words.waiting}</span>}
          <span className="tmap-credit">
            {(out ? CREDIT : CREDIT_OSM).map(({ text, url }) => (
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
