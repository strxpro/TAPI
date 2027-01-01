/** The year of birth on the edge of a big wheel. The finger turns it, it goes on by itself, and every year is a tick in the hand. */
import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { calm, clamp, onDraw, rubber, smooth, Spring, SPRINGS, useDrag } from '../../motion';
import { copy } from './copy';
import { middle, pop, span, type Part } from './stage';

/** Degrees for one year: sixty of them go around. */
const PITCH = 6;
const AROUND = 360 / PITCH;
const LABEL = 5;
const RAD = Math.PI / 180;

export interface LataProps {
  value: number | null;
  onChange(year: number): void;
  /** Where the wheel stands while nobody has touched it. */
  start: number;
  from: number;
  to: number;
  part: Ref<Part>;
  onEnter(): void;
  /** The rim has another place now, and the pin on it with it. */
  onMoved(): void;
}
export function Lata({ value, onChange, start, from, to, part, onEnter, onMoved }: LataProps) {
  const t = useT(copy);
  const host = useRef<HTMLDivElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const [turn] = useState(() => new Spring(value ?? start, SPRINGS.page));
  const [size, setSize] = useState({ r: 300, top: 0, text: 120, seen: 13 });
  const [typed, setTyped] = useState<string | null>(null);
  const shown = useRef({ year: Math.round(value ?? start), t: 1 });
  const touched = useRef(value !== null);
  const dragging = useRef(false);
  const latest = useRef({ onChange, onMoved, r: size.r, seen: size.seen });
  latest.current = { onChange, onMoved, r: size.r, seen: size.seen };
  useLayoutEffect(() => latest.current.onMoved(), [size]);

  const write = useCallback((year: number, way: number) => {
    const el = number.current;
    if (!el) return;
    [...String(year).padStart(4, '0')].forEach((sign, i) => {
      const digit = el.children[i];
      if (!(digit instanceof HTMLElement) || digit.textContent === sign) return;
      digit.textContent = sign;
      if (way && !calm()) digit.animate([{ transform: `translateY(${way * 34}%) scaleY(0.72)` }, { transform: 'none' }], { duration: 190, easing: 'cubic-bezier(0.25, 1.5, 0.45, 1)' });
    });
  }, []);
  const draw = useCallback(() => {
    const at = turn.p;
    const { t: open } = shown.current;
    const grown = Math.max(0.0001, pop(open));
    // It grows out of its top, where the pin stands, and unrolls on the way.
    if (wheel.current) wheel.current.style.transform = `translateY(${((grown - 1) * latest.current.r).toFixed(2)}px) rotate(${(-at * PITCH - (1 - open) * 150).toFixed(2)}deg) scale(${grown.toFixed(4)})`;
    labels.current.forEach((el, k) => {
      if (!el) return;
      const year = k * LABEL + AROUND * Math.round((at - k * LABEL) / AROUND);
      const text = year < from || year > to ? '' : String(year);
      if (el.textContent !== text) el.textContent = text;
      // What has gone down behind the button is not read through it.
      el.style.opacity = smooth(Math.abs(year - at), latest.current.seen, latest.current.seen - 2).toFixed(2);
    });
    const year = clamp(Math.round(at), from, to);
    if (year === shown.current.year) return;
    const way = Math.sign(year - shown.current.year);
    shown.current.year = year;
    write(year, way);
    if (!touched.current) return;
    feel(dragging.current || Math.abs(turn.v) < 26 ? 'przeskok' : 'szept');
    // On its way to a year it only passes the others: a quick „Dalej” must not take one of them.
    if (dragging.current) latest.current.onChange(year);
  }, [turn, from, to, write]);
  useImperativeHandle(part, () => ({
    // The pin that points at the year stands on the rim, and the wheel grows out from under it.
    spot: () => {
      const { x, y, w } = middle(host.current?.querySelector('.rj-lata-hand'));
      return { x, y, s: w, form: 1, stay: true };
    },
    draw(open) {
      shown.current.t = smooth(open, 0, 0.92);
      const el = number.current?.parentElement;
      if (el) {
        const n = span(open, 0.3, 1);
        el.style.transform = `translateY(${((1 - pop(n)) * 90).toFixed(1)}px) scale(${(0.3 + 0.7 * pop(n)).toFixed(3)})`;
        el.style.opacity = smooth(n, 0, 0.5).toFixed(3);
      }
      draw();
    },
  }), [draw]);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = ({ w, h }: { w: number; h: number }) => {
      if (!w || !h) return;
      // Letters as wide as the screen, the rim right under them.
      const text = Math.min(w * 0.4, h * 0.36);
      const r = Math.max(210, w * 0.74);
      const top = text * 1.02 + clamp(h * 0.12, 46, 74);
      // How many years from the pin a label still stands whole above the button.
      const button = h + parseFloat(getComputedStyle(el).marginBottom);
      let seen = 0;
      while (seen < 13 && top + r - (r - 85) * Math.cos(seen * PITCH * RAD) + 40 * Math.sin(seen * PITCH * RAD) < button) seen += 0.5;
      setSize({ r, top, text, seen: seen + 1 });
    };
    measure({ w: el.clientWidth, h: el.clientHeight });
    return watchSize(el, measure);
  }, []);
  useLayoutEffect(() => {
    write(shown.current.year, 0);
    draw();
    const off = onDraw(draw);
    return () => {
      off();
      turn.stop();
    };
  }, [draw, turn, write]);

  const goTo = (year: number, velocity?: number) => {
    touched.current = true;
    const goal = clamp(Math.round(year), from, to);
    turn.tune({ k: 120, c: 17 }).to(goal, velocity);
    latest.current.onChange(goal);
  };
  const grip = useRef(0);
  const drag = useDrag({
    axis: 'x', slop: 5,
    onStart() {
      dragging.current = true;
      touched.current = true;
      grip.current = turn.p;
      setTyped(null);
    },
    onMove({ dx }) {
      const at = grip.current - dx / (latest.current.r * PITCH * RAD);
      const over = at < from ? at - from : at > to ? at - to : 0;
      turn.set(over ? clamp(at, from, to) + rubber(over, 5) : at);
    },
    onEnd({ vx }) {
      dragging.current = false;
      const v = -vx / (latest.current.r * PITCH * RAD);
      if (Math.abs(v) > 26) feel('rozped');
      goTo(turn.p + v * 0.42, v);
    },
  });
  /** Pressed while it was turning: it stops there. */
  const caught = useRef(false);
  const tap = (event: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left - box.width / 2, box.top + size.top + size.r - event.clientY];
    const by = Math.round(Math.atan2(x, y) / RAD / PITCH);
    if (caught.current) goTo(turn.p);
    else if (by) goTo(turn.t + by);
    else goTo(turn.t);
  };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key];
    if (event.key === 'Enter') return onEnter();
    if (!by) return;
    event.preventDefault();
    goTo((touched.current ? turn.t : start) + by);
  };
  const type = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setTyped(digits);
    if (digits.length < 4) return;
    const year = Number(digits);
    if (year < from || year > to) return feel('odmowa');
    feel('zatrzask');
    goTo(year);
  };
  const year = value ?? start;
  const wrong = typed?.length === 4 && (Number(typed) < from || Number(typed) > to);
  return (
    <div ref={host} className="rj-lata" data-fresh={value === null || undefined} style={{ '--r': `${size.r}px`, '--top': `${size.top}px`, '--year': `${size.text}px` } as CSSProperties}>
      <div className="rj-lata-year" data-wrong={wrong || undefined}>
        <div ref={number} aria-hidden="true" data-hidden={typed !== null || undefined}><span /><span /><span /><span /></div>
        {typed !== null ? <div className="rj-lata-typed" aria-hidden="true">{Array.from({ length: 4 }, (_, i) => <span key={`${i}${typed[i] ?? ''}`} data-none={typed[i] === undefined || undefined}>{typed[i] ?? '0'}</span>)}</div> : null}
        <input inputMode="numeric" autoComplete="bday-year" enterKeyHint="done" maxLength={5} aria-label={t('yearType')} value={typed ?? (value === null ? '' : String(value))}
          onFocus={(event) => { setTyped(''); event.currentTarget.select(); }} onBlur={() => setTyped(null)} onChange={(event) => type(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} />
      </div>
      <div className="rj-lata-room" {...drag} onPointerDown={(event) => { caught.current = !turn.still; if (caught.current) turn.set(turn.p); drag.onPointerDown(event); }} role="slider" tabIndex={0} aria-label={t('yearSay')} aria-valuemin={from} aria-valuemax={to} aria-valuenow={year} onKeyDown={keys} onClick={tap}>
        <div ref={wheel} className="rj-lata-wheel">
          {Array.from({ length: AROUND }, (_, i) => <i key={i} data-five={i % LABEL === 0 || undefined} style={{ transform: `rotate(${i * PITCH}deg)` }} />)}
          {Array.from({ length: AROUND / LABEL }, (_, k) => <b key={k} style={{ transform: `rotate(${k * LABEL * PITCH}deg)` }}><span ref={(el) => { labels.current[k] = el; }} /></b>)}
        </div>
      </div>
      <span className="rj-lata-hand" aria-hidden="true" />
    </div>
  );
}
