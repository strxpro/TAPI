/** A knob for a sum of money. It turns after the finger around its middle, clicks on every step, and the last step is „no limit”. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { feel } from '../../kit';
import { clamp, onDraw, Spring, SPRINGS, wake } from '../../motion';
import './knob.css';

const SIZE = 168;
const R = 66;
const THICK = 22;
/** The knob starts at seven o’clock and ends at five. */
const FROM = 225;
const SWEEP = 270;
const at = (degrees: number, r = R) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return { x: SIZE / 2 + r * Math.cos(a), y: SIZE / 2 + r * Math.sin(a) };
};
const arc = (part: number) => {
  const [a, b] = [at(FROM), at(FROM + SWEEP * part)];
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}A${R} ${R} 0 ${part * SWEEP > 180 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
};

export interface KnobProps {
  /** Which of the steps, 0 … `last`. */
  step: number;
  last: number;
  onStep(step: number): void;
  /** "120 zł": big in the middle. */
  text: string;
  note: string;
  label: string;
  /** px across, 168 by itself. */
  size?: number;
}

export function Knob({ step, last, onStep, text, note, label, size = SIZE }: KnobProps) {
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const grip = useRef<SVGGElement>(null);
  const [turn] = useState(() => new Spring(step / last, SPRINGS.tab));
  const held = useRef<{ was: number; part: number } | null>(null);
  const draw = useRef(() => {});
  draw.current = () => {
    const part = clamp(turn.p, 0.004, 1);
    line.current?.setAttribute('d', arc(part));
    const { x, y } = at(FROM + SWEEP * part);
    grip.current?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
  };
  useEffect(() => {
    draw.current();
    return onDraw(() => draw.current());
  }, []);
  useEffect(() => {
    if (held.current) return;
    turn.to(step / last);
    wake();
  }, [step, last, turn]);

  const angle = (event: PointerEvent) => {
    const { left, top, width, height } = root.current!.getBoundingClientRect();
    return (Math.atan2(event.clientX - left - width / 2, top + height / 2 - event.clientY) * 180) / Math.PI;
  };
  const go = (part: number) => {
    const next = Math.round(part * last);
    if (next === step) return;
    feel(next === last || next === 0 ? 'kres' : 'przeskok');
    onStep(next);
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const far = Math.hypot(event.clientX - left - width / 2, event.clientY - top - height / 2);
    if (far < (R - THICK * 1.4) * (width / SIZE)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const now = angle(event);
    // A touch on the ring brings the grip there; from then on only the turning counts, so it never jumps over the gap.
    const from = (((now - FROM) % 360) + 360) % 360;
    const part = from > SWEEP ? (from > SWEEP + (360 - SWEEP) / 2 ? 0 : 1) : from / SWEEP;
    held.current = { was: now, part };
    feel('dotyk');
    turn.to(part);
    wake();
    go(part);
  };
  const move = (event: PointerEvent) => {
    const on = held.current;
    if (!on) return;
    const now = angle(event);
    const by = ((now - on.was + 540) % 360) - 180;
    on.was = now;
    on.part += by / SWEEP;
    const part = clamp(on.part, 0, 1);
    on.part = clamp(on.part, -0.12, 1.12);
    turn.set(part);
    draw.current();
    go(part);
  };
  const up = () => {
    if (!held.current) return;
    held.current = null;
    feel('zatrzask');
    turn.to(step / last);
    wake();
  };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -last, End: last }[event.key];
    if (!by) return;
    event.preventDefault();
    go(clamp(step + by, 0, last) / last);
  };
  return (
    <div ref={root} className="od-knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={step} aria-valuetext={`${text}, ${note}`} style={{ width: size, height: size }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <path className="od-knob-way" d={arc(1)} strokeWidth={THICK} />
        <path ref={line} className="od-knob-line" strokeWidth={THICK} />
        <g ref={grip}><circle r={17} className="od-knob-grip" /><path d="M-4 -4v8M0 -4v8M4 -4v8" className="od-knob-mark" /></g>
      </svg>
      <span><b data-long={text.length > 7 || undefined}>{text}</b><small>{note}</small></span>
    </div>
  );
}
