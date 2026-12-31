/**
 * A thumb that slides up or down along an edge of the map. Nothing lies on the map for it: a touch, a push sideways, two fingers and
 * the way back stay whose they were, and only a finger that has begun at the very edge and goes up or down is taken from the map.
 */
import { Speed } from '../../motion/gestures';

/** Which edge: left or right. */
export type Side = -1 | 1;
export interface EdgeHandlers {
  /** `y` on the screen; `dy` what the thumb has gone already. `false`: not now, the map keeps it. */
  onStart(side: Side, at: { y: number; dy: number }): boolean;
  onMove(dy: number): void;
  /** px/s, down is more. */
  onEnd(vy: number): void;
  /** A finger on the map anywhere: whoever still moves the map by himself lets it go. */
  onTouch(): void;
}

/** A thumb laid on the edge of a phone has its middle within this, px. */
const EDGE = 28;
/** The map itself waits for as much before it goes, px. */
const SLOP = 6;

export function watchEdges(box: HTMLElement, handlers: EdgeHandlers): () => void {
  /** Forgets the finger that is being watched. */
  let end: (() => void) | null = null;
  let held = false;
  const down = (event: PointerEvent) => {
    // Two fingers want to pinch; the one that already has the wheel keeps it, and the other one does nothing.
    if (held && !event.isPrimary) return event.stopPropagation();
    end?.();
    if (!event.isPrimary) return;
    if (event.button || !(event.target instanceof Element) || !event.target.closest('.tmap')) return;
    const { target, pointerId, pointerType, clientX: x0, clientY: y0 } = event;
    const { left, right } = box.getBoundingClientRect();
    const side: Side | 0 = x0 - left < EDGE ? -1 : right - x0 < EDGE ? 1 : 0;
    if (!side) return handlers.onTouch();
    const speed = new Speed();
    speed.add(x0, y0, event.timeStamp);
    let taken = false;
    const mine = (e: Event) => e.isTrusted && (e as PointerEvent).pointerId === pointerId;
    const move = (e: PointerEvent) => {
      if (!mine(e)) return;
      speed.add(e.clientX, e.clientY, e.timeStamp);
      const [dx, dy] = [e.clientX - x0, e.clientY - y0];
      if (!taken) {
        if (Math.hypot(dx, dy) < SLOP) return;
        if (Math.abs(dy) < Math.abs(dx) || !handlers.onStart(side, { y: e.clientY, dy })) return stop();
        taken = held = true;
        letGo(target, pointerId, pointerType);
        box.setPointerCapture?.(pointerId);
      }
      e.stopPropagation();
      handlers.onMove(dy);
    };
    const up = (e: PointerEvent) => {
      if (!mine(e)) return;
      const was = taken;
      stop();
      if (!was) return;
      e.stopPropagation();
      hush();
      handlers.onEnd(e.type === 'pointercancel' ? 0 : speed.read(e.timeStamp).vy);
    };
    /** What the browser tells the map about the same finger in other words. */
    const quiet = (e: Event) => {
      if (!taken || !e.isTrusted) return;
      e.stopPropagation();
      if (e.type === 'touchmove' && e.cancelable) e.preventDefault();
    };
    const stop = () => {
      end = null;
      held = false;
      for (const type of ['pointerup', 'pointercancel'] as const) window.removeEventListener(type, up, true);
      window.removeEventListener('pointermove', move, true);
      // `touchend` comes after `pointerup`.
      setTimeout(() => {
        for (const type of SAME) window.removeEventListener(type, quiet, true);
      });
    };
    end = stop;
    window.addEventListener('pointermove', move, true);
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, up, true);
    for (const type of SAME) window.addEventListener(type, quiet, { capture: true, passive: false });
  };
  box.addEventListener('pointerdown', down, true);
  return () => {
    box.removeEventListener('pointerdown', down, true);
    end?.();
  };
}

const SAME = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousemove'] as const;

/** Whoever has heard of this finger (the map, the pin under it, the frame) hears that it has gone. */
function letGo(target: Element, pointerId: number, pointerType: string): void {
  target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId, pointerType, isPrimary: true }));
  // Not every phone lets a page make a `TouchEvent`; the map only reads which fingers are left.
  const gone = new Event('touchcancel', { bubbles: true });
  for (const name of ['touches', 'targetTouches', 'changedTouches']) Object.defineProperty(gone, name, { value: [] });
  target.dispatchEvent(gone);
}

/** The click that ends a slide is not a touch. */
function hush(): void {
  const stop = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60);
}
