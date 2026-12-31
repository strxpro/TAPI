/**
 * "Przytrzymaj, przesuń, puść": the finger that still holds goes over things and lets go on one. One gesture for the whole app.
 * The place that was held must keep the page still: `if (held) event.preventDefault()` in a `touchmove` listener that is there
 * before the finger, `{ passive: false }`.
 */
import { feel } from '../feel/feel';
import { swallowClick } from './swallow';

export interface SlideOver<K> {
  finger: number;
  /** Where it was laid, in the pixels of the window. */
  from: { x: number; y: number };
  find(x: number, y: number): K | null;
  /** It came over this one, or off everything. Its tooth has been felt already. */
  near(key: K | null): void;
  move?(x: number, y: number): void;
  /** `key` = let go on it. `gone` = it went somewhere and let go beside everything; otherwise the hand has only been taken away. */
  end(key: K | null, gone: boolean): void;
}

/** Further than this the finger has gone somewhere: letting go beside the things puts them away. */
const STILL = 14;

export function slideOver<K>({ finger, from, find, near, move, end }: SlideOver<K>): () => void {
  let now: K | null = null;
  let moved = false;
  const go = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    const { clientX: x, clientY: y } = event;
    if (!moved && Math.hypot(x - from.x, y - from.y) > STILL) moved = true;
    if (!moved) return;
    move?.(x, y);
    const key = find(x, y);
    if (key === now) return;
    now = key;
    if (key !== null) feel('przeskok');
    near(key);
  };
  const up = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    off();
    near(null);
    const lost = event.type === 'pointercancel';
    end(moved && !lost ? find(event.clientX, event.clientY) : null, moved || lost);
    // What was chosen has had its press. The browser's own, under the finger, is not one.
    swallowClick();
  };
  const off = () => {
    window.removeEventListener('pointermove', go);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
  };
  window.addEventListener('pointermove', go);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return off;
}

/** The buttons of one place as things to slide over: the one under the finger carries `data-near`. */
export function buttonsOf(place: HTMLElement | null): { find(x: number, y: number): HTMLElement | null; near(button: HTMLElement | null): void } {
  const all = [...(place?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
  return {
    find: (x, y) => all.find((one) => {
      const { left, right, top, bottom } = one.getBoundingClientRect();
      return x >= left && x < right && y >= top - 4 && y < bottom + 4;
    }) ?? null,
    near: (button) => all.forEach((one) => (one === button ? one.setAttribute('data-near', '') : one.removeAttribute('data-near'))),
  };
}
