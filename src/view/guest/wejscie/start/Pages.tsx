/**
 * One page at a time, side by side: the next one comes from the right over the last, and a finger drawn to the right brings the last
 * one back, as far as it is drawn. Only `transform` moves, and only these two pages are there while it does.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { swallowClick } from '../../../kit/swallow';
import { clamp, onDraw, Speed, Spring } from '../../../motion';
import { barwa } from '../../../theme';

const SLIDE = { k: 210, c: 29 };
/** How far the page under it gives way, in widths. */
const GIVE = 0.3;
const SLOP = 10;
/** So near that nobody sees the rest. */
const THERE = 0.002;
/** A finger that begins here means the page, whatever lies under it, px. */
const EDGE = 24;
/** Let go beyond this part of the width, or faster than this (widths a second), the last page comes back. */
const ENOUGH = 0.34;
const FAST = 1.1;
/** One finger, one pager: the inner one first, and what it does not want goes to the one around it. */
const taken = new WeakSet<Event>();

const Front = createContext(true);
/** Is this page the one in front? One that only looks out from under it must not take the cursor. */
export const useInFront = (): boolean => useContext(Front);

interface Stand<N extends string> {
  /** The page that counts. */
  at: N;
  over: N;
  under: N | null;
}
export interface PagesState<N extends string> extends Stand<N> {
  box: RefObject<HTMLDivElement | null>;
  /** On, from the right. */
  go(to: N): void;
  /** Back to the one before: it was there all the time, to the left. */
  back(to: N): void;
  /** At once: for a page in the colour of what already covers the screen. */
  swap(to: N): void;
}
interface Inner<N extends string> extends PagesState<N> {
  q: Spring;
  layers: Map<N, HTMLElement>;
  setStand(next: Stand<N>): void;
}

export function usePages<N extends string>(first: () => N): PagesState<N> {
  const box = useRef<HTMLDivElement>(null);
  const [stand, setStand] = useState<Stand<N>>(() => { const at = first(); return { at, over: at, under: null }; });
  /** How far the upper page is pushed to the right, in widths. */
  const q = useRef(new Spring(0, SLIDE)).current;
  const layers = useRef(new Map<N, HTMLElement>()).current;
  const now = useRef(stand);
  now.current = stand;
  const swap = useCallback((to: N) => { q.set(0); setStand({ at: to, over: to, under: null }); }, [q]);
  const go = useCallback((to: N) => {
    const { at } = now.current;
    if (to === at) return;
    q.set(1);
    setStand({ at: to, over: to, under: at });
    q.to(0);
  }, [q]);
  const back = useCallback((to: N) => {
    const { at, over, under } = now.current;
    if (to === at) return;
    // Under a finger it is on its way already.
    if (over !== at || under !== to) q.set(0);
    setStand({ at: to, over: at, under: to });
    q.to(1);
  }, [q]);
  return useMemo(() => ({ ...stand, box, go, back, swap, q, layers, setStand }) as Inner<N>, [stand, go, back, swap, q, layers]);
}

export interface PagesProps<N extends string> {
  pages: PagesState<N>;
  hue(step: N): number;
  /** Something lies over all of them. */
  asleep?: boolean;
  /** What a finger finds to the left of a page. `null`: nothing here, ask the pager around this one; `false`: there is no way back. */
  before?(step: N): N | null | false;
  /** The finger has brought it back. The owner says `back()` there, after whatever has to be forgotten. */
  onBack?(): void;
  children(step: N): ReactNode;
}
export function Pages<N extends string>({ pages, hue, asleep = false, before, onBack, children }: PagesProps<N>) {
  const { at, over, under, box, q, layers, setStand } = pages as Inner<N>;
  const last = useRef({ at, over, under, before, onBack });
  last.current = { at, over, under, before, onBack };
  const finger = useRef(false);

  useLayoutEffect(() => {
    const draw = () => {
      const now = last.current;
      const [top, low] = [layers.get(now.over), now.under === null ? null : layers.get(now.under)];
      const p = clamp(q.p, 0, 1);
      const moving = low !== null && low !== undefined;
      if (moving && !finger.current && Math.abs(q.p - q.t) < THERE) {
        q.set(0);
        for (const layer of layers.values()) { layer.style.transform = ''; layer.style.willChange = ''; }
        return setStand({ at: now.at, over: now.at, under: null });
      }
      if (!moving) return;
      for (const [layer, x] of [[top, p], [low, -GIVE * (1 - p)]] as const) {
        if (!layer) continue;
        layer.style.willChange = 'transform';
        layer.style.transform = `translate3d(${(x * 100).toFixed(3)}%,0,0)`;
      }
    };
    draw();
    return onDraw(draw);
  }, [q, layers, setStand, over, under]);

  const drag = (event: ReactPointerEvent<HTMLElement>) => {
    const { at: here, under: busy, before: find } = last.current;
    const prev = find?.(here) ?? null;
    if (event.button || !event.isPrimary || taken.has(event.nativeEvent)) return;
    const waits = asleep || busy !== null || prev === false;
    if (prev === null && !waits) return;
    const target = event.target as HTMLElement;
    if (event.clientX > EDGE && target.closest('[data-own-drag], input, textarea')) return;
    taken.add(event.nativeEvent);
    if (waits || !prev) return;
    const { pointerId: id, clientX: x0, clientY: y0 } = event;
    const wide = box.current?.clientWidth || 1;
    const speed = new Speed();
    let on = false;
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      const [dx, dy] = [now.clientX - x0, now.clientY - y0];
      if (!on) {
        if (Math.hypot(dx, dy) < SLOP) return;
        if (dx < Math.abs(dy) * 1.2) return off();
        on = true;
        finger.current = true;
        (document.activeElement as HTMLElement | null)?.blur?.();
        setStand({ at: here, over: here, under: prev });
      }
      speed.add(now.clientX, now.clientY, now.timeStamp);
      q.set(clamp((dx - SLOP) / wide, 0, 1));
    };
    const off = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      off();
      if (!on) return;
      finger.current = false;
      swallowClick();
      const v = speed.read(now.timeStamp).vx / wide;
      if (now.type === 'pointerup' && (v > FAST || (q.p > ENOUGH && v > -FAST / 2))) {
        last.current.onBack?.();
        q.to(1, Math.max(v, 0));
      } else q.to(0, Math.min(v, 0));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const shown = under === null ? [at] : [under, over];
  return shown.map((step) => (
    <div key={step} ref={(el) => { if (el) layers.set(step, el); else layers.delete(step); }} className="ws-layer" data-over={step === over || undefined} onPointerDown={step === at ? drag : undefined} inert={step !== at || asleep}
      // Where it begins, before the first frame has been drawn: a new page is still outside.
      style={under === null ? undefined : { transform: `translate3d(${(step === over ? q.p : -GIVE * (1 - q.p)) * 100}%,0,0)` }}>
      <div className="ws-paint" {...barwa(hue(step))} data-step={step}><Front.Provider value={step === at && under !== step}>{children(step)}</Front.Provider></div>
    </div>
  ));
}
