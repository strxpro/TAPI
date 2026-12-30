import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from 'react';
import { holdGl, useOnScreen } from '../map/gl';
import { ACCENTS } from '../theme/tokens';
import { copy } from './copy';
import type { Autoplay } from './motion';
import type { StandScene, StandStats } from './scene';
import { standStill } from './still';
import type { StandColor, StandFinish, StandLang, StandLogo, StandPrint } from './types';
import './stand.css';

export interface Stand3DHandle {
  /**
   * A phone comes up and touches the stand. `onTouch` fires at the moment of contact: that is the
   * place for haptics and sound. Resolves `false` when it was interrupted or could not be shown.
   */
  tap(): Promise<boolean>;
  faceFront(): void;
  /** `null` while the still image is on the screen. */
  stats(): StandStats | null;
}

export interface Stand3DProps {
  venue: string;
  /** Text of the QR code: `makeLink('stand', code)`. Empty = no code is drawn. */
  payload: string;
  lang?: StandLang;
  color?: StandColor;
  finish?: StandFinish;
  /** Any CSS colour. Left out: `--stand-accent`, or the green of TAPI. */
  accent?: string;
  /** `StandDesign.caption`, printed under the logo. */
  caption?: string;
  /** Printed beside the contactless sign. */
  hint?: string;
  logo?: StandLogo;
  /** CSS font families. Left out: `--font-head`, `--font-text` of the theme. */
  displayFont?: string;
  textFont?: string;
  /** Default `turn`. Never plays with reduced motion. */
  autoplay?: Autoplay;
  /** `false`: no dragging, no focus; the picture is decoration beside a text. */
  interactive?: boolean;
  /** Stops everything, for example under an open sheet. Off screen and in the background it stops by itself. */
  paused?: boolean;
  /** Added to the system setting: the app has a switch of its own. */
  reducedMotion?: boolean;
  /** `auto` shows the still image without WebGL and on weak phones. */
  quality?: 'auto' | 'full' | 'still';
  onTouch?: () => void;
  onReady?: (mode: 'scene' | 'still') => void;
  /** Read by a screen reader. Default: "Stojak TAPI z kodem QR lokalu …". */
  alt?: string;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<Stand3DHandle>;
}

/** Fetches the 3D code ahead of time, for example when the sheet with the stand starts to open. */
export const preloadStand = () => import('./scene').then(() => undefined);

/** The green of TAPI in every world: the stand is a thing on a table, not a part of the interface. */
const BRAND = ACCENTS.las.hex;
const MAX_PIXEL_RATIO = 2;
/** Once a phone has proved too slow, the next stands of this session start as pictures. */
let tooSlow = false;

function weakDevice(): boolean {
  if (tooSlow) return true;
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  if ((deviceMemory ?? 8) <= 2 || (hardwareConcurrency || 8) <= 2) return true;
  // The same question three.js will ask, but a context drawn by the processor counts as none.
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !gl;
}

export function Stand3D({
  venue,
  payload,
  lang = 'pl',
  color = 'black',
  finish = 'matte',
  accent,
  caption = '',
  hint,
  logo,
  displayFont,
  textFont,
  autoplay = 'turn',
  interactive = true,
  paused = false,
  reducedMotion = false,
  quality = 'auto',
  onTouch,
  onReady,
  alt,
  className,
  style,
  ref,
}: Stand3DProps) {
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<StandScene | null>(null);
  const [mode, setMode] = useState<'waiting' | 'scene' | 'still'>('waiting');
  const [still, setStill] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);
  const [print, setPrint] = useState<StandPrint | null>(null);
  const [attempt, setAttempt] = useState(0);
  const systemReduced = useSystemReducedMotion();
  const calm = reducedMotion || systemReduced;
  const { now: seen, lately } = useOnScreen(root);
  const live = seen && !paused;
  const latest = useRef({ autoplay, calm, finish, live, onTouch, onReady, print });

  // Colours and fonts may come from the theme, so they are read from the page after every render.
  useEffect(() => {
    if (!root.current) return;
    const theme = getComputedStyle(root.current);
    const value = (name: string) => theme.getPropertyValue(name).trim();
    const next: StandPrint = {
      venue,
      payload,
      color,
      caption,
      hint: hint ?? copy[lang].hint,
      accent: accent ?? (value('--stand-accent') || BRAND),
      displayFont: displayFont ?? value('--font-head'),
      textFont: textFont ?? value('--font-text'),
      ...(logo && { logo }),
    };
    setPrint((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  });

  useEffect(() => {
    latest.current = { autoplay, calm, finish, live, onTouch, onReady, print };
  });

  // The picture is there at once and stays under the scene until its first frame.
  useEffect(() => {
    if (!print) return;
    let current = true;
    standStill(print).then(
      (url) => current && setStill(url),
      (error: unknown) => console.error('Stand3D: still image', error),
    );
    return () => {
      current = false;
    };
  }, [print]);

  const wantsScene = quality !== 'still';
  // Out of sight for a few seconds: the scene is let go and the picture stands in for it.
  const mayStart = wantsScene && lately;

  useEffect(() => {
    const host = root.current;
    if (!mayStart || !host) return;
    if (quality === 'auto' && weakDevice()) {
      setMode('still');
      return;
    }
    const start = (): (() => void) => {
      let made: StandScene | null = null;
      let gone = false;
      // A canvas of its own for every start: a context given back never works again on the same one.
      const canvas = document.createElement('canvas');
      canvas.className = 'stand3d-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      host.append(canvas);

      const giveUp = () => {
        canvas.remove();
        made?.dispose();
        if (scene.current === made) scene.current = null;
        if (!gone) setMode('still');
      };
      const watcher = new ResizeObserver(() => {
        made?.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1);
      });

      void (async () => {
        try {
          const { createScene } = await import('./scene');
          if (gone) return;
          const now = latest.current;
          made = createScene({
            canvas,
            autoplay: now.autoplay,
            reducedMotion: now.calm,
            maxPixelRatio: MAX_PIXEL_RATIO,
            onLost: () => {
              if (gone) return;
              if (attempt >= 2) return giveUp();
              // Phones take the context away in the background; a fresh one is a second try, not a crash.
              setMode('waiting');
              setAttempt(attempt + 1);
            },
            onTooSlow: () => {
              tooSlow = true;
              giveUp();
            },
          });
          made.setFinish(now.finish);
          made.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1);
          watcher.observe(canvas);
          made.setPaused(!now.live);
          if (now.print) await made.setPrint(now.print);
          if (gone) return;
          scene.current = made;
          // Whatever changed while the first print was being drawn.
          const after = latest.current;
          if (after.print && after.print !== now.print) void made.setPrint(after.print);
          made.setPaused(!after.live);
          made.setAutoplay(after.autoplay);
          made.setReducedMotion(after.calm);
          made.setFinish(after.finish);
          setMode('scene');
        } catch (error) {
          console.error('Stand3D: scene', error);
          giveUp();
        }
      })();

      return () => {
        gone = true;
        watcher.disconnect();
        made?.dispose();
        if (scene.current === made) scene.current = null;
        canvas.remove();
      };
    };
    let stop: (() => void) | null = null;
    return holdGl({
      take() {
        stop = start();
      },
      drop() {
        stop?.();
        stop = null;
        setMode('waiting');
      },
    });
  }, [mayStart, quality, attempt]);

  useEffect(() => {
    if (!wantsScene) setMode('still');
  }, [wantsScene]);
  useEffect(() => {
    if (print) scene.current?.setPrint(print).catch((error: unknown) => console.error('Stand3D: label', error));
  }, [print]);
  useEffect(() => scene.current?.setFinish(finish), [finish]);
  useEffect(() => scene.current?.setAutoplay(autoplay), [autoplay]);
  useEffect(() => scene.current?.setReducedMotion(calm), [calm]);
  useEffect(() => scene.current?.setPaused(!live), [live]);
  useEffect(() => {
    if (mode === 'scene' || (mode === 'still' && still)) latest.current.onReady?.(mode);
  }, [mode, still]);

  useImperativeHandle(
    ref,
    () => ({
      async tap() {
        const touched = () => latest.current.onTouch?.();
        if (scene.current) return scene.current.tap(touched);
        if (!root.current?.querySelector('.stand3d-still')) return false;
        // The picture cannot move, but the ring can still answer the touch.
        setPulse((count) => count + 1);
        touched();
        return true;
      },
      faceFront() {
        scene.current?.spin.faceFront();
        scene.current?.wake();
      },
      stats: () => scene.current?.stats() ?? null,
    }),
    [],
  );

  const gestures = useGestures(scene);
  const label = alt ?? copy[lang].alt(venue);
  const turns = interactive && mode === 'scene';
  const classes = useMemo(() => ['stand3d', className].filter(Boolean).join(' '), [className]);

  return (
    <div
      ref={root}
      className={classes}
      style={{ '--stand-brand': BRAND, ...style } as CSSProperties}
      role="img"
      aria-label={label}
      data-mode={mode}
      data-turns={turns || undefined}
      {...(turns && { ...gestures, tabIndex: 0, 'aria-description': copy[lang].how })}
    >
      <div className="stand3d-square">
        {still && <img className="stand3d-still" src={still} alt="" draggable={false} />}
        {pulse > 0 && <i key={pulse} className="stand3d-pulse" />}
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────── gestures ─── */

const TAP_SLOP = 10;
const DOUBLE_TAP_MS = 320;

function useGestures(scene: { readonly current: StandScene | null }) {
  const finger = useRef<{ id: number; x: number; y: number; far: number } | null>(null);
  const lastTap = useRef({ at: -Infinity, x: 0, y: 0 });

  return useMemo(() => {
    const down = (event: PointerEvent<HTMLElement>) => {
      const stand = scene.current;
      if (!stand || stand.busy || !event.isPrimary || event.button !== 0) return;
      finger.current = { id: event.pointerId, x: event.clientX, y: event.clientY, far: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
      stand.spin.grab(event.timeStamp);
      stand.wake();
    };
    const move = (event: PointerEvent<HTMLElement>) => {
      const held = finger.current;
      const stand = scene.current;
      if (!held || !stand || held.id !== event.pointerId) return;
      const dx = event.clientX - held.x;
      const dy = event.clientY - held.y;
      held.x = event.clientX;
      held.y = event.clientY;
      held.far += Math.hypot(dx, dy);
      stand.spin.drag(dx, dy, event.timeStamp);
    };
    const up = (event: PointerEvent<HTMLElement>) => {
      const held = finger.current;
      const stand = scene.current;
      if (!held || held.id !== event.pointerId) return;
      finger.current = null;
      if (!stand) return;
      stand.spin.release(event.timeStamp);
      if (event.type === 'pointerup' && held.far < TAP_SLOP) {
        const { at, x, y } = lastTap.current;
        const twice = event.timeStamp - at < DOUBLE_TAP_MS && Math.hypot(event.clientX - x, event.clientY - y) < 30;
        lastTap.current = { at: twice ? -Infinity : event.timeStamp, x: event.clientX, y: event.clientY };
        if (twice) stand.spin.faceFront();
      }
      stand.wake();
    };
    const key = (event: KeyboardEvent<HTMLElement>) => {
      const stand = scene.current;
      if (!stand || stand.busy) return;
      const step = 0.35;
      if (event.key === 'ArrowLeft') stand.spin.nudge(-step, 0);
      else if (event.key === 'ArrowRight') stand.spin.nudge(step, 0);
      else if (event.key === 'ArrowUp') stand.spin.nudge(0, -step / 2);
      else if (event.key === 'ArrowDown') stand.spin.nudge(0, step / 2);
      else if (event.key === 'Home') stand.spin.faceFront();
      else return;
      event.preventDefault();
      stand.wake();
    };
    return { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: key };
  }, [scene]);
}

/* ─────────────────────────────────────────────────────────────── the page ─── */

function useSystemReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}
