/** Three plans on the rim of a clock. The ball goes with the finger, clicks into the next colour, and a touch of a name rolls it there. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { PlanId } from '../../api/contract';
import { feel } from '../../kit';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { Mark } from '../../shell/Logo';
import { barwa } from '../../theme';
import { PLAN_HUE } from './left';

export const ORDER: readonly PlanId[] = ['base', 'pro', 'vip'];
/** Units of the drawing. */
const [W, H, CX, CY, R] = [390, 214, 195, 206, 164];
/** Degrees between two plans. */
const STEP = 60;
const FROM = 150;
const RAD = Math.PI / 180;
const at = (deg: number, r = R): [number, number] => [CX + r * Math.cos(deg * RAD), CY - r * Math.sin(deg * RAD)];
const arc = (from: number, to: number): string => {
  const [x1, y1] = at(from);
  const [x2, y2] = at(to);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
};
const ZONE = ORDER.map((_, i) => arc(FROM + 27 - i * STEP, FROM - 27 - i * STEP));
/** Where the ball is above a point of the screen, 0 = BASE, 2 = VIP. */
const posAt = (x: number): number => (FROM - Math.acos(clamp((x - CX) / R, -1, 1)) / RAD) / STEP;

export function Dial({ value, onChange, label, names, children }: { value: PlanId; /** `x`, `y`: where on the glass the ball is, so the colour can pour out of it. */ onChange(plan: PlanId, from: { x: number; y: number }): void; label: string; names: Record<PlanId, string>; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const face = useRef<HTMLElement>(null);
  const index = ORDER.indexOf(value);
  const [pos] = useState(() => new Spring(index, SPRINGS.swipe));
  const said = useRef(index);
  const latest = useRef(onChange);
  latest.current = onChange;

  const scale = () => (host.current?.offsetWidth ?? W) / W;
  const draw = useCallback(() => {
    const [x, y] = at(FROM - clamp(pos.p, -0.45, 2.45) * STEP);
    const k = scale();
    if (ball.current) ball.current.style.transform = `translate(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px)`;
    // It rolls: the sign on it turns as far as the rim went by.
    if (face.current) face.current.style.transform = `rotate(${((pos.p - 1) * STEP * (R / 31)).toFixed(1)}deg)`;
  }, [pos]);
  useLayoutEffect(draw);
  useEffect(() => {
    const off = onDraw(draw);
    window.addEventListener('resize', draw);
    return () => {
      off();
      window.removeEventListener('resize', draw);
      pos.stop();
    };
  }, [draw, pos]);

  const say = useCallback((next: number, felt: boolean) => {
    const plan = ORDER[next];
    if (!plan || said.current === next) return;
    said.current = next;
    if (felt) feel('zatrzask');
    const box = ball.current?.getBoundingClientRect();
    latest.current(plan, { x: (box?.left ?? 0) + (box?.width ?? 0) / 2, y: (box?.top ?? 0) + (box?.height ?? 0) / 2 });
  }, []);
  /** Rolls there by itself and says it on the way, when the ball is nearer to the new name than to the old one. */
  const roll = (next: number, velocity?: number) => {
    pos.tune(SPRINGS.swipe).to(next, velocity);
    say(next, true);
  };
  useEffect(() => {
    if (said.current === index) return;
    said.current = index;
    pos.to(index);
  }, [index, pos]);

  const hold = useRef({ from: 0, at: 0 });
  const xOf = (x: number) => (x - (host.current?.getBoundingClientRect().left ?? 0)) / scale();
  const drag = useDrag({
    axis: 'x', slop: 6,
    onStart: ({ x, dx }) => {
      pos.stop();
      feel('ugiecie');
      hold.current = { from: pos.p, at: posAt(xOf(x - dx)) };
    },
    onMove: ({ x }) => {
      const p = hold.current.from + posAt(xOf(x)) - hold.current.at;
      pos.set(p < 0 ? -rubber(-p, 0.5) : p > 2 ? 2 + rubber(p - 2, 0.5) : p);
      say(clamp(Math.round(p), 0, 2), true);
    },
    onEnd: ({ vx }) => {
      const speed = vx / scale() / (R * STEP * RAD);
      const next = clamp(Math.round(clamp(pos.p + speed * 0.14, said.current - 1, said.current + 1)), 0, 2);
      roll(next, speed);
      feel('klocek');
    },
  });
  const walk = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const next = clamp(said.current + by, 0, 2);
    roll(next);
    host.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
  };

  return (
    <div ref={host} className="bp-dial" role="radiogroup" aria-label={label} data-own-drag="" onKeyDown={walk} {...drag}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <path d={arc(180, 0)} className="bp-rim" />
        {ORDER.map((id, i) => (
          <g key={id} {...barwa(PLAN_HUE[id])}>
            <path d={ZONE[i]} className="bp-zone" data-on={id === value || undefined} />
            <text className="bp-zone-name" data-on={id === value || undefined} transform={`translate(${at(FROM - i * STEP).map((n) => n.toFixed(1)).join(' ')}) rotate(${90 - (FROM - i * STEP)})`} textAnchor="middle" dy=".36em">{id.toUpperCase()}</text>
          </g>
        ))}
      </svg>
      {ORDER.map((id, i) => <button key={id} type="button" role="radio" className="bp-zone-hit" data-press="" data-at={i} aria-checked={id === value} aria-label={names[id]} tabIndex={id === value ? 0 : -1} onClick={() => roll(i)} />)}
      <span ref={ball} className="bp-ball" aria-hidden="true"><i ref={face}><Mark size={38} pin="ink" /></i></span>
      <div className="bp-mid">{children}</div>
    </div>
  );
}
