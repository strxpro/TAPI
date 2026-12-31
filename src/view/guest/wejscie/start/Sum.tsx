/** The pin slides along the arch, the amount grows, and the day fills with things. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { feel, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, clamp, onDraw, onTick, Spring, SPRINGS } from '../../../motion';
import { useFormat, useT } from '../../../i18n/core';
import { play } from './copy';
import { stage, type SceneProps } from './held';

const [LEAST, MOST, STEP] = [0, 240, 10];
const START = 40;
/** What fits into the day from which amount: an example, not anybody's price list. */
const DAY = [
  { cut: THINGS.rower, from: 10, x: 0.2, y: 0.86, size: 148, turn: -4 },
  { cut: THINGS.lody, from: 60, x: 0.5, y: 0.7, size: 138, turn: 8 },
  { cut: THINGS.mariacki, from: 90, x: 0.12, y: 0.42, size: 172, turn: -3 },
  { cut: THINGS.burger, from: 130, x: 0.82, y: 0.48, size: 158, turn: 6 },
  { cut: THINGS.tort, from: 170, x: 0.44, y: 0.34, size: 150, turn: -8 },
  { cut: THINGS.latarnia, from: 210, x: 0.68, y: 0.16, size: 150, turn: 4 },
] as const;
const COFFEE = { from: 30, x: 0.78, y: 0.9, size: 128, turn: 5 };
/** Where a thing of the day stands. */
const placeAt = (room: SceneProps['room'], { x, y }: { x: number; y: number }) => {
  const at = stage(room);
  const big = at.low ? 74 : 112;
  return { x: x * room.w, y: at.top + big * 0.86 + y * (at.height - big * 0.86 - (at.low ? 96 : 128)) };
};
export const coffeeAt = (room: SceneProps['room']) => ({ ...placeAt(room, COFFEE), s: COFFEE.size * (stage(room).low ? 0.6 : 1), turn: COFFEE.turn });

export function Sum({ room, pin, cup, on, onDone, ref }: SceneProps) {
  const t = useT(play);
  const f = useFormat();
  const at = useMemo(() => stage(room), [room]);
  const [sum, setSum] = useState(START);
  const now = useRef(START);
  const done = useRef(false);
  const way = useRef<(() => void) | null>(null);
  const fill = useRef<SVGPathElement>(null);
  /** The arch the pin rides on: a piece of a big circle. */
  const arch = useMemo(() => {
    const [left, right] = [44, room.w - 44];
    const rise = at.low ? 20 : 30;
    const y = at.bottom - (at.low ? 24 : 34);
    const half = (right - left) / 2;
    const r = (half * half + rise * rise) / (2 * rise);
    const high = (x: number) => y - (Math.sqrt(r * r - (x - room.w / 2) ** 2) - (r - rise));
    return { left, right, high, d: `M${left} ${y}A${r} ${r} 0 0 1 ${right} ${y}`, length: 2 * r * Math.asin(half / r) };
  }, [at, room]);
  const xOf = (value: number) => arch.left + ((value - LEAST) / (MOST - LEAST)) * (arch.right - arch.left);

  const take = (value: number) => {
    const next = clamp(Math.round(value / STEP) * STEP, LEAST, MOST);
    if (next === now.current) return;
    const crossed = [...DAY, COFFEE].some(({ from }) => (from <= next) !== (from <= now.current));
    now.current = next;
    setSum(next);
    feel(next === LEAST || next === MOST ? 'kres' : crossed ? 'klocek' : 'przeskok');
    if (!done.current && next !== START && Math.abs(next - START) >= 50) {
      done.current = true;
      onDone();
    }
  };
  const ride = (x: number) => {
    const to = clamp(x, arch.left, arch.right);
    pin.turn.to(clamp((to - pin.x.p) * 1.6, -24, 24));
    pin.x.set(to);
    pin.y.set(arch.high(to) - pin.s.p * 0.52);
    take(LEAST + ((to - arch.left) / (arch.right - arch.left)) * (MOST - LEAST));
  };
  const settle = () => {
    const x = xOf(now.current);
    pin.x.to(x);
    pin.y.to(arch.high(x) - pin.s.p * 0.52);
    pin.turn.to(0);
  };
  const steer = (by: number) => {
    take(now.current + by);
    settle();
  };
  useImperativeHandle(ref, () => ({
    hold: (x) => { way.current?.(); ride(x); },
    free: settle,
    leave() {
      way.current?.();
      way.current = null;
      settle();
    },
    show() {
      way.current?.();
      if (calm()) { take(150); return settle(); }
      const from = pin.x.p;
      const to = xOf(170);
      let gone = 0;
      way.current = onTick((dt) => {
        gone = Math.min(1, gone + dt / 1.3);
        ride(from + (to - from) * (1 - (1 - gone) ** 3));
        if (gone < 1) return true;
        way.current = null;
        settle();
        return false;
      });
    },
  }), [arch]);
  useEffect(() => () => way.current?.(), []);
  useEffect(() => {
    const draw = () => {
      const part = clamp((pin.x.p - arch.left) / (arch.right - arch.left), 0, 1);
      if (fill.current) fill.current.style.strokeDashoffset = `${(arch.length * (1 - part)).toFixed(1)}`;
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, arch]);
  useEffect(() => { if (on) cup.s.to(sum >= COFFEE.from ? coffeeAt(room).s : 0); }, [on, sum, room, cup]);
  const big = at.low ? 74 : 112;
  return (
    <div className="ws-stage">
      <div className="ws-day">{DAY.map((thing, i) => (
        <Jumps key={i} on={on && sum >= thing.from} {...placeAt(room, thing)} turn={thing.turn}>
          <Wycinek cut={thing.cut} size={at.low ? thing.size * 0.6 : thing.size} />
        </Jumps>
      ))}</div>
      <p className="ws-amount" style={{ top: at.top - (at.low ? 4 : 2), fontSize: big }}><b key={sum}>{f.money(sum * 100)}</b></p>
      <svg className="ws-arch" width={room.w} height={room.h} aria-hidden="true">
        <path d={arch.d} /><path ref={fill} d={arch.d} style={{ strokeDasharray: arch.length, strokeDashoffset: arch.length }} />
      </svg>
      <input className="k-sr" type="range" aria-label={t('sumDo')} min={LEAST} max={MOST} step={STEP} value={sum} aria-valuetext={f.money(sum * 100)} tabIndex={on ? 0 : -1} onChange={(event) => steer(Number(event.target.value) - now.current)} />
    </div>
  );
}

function Jumps({ on, x, y, turn, children }: { on: boolean; x: number; y: number; turn: number; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const size = useRef(new Spring(0, SPRINGS.gum)).current;
  useEffect(() => {
    const draw = () => {
      if (!el.current) return;
      const p = Math.max(0, size.p);
      el.current.style.visibility = p > 0.01 ? 'visible' : 'hidden';
      el.current.style.transform = `translate(${x}px,${(y - (1 - p) * 90).toFixed(1)}px) translate(-50%,-50%) scale(${p.toFixed(3)}) rotate(${(turn + (1 - p) * 60).toFixed(1)}deg)`;
    };
    draw();
    return onDraw(draw);
  }, [x, y, turn]);
  useEffect(() => void size.tune(on ? SPRINGS.gum : SPRINGS.press).to(on ? 1 : 0), [on]);
  return <div ref={el} className="ws-popped">{children}</div>;
}
