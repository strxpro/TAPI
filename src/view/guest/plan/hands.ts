/**
 * Fingers on the pile of stops: hold and carry to change the order, sweep aside to swap the place.
 * Everything moves with `transform`; the order in React changes only once the block has landed.
 */
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { feel } from '../../kit';
import { calm, clamp, onDraw, onTick, Speed, Spring, SPRINGS } from '../../motion';

const LIFT_MS = 280;
/** The frame closes the screen from here. */
const EDGE = 26;
const ZONE = 76;

interface Options {
  scroller: RefObject<HTMLElement | null>;
  disabled: boolean;
  onMove(from: number, to: number): void;
  /** False: the old one comes back. */
  onSwap(at: number): Promise<boolean>;
}

export function useHands(box: RefObject<HTMLElement | null>, options: Options): (event: ReactPointerEvent<HTMLElement>) => void {
  const latest = useRef(options);
  latest.current = options;
  const end = useRef<(() => void) | null>(null);
  useEffect(() => () => end.current?.(), []);

  return (event) => {
    if (event.button || end.current || latest.current.disabled || !box.current) return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-stop]') : null;
    if (!target) return;
    const all = [...box.current.querySelectorAll<HTMLElement>('[data-stop]')];
    const at = all.indexOf(target);
    const { pointerId, clientX: x0, clientY: y0 } = event;
    const speed = new Speed();
    speed.add(x0, y0, event.timeStamp);
    let mode: 'wait' | 'carry' | 'sweep' = 'wait';
    let x = x0;
    let y = y0;
    let to = at;
    let scrolled = 0;
    let far = false;
    const mine = new Spring(0, SPRINGS.recoil);
    const others = all.map(() => new Spring(0, SPRINGS.pack));
    let rests: { top: number; height: number }[] = [];
    let offs: (() => void)[] = [];

    const draw = () => {
      if (mode === 'sweep') target.style.transform = mine.p ? `translateX(${mine.p.toFixed(1)}px) rotate(${(mine.p / 90).toFixed(2)}deg)` : '';
      else if (mode === 'carry') {
        all.forEach((el, i) => {
          if (el === target) el.style.transform = `translateY(${mine.p.toFixed(1)}px) scale(${calm() ? 1 : 1.035})`;
          else el.style.transform = others[i]?.p ? `translateY(${others[i].p.toFixed(1)}px)` : '';
        });
      }
    };
    const clean = () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('touchmove', hold);
    };
    const finish = () => {
      offs.forEach((off) => off());
      offs = [];
      mine.stop();
      others.forEach((spring) => spring.stop());
      for (const el of all) el.style.transform = el.style.zIndex = '';
      box.current?.removeAttribute('data-own-drag');
      box.current?.removeAttribute('data-carry');
      end.current = null;
    };
    /** Once lifted, the browser may not take the finger away for scrolling. */
    const hold = (e: TouchEvent) => {
      if (mode !== 'wait' && e.cancelable) e.preventDefault();
    };

    const place = () => {
      mine.set(y - y0 + scrolled);
      const own = rests[at];
      if (!own) return;
      const middle = own.top + own.height / 2 + mine.p;
      let next = at;
      rests.forEach((rest, i) => {
        const centre = rest.top + rest.height / 2;
        if (i < at && middle < centre) next = Math.min(next, i);
        if (i > at && middle > centre) next = Math.max(next, i);
      });
      if (next === to) return;
      to = next;
      feel('przeskok');
      const gap = rests[1] && rests[0] ? rests[1].top - rests[0].top - rests[0].height : 0;
      others.forEach((spring, i) => {
        const shift = i > at && i <= to ? -(own.height + gap) : i < at && i >= to ? own.height + gap : 0;
        if (spring.t !== shift) spring.to(shift);
      });
    };
    const lift = () => {
      mode = 'carry';
      rests = all.map((el) => ({ top: el.offsetTop, height: el.offsetHeight }));
      target.style.zIndex = '3';
      box.current?.setAttribute('data-own-drag', '');
      box.current?.setAttribute('data-carry', '');
      feel('klocek');
      offs.push(onDraw(draw));
      // At the edge of the screen the pile goes on by itself.
      offs.push(onTick((dt) => {
        const el = latest.current.scroller.current;
        if (!el || mode !== 'carry') return;
        const view = el.getBoundingClientRect();
        const push = y < view.top + ZONE ? y - view.top - ZONE : y > view.bottom - ZONE ? y - view.bottom + ZONE : 0;
        if (!push) return;
        const before = el.scrollTop;
        el.scrollTop += clamp(push, -ZONE, ZONE) * 8 * dt;
        if (el.scrollTop === before) return;
        scrolled += el.scrollTop - before;
        place();
      }));
      place();
      draw();
    };
    const timer = setTimeout(lift, LIFT_MS);

    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      speed.add(e.clientX, e.clientY, e.timeStamp);
      x = e.clientX;
      y = e.clientY;
      const dx = x - x0;
      const dy = y - y0;
      if (mode === 'wait') {
        if (Math.hypot(dx, dy) < 9) return;
        clearTimeout(timer);
        if (Math.abs(dx) < Math.abs(dy) * 1.2 || x0 < EDGE) {
          clean();
          end.current = null;
          return;
        }
        mode = 'sweep';
        target.style.zIndex = '3';
        box.current?.setAttribute('data-own-drag', '');
        offs.push(onDraw(draw));
      }
      if (mode === 'carry') return place();
      mine.set(dx);
      const now = Math.abs(dx) > target.offsetWidth * 0.42;
      if (now !== far) feel((far = now) ? 'zatrzask' : 'przeskok');
    };
    const swallow = () => {
      const stop = (e: MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
      };
      window.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 80);
    };
    const settled = (spring: Spring, then: () => void) => {
      const wait = onTick(() => {
        if (!spring.still) return;
        then();
        return false;
      });
      offs.push(wait);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      clean();
      if (mode === 'wait') {
        end.current = null;
        return;
      }
      swallow();
      const gone = e.type === 'pointercancel';
      if (mode === 'carry') {
        const own = rests[at];
        const goal = rests[to];
        const home = !own || !goal || gone || to === at ? 0 : to > at ? goal.top + goal.height - own.top - own.height : goal.top - own.top;
        if (gone) others.forEach((spring) => spring.to(0));
        mine.tune(SPRINGS.pack).to(home, clamp(speed.read(e.timeStamp).vy, -2500, 2500));
        // Not until the last tremble: close enough is home, and the next touch should not have to wait.
        const near = onTick(() => {
          if (Math.abs(mine.p - home) > 0.6 && !mine.still) return;
          finish();
          if (home) {
            feel('klocek');
            latest.current.onMove(at, to);
          }
          return false;
        });
        offs.push(near);
        return;
      }
      const { vx } = speed.read(e.timeStamp);
      const reach = mine.p + vx * 0.18;
      if (gone || Math.abs(reach) < target.offsetWidth * 0.42) {
        mine.tune(SPRINGS.recoil).to(0, vx);
        return settled(mine, finish);
      }
      const side = Math.sign(reach);
      const away = target.offsetWidth + 40;
      feel('rozped');
      mine.tune(SPRINGS.decide).to(side * away, clamp(vx, -4000, 4000));
      void latest.current.onSwap(at).then((changed) => {
        // The new one comes from the other side, the old one the way it left.
        if (changed) mine.set(-side * away);
        else feel('opor');
        mine.tune(changed ? SPRINGS.tab : SPRINGS.recoil).to(0);
        settled(mine, finish);
      });
    };
    end.current = () => {
      clean();
      finish();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('touchmove', hold, { passive: false });
  };
}
