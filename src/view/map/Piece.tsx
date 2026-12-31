/**
 * A strip of the map inside a page that unfolds to the whole screen under the finger, frame by frame, and folds back. There is one
 * map all the time, laid out for the whole screen: closed, one sees it through a window as high as the strip. Unfolding only
 * opens the window and slides the map to its place, so nothing is measured or drawn again on the way.
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import type { LatLng } from '../api/contract';
import { feel } from '../feel/feel';
import { Icon } from '../kit/icons';
import { clamp, lerp, onDraw, smooth, Spring, SPRINGS, wake } from '../motion';
import { cityOf, KRAKOW } from './cities';
import { CityMap } from './CityMap';
import { copy } from './copy';
import { tilesOf, toLatLng } from './geo';
import './piece.css';
import { PIN_ATTRIBUTE, type CityMapHandle, type CityMapProps, type Padding } from './types';

export type PieceStage = 'shut' | 'moving' | 'full';
/** Spread it on anything a finger may pull to fold or unfold the map: the handle of a list, a heading. */
export interface PieceGrip {
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
  style: { touchAction: 'none' };
}
export interface PieceHandle {
  /** 0 a strip, 1 the whole screen. Read it in `onDraw` to move what belongs to the same movement. */
  readonly open: Spring;
  unfold(): void;
  fold(): void;
  /** At once, without a movement: a screen that takes the full map over, or gives it back. */
  put(open: boolean): void;
  readonly grip: PieceGrip;
  readonly map: CityMapHandle | null;
}

export interface MapPieceProps extends Omit<CityMapProps, 'ref' | 'live' | 'fixed' | 'padding' | 'className' | 'style' | 'picker' | 'soft'> {
  ref?: Ref<PieceHandle>;
  className?: string;
  /** The strip, px. */
  height: number;
  /** Where the chosen place stands, px from the top of the strip. Default: in the middle. */
  tip?: number;
  /** What lies on the map when it is full: the header, the bar, a list. The chosen place stands in the middle of the rest. */
  full?: Partial<Padding>;
  /** Corners of the strip, px: top left, top right, bottom right, bottom left. */
  corners?: readonly [number, number, number, number];
  /** `false`: whoever moves the map with a carousel calls `map.look()` himself. Default: it goes to `selectedId` alone. */
  follow?: boolean;
  /** The round button that unfolds and folds. Default true. */
  button?: boolean;
  /** Behind something else: shut it is a soft picture of the town, and it comes out sharp as it opens. How faint it is, says the opacity of `.tmap`. */
  soft?: boolean;
  /** Who gets a swipe up on the strip. `page`: the page scrolls on, and the map unfolds by a touch or by its `grip`. Default `map`. */
  swipe?: 'map' | 'page';
  onStage?(stage: PieceStage): void;
  /** Somebody else has the full map: a touch asks for it and nothing unfolds here. */
  onAsk?(): void;
  /** On the map, laid out for the whole screen; the window uncovers it as it opens. */
  children?: ReactNode | ((piece: PieceHandle) => ReactNode);
}

const GLIDE_MS = 420;
/** Past this part of the way it goes on by itself. */
const ENOUGH = 0.24;
/** Where a throw would come to rest, s. */
const THROW = 0.14;
/** A strip near the top of the screen still needs a real pull, px. */
const REACH = 170;
const SLOP = { touch: 4, mouse: 5 };
const TAP = 9;
const BUTTON = 44;

const NO_PADDING: Partial<Padding> = {};
const ROUND = [28, 28, 28, 28] as const;

/** The nearest box that scrolls; the full map covers it. */
function frameOf(el: HTMLElement): HTMLElement {
  for (let up = el.parentElement; up; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowY)) return up;
  return document.documentElement;
}

export function MapPiece({ ref, className = '', height, tip = height / 2, full = NO_PADDING, corners = ROUND, follow = true, button = true, soft = false, swipe = 'map', onStage, onAsk, children, ...map }: MapPieceProps) {
  const { locale = 'pl', pins, selectedId, town } = map;
  const words = copy[locale];
  const slot = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const credit = useRef<HTMLSpanElement>(null);
  const [open] = useState(() => new Spring(0, SPRINGS.grow));
  const [stage, setStage] = useState<PieceStage>('shut');
  const [frame, setFrame] = useState<{ el: HTMLElement; width: number; height: number; slot: number } | null>(null);
  const city = useRef<CityMapHandle | null>(null);
  /** Where the strip lies in the frame; read when the map starts to move, the page does not scroll until it is shut. */
  const at = useRef({ x: 0, y: 0 });

  const { top = 0, right = 0, bottom = 0, left = 0 } = full;
  const padding = useMemo(() => ({ top, right, bottom, left }), [top, right, bottom, left]);
  const latest = useRef({ onStage, onAsk });
  useLayoutEffect(() => {
    latest.current = { onStage, onAsk };
  });

  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) return;
    const box = frameOf(el);
    const measure = () => setFrame((was) => {
      const now = { el: box, width: box.clientWidth, height: box.clientHeight, slot: el.clientWidth };
      return was && was.width === now.width && was.height === now.height && was.slot === now.slot ? was : now;
    });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const locate = useCallback(() => {
    if (!slot.current || !frame) return;
    const [a, b] = [slot.current.getBoundingClientRect(), frame.el === document.documentElement ? { left: 0, top: 0 } : frame.el.getBoundingClientRect()];
    at.current = { x: a.left - b.left, y: a.top - b.top };
  }, [frame]);

  /* ── the window ── */

  const draw = useCallback(() => {
    const el = layer.current;
    if (!el || !frame) return;
    const p = clamp(open.p, 0, 1);
    const { width, height: tall, slot: wide } = frame;
    // In the middle of what stays free when the map is full.
    const [mx, my] = [(left + width - right) / 2, (top + tall - bottom) / 2];
    const x = lerp(wide / 2 - mx, -at.current.x, p);
    const y = lerp(tip - my, -at.current.y, p);
    const [t, r, b, l] = [my - tip, width - mx - wide / 2, tall - my + tip - height, mx - wide / 2].map((inset) => inset * (1 - p)) as [number, number, number, number];
    el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    el.style.clipPath = p === 1 ? 'none' : `inset(${t.toFixed(2)}px ${r.toFixed(2)}px ${b.toFixed(2)}px ${l.toFixed(2)}px round ${corners.map((c) => `${(c * (1 - p)).toFixed(1)}px`).join(' ')})`;
    if (knob.current) knob.current.style.transform = `translate3d(${lerp(mx + wide / 2 - BUTTON - 10, width - right - BUTTON - 14, p)}px,${lerp(my - tip + 10, top + 12, p)}px,0) rotate(${180 * p}deg)`;
    if (credit.current) {
      credit.current.style.transform = `translate3d(${mx - wide / 2 + 12}px,${my - tip + height - 26}px,0)`;
      credit.current.style.opacity = String(1 - smooth(p, 0, 0.3));
    }
    if (soft) city.current?.soften(1 - smooth(p, 0, 0.5));
    const next: PieceStage = p === 0 && open.t === 0 && open.still ? 'shut' : p > 0.995 && open.t === 1 ? 'full' : 'moving';
    setStage((was) => (was === next ? was : next));
  }, [open, frame, height, tip, top, right, bottom, left, corners, soft]);
  useLayoutEffect(draw);
  useEffect(() => onDraw(draw), [draw]);

  const told = useRef<PieceStage>('shut');
  useEffect(() => {
    if (told.current === stage) return;
    told.current = stage;
    latest.current.onStage?.(stage);
  }, [stage]);
  // The live map starts when the movement is over, and stays on top until the strip is shut; a soft one only the kept map can draw.
  const [live, setLive] = useState(false);
  if (live ? stage === 'shut' || (soft && stage === 'moving') : stage === 'full') setLive(!live);
  // The page stays where it is while the map lies over it.
  const shut = stage === 'shut';
  useLayoutEffect(() => {
    if (shut || !frame) return;
    const { style } = frame.el;
    const was = style.overflowY;
    style.overflowY = 'hidden';
    return () => {
      style.overflowY = was;
    };
  }, [shut, frame]);

  /* ── the finger ── */

  const pull = useRef<'pull' | 'pan' | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  const go = useCallback((target: 0 | 1, velocity?: number) => {
    if (open.p === 0) locate();
    if (open.t !== target || open.p !== target) feel(target ? 'rosnie' : 'cofnij');
    open.tune(target ? SPRINGS.grow : SPRINGS.shrink).to(target, velocity);
    wake();
  }, [open, locate]);

  /** `all`: from the first pixel in any direction; otherwise a pull down on the strip scrolls the page, with `swipe="page"` also a pull up. */
  const touch = useCallback((event: ReactPointerEvent<HTMLElement>, all: boolean) => {
    if (event.button || cancel.current) return;
    const { pointerId, clientX: x0, clientY: y0, pointerType } = event;
    const onPin = event.target instanceof Element && event.target.closest(`[${PIN_ATTRIBUTE}], button, a`);
    const caught = !open.still;
    const goal = open.t;
    // A finger holds it wherever it is.
    if (caught) open.set(open.p);
    let from = open.p;
    let [bx, by] = [x0, y0];
    let start: { x: number; y: number; tile: number; zoom: number } | null = null;
    const marks: { y: number; t: number }[] = [];
    const reach = () => Math.max(REACH, at.current.y);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const [dx, dy] = [e.clientX - x0, e.clientY - y0];
      if (!pull.current) {
        const far = Math.hypot(dx, dy);
        const slop = pointerType === 'mouse' ? SLOP.mouse : SLOP.touch;
        if (far < slop) return;
        const sideways = Math.abs(dx) > Math.abs(dy);
        if (all || caught) pull.current = 'pull';
        else if (sideways) pull.current = 'pan';
        else if (dy < 0 && swipe === 'map') pull.current = 'pull';
        else return stop();
        if (from === 0) locate();
        // Under the finger from where the pull began, not from where the phone has told about it.
        [bx, by] = [x0 + (dx * slop) / far, y0 + (dy * slop) / far];
        from = open.p;
        const here = city.current;
        if (pull.current === 'pan' && here) start = { ...tilesOf(here.center()), tile: 512 * 2 ** (here.zoom() - 14), zoom: here.zoom() };
      }
      marks.push({ y: e.clientY, t: e.timeStamp });
      while (marks.length > 2 && e.timeStamp - (marks[0]?.t ?? 0) > 80) marks.shift();
      if (pull.current === 'pull') {
        open.set(clamp(from - (e.clientY - by) / reach(), 0, 1));
      } else if (start) {
        const { x, y } = start;
        city.current?.look({ ...toLatLng({ x: x - (e.clientX - bx) / start.tile, y: y - (e.clientY - by) / start.tile }), zoom: start.zoom });
      }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const was = pull.current;
      const small = Math.hypot(e.clientX - x0, e.clientY - y0) < TAP;
      stop();
      if (was === 'pan') {
        city.current?.look(null);
        if (!small) swallow();
        return;
      }
      if (e.type === 'pointercancel') return go(goal > 0.5 ? 1 : 0);
      if (!was || small) {
        // A touch that is not for a pin unfolds the strip; one that caught it on the way lets it go on.
        if (caught) return go(goal > 0.5 ? 1 : 0);
        if (!all && !onPin && open.t === 0) return latest.current.onAsk ? latest.current.onAsk() : go(1);
        else if (was) go(from > 0.5 ? 1 : 0);
        return;
      }
      swallow();
      const [first, last] = [marks[0], marks.at(-1)];
      const s = first && last && e.timeStamp - last.t < 80 ? (last.t - first.t) / 1000 : 0;
      const velocity = s > 0.008 && first && last ? -(last.y - first.y) / s / reach() : 0;
      const rest = open.p + velocity * THROW;
      go(goal > 0.5 ? (rest > 1 - ENOUGH ? 1 : 0) : rest > ENOUGH ? 1 : 0, velocity);
    };
    const stop = () => {
      cancel.current = null;
      pull.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    cancel.current = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }, [open, go, locate, swipe]);

  // `touch-action` cannot say "scroll down but not up" in every browser: the first move decides here.
  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const hold = (event: TouchEvent) => pull.current && event.cancelable && event.preventDefault();
    el.addEventListener('touchmove', hold, { passive: false });
    return () => el.removeEventListener('touchmove', hold);
  }, []);

  const handle = useMemo<PieceHandle>(() => ({
    open,
    unfold: () => go(1),
    fold: () => go(0),
    put(to) {
      locate();
      open.set(to ? 1 : 0);
    },
    grip: { onPointerDown: (event) => touch(event, true), style: { touchAction: 'none' } },
    get map() {
      return city.current;
    },
  }), [open, go, locate, touch]);
  useImperativeHandle(ref, () => handle, [handle]);

  /* ── the chosen place ── */

  const chosen = selectedId ? pins?.find(({ id }) => id === selectedId) : undefined;
  const home = map.city ?? (town ? cityOf(town) : KRAKOW);
  const [first] = useState<LatLng & { zoom?: number }>(() => map.start ?? { ...(chosen ?? home.center), zoom: Math.max(home.zoom, 15) });
  const gone = useRef<string | null>(chosen?.id ?? null);
  useEffect(() => {
    if (!follow || !chosen || gone.current === chosen.id) return;
    gone.current = chosen.id;
    const here = city.current;
    void here?.flyTo(chosen, { zoom: here.zoom(), ms: GLIDE_MS });
  }, [follow, chosen]);

  return (
    <div ref={slot} className={`tmap-piece ${className}`} style={{ height }} data-stage={stage} data-own-drag="">
      <div ref={layer} className="tmap-piece-layer" style={frame ? { width: frame.width, height: frame.height } : undefined} onPointerDown={stage === 'full' ? undefined : (event) => touch(event, false)}>
        {frame ? <CityMap {...map} ref={city} start={first} padding={padding} live={live} soft={soft} fixed={stage !== 'full'} /> : null}
        {typeof children === 'function' ? children(handle) : children}
        <span ref={credit} className="tmap-piece-credit">© OpenStreetMap</span>
        {button ? (
          <button ref={knob} type="button" className="tmap-piece-button" aria-label={shut ? words.unfold : words.fold} aria-expanded={!shut} onClick={() => go(open.t ? 0 : 1)}>
            <Icon name="up" size={20} weight={2.6} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** The click that ends a pull is not a touch. */
function swallow(): void {
  const stop = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60);
}
