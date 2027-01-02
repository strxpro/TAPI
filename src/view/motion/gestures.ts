/** Fingers, as React hooks. Pointer events only; what they move is up to the caller. */
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface DragMove {
  /** From where the finger touched. */
  dx: number;
  dy: number;
  x: number;
  y: number;
}
export interface DragHandlers {
  /** The finger has moved far enough to mean it. Return false to leave the gesture to somebody else. */
  onStart?(at: DragMove): boolean | void;
  onMove(at: DragMove): void;
  /** Speed in px/s. `cancelled`: the system took the finger away. */
  onEnd(at: DragMove & { vx: number; vy: number; cancelled: boolean }): void;
}

/** Speed over the last 80 ms: one late event must not decide about a throw. */
export class Speed {
  #points: { x: number; y: number; t: number }[] = [];
  add(x: number, y: number, t: number): void {
    this.#points.push({ x, y, t });
    while (this.#points.length > 2 && t - (this.#points[0]?.t ?? t) > 80) this.#points.shift();
  }
  read(now: number): { vx: number; vy: number } {
    const first = this.#points[0];
    const last = this.#points.at(-1);
    if (!first || !last || last.t - first.t < 8 || now - last.t > 80) return { vx: 0, vy: 0 };
    const s = (last.t - first.t) / 1000;
    return { vx: (last.x - first.x) / s, vy: (last.y - first.y) / s };
  }
}

/** The click that ends a drag is not a tap. A finger put down again is: its click counts, however soon it comes. */
function swallowClick(): void {
  const stop = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    off();
  };
  const off = () => {
    clearTimeout(timer);
    window.removeEventListener('click', stop, { capture: true });
    window.removeEventListener('pointerdown', off, { capture: true });
  };
  const timer = setTimeout(off, 60);
  window.addEventListener('click', stop, { capture: true });
  window.addEventListener('pointerdown', off, { capture: true });
}

/**
 * `const drag = useDrag({ axis: 'x', onMove, onEnd })`, then `<div {...drag}>`. With an axis the other
 * direction still scrolls the page (the style is included).
 */
export function useDrag(options: DragHandlers & { axis?: 'x' | 'y' | 'both'; slop?: number; disabled?: boolean }): {
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
  style: { touchAction: string };
} {
  const latest = useRef(options);
  latest.current = options;
  const end = useRef<(() => void) | null>(null);
  useEffect(() => () => end.current?.(), []);
  const axis = options.axis ?? 'both';
  return {
    style: { touchAction: axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none' },
    onPointerDown(event) {
      if (event.button || end.current || latest.current.disabled) return;
      const { pointerId, clientX: x0, clientY: y0, currentTarget: el } = event;
      const speed = new Speed();
      speed.add(x0, y0, event.timeStamp);
      let going = false;
      const at = (e: PointerEvent): DragMove => ({ dx: e.clientX - x0, dy: e.clientY - y0, x: e.clientX, y: e.clientY });
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        speed.add(e.clientX, e.clientY, e.timeStamp);
        const now = at(e);
        if (!going) {
          const { slop = 9 } = latest.current;
          const main = axis === 'x' ? Math.abs(now.dx) : axis === 'y' ? Math.abs(now.dy) : Math.hypot(now.dx, now.dy);
          const other = axis === 'x' ? Math.abs(now.dy) : axis === 'y' ? Math.abs(now.dx) : 0;
          if (other > slop && other > main) return stop();
          if (main < slop) return;
          if (latest.current.onStart?.(now) === false) return stop();
          going = true;
          el.setPointerCapture?.(pointerId);
        }
        latest.current.onMove(now);
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        const was = going;
        stop();
        if (!was) return;
        const cancelled = e.type === 'pointercancel';
        if (!cancelled) swallowClick();
        const v = cancelled ? { vx: 0, vy: 0 } : speed.read(e.timeStamp);
        latest.current.onEnd({ ...at(e), ...v, cancelled });
      };
      const stop = () => {
        end.current = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      };
      end.current = stop;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };
}

/**
 * Tells when a finger rests on the element and when it has gone, for the look only: the action itself is
 * the `click`, which the browser, a keyboard and a screen reader all know. In a scrolling list `wait` keeps
 * things calm until it is clear that the finger is not scrolling; `tapped` = it was quicker than that and has gone.
 */
export function useFinger(options: { onDown(at: { x: number; y: number; tapped: boolean }): void; onUp(): void; wait?: number; disabled?: boolean }): {
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
} {
  const latest = useRef(options);
  latest.current = options;
  const end = useRef<(() => void) | null>(null);
  useEffect(() => () => end.current?.(), []);
  return {
    onPointerDown(event) {
      if (event.button || end.current || latest.current.disabled) return;
      const inner = event.target instanceof Element ? event.target.closest('[data-press]') : null;
      if (inner && inner !== event.currentTarget && event.currentTarget.contains(inner)) return;
      const { pointerId, clientX: x, clientY: y } = event;
      let down = false;
      const press = (tapped = false) => {
        down = true;
        latest.current.onDown({ x, y, tapped });
      };
      const { wait = 0 } = latest.current;
      const timer = wait ? setTimeout(() => press(), wait) : undefined;
      if (!wait) press();
      const stop = () => {
        clearTimeout(timer);
        end.current = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (down) latest.current.onUp();
      };
      const move = (e: PointerEvent) => {
        if (e.pointerId === pointerId && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop();
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        // A tap quicker than the wait still shows that it was felt.
        if (e.type === 'pointerup' && !down) press(true);
        stop();
      };
      end.current = stop;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };
}

/** Enter and space on something that is not a <button>. */
export function pressKeys(event: { key: string; target: EventTarget; currentTarget: EventTarget & HTMLElement; preventDefault(): void; repeat?: boolean }): void {
  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  if (!event.repeat) event.currentTarget.click();
}
