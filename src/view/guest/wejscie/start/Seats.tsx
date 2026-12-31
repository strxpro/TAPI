/** A table seen from above: the pin goes around it and pulls the chairs up, one for each friend. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { feel } from '../../../kit';
import { calm, clamp, onDraw, onTick, Spring, SPRINGS } from '../../../motion';
import { useT } from '../../../i18n/core';
import { play } from './copy';
import { stage, type SceneProps } from './held';

const MOST = 8;
const ENOUGH = 4;
const SLICE = (Math.PI * 2) / MOST;
/** The pin begins under the table, by the thumb. */
const START = Math.PI / 2;

export const tableAt = (room: SceneProps['room']) => {
  const at = stage(room);
  const ring = Math.min(room.w * 0.4, (at.height - 74) / 2);
  return { x: room.w / 2, y: at.top + (at.height - 10) / 2, ring, r: ring * 0.66, low: at.low };
};
const turnTo = (from: number, to: number) => ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

export function Seats({ room, pin, cup, on, onDone, ref }: SceneProps) {
  const t = useT(play);
  const at = useMemo(() => tableAt(room), [room]);
  const [people, setPeople] = useState(1);
  const chairs = useRef(Array.from({ length: MOST }, (_, i) => new Spring(i ? 0 : 1, SPRINGS.gum))).current;
  const chairEls = useRef<(HTMLElement | null)[]>([]);
  const board = useRef<HTMLDivElement>(null);
  const live = useRef({ gone: SLICE * 0.5, count: 1, done: false, press: new Spring(0, SPRINGS.gum), way: null as (() => void) | null }).current;
  useEffect(() => () => live.way?.(), []);
  const spot = (gone: number) => ({ x: at.x + Math.cos(START + gone) * at.ring, y: at.y + Math.sin(START + gone) * at.ring });

  const ride = (gone: number) => {
    const [least, most] = [SLICE * 0.5, SLICE * (MOST - 0.5)];
    live.gone = clamp(gone, least, most);
    const { x, y } = spot(live.gone);
    pin.follow(x, y);
    const count = clamp(Math.floor(live.gone / SLICE) + 1, 1, MOST);
    if (count === live.count) return;
    chairs.forEach((chair, i) => { if ((i < count) !== (i < live.count)) chair.to(i < count ? 1 : 0); });
    feel(count > live.count ? 'klocek' : 'cofnij');
    live.count = count;
    live.press.kick(3.4);
    setPeople(count);
    if (count >= 2 && !live.done) {
      live.done = true;
      onDone();
    }
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      live.way?.();
      live.way = null;
      const now = Math.atan2(y - at.y, x - at.x);
      ride(live.gone + turnTo(START + live.gone, now));
    },
    free() {
      pin.turn.to(0);
      feel('zatrzask');
    },
    leave() {
      live.way?.();
      live.way = null;
      pin.turn.to(0);
    },
    show() {
      if (live.way) return;
      const from = live.gone;
      const to = live.count >= ENOUGH ? SLICE * 0.5 : SLICE * (ENOUGH - 0.5);
      if (calm()) return ride(to);
      let part = 0;
      live.way = onTick((dt) => {
        part = Math.min(1, part + dt / 0.9);
        ride(from + (to - from) * (1 - (1 - part) ** 3));
        if (part < 1) return true;
        live.way = null;
        pin.turn.to(0);
        return false;
      });
    },
  }), [at]);
  useEffect(() => {
    const draw = () => {
      chairs.forEach((chair, i) => {
        const el = chairEls.current[i];
        if (!el) return;
        const angle = START + (i + 0.5) * SLICE;
        const p = Math.max(0, chair.p);
        const far = at.r * 1.12 + (1 - p) * at.ring * 0.9;
        el.style.visibility = p > 0.02 ? 'visible' : 'hidden';
        el.style.transform = `translate(${(at.x + Math.cos(angle) * far).toFixed(1)}px,${(at.y + Math.sin(angle) * far).toFixed(1)}px) translate(-50%,-50%) rotate(${((angle * 180) / Math.PI + 90 + (1 - p) * 70).toFixed(1)}deg) scale(${Math.min(1.15, p).toFixed(3)})`;
      });
      if (board.current) board.current.style.transform = `scale(${(1 + live.press.p * 0.05).toFixed(3)}) rotate(${(live.press.p * 2.4).toFixed(2)}deg)`;
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, at]);
  useEffect(() => { if (on && people > 1) cup.turn.kick(110); }, [people]);
  const chair = at.r * 0.5;
  return (
    <div className="ws-stage">
      <i className="ws-ring" style={{ left: at.x - at.ring, top: at.y - at.ring, width: at.ring * 2, height: at.ring * 2 }} />
      {chairs.map((_, i) => <i key={i} ref={(el) => { chairEls.current[i] = el; }} className="ws-chair" style={{ width: chair, height: chair * 0.86 }} />)}
      <div ref={board} className="ws-board" style={{ left: at.x - at.r, top: at.y - at.r, width: at.r * 2, height: at.r * 2 }}>
        <b key={people} style={{ fontSize: at.r * 0.98 }}>{people}</b><small>{t('people', { count: people })}</small>
      </div>
      <input className="k-sr" type="range" aria-label={t('seatsDo')} min={1} max={MOST} value={people} aria-valuetext={`${people} ${t('people', { count: people })}`} tabIndex={on ? 0 : -1} onChange={(event) => { ride(SLICE * (Number(event.target.value) - 0.5)); pin.turn.to(0); }} />
    </div>
  );
}
