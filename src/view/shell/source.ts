/**
 * What was touched last. Every screen and every sheet grows out of it and goes back into it, without a word from the
 * one who opens it: `router.push('guest.menu', { venueId })` in any click is enough. A screen may still name the thing
 * itself, with `data-morph` and `morphFrom(event)`; and a big thing may say which part of it is the picture that
 * grows: `data-source` on a window inside a card.
 */
import type { Box } from '../motion/body';
import type { Rect } from './router';

export interface Source {
  id: string;
  /** In px of the window. */
  rect: Rect;
}
interface Known extends Source {
  el: WeakRef<Element>;
  at: number;
}

const TOUCHED = '[data-source], .okno, .kafel, [data-morph], button, a[href], [role=button], [role=tab], [role=option], [role=radio], [role=switch], canvas';
/** A slow server may answer after this long and the screen still comes out of the button that asked for it. */
const FRESH_MS = 6_000;
const REMEMBERS = 60;
/** A map has no elements under the finger: the pin that stood there. */
const PIN = { w: 40, h: 42 };

const known = new Map<string, Known>();
let last: Known | null = null;
let count = 0;

const rectOf = (el: Element): Rect => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return { x, y, width, height };
};

function remember(el: Element, rect: Rect): Known {
  // The same thing touched twice keeps its number: going back finds it.
  const before = [...known.values()].find((one) => one.el.deref() === el && !(el instanceof HTMLCanvasElement));
  const made: Known = { id: before?.id ?? `~${++count}`, rect, el: new WeakRef(el), at: performance.now() };
  known.delete(made.id);
  known.set(made.id, made);
  if (known.size > REMEMBERS) known.delete(known.keys().next().value ?? '');
  return made;
}

/** Listens to the whole frame. */
export function watchTouches(frame: HTMLElement): () => void {
  const stop = new AbortController();
  const options = { capture: true, passive: true, signal: stop.signal };
  const see = (target: EventTarget | null, point: { x: number; y: number } | null) => {
    const el = target instanceof Element ? target.closest(TOUCHED) : null;
    // A bare spot of the page opens nothing; what opens by itself a moment later comes from the menu.
    if (!el) return void (last = null);
    if (el instanceof HTMLCanvasElement && point) last = remember(el, { x: point.x - PIN.w / 2, y: point.y - PIN.h, width: PIN.w, height: PIN.h });
    else {
      const card = el.closest('.kafel') ?? el;
      const whole = card.querySelector('[data-source]') ?? card;
      last = remember(whole, rectOf(whole));
    }
  };
  frame.addEventListener('pointerdown', (event) => event.isPrimary && see(event.target, { x: event.clientX, y: event.clientY }), options);
  // From the keyboard there is a click and no finger.
  frame.addEventListener('click', (event) => event.detail === 0 && see(event.target, null), options);
  return () => stop.abort();
}

/** What a screen that opens now grows out of. `null`: nobody touched anything lately. */
export function lastTouched(): Source | null {
  if (!last || performance.now() - last.at > FRESH_MS) return null;
  const el = last.el.deref();
  // Scrolled since the finger came down: measured again, but only while it is still there to be seen.
  if (el?.isConnected && !(el instanceof HTMLCanvasElement)) {
    const rect = rectOf(el);
    if (rect.width > 0 && rect.height > 0) last.rect = rect;
  }
  return { id: last.id, rect: last.rect };
}
/** The thing is used up: what opens later by itself does not come out of it. */
export const forgetTouch = (): void => void (last = null);

/** The element behind an id, when it is still in this part of the document. */
export function elementOf(id: string, within: Element | null): HTMLElement | null {
  if (!id.startsWith('~')) return within?.querySelector<HTMLElement>(`[data-morph="${CSS.escape(id)}"]`) ?? null;
  const el = known.get(id)?.el.deref();
  return el instanceof HTMLElement && !(el instanceof HTMLCanvasElement) && el.isConnected && (!within || within.contains(el)) ? el : null;
}

export const boxIn = ({ x, y, width, height }: Rect, frame: DOMRect): Box => ({ x: x - frame.left, y: y - frame.top, w: width, h: height });

/** Things that are pins already: a window stays one while it grows. */
export const isPin = (el: Element | null): boolean => el !== null && el.matches('.okno, [data-pin]');
/** The colour a thing belongs to, for one that lies on a page without a paint of its own. */
export function hueOf(el: Element): number | null {
  const worn = el.matches('[data-hue]') ? el : (el.querySelector('[data-hue]') ?? el.closest('[data-hue]'));
  return worn && !worn.matches('.layer, .frame') ? Number(worn.getAttribute('data-hue')) : null;
}
/** The first real colour on the way up: the thing keeps it for the first moment of its growth. */
export function colourOf(el: Element): string | null {
  const inside = el.querySelector(':scope > .k-skin, :scope > .kafel-pane');
  for (let node: Element | null = inside ?? el; node; node = node === inside ? el : node.parentElement) {
    const { backgroundColor } = getComputedStyle(node);
    if (backgroundColor && backgroundColor !== 'transparent' && !/[,/]\s*0\)$/.test(backgroundColor)) return backgroundColor;
    if (node.matches('.layer, .sheet')) return null;
  }
  return null;
}
