/** A venue held for a moment, wherever it stands, opens what can be done with it round the finger. The rest is `guest/lokal/Quick`. */
import { lazy, Suspense, useEffect, useState, type RefObject } from 'react';
import { feel } from '../feel/feel';
import { swallowClick } from '../kit/swallow';

const load = () => import('../guest/lokal/Quick');
const Quick = lazy(load);
const HOLD_MS = 360;
/** By now it is not a tap: the finger is told that something is coming, and what comes is on its way. */
const SOON_MS = 190;
const SLOP = 8;

export interface Caught {
  venueId: string;
  box: DOMRect;
  /** What is held is a pin with a picture in it, and `box` is that pin. */
  pin?: boolean;
  x: number;
  y: number;
  /** `null` = the other button of a mouse, or a key. */
  finger: number | null;
}

/** The deck on the map, a message and everything that is pulled by hand has a hold of its own. */
const venueAt = (target: EventTarget | null): HTMLElement | null => {
  if (!(target instanceof Element) || !target.closest('button') || target.closest('[data-own-drag], [data-bubble], .tuz')) return null;
  return target.closest<HTMLElement>('[data-morph^="venue-"]');
};

/** A place that is mostly its pin lights up as a pin, not as a square round it. */
function lit(venue: HTMLElement): Pick<Caught, 'box' | 'pin'> {
  const box = venue.getBoundingClientRect();
  const pin = (venue.matches('.okno') ? venue : venue.querySelector('.okno'))?.getBoundingClientRect();
  return pin && pin.width > box.width * 0.8 && pin.height > box.height * 0.7 ? { box: pin, pin: true } : { box };
}

export default function HeldVenue({ frame }: { frame: RefObject<HTMLElement | null> }) {
  const [caught, setCaught] = useState<Caught | null>(null);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let finger: { id: number; x: number; y: number; target: Element; held: boolean } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const drop = () => {
      clearTimeout(timer);
      finger = null;
    };
    const show = (venue: HTMLElement, x: number, y: number, id: number | null) => setCaught({ venueId: venue.dataset.morph!.slice('venue-'.length), ...lit(venue), x, y, finger: id });
    const down = (event: PointerEvent) => {
      drop();
      const venue = venueAt(event.target);
      if (!venue || !event.isPrimary || event.button) return;
      const { pointerId, clientX: x, clientY: y } = event;
      const mine = (finger = { id: pointerId, x, y, target: event.target as Element, held: false });
      timer = setTimeout(() => {
        feel('szept');
        void load().catch(() => {});
        timer = setTimeout(() => {
          // Whoever has been following this finger lets go of it: from now on it only chooses.
          mine.target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId, clientX: x, clientY: y }));
          finger = { ...mine, held: true };
          feel('zatrzask');
          show(venue, x, y, pointerId);
        }, HOLD_MS - SOON_MS);
      }, SOON_MS);
    };
    const move = (event: PointerEvent) => {
      if (finger && !finger.held && event.pointerId === finger.id && Math.hypot(event.clientX - finger.x, event.clientY - finger.y) > SLOP) drop();
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      // It goes up over the row it has held: that is not a tap on it.
      if (finger.held) swallowClick();
      drop();
    };
    const still = (event: TouchEvent) => void (finger?.held && event.cancelable && event.preventDefault());
    const menu = (event: MouseEvent) => {
      const venue = venueAt(event.target);
      if (!venue) return;
      event.preventDefault();
      if (!finger) show(venue, event.clientX, event.clientY, null);
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('touchmove', still, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => {
      drop();
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('touchmove', still);
      el.removeEventListener('contextmenu', menu);
    };
  }, [frame]);
  return caught && frame.current ? <Suspense fallback={null}><Quick caught={caught} room={frame.current} onClose={() => setCaught(null)} /></Suspense> : null;
}
