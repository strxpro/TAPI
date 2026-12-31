/** The last one: everything of this evening goes into the capsule, and the finger presses it shut. Shut, it is our pin again. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { feel, PIN, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, clamp, lerp, onDraw, onTick, Spring, SPRINGS } from '../../../motion';
import { useLocale, useT } from '../../../i18n/core';
import { Shell } from '../../kapsula/Shell';
import '../../kapsula/kapsula.css';
import { burst } from './burst';
import { play } from './copy';
import { stage, type SceneProps } from './held';

export const shellAt = (room: SceneProps['room']) => {
  const at = stage(room);
  const size = Math.min(room.w * 0.62, (at.height * 0.62) / PIN);
  const y = at.top + at.height * 0.56;
  /** How far the lid goes: the finger covers the same way. */
  const travel = size * PIN * 0.4;
  return { at, size, x: room.w / 2, y, travel, lid: y - size * 0.24 };
};
const KEPT = [
  { cut: THINGS.hortensje, x: -0.3, y: -0.06, size: 0.46, turn: -14 },
  { cut: THINGS.kapelusz, x: 0.02, y: 0.05, size: 0.44, turn: 6 },
] as const;

export function Shut({ room, pin, cup, on, onDone, ref }: SceneProps) {
  const t = useT(play);
  const locale = useLocale();
  const box = useMemo(() => shellAt(room), [room]);
  const host = useRef<HTMLDivElement>(null);
  const kept = useRef<(HTMLDivElement | null)[]>([]);
  const shell = useRef<HTMLDivElement>(null);
  const [shut, setShut] = useState(false);
  const live = useRef({ open: new Spring(1, SPRINGS.snap), hit: new Spring(0, SPRINGS.gum), done: false, step: 0, way: null as (() => void) | null }).current;
  useEffect(() => () => live.way?.(), []);
  const day = useMemo(() => {
    const next = new Date();
    next.setFullYear(next.getFullYear() + 1);
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(next);
  }, [locale]);

  const press = (open: number) => {
    live.open.set(clamp(open, 0, 1.08));
    const step = Math.floor((1 - live.open.p) * 12);
    if (step !== live.step) feel('narasta');
    live.step = step;
    if (live.open.p < 0.07) close();
  };
  const close = () => {
    if (live.done) return;
    live.done = true;
    live.way?.();
    live.way = null;
    live.open.tune(SPRINGS.gum).to(0);
    live.hit.kick(9);
    feel('stempel');
    burst(host.current, box.x, box.y - 10, { count: 26, power: 1080, fan: 320, hues: [92, 355, 37, 293], size: 28, ms: 1400 });
    pin.to({ x: box.x, y: box.lid, s: 58 });
    setShut(true);
    onDone();
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      live.way?.();
      live.way = null;
      if (live.done) return pin.follow(x, y);
      const top = box.lid - box.travel;
      pin.follow(box.x + (x - box.x) * 0.22, clamp(y, top - 14, box.lid));
      press(1 - (clamp(y, top - 14, box.lid) - top) / box.travel);
    },
    free() {
      if (live.done) return pin.to({ x: box.x, y: box.lid, s: 58 });
      live.open.tune(SPRINGS.gum).to(1);
      live.step = 0;
      pin.to({ x: box.x, y: box.lid - box.travel, s: 62 });
    },
    leave() {
      live.way?.();
      live.way = null;
      this.free();
    },
    show() {
      if (live.done || live.way) return;
      if (calm()) return close();
      let gone = 0;
      live.way = onTick((dt) => {
        gone = Math.min(1, gone + dt / 0.8);
        const part = gone ** 2.2;
        pin.follow(box.x, lerp(box.lid - box.travel, box.lid, part));
        press(1 - part);
        return !live.done;
      });
    },
  }), [box]);
  useEffect(() => {
    const draw = () => {
      const p = clamp(live.open.p, 0, 1.1);
      const inside = clamp(p * 1.15, 0, 1);
      KEPT.forEach((thing, i) => {
        const el = kept.current[i];
        if (!el) return;
        el.style.visibility = p > 0.1 ? 'visible' : 'hidden';
        el.style.transform = `translate(${(box.x + thing.x * box.size * inside).toFixed(1)}px,${(box.y + (thing.y - 0.02) * box.size).toFixed(1)}px) translate(-50%,-50%) rotate(${(thing.turn * p).toFixed(1)}deg) scale(${(0.2 + inside * 0.8).toFixed(3)})`;
      });
      if (on) cup.chase({ x: box.x + box.size * 0.28 * inside, y: box.y + box.size * 0.03, s: p > 0.1 ? box.size * 0.5 * (0.2 + inside * 0.8) : 0, turn: 9 * p });
      if (shell.current) shell.current.style.transform = `translate(${(box.x - box.size / 2).toFixed(1)}px,${(box.y - (box.size * PIN) / 2).toFixed(1)}px) scale(${(1 + live.hit.p * 0.12).toFixed(3)},${(1 - live.hit.p * 0.12).toFixed(3)})`;
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, box, cup]);
  return (
    <div ref={host} className="ws-stage ka">
      <div ref={shell} className="ws-capsule"><Shell size={box.size} part={live.open} /></div>
      {KEPT.map((thing, i) => <div key={i} ref={(el) => { kept.current[i] = el; }} className="ws-popped"><Wycinek cut={thing.cut} size={box.size * thing.size} /></div>)}
      {shut ? <p className="ws-day-out" style={{ top: box.at.top - (box.at.low ? 4 : 0) }} role="status"><span>{t('shutUntil')}</span><b>{day}</b></p> : null}
    </div>
  );
}
