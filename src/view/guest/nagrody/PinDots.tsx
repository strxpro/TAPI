/** The ring of dots a stamp leaves round its pin. Full ones say how much: a level, the weeks, the hours of waiting. */
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { PIN } from '../../kit';
import { dotsAround, dotsFor } from './dots';
import './dots.css';

interface Props {
  /** Width of the pin inside, px. */
  size: number;
  /** How much of the ring is full, 0–1. */
  part: number;
  /** Where it stood a moment ago: the dots from there on are printed one after another. */
  from?: number;
  count?: number;
  /** Diameter of a dot, px. */
  dot?: number;
  gap?: number;
  /** Runs round while somebody waits for an answer. */
  busy?: boolean;
  /** The dots wait for the stamp. */
  hidden?: boolean;
  children?: ReactNode;
  className?: string;
}

export function PinDots({ size, part, from, count = 28, dot = Math.max(5, size * 0.04), gap = dot * 2.1, busy = false, hidden = false, children, className }: Props) {
  const all = useMemo(() => dotsAround(size, gap, count), [size, gap, count]);
  const full = dotsFor(part, count);
  const old = from === undefined ? full : Math.min(full, dotsFor(from, count));
  return (
    <span className={`dots ${className ?? ''}`} data-busy={busy || undefined} data-hidden={hidden || undefined} style={{ width: size, height: size * PIN, '--dot': `${dot.toFixed(1)}px`, '--count': count } as CSSProperties}>
      {children}
      {all.map(({ x, y }, i) => (
        <i key={i} aria-hidden="true" data-on={i < full || undefined} data-new={(i >= old && i < full) || undefined} style={{ left: x, top: y, '--n': i, '--late': Math.max(0, i - old) } as CSSProperties} />
      ))}
    </span>
  );
}
