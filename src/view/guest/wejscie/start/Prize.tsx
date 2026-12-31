/** Points turn into something good: the finger tears the ticket along its holes. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { feel, Nazwa, zoom } from '../../../kit';
import { POINTS } from '../../../config/business';
import { calm, clamp, onDraw, onTick, Spring, SPRINGS } from '../../../motion';
import { useT } from '../../../i18n/core';
import { barwa } from '../../../theme';
import { burst } from './burst';
import { play } from './copy';
import { stage, type SceneProps } from './held';

const PRICE = POINTS.visit + POINTS.firstVisit;
const INSET = 22;
/** Where the hand has torn enough and the paper gives up. */
const GIVES = 0.86;

export const prizeAt = (room: SceneProps['room']) => {
  const at = stage(room);
  const w = Math.min(room.w - INSET * 2, 380);
  const left = (room.w - w) / 2;
  const top = at.top + (at.low ? 0 : 10);
  const height = at.height - (at.low ? 10 : 30);
  const seam = top + height * 0.72;
  return { w, left, top, height, seam, low: at.low };
};
export function Prize({ room, pin, cup, on, onDone, ref }: SceneProps) {
  const t = useT(play);
  const at = useMemo(() => prizeAt(room), [room]);
  const host = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const stub = useRef<HTMLDivElement>(null);
  const price = useRef<HTMLElement>(null);
  const [mine, setMine] = useState(false);
  const live = useRef({ torn: new Spring(0, SPRINGS.snap), fall: new Spring(0, { k: 26, c: 5 }), hop: new Spring(0, SPRINGS.gum), done: false, step: 0, way: null as (() => void) | null, late: 0 }).current;
  useEffect(() => () => { live.way?.(); clearTimeout(live.late); }, []);

  const off = () => {
    if (live.done) return;
    live.done = true;
    live.way?.();
    live.way = null;
    live.torn.tune(SPRINGS.snap).to(1);
    live.fall.to(1);
    live.hop.kick(8);
    cup.y.kick(-1500);
    cup.turn.kick(260);
    feel('konfetti');
    burst(host.current, room.w / 2, at.seam - 20, { count: 22, power: 980, hues: [92, 232, 37], size: 26, ms: 1300 });
    setMine(true);
    onDone();
    live.late = window.setTimeout(() => { if (!pin.held) pin.to({ x: room.w / 2, y: at.seam + at.height * 0.15, s: at.low ? 62 : 78, turn: 0 }); }, 260);
  };
  const tear = (part: number) => {
    live.torn.set(clamp(part, 0, 1));
    const step = Math.floor(live.torn.p * 14);
    if (step > live.step) feel('przeskok');
    live.step = step;
    if (live.torn.p > GIVES) off();
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      live.way?.();
      if (live.done) return pin.follow(x, y);
      // The tear follows its holes; the hand may wander a little.
      const to = clamp(x, at.left, at.left + at.w);
      pin.follow(to, at.seam + clamp(y - at.seam, -26, 26) * 0.5);
      tear((to - at.left) / at.w);
    },
    free() {
      if (live.done) return pin.to({ x: room.w / 2, y: at.seam + at.height * 0.15, s: at.low ? 62 : 78, turn: 0 });
      live.torn.tune(SPRINGS.gum).to(0);
      live.step = 0;
      pin.to({ x: at.left + 6, y: at.seam, s: 62 });
    },
    leave() {
      clearTimeout(live.late);
      live.way?.();
      live.way = null;
      this.free();
    },
    show() {
      if (live.done || live.way) return;
      if (calm()) return off();
      let gone = 0;
      live.way = onTick((dt) => {
        gone = Math.min(1, gone + dt / 0.75);
        const x = at.left + at.w * gone * gone;
        pin.follow(x, at.seam);
        tear(gone * gone);
        return !live.done;
      });
    },
  }), [at]);
  useEffect(() => {
    const draw = () => {
      const [p, f] = [live.torn.p, live.fall.p];
      if (stub.current) stub.current.style.transform = `translateY(${(f * room.h).toFixed(1)}px) rotate(${(-p * 11 - f * 40).toFixed(2)}deg)`;
      if (main.current) main.current.style.transform = `translateY(${(-Math.abs(live.hop.p) * 30).toFixed(1)}px) rotate(${(p * 1.6 - 1.2 + live.hop.p * 3).toFixed(2)}deg)`;
      if (price.current) price.current.textContent = `${Math.round(PRICE * (1 - clamp(p / GIVES, 0, 1)))}`;
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, room, at]);
  const big = Math.min(at.w * 0.22, at.low ? 58 : 78);
  return (
    <div ref={host} className="ws-stage">
      <div ref={main} className="ws-ticket" {...barwa(92)} style={{ left: at.left, top: at.top, width: at.w, height: at.seam - at.top }}>
        <Nazwa as="b" lines={1} max={(at.low ? 60 : 84) / zoom()} width={at.w - 44}>{t(mine ? 'prizeYours' : 'prizeWhat')}</Nazwa>
      </div>
      <div ref={stub} className="ws-ticket" data-stub="" {...barwa(92)} style={{ left: at.left, top: at.seam, width: at.w, height: at.top + at.height - at.seam }}>
        <b ref={price} style={{ fontSize: big * 0.8 }}>{PRICE}</b><small>{t('prizePoints')}</small>
      </div>
      <p className="k-sr" role="status">{mine ? t('prizeYours') : ''}</p>
    </div>
  );
}
