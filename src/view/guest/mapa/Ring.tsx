/** The ring of the old app: a thin track, the accent drawn over it, a mint dot on its way round. */
import { useEffect, useState, type ReactNode } from 'react';
import './ring.css';

interface Props {
  /** 0–1. */
  value: number;
  /** px. */
  size: number;
  stroke: number;
  /** The mint dot goes round. */
  dot?: boolean;
  children?: ReactNode;
}

export function Ring({ value, size, stroke, dot, children }: Props) {
  // Drawn from nothing when it appears, then from where it stands.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(Math.min(1, Math.max(0, value))));
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const r = (size - stroke) / 2;
  const mid = size / 2;
  return (
    <span className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" strokeWidth={stroke} aria-hidden="true">
        <circle cx={mid} cy={mid} r={r} className="ring-track" />
        {/* A round cap would paint a dot at zero. */}
        <circle cx={mid} cy={mid} r={r} className="ring-line" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - shown} opacity={value > 0 ? 1 : 0} transform={`rotate(-90 ${mid} ${mid})`} />
        {dot ? <g className="ring-orbit"><circle cx={mid} cy={stroke / 2} r={stroke * 0.46} /></g> : null}
      </svg>
      {children ? <span className="ring-in">{children}</span> : null}
    </span>
  );
}
