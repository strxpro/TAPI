/** Scene four: two places, four friends. The pin pushes the border between them, and the others follow. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { feel, Person, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { clamp, onDraw, Spring, SPRINGS } from '../../../motion';
import { useT } from '../../../i18n/core';
import { barwa } from '../../../theme';
import { burst } from './burst';
import { play } from './copy';
import { stage, type SceneProps } from './held';

type Half = 'left' | 'right';
/** Names for an example, in the order in which they make up their minds. */
const CREW = [
  { name: 'Kuba', first: 'left' },
  { name: 'Maja', first: 'right' },
  { name: 'Ola', first: 'right' },
] as const satisfies readonly { name: string; first: Half }[];
/** How far over the border of two colours leans, px at the bottom. */
const LEAN = 46;

export function Vote({ room, pin, on, onDone, ref }: SceneProps) {
  const t = useT(play);
  const at = useMemo(() => stage(room), [room]);
  const [mine, setMine] = useState<Half | null>(null);
  const under = useRef<Half | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const things = useRef<Record<Half, HTMLDivElement | null>>({ left: null, right: null });
  const line = useRef(new Spring(0.5, SPRINGS.gum)).current;
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const choose = (half: Half) => {
    line.tune(SPRINGS.gum).to(half === 'left' ? 0.78 : 0.22);
    pin.to({ x: room.w * (half === 'left' ? 0.39 : 0.61), y: at.top + at.height * 0.62, s: 76 });
    under.current = half;
    if (half === mine) return;
    setMine(half);
    feel('zgoda');
    timers.current.push(window.setTimeout(() => burst(host.current, room.w * (half === 'left' ? 0.39 : 0.61), at.top + at.height * 0.6, { count: 16, hues: half === 'left' ? [92, 232] : [92, 150], size: 22 }), 200));
    onDone();
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      pin.follow(clamp(x, 34, room.w - 34), clamp(y, at.top + 40, at.bottom));
      // The colour under the finger takes more room.
      const next = 0.5 - (x / room.w - 0.5) * 0.72;
      line.tune(SPRINGS.snap).to(next);
      const over = x < room.w / 2 ? 'left' : 'right';
      if (under.current !== over) feel('ugiecie');
      under.current = over;
    },
    free(vx) {
      choose((pin.x.p + clamp(vx * 0.12, -120, 120)) < room.w / 2 ? 'left' : 'right');
    },
    show: () => choose(mine === 'left' ? 'right' : 'left'),
  }), [room, at, mine]);
  useEffect(() => {
    const draw = () => {
      const p = line.p;
      const x = p * room.w;
      if (right.current) right.current.style.transform = `translateX(${x.toFixed(1)}px)`;
      const put = (el: HTMLDivElement | null, middle: number, part: number) => { if (el) el.style.transform = `translate(${middle.toFixed(1)}px,${(at.top + at.height * 0.27).toFixed(1)}px) translate(-50%,-50%) scale(${(0.62 + part * 0.66).toFixed(3)}) rotate(${((part - 0.5) * 16).toFixed(1)}deg)`; };
      put(things.current.left, x / 2, p);
      put(things.current.right, x + (room.w - x) / 2, 1 - p);
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, room, at]);

  /** The first two come along, the third keeps to her own. */
  const wants = (first: Half, i: number): Half => (mine && i < 2 ? mine : first);
  const votes = mine ? CREW.filter(({ first }, i) => wants(first, i) === mine).length + 1 : 0;
  const size = Math.min(room.w * 0.5, at.height * 0.52);
  return (
    <div ref={host} className="ws-stage">
      <div className="ws-half" {...barwa(37)} />
      <div ref={right} className="ws-half" data-right="" {...barwa(355)} style={{ width: room.w + LEAN, left: -LEAN / 2, clipPath: `polygon(${LEAN}px 0, 100% 0, 100% 100%, 0 100%)` }} />
      <div ref={(el) => { things.current.left = el; }} className="ws-popped"><Wycinek cut={THINGS.burger} size={size} /></div>
      <div ref={(el) => { things.current.right = el; }} className="ws-popped"><Wycinek cut={THINGS.tort} size={size} /></div>
      {CREW.map(({ name, first }, i) => {
        const goes = wants(first, i);
        const wide = mine === 'left' ? 0.78 : mine === 'right' ? 0.22 : 0.5;
        const [from, to] = goes === 'left' ? [0, wide] : [wide, 1];
        const mates = CREW.filter((other, k) => wants(other.first, k) === goes);
        const place = mates.findIndex((one) => one.name === name);
        const x = room.w * (from + ((to - from) * (place + 1)) / (mates.length + 1));
        return <Friend key={name} x={x} y={at.bottom - (at.low ? 28 : 44)} late={mine ? i * 130 + 160 : 0}><Person name={name} size={at.low ? 50 : 64} silent /></Friend>;
      })}
      {(['left', 'right'] as const).map((half) => (
        <button key={half} type="button" className="k-sr" tabIndex={on ? 0 : -1} aria-pressed={mine === half} onClick={() => choose(half)}>{t(half)}</button>
      ))}
      <p className="ws-votes" data-on={mine ?? undefined} style={{ top: at.top + at.height * (at.low ? 0.4 : 0.43) }} role="status">{mine ? <b key={mine} style={{ left: `${mine === 'left' ? 39 : 61}%` }}>{t('votes', { n: votes, of: CREW.length + 1 })}</b> : null}</p>
    </div>
  );
}

function Friend({ x, y, late, children }: { x: number; y: number; late: number; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const at = useRef({ x: new Spring(x, SPRINGS.hop), hop: new Spring(0, SPRINGS.hop) }).current;
  const first = useRef(true);
  useEffect(() => {
    const draw = () => { if (el.current) el.current.style.transform = `translate(${at.x.p.toFixed(1)}px,${(y - Math.abs(at.hop.p) * 60).toFixed(1)}px) translate(-50%,-50%) rotate(${(at.x.v * 0.02).toFixed(1)}deg)`; };
    draw();
    return onDraw(draw);
  }, [y]);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const timer = setTimeout(() => { if (Math.abs(at.x.t - x) > 2) feel('klocek'); at.x.to(x); at.hop.kick(11); }, late);
    return () => clearTimeout(timer);
  }, [x, late]);
  return <div ref={el} className="ws-popped">{children}</div>;
}
