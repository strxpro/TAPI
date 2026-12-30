import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { feel } from '../feel/feel';
import { calm } from '../motion/spring';
import { useT } from '../i18n/core';
import type { Tone } from '../theme/tokens';
import { copy } from './copy';
import { squeeze, whenFont } from './lettering';

/** Shakes when an error appears: again for the next one, not on every key. */
function useShake(error: ReactNode, box: { current: HTMLElement | null }): void {
  const wrong = Boolean(error);
  useEffect(() => {
    if (!wrong) return;
    feel('opor');
    if (calm()) return;
    box.current?.animate([0, -9, 8, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340, easing: 'ease-out' });
  }, [wrong, box]);
}

/** Big letters give way to what is written: narrower first, then smaller. The end of a very long name still scrolls. */
function useSqueeze(on: boolean, box: { current: HTMLElement | null }, value: string, label: string): void {
  const draw = useRef(() => {});
  draw.current = () => {
    const input = on ? box.current?.querySelector('input') : null;
    if (!input) return;
    const { paddingLeft, paddingRight } = getComputedStyle(input);
    const w = input.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    for (const [el, text] of [[input, value || label], [input.labels?.[0], label]] as const) {
      if (!el) continue;
      const { size, stretch } = squeeze(text, w, rem * 2.75, 80, rem * 1.6);
      el.style.fontSize = `${size.toFixed(2)}px`;
      el.style.fontStretch = `${stretch.toFixed(2)}%`;
    }
  };
  useLayoutEffect(() => draw.current(), [on, value, label]);
  useLayoutEffect(() => {
    if (!on || !box.current) return;
    const observer = new ResizeObserver(() => draw.current());
    observer.observe(box.current);
    const off = whenFont(() => draw.current());
    return () => {
      observer.disconnect();
      off();
    };
  }, [on, box]);
}

type Native = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'size' | 'height' | 'prefix' | 'className' | 'style' | 'children'>;

export interface FieldProps extends Native {
  /** Lies in the empty field, then shrinks and stays above what was written. */
  label: string;
  value: string;
  onChange(value: string): void;
  /** Under the field. The field shakes when it appears. */
  error?: ReactNode;
  /** Under the field when there is no error. */
  hint?: ReactNode;
  tone?: Tone;
  /** At the right edge: a unit ("zł") or a small button. */
  end?: ReactNode;
  /** `word`: big letters, for a search or the name of an offer. */
  look?: 'text' | 'word';
  ref?: Ref<HTMLInputElement>;
}

export function Field({ label, value, onChange, error, hint, tone = 'block', end, look = 'text', ref, id, ...input }: FieldProps) {
  const own = useId();
  const box = useRef<HTMLDivElement>(null);
  useShake(error, box);
  useSqueeze(look === 'word', box, value, label);
  const field = id ?? own;
  const note = error ?? hint;
  return (
    <div ref={box} className="k-field" data-look={look} data-filled={value !== '' || undefined} data-wrong={Boolean(error) || undefined}>
      <div className="k-field-box" data-tone={tone}>
        <label htmlFor={field}>{label}</label>
        <input {...input} ref={ref} id={field} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={Boolean(error) || undefined} aria-describedby={note ? `${field}-note` : undefined} />
        {end ? <div className="k-field-end">{end}</div> : null}
      </div>
      {note ? <p id={`${field}-note`} className="k-text k-note k-field-note" role={error ? 'alert' : undefined}>{note}</p> : null}
    </div>
  );
}

export interface AreaProps {
  label: string;
  value: string;
  onChange(value: string): void;
  error?: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  /** Shows how many characters are left when few remain. */
  max?: number;
  rows?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  onBlur?(): void;
  ref?: Ref<HTMLTextAreaElement>;
}

/** A longer text. Grows with what is written. */
export function Area({ label, value, onChange, error, hint, tone = 'block', max, rows = 3, ref, ...rest }: AreaProps) {
  const field = useId();
  const box = useRef<HTMLDivElement>(null);
  useShake(error, box);
  const left = max === undefined ? null : max - value.length;
  const note = error ?? (left !== null && left <= 40 ? left : hint);
  return (
    <div ref={box} className="k-field k-area" data-filled={value !== '' || undefined} data-wrong={Boolean(error) || undefined}>
      <div className="k-field-box" data-tone={tone}>
        <label htmlFor={field}>{label}</label>
        {/* The hidden copy gives the height; the field lies over it. */}
        <div className="k-area-grow" style={{ minHeight: `${rows * 1.3 + 0.2}em` }}>
          <span aria-hidden="true">{`${value}\u200b`}</span>
          <textarea {...rest} ref={ref} id={field} value={value} maxLength={max} rows={rows} onChange={(event) => onChange(event.target.value)} aria-invalid={Boolean(error) || undefined} aria-describedby={note !== undefined ? `${field}-note` : undefined} />
        </div>
      </div>
      {note !== undefined && note !== null ? <p id={`${field}-note`} className="k-text k-note k-field-note" role={error ? 'alert' : undefined}>{note}</p> : null}
    </div>
  );
}

export interface DigitsProps {
  value: string;
  onChange(value: string): void;
  /** Called once, when the last box is filled. */
  onDone?(value: string): void;
  label: string;
  length?: number;
  /** Coupon codes have letters too. */
  letters?: boolean;
  error?: ReactNode;
  busy?: boolean;
  autoFocus?: boolean;
  tone?: Tone;
}

/** A code in boxes. It is one real field underneath, so paste and the code from the message work by themselves. */
export function Digits({ value, onChange, onDone, label, length = 6, letters = false, error, busy = false, autoFocus, tone = 'block' }: DigitsProps) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState(false);
  const note = useId();
  useShake(error, box);
  const take = (raw: string) => {
    const clean = (letters ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '') : raw.replace(/\D/g, '')).slice(0, length);
    if (clean === value) return;
    if (clean.length > value.length) feel('dotyk');
    onChange(clean);
    if (clean.length === length) {
      feel('klocek');
      onDone?.(clean);
    }
  };
  return (
    <div className="k-field">
      <div ref={box} className={`k-digits ${busy ? 'k-pulse' : ''}`} style={{ gridTemplateColumns: `repeat(${length}, 1fr)` }} data-focus={focus || undefined}>
        {Array.from({ length }, (_, i) => (
          <span key={i} data-tone={i < value.length ? 'active' : tone} data-next={(focus && i === Math.min(value.length, length - 1)) || undefined} aria-hidden="true">
            {value[i] ? <b key={value[i]}>{value[i]}</b> : null}
          </span>
        ))}
        <input
          ref={input}
          value={value}
          onChange={(event) => take(event.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          // The caret always stands at the end: a box is not a place to edit.
          onSelect={(event) => event.currentTarget.setSelectionRange(value.length, value.length)}
          aria-label={label}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? note : undefined}
          inputMode={letters ? 'text' : 'numeric'}
          autoComplete={letters ? 'off' : 'one-time-code'}
          autoCapitalize={letters ? 'characters' : 'none'}
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          autoFocus={autoFocus}
          readOnly={busy}
        />
      </div>
      {error ? <p id={note} className="k-text k-note k-field-note" role="alert">{error}</p> : null}
    </div>
  );
}

export interface StepperProps {
  value: number;
  onChange(value: number): void;
  min?: number;
  max?: number;
  step?: number;
  /** "2 osoby": already in the right form. Without it the bare number. */
  text?: string;
  /** What is being counted, for a screen reader. */
  label: string;
}

/** A small number with − and +. */
export function Stepper({ value, onChange, min = 0, max = 99, step = 1, text, label }: StepperProps) {
  const t = useT(copy);
  const go = (by: number) => {
    const next = Math.min(max, Math.max(min, value + by));
    feel(next === value ? 'opor' : 'dotyk');
    if (next !== value) onChange(next);
  };
  return (
    <div className="k-stepper" role="group" aria-label={label}>
      <output className="k-text k-row" aria-live="polite">{text ?? value}</output>
      <div>
        <button type="button" className="k-key" data-tone="deep" data-press="" aria-label={t('less')} aria-disabled={value <= min || undefined} onClick={() => go(-step)}>{'\u2212'}</button>
        <button type="button" className="k-key" data-tone="deep" data-press="" aria-label={t('more')} aria-disabled={value >= max || undefined} onClick={() => go(step)}>+</button>
      </div>
    </div>
  );
}
