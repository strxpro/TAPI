import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { feel } from '../feel/feel';
import { useFormat, useT } from '../i18n/core';
import { clamp } from '../motion/spring';
import { copy } from './copy';
import { PIN, pinPath } from './okno/shape';

const N = 5;
const FULL = pinPath(20);

export interface PinezkiProps {
  /** 0–5; a part of a pin is filled too. */
  value: number;
  /** px. In a row 15, beside a big number 24. */
  size?: number;
  label?: string;
}

/** A rating that shows. */
export function Pinezki({ value, size = 16, label }: PinezkiProps) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <span className="pinezki" role="img" aria-label={label ?? t('ratingOf', { n: f.number(Math.round(value * 10) / 10) })} style={{ '--pin': `${size}px` } as CSSProperties}>
      {Array.from({ length: N }, (_, i) => (
        <svg key={i} viewBox={`0 0 20 ${20 * PIN}`} aria-hidden="true">
          <path className="pinezki-no" d={FULL} />
          {value > i ? <path className="pinezki-yes" d={FULL} style={value < i + 1 ? { clipPath: `inset(0 ${((1 - (value - i)) * 100).toFixed(0)}% 0 0)` } : undefined} /> : null}
        </svg>
      ))}
    </span>
  );
}

export interface OcenaProps {
  /** 0 = nothing chosen yet. */
  value: number;
  onChange(value: number): void;
  label?: string;
}

/** A rating that is given: a tap, or a finger that slides along. It says in words what it means. */
export function Ocena({ value, onChange, label }: OcenaProps) {
  const t = useT(copy);
  const row = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const words = [t('pickRating'), t('rate1'), t('rate2'), t('rate3'), t('rate4'), t('rate5')];
  const set = (next: number) => {
    if (next === value) return;
    feel(next === N ? 'wybor' : 'przeskok');
    onChange(next);
  };
  const at = (x: number) => {
    const box = row.current?.getBoundingClientRect();
    return box ? clamp(Math.ceil(((x - box.left) / box.width) * N), 1, N) : value;
  };
  const keys = (event: KeyboardEvent) => {
    const next = { ArrowRight: value + 1, ArrowUp: value + 1, ArrowLeft: value - 1, ArrowDown: value - 1, Home: 1, End: N }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    set(clamp(next, 1, N));
  };
  return (
    <div className="ocena">
      <p key={value} className="ocena-word" aria-hidden="true">{words[value]}</p>
      <div
        ref={row}
        className="ocena-row"
        role="slider"
        tabIndex={0}
        data-own=""
        aria-label={label ?? t('rating')}
        aria-valuemin={0}
        aria-valuemax={N}
        aria-valuenow={value}
        aria-valuetext={words[value]}
        onKeyDown={keys}
        onPointerDown={(event) => {
          if (event.button) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setOn(true);
          set(at(event.clientX));
        }}
        onPointerMove={(event) => on && set(at(event.clientX))}
        onPointerUp={() => setOn(false)}
        onPointerCancel={() => setOn(false)}
      >
        {Array.from({ length: N }, (_, i) => (
          <svg key={i} viewBox={`0 0 20 ${20 * PIN}`} data-on={i < value || undefined} data-last={i === value - 1 || undefined} aria-hidden="true"><path d={FULL} /></svg>
        ))}
      </div>
    </div>
  );
}
