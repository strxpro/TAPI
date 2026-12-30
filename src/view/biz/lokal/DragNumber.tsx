import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { feel, Icon, Word } from '../../kit';
import { useDrag } from '../../motion/gestures';
import { clamp, onDraw, rubber, Spring, SPRINGS } from '../../motion/spring';
import { useT } from '../../i18n/core';
import { copy } from './copy';
import './common.css';

export interface DragNumberProps {
  /** `null` = the end called `none`: "bez limitu", "bez ceny". */
  value: number | null;
  onChange(value: number | null): void;
  min: number;
  max: number;
  step: number;
  /** One more place beyond the scale. */
  none?: 'start' | 'end';
  /** What the big letters say. */
  text(value: number | null): string;
  /** What is being set, for a screen reader. */
  label: string;
  /** px between two steps. */
  px?: number;
  /** Every how many steps the scale has a tall tick and the hand feels more. */
  major?: number;
  /** A touch on the number opens the keyboard. `undefined` = not a number. */
  read?(typed: string): number | null | undefined;
  write?(value: number | null): string;
  grow?: number;
  height?: number;
  /** Without the two keys, for a narrow place. */
  bare?: boolean;
  align?: 'start' | 'middle';
}

/** A number that is dragged: the finger moves the scale under it, a throw rolls on, every step is felt. */
export function DragNumber({ value, onChange, min, max, step, none, text, label, px = 11, major = 5, read, write, grow = 1, height, bare = false, align = 'middle' }: DragNumberProps) {
  const t = useT(copy);
  const first = min / step - (none === 'start' ? 1 : 0);
  const last = max / step + (none === 'end' ? 1 : 0);
  const placeOf = (v: number | null) => (v === null ? (none === 'start' ? first : last) : v / step);
  const valueAt = (place: number): number | null => {
    const near = Math.round(place);
    if (none === 'start' && near < min / step) return null;
    if (none === 'end' && near > max / step) return null;
    return clamp(near * step, min, max);
  };
  const [at] = useState(() => new Spring(placeOf(value), SPRINGS.tab));
  const ticks = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const from = useRef(0);
  const now = useRef(value);
  now.current = value;
  const ends = useRef({ first, last, valueAt, onChange, major });
  ends.current = { first, last, valueAt, onChange, major };
  const live = useRef(false);
  const [typed, setTyped] = useState<string | null>(null);

  useEffect(() => {
    const draw = () => {
      const { valueAt: read, onChange: tell, major: big, first: low, last: high } = ends.current;
      if (ticks.current) {
        const turn = (((-at.p * px) % (px * big)) + px * big) % (px * big);
        ticks.current.style.transform = `translateX(${turn.toFixed(1)}px)`;
      }
      if (!live.current) return;
      const next = read(clamp(at.p, low, high));
      if (next !== now.current) {
        const place = Math.round(clamp(at.p, low, high));
        feel(next === null || place % big === 0 ? 'dotyk' : 'przeskok');
        now.current = next;
        tell(next);
      }
      if (at.still) live.current = false;
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      at.stop();
    };
  }, [at, px]);
  // Changed from outside: the scale follows.
  useEffect(() => {
    if (!live.current) at.set(placeOf(value));
  }, [value, at, first, last]);

  const go = (by: number) => {
    const start = live.current ? at.t : placeOf(value);
    const next = clamp(by > 0 ? Math.floor(start + 1e-6) + by : Math.ceil(start - 1e-6) + by, first, last);
    if (next === start) return feel('opor');
    live.current = true;
    at.tune(SPRINGS.pack).to(next);
  };
  const drag = useDrag({
    axis: 'x',
    slop: 5,
    onStart() {
      live.current = true;
      from.current = at.p;
      at.set(at.p);
    },
    onMove({ dx }) {
      live.current = true;
      const goal = from.current - dx / px;
      const inside = clamp(goal, first, last);
      at.set(inside + (goal === inside ? 0 : rubber(goal - inside, 2)));
    },
    onEnd({ vx }) {
      live.current = true;
      const goal = Math.round(clamp(at.p - (vx * 0.16) / px, first, last));
      if (Math.abs(vx) > 900) feel('rozped');
      at.tune(SPRINGS.tab).to(goal, -vx / px);
    },
  });
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: major, PageDown: -major }[event.key];
    if (by) {
      event.preventDefault();
      go(by);
    } else if (read && event.key === 'Enter') type();
  };
  const type = () => {
    if (!read || !input.current) return;
    at.set(placeOf(value));
    live.current = false;
    setTyped(write ? write(value) : value === null ? '' : String(value));
    // In the same touch, or the phone opens no keyboard.
    input.current.focus({ preventScroll: true });
    requestAnimationFrame(() => input.current?.select());
  };
  const finish = () => {
    if (typed === null || !read) return;
    const next = read(typed);
    setTyped(null);
    if (next === undefined || (next === null && !none)) return feel('opor');
    const good = next === null ? null : clamp(next, min, max);
    feel(good === next ? 'zatrzask' : 'opor');
    if (good !== value) onChange(good);
  };

  return (
    <div className="b-drag" data-own-drag="" data-typing={typed !== null || undefined} style={{ '--grow': grow, '--px': `${px}px`, '--major': major, ...(height !== undefined && { flex: 'none', height }) } as CSSProperties}>
      <div
        className="b-drag-hand"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value ?? (none === 'start' ? min : max)}
        aria-valuetext={text(value)}
        onKeyDown={keys}
        onClick={type}
        onPointerDown={drag.onPointerDown}
        style={drag.style}
      >
        <Word align={align} valign="middle" lines={1}>{text(value)}</Word>
      </div>
      {read ? (
        <input
          ref={input}
          className="b-drag-type"
          tabIndex={-1}
          aria-hidden={typed === null}
          aria-label={t('typeIt', { what: label })}
          inputMode="decimal"
          autoComplete="off"
          value={typed ?? ''}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={finish}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        />
      ) : null}
      <div className="b-ruler">
        {bare ? null : <button type="button" className="k-iconbutton" data-look="paper" data-press="" aria-label={`${label} −`} style={{ width: 44, height: 44 }} onClick={() => go(-1)}><Icon name="minus" size={18} /></button>}
        <div className="b-ruler-track" onPointerDown={drag.onPointerDown} aria-hidden="true">
          <div ref={ticks} className="b-ruler-ticks" />
          <div className="b-ruler-now" />
        </div>
        {bare ? null : <button type="button" className="k-iconbutton" data-look="paper" data-press="" aria-label={`${label} +`} style={{ width: 44, height: 44 }} onClick={() => go(1)}><Icon name="plus" size={18} /></button>}
      </div>
    </div>
  );
}
