import { useEffect, useRef } from 'react';
import { feel, Icon } from '../../kit';
import './rezerwacje.css';

/** How long a finger rests before the numbers run, and how fast they do. Not a motion: a pace to stop at. */
const WAIT_MS = 420;
const RUN_MS = 110;

/** A line of a card: what it is, how much it is, and two keys for the thumb. */
export function Dial({ name, value, text, min, max, step = 1, onChange }: { name: string; value: number; text: string; min: number; max: number; step?: number; onChange(value: number): void }) {
  const go = (by: number) => onChange(Math.min(max, Math.max(min, value + by)));
  return (
    <div className="rz-dial" role="group" aria-label={`${name}: ${text}`}>
      <span><small>{name}</small><b key={text} className="k-quick">{text}</b></span>
      <Step sign="−" label={`− ${name}`} disabled={value <= min} onPress={() => go(-step)} />
      <Step sign="+" label={`+ ${name}`} disabled={value >= max} onPress={() => go(step)} />
    </div>
  );
}

/** One step at a touch; held, it runs on by itself. */
export function Step({ sign, label, disabled = false, onPress }: { sign: '−' | '+'; label: string; disabled?: boolean; onPress(): void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ran = useRef(false);
  const now = useRef({ disabled, onPress });
  now.current = { disabled, onPress };
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const go = () => {
    if (now.current.disabled) return feel('opor');
    feel('przeskok');
    now.current.onPress();
  };
  const run = () => {
    ran.current = true;
    if (now.current.disabled) return;
    go();
    timer.current = setTimeout(run, RUN_MS);
  };
  return (
    <button
      type="button"
      className="k-key"
      data-more={sign === '+' ? '' : undefined}
      data-press=""
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!ran.current) go();
        ran.current = false;
      }}
      onPointerDown={() => {
        stop();
        ran.current = false;
        timer.current = setTimeout(run, WAIT_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Icon name={sign === '+' ? 'plus' : 'minus'} size={18} weight={2} />
    </button>
  );
}
