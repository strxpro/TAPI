/** Scene one: the phone goes to the stand, and points jump out of it. */
import { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { feel, PinShape, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, clamp, lerp, onDraw, onTick, Spring, SPRINGS } from '../../../motion';
import { POINTS } from '../../../config/business';
import { useT } from '../../../i18n/core';
import { Mark } from '../../../shell/Logo';
import { barwa } from '../../../theme';
import { burst } from './burst';
import { play } from './copy';
import { stage, type SceneProps } from './held';

/** What a guest really gets for the first visit. */
const FIRST = POINTS.visit + POINTS.firstVisit;
const NEAR = 118;

export function Tap({ room, pin, on, onDone, ref }: SceneProps) {
  const t = useT(play);
  const at = useMemo(() => stage(room), [room]);
  const spots = useMemo(() => {
    const size = clamp(at.height * 0.4, 112, 178);
    const stand = { x: room.w * 0.7, y: at.top + at.height * (at.low ? 0.4 : 0.45), size };
    return { stand, home: { x: room.w * 0.36, y: at.bottom - (at.low ? 74 : 104), s: 62 }, contact: { x: stand.x - size * 0.34, y: stand.y + size * 0.18, s: 62 } };
  }, [at, room]);
  const host = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLElement>(null);
  const stand = useRef<HTMLDivElement>(null);
  const cup = useRef<HTMLDivElement>(null);
  const sum = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLElement>(null);
  const live = useRef({ squash: new Spring(0, SPRINGS.gum), cup: new Spring(0, SPRINGS.gum), sum: new Spring(0, SPRINGS.pop), away: new Spring(0, SPRINGS.soft), done: false, flying: false }).current;

  const hit = () => {
    if (live.done) return;
    live.done = true;
    feel('punkty');
    pin.x.to(spots.contact.x);
    pin.y.to(spots.contact.y);
    live.squash.set(0).kick(9);
    live.cup.kick(7);
    live.sum.to(1);
    burst(host.current, spots.stand.x, spots.stand.y - spots.stand.size * 0.3, { count: 18, power: 820, hues: [92, 355, 232], size: 24 });
    let shown = 0;
    let passed = 0;
    // The number runs up while it jumps out.
    const stop = onTick((dt) => {
      passed += dt;
      const part = calm() ? 1 : clamp(passed / 0.62, 0, 1);
      const now = Math.round(FIRST * (1 - (1 - part) ** 3));
      if (now !== shown && figure.current) figure.current.textContent = `+${(shown = now)}`;
      if (part >= 1) stop();
      return part < 1;
    });
    onDone();
    setTimeout(() => {
      live.away.to(1);
      if (!pin.held) pin.to({ ...spots.home, y: spots.home.y + 6 });
    }, 900);
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      const [dx, dy] = [spots.contact.x - x, spots.contact.y - y];
      const far = Math.hypot(dx, dy);
      if (live.done) return pin.follow(x, y);
      // Near the stand it pulls by itself.
      const pull = far < NEAR ? (1 - far / NEAR) * 0.7 : 0;
      pin.follow(x + dx * pull, y + dy * pull);
      if (far < NEAR * 0.52) hit();
    },
    free() {
      if (live.done) return pin.to(spots.home);
      const far = Math.hypot(spots.contact.x - pin.x.p, spots.contact.y - pin.y.p);
      if (far < NEAR * 1.3) this.show();
      else pin.to(spots.home);
    },
    show() {
      if (live.done || live.flying) return;
      live.flying = true;
      pin.turn.to(14);
      pin.x.to(spots.contact.x);
      pin.y.to(spots.contact.y);
      setTimeout(() => { live.flying = false; hit(); }, calm() ? 0 : 260);
    },
  }), [spots]);

  useEffect(() => {
    const draw = () => {
      const { x, y, turn } = { x: pin.x.p, y: pin.y.p, turn: pin.turn.p };
      const q = live.squash.p;
      if (phone.current) phone.current.style.transform = `translate(${x.toFixed(1)}px,${(y + live.away.p * 4).toFixed(1)}px) rotate(${(turn * 0.5 - 7).toFixed(2)}deg)`;
      if (stand.current) stand.current.style.transform = `translate(${spots.stand.x}px,${spots.stand.y}px) rotate(${(5 - q * 9).toFixed(2)}deg) scale(${(1 + q * 0.2).toFixed(3)},${(1 - q * 0.24).toFixed(3)})`;
      if (cup.current) cup.current.style.transform = `translateY(${(-Math.abs(live.cup.p) * 46).toFixed(1)}px) rotate(${(live.cup.p * 11 - 5).toFixed(2)}deg)`;
      const s = live.sum.p;
      if (sum.current) {
        sum.current.style.transform = `translate(${lerp(spots.stand.x - room.w / 2, 0, s).toFixed(1)}px,${lerp(spots.stand.size * 0.9, 0, s).toFixed(1)}px) rotate(${(-5 * s).toFixed(2)}deg) scale(${Math.max(0.001, s).toFixed(4)})`;
        sum.current.style.visibility = s > 0.02 ? 'visible' : 'hidden';
      }
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, spots, room, pin]);

  const big = Math.min(room.w * 0.42, at.low ? 118 : 172);
  return (
    <div ref={host} className="ws-stage">
      <div ref={sum} className="ws-sum" style={{ top: spots.stand.y - spots.stand.size * 0.5 - big * (at.low ? 0.66 : 0.78), height: big }} aria-hidden="true">
        <b ref={figure} style={{ fontSize: big }}>+0</b>
      </div>
      <i className="ws-table" style={{ top: spots.stand.y + spots.stand.size * 0.42 }} />
      <div className="ws-cup" style={{ left: -room.w * 0.09, top: spots.stand.y + spots.stand.size * 0.42 - (at.low ? 96 : 132) }}><div ref={cup}><Wycinek cut={THINGS.kawa} size={at.low ? 176 : 236} /></div></div>
      <div ref={stand} className="ws-stand" style={{ width: spots.stand.size * 0.86, height: spots.stand.size, margin: `${-spots.stand.size / 2}px 0 0 ${-spots.stand.size * 0.43}px` }}>
        <Mark size={spots.stand.size * 0.66} />
        <span>TAPI</span>
      </div>
      <i ref={phone} className="ws-phone" {...barwa(166)}><u /><s><PinShape size={18} /></s></i>
      <p className="k-sr" role="status">{live.done ? `+${FIRST} ${t('points')}` : ''}</p>
    </div>
  );
}
