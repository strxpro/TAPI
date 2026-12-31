/**
 * No touchable thing is mute, and each answers twice: it gives when the finger goes in and springs back when it lets go.
 * One pair of ears for the whole app, so a screen says only what is special about it: whoever has played something for
 * this touch (`feelCount`) is not talked over.
 */
import { feel, feelCount, newTouch } from './feel';

const TOUCHABLE = 'button, a[href], label, summary, [data-press], [role=button], [role=tab], [role=radio], [role=switch], [role=checkbox], [role=option], [role=menuitem]';
/** On something that scrolls, a finger that only passes is not a press. A little longer than the blocks of the kit wait themselves. */
const PASSING_MS = 64;
const SLOP = 7;

const touchable = (event: Event): Element | null => (event.target instanceof Element ? event.target.closest(TOUCHABLE) : null);
const off = (el: Element): boolean => el.matches(':disabled, [aria-disabled=true]');

/** Does anything around it move with the finger? Asked once per touch, only up to the screen. */
function scrolls(el: Element): boolean {
  for (let one = el.parentElement; one && one !== document.body; one = one.parentElement) {
    if (one.scrollHeight > one.clientHeight + 1 || one.scrollWidth > one.clientWidth + 1) {
      const { overflowX, overflowY } = getComputedStyle(one);
      if (/auto|scroll/.test(overflowX + overflowY)) return true;
    }
  }
  return false;
}

/** A finger, or what is left of its throw: later than this a list moves because the app has moved it. */
const THROWN_MS = 1600;
/** Slower than this (px/ms) it has only been laid down at the end. */
const RUNS = 0.35;

/** Lists that scroll by themselves: a tooth for every card of a row that catches, and soft on soft where a long list ends. */
function listenToLists(): void {
  const known = new WeakMap<Element, { snaps: boolean; near: number; x: number; y: number; t: number; end: boolean }>();
  let touched = -Infinity;
  const mark = (event: Event) => void (touched = event.timeStamp);
  for (const name of ['pointerdown', 'pointerup', 'pointercancel', 'touchend']) window.addEventListener(name, mark, { capture: true, passive: true });
  window.addEventListener('scroll', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLElement)) return;
    const { scrollLeft: x, scrollTop: y } = el;
    let was = known.get(el);
    if (!was || event.timeStamp - was.t > 400) known.set(el, (was = { snaps: was?.snaps ?? getComputedStyle(el).scrollSnapType.startsWith('x'), near: was?.near ?? -1, x, y, t: event.timeStamp, end: was?.end ?? false }));
    const [dx, dy, ms] = [x - was.x, y - was.y, event.timeStamp - was.t];
    [was.x, was.y, was.t] = [x, y, event.timeStamp];
    const wide = Math.abs(dx) > Math.abs(dy);
    const [room, all] = wide ? [el.clientWidth, el.scrollWidth] : [el.clientHeight, el.scrollHeight];
    const byHand = event.timeStamp - touched < THROWN_MS;
    if (was.snaps && el.childElementCount > 1) {
      const step = (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
      const near = Math.round(x / Math.max(1, step));
      if (byHand && was.near >= 0 && near !== was.near) feel('przeskok');
      was.near = near;
    }
    // Only going down or on: the beginning of a list is where it lies anyway. A list that grows at its end says nothing.
    const left = all - room - (wide ? x : y);
    const ends = left < 2 && all > room * 1.4;
    if (ends && !was.end && byHand && ms > 0 && (wide ? dx : dy) / ms > RUNS) feel('kres');
    if (ends || left > 60) was.end = ends;
  }, { capture: true, passive: true });
}

export function listenToHands(): void {
  listenToLists();
  /** What had been played when the finger, and only the finger, was felt. */
  let quiet = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let from = { id: -1, x: 0, y: 0 };
  const forget = () => clearTimeout(timer);

  // Before the handlers of the app: this is a new finger.
  window.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    newTouch();
    quiet = feelCount();
  }, true);
  // After them: who had something to say has said it.
  window.addEventListener('pointerdown', (event) => {
    forget();
    const el = touchable(event);
    if (!el || !event.isPrimary || event.button || off(el)) return;
    from = { id: event.pointerId, x: event.clientX, y: event.clientY };
    const press = () => {
      if (feelCount() !== quiet) return;
      feel('ugiecie');
      quiet = feelCount();
    };
    if (scrolls(el)) timer = setTimeout(press, PASSING_MS);
    else press();
  });
  window.addEventListener('pointermove', (event) => {
    if (event.pointerId === from.id && Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLOP) forget();
  }, { passive: true });
  window.addEventListener('pointerup', forget, true);
  window.addEventListener('pointercancel', forget, true);

  window.addEventListener('click', (event) => {
    const el = touchable(event);
    // Keys and the calls of our own code are not a finger.
    if (!el || !event.isTrusted || event.detail === 0) return;
    // The handlers have not run yet, and some of them stop the event: asked when all of them are done.
    setTimeout(() => {
      if (event.defaultPrevented || feelCount() !== quiet) return;
      feel(off(el) ? 'opor' : 'dotyk');
    });
  }, true);
}
