/** A picture under the finger: one moves it, two (or the slider) bring it closer. What it means is up to the parent. */
import { useRef, type ReactNode } from 'react';
import { feel } from '../../kit';

export interface Hand { x: number; y: number; zoom: number }

/** `onChange` gets how far the finger went (px) and how many times closer, since the last call. */
export function Under({ label, onMove, onEnd, children, className }: { label: string; onMove(by: Hand): void; onEnd?(): void; children: ReactNode; className?: string }) {
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const middle = () => {
    const all = [...fingers.current.values()];
    const x = all.reduce((sum, one) => sum + one.x, 0) / all.length;
    const y = all.reduce((sum, one) => sum + one.y, 0) / all.length;
    const [a, b] = all;
    return { x, y, wide: a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 };
  };
  const drop = (id: number) => {
    if (fingers.current.delete(id) && !fingers.current.size) (feel('klocek'), onEnd?.());
  };
  return (
    <div
      className={`bv-under ${className ?? ''}`}
      role="group"
      aria-label={label}
      tabIndex={0}
      data-own-drag=""
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        if (!fingers.current.size) feel('ugiecie');
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }}
      onPointerMove={(event) => {
        if (!fingers.current.has(event.pointerId)) return;
        const before = middle();
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const after = middle();
        onMove({ x: after.x - before.x, y: after.y - before.y, zoom: before.wide > 20 && after.wide > 20 ? after.wide / before.wide : 1 });
      }}
      onPointerUp={(event) => drop(event.pointerId)}
      onPointerCancel={(event) => drop(event.pointerId)}
      onKeyDown={(event) => {
        const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
        if (!step) return;
        event.preventDefault();
        onMove({ x: step[0] ?? 0, y: step[1] ?? 0, zoom: 1 });
      }}
    >
      {children}
    </div>
  );
}

export function Range({ label, value, min, max, step, onChange, onEnd, hue = false }: { label: string; value: number; min: number; max: number; step: number; onChange(value: number): void; onEnd?(): void; /** The colours of the whole circle on the rail. */ hue?: boolean }) {
  const was = useRef(Math.round(value / step / 4));
  return (
    <input className="bv-range" data-hue={hue || undefined} type="range" aria-label={label} min={min} max={max} step={step} value={value} style={{ '--at': (value - min) / (max - min) } as object}
      data-own-drag="" onPointerUp={onEnd} onKeyUp={onEnd}
      onChange={(event) => {
        const next = Number(event.target.value);
        const notch = Math.round(next / step / 4);
        if (notch !== was.current) feel('przeskok');
        was.current = notch;
        onChange(next);
      }} />
  );
}
