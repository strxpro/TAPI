/** Six figures from the e-mail. One field under all the tiles, so the phone can fill it in, and a pasted "123 456" is right too. */
import { useEffect, useId, useRef, useState } from 'react';
import { feel, Icon, shake } from '../../kit';
import './live.css';

const COUNT = 6;
export interface CodeProps {
  label: string;
  value: string;
  onChange(value: string): void;
  /** The sixth figure is there. */
  onDone(value: string): void;
  busy: boolean;
  /** It was the right one: said on the figures themselves. */
  right?: boolean;
  error?: string | undefined;
}
export function Code({ label, value, onChange, onDone, busy, right = false, error }: CodeProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!error) return;
    shake(box.current);
    feel('odmowa');
    input.current?.focus({ preventScroll: true });
  }, [error]);
  const take = (typed: string) => {
    const next = typed.replace(/\D/g, '').slice(0, COUNT);
    if (busy || next === value) return;
    if (next.length > value.length) feel('ugiecie');
    onChange(next);
    if (next.length === COUNT) onDone(next);
  };
  const signs = [...value];
  return (
    <>
      <div ref={box} className="we-code" data-full={signs.length === COUNT || undefined} data-right={right || undefined}>
        <div className="we-code-tiles" aria-hidden="true">
          {Array.from({ length: COUNT }, (_, i) => <i key={i} data-next={(on && !busy && i === signs.length) || undefined} style={{ '--n': i } as object}>{signs[i] ? <b key={signs[i]}>{signs[i]}</b> : null}</i>)}
        </div>
        {right ? <span className="we-code-ok" role="img" aria-label={label}><Icon name="check" size={56} weight={4} /></span> : null}
        {/* No maxLength: it would cut "123 456" before the space is taken out. */}
        <input ref={input} type="text" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" aria-label={label} aria-busy={busy || undefined} aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}e` : undefined} readOnly={busy} value={value} onChange={(event) => take(event.target.value)} onFocus={() => setOn(true)} onBlur={() => setOn(false)}
          onSelect={(event) => { const el = event.currentTarget; if (el.selectionStart === el.selectionEnd && el.selectionEnd !== el.value.length) el.setSelectionRange(el.value.length, el.value.length); }} />
      </div>
      {error ? <p id={`${id}e`} className="we-note" role="alert">{error}</p> : null}
    </>
  );
}
