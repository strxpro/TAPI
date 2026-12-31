import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { Speed } from '../motion/gestures';
import { clamp, onDraw, Spring, SPRINGS } from '../motion/spring';
import { copy } from './copy';

export interface TarczaProps {
  /** Hours since midnight, in quarters: 20.5 = 20:30; from 24 on it is the next day. */
  value: number;
  onChange(hour: number): void;
  /** What "now" is, in the same hours. A touch in the middle returns here. */
  now: number;
  /** How many places are open at this hour: the longer the tick, the more of them. */
  count(hour: number): number;
  /** What is being asked: "O której". */
  label: string;
  /** Height that is seen, px. The disc itself is 480 across and goes on under the edge. */
  height?: number;
}

const FROM = 6;
const TO = 28;
/** Degrees for one hour. */
const HOUR = 14.5;
const R = 202;
const RAD = Math.PI / 180;
/** From an hour to px of a finger along the edge. */
const PX = R * HOUR * RAD;
/** How far it goes on after the finger, hours for one px/s. */
const GOES_ON = 0.0016;
/** Closer to now than this is now. */
const NEAR = 0.3;

const face = (hour: number) => {
  const whole = Math.round(hour * 60) % 1440;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** Hours on the edge of the sun. It is turned with a thumb, goes on by itself a little and stops on a half. */
export function Tarcza({ value, onChange, now, count, label, height = 230 }: TarczaProps) {
  const t = useT(copy);
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const wheel = useRef<SVGGElement>(null);
  const night = useRef<HTMLElement>(null);
  const [turn] = useState(() => new Spring(value, SPRINGS.page));
  const asked = useRef(value);
  const latest = useRef({ count, onChange });
  latest.current = { count, onChange };
  useLayoutEffect(() => {
    let was = '';
    const draw = () => {
      const h = turn.p;
      const key = h.toFixed(3);
      if (key === was) return;
      was = key;
      wheel.current?.setAttribute('transform', `rotate(${(-h * HOUR).toFixed(2)})`);
      if (night.current) night.current.style.opacity = clamp(h < 12 ? (7.5 - h) / 1.5 : (h - 18.5) / 2.5, 0, 1).toFixed(3);
    };
    draw();
    const off = onDraw(draw);
    return () => {
      off();
      turn.stop();
    };
  }, [turn]);
  useEffect(() => {
    if (Math.abs(asked.current - value) < 0.01) return;
    asked.current = value;
    turn.tune(SPRINGS.page).to(value);
  }, [value, turn]);
  /** A half hour with another number of open places is a tick, the same number only a whisper. */
  const say = useCallback((hour: number, quiet = false) => {
    const next = Math.round(clamp(hour, FROM, TO - 0.25) * 4) / 4;
    if (next === asked.current) return;
    if (!quiet) feel(latest.current.count(asked.current) === latest.current.count(next) ? 'szept' : 'przeskok');
    asked.current = next;
    latest.current.onChange(next);
  }, []);
  const settle = (hour: number, spring: keyof typeof SPRINGS, velocity?: number) => {
    let goal = Math.round(clamp(hour, FROM, TO - 0.5) * 2) / 2;
    if (Math.abs(goal - now) < NEAR) goal = now;
    asked.current = goal;
    latest.current.onChange(goal);
    turn.tune(SPRINGS[spring]).to(goal, velocity);
    return goal;
  };

  const drag = useRef<{ x: number; y: number; from: number; moved: boolean; speed: Speed } | null>(null);
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const speed = new Speed();
    speed.add(event.clientX, event.clientY, event.timeStamp);
    drag.current = { x: event.clientX, y: event.clientY, from: turn.p, moved: false, speed };
  };
  const move = (event: PointerEvent) => {
    const own = drag.current;
    if (!own) return;
    own.speed.add(event.clientX, event.clientY, event.timeStamp);
    const dx = event.clientX - own.x;
    if (Math.abs(dx) > 5) own.moved = true;
    if (!own.moved) return;
    const hour = own.from - dx / PX;
    turn.set(clamp(hour, FROM - 0.6, TO + 0.3));
    say(hour);
  };
  const up = (event: PointerEvent) => {
    const own = drag.current;
    drag.current = null;
    if (!own) return;
    if (own.moved) {
      const { vx } = event.type === 'pointercancel' ? { vx: 0 } : own.speed.read(event.timeStamp);
      const goal = settle(turn.p - vx * GOES_ON, 'swipe', -vx / PX);
      return feel(goal === now ? 'zatrzask' : 'przeskok');
    }
    const box = host.current?.getBoundingClientRect();
    if (!box || event.type === 'pointercancel') return;
    const dx = own.x - box.left - box.width / 2;
    const dy = 240 - (own.y - box.top);
    if (Math.abs(dx) < 54) {
      if (asked.current === now) {
        feel('dotyk');
        return void turn.tune(SPRINGS.pop).to(now, 1.6);
      }
      feel('zatrzask');
      return void settle(now, 'page');
    }
    feel('wybor');
    settle(turn.p + Math.atan2(dx, dy) / RAD / HOUR, 'page');
  };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, PageUp: 2, PageDown: -2 }[event.key];
    if (by === undefined && event.key !== 'Home' && event.key !== 'Escape') return;
    if (event.key === 'Escape') return;
    event.preventDefault();
    feel('przeskok');
    settle(by === undefined ? now : asked.current + by, 'page');
  };

  const ticks = useMemo(
    () =>
      Array.from({ length: (TO - FROM) * 2 + 1 }, (_, i) => {
        const hour = FROM + i / 2;
        const open = count(hour);
        const angle = hour * HOUR * RAD;
        const [sin, cos] = [Math.sin(angle), -Math.cos(angle)];
        const length = 6 + Math.min(12, open) * 3.4;
        const at = (r: number) => `${(sin * r).toFixed(1)} ${(cos * r).toFixed(1)}`;
        return { hour, open, d: `M${at(R)}L${at(R - length)}`, x: sin * 222, y: cos * 222 };
      }),
    [count],
  );
  const isNow = Math.abs(value - now) < 0.01;
  return (
    <div
      ref={host}
      className="tarcza"
      style={{ height }}
      role="slider"
      tabIndex={0}
      data-own=""
      aria-label={label}
      aria-describedby={id}
      aria-valuemin={FROM}
      aria-valuemax={TO}
      aria-valuenow={value}
      aria-valuetext={isNow ? `${face(value)}, ${t('now')}` : face(value)}
      onKeyDown={keys}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div className="tarcza-sun"><i ref={night} /></div>
      <svg viewBox="-240 -240 480 480" aria-hidden="true">
        <g ref={wheel}>
          {ticks.map(({ hour, open, d, x, y }) => (
            <g key={hour}>
              <path d={d} data-none={!open || undefined} />
              {hour % 2 === 0 ? <text x={x.toFixed(1)} y={y.toFixed(1)} transform={`rotate(${hour * HOUR} ${x.toFixed(1)} ${y.toFixed(1)})`}>{hour % 24}</text> : null}
            </g>
          ))}
        </g>
      </svg>
      <i className="tarcza-hand" />
      <p id={id}><b>{face(value)}</b><small data-back={!isNow || undefined}>{isNow ? t('now') : t('toNow')}</small></p>
    </div>
  );
}
