import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { feel } from '../feel/feel';
import { Icon, type IconName } from './icons';

/** Arrows walk through a group of radios, as everywhere else. */
export function walk(event: KeyboardEvent<HTMLElement>): void {
  const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (!by) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not([aria-disabled])')];
  const at = all.indexOf(document.activeElement as HTMLElement);
  const next = all[(at + by + all.length) % all.length];
  if (at < 0 || !next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

/**
 * Lays the ink pill under the chosen part. Its size is set at once and the way there is a `transform`, so the
 * page is not laid out again while it slides.
 */
export function usePill(value: unknown, box: { current: HTMLElement | null }, pill: { current: HTMLElement | null }): void {
  const was = useRef<{ x: number; w: number } | null>(null);
  const lay = useRef((_move: boolean) => {});
  lay.current = (move) => {
    const on = box.current?.querySelector<HTMLElement>('[data-on]');
    const el = pill.current;
    if (!el) return;
    if (!on) {
      el.style.opacity = '0';
      was.current = null;
      return;
    }
    const now = { x: on.offsetLeft, w: on.offsetWidth };
    const from = was.current;
    was.current = now;
    Object.assign(el.style, { opacity: '1', width: `${now.w}px`, transform: `translateX(${now.x}px)` });
    if (move && from && from.x !== now.x && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const ease = getComputedStyle(el).getPropertyValue('--ease-spring');
      el.animate([{ transform: `translateX(${from.x}px) scaleX(${from.w / (now.w || 1)})` }, { transform: `translateX(${now.x}px)` }], { duration: 380, easing: ease || 'ease-out' });
    }
  };
  useLayoutEffect(() => lay.current(true), [value]);
  useLayoutEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(() => lay.current(false));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [box]);
}

export interface SegmentsProps<T extends string> {
  options: readonly { id: T; name: string; icon?: IconName; disabled?: boolean; /** For a screen reader, when the name is a sign. */ label?: string }[];
  value: NoInfer<T> | null;
  onChange(value: NoInfer<T>): void;
  label: string;
  className?: string;
}

/** One of two to four, in one white track: the ink pill slides under the chosen one. */
export function Segments<T extends string>({ options, value, onChange, label, className }: SegmentsProps<T>) {
  const box = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLElement>(null);
  usePill(value, box, pill);
  return (
    <div ref={box} className={`k-segments ${className ?? ''}`} role="radiogroup" aria-label={label} onKeyDown={walk}>
      <i ref={pill} aria-hidden="true" />
      {options.map(({ id, name, icon, disabled, label: spoken }, i) => {
        const on = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            data-press=""
            data-option={id}
            data-on={on || undefined}
            aria-checked={on}
            aria-label={spoken}
            aria-disabled={disabled || undefined}
            tabIndex={on || (value === null && i === 0) ? 0 : -1}
            onClick={() => {
              if (disabled) return feel('opor');
              if (on) return;
              feel('zatrzask');
              onChange(id);
            }}
          >
            {icon ? <Icon name={icon} size={16} /> : null}
            <span>{name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** On or off. The whole 44 px answer, the drawing is 44 × 24. */
export function Switch({ value, onChange, label, disabled }: { value: boolean; onChange(value: boolean): void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="k-switch"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled}
      data-press=""
      onClick={() => {
        feel('zatrzask');
        onChange(!value);
      }}
    >
      <i />
    </button>
  );
}

/** A line with a name and a switch: "Rezerwuj online". The whole line can be tapped. */
export function SwitchRow({ children, sub, icon, value, onChange, disabled }: { children: string; sub?: ReactNode; icon?: IconName; value: boolean; onChange(value: boolean): void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="k-switchrow"
      role="switch"
      aria-checked={value}
      disabled={disabled}
      data-press=""
      onClick={() => {
        feel('zatrzask');
        onChange(!value);
      }}
    >
      {icon ? <span className="k-square"><Icon name={icon} size={16} /></span> : null}
      <span className="k-switchrow-main">{children}{sub ? <small>{sub}</small> : null}</span>
      <span className="k-switch" aria-hidden="true"><i /></span>
    </button>
  );
}

export interface OptionCardProps {
  children: string;
  sub?: ReactNode;
  icon?: IconName;
  value: boolean;
  onPress(): void;
  /** `radio` in a group with `role="radiogroup"` (default), or `checkbox`. */
  role?: 'radio' | 'checkbox';
  disabled?: boolean;
  id?: string;
}

/** One choice with a sentence under it: a card that takes the accent and a tick when it is chosen. */
export function OptionCard({ children, sub, icon, value, onPress, role = 'radio', disabled, id }: OptionCardProps) {
  return (
    <button
      type="button"
      className="k-option"
      role={role}
      aria-checked={value}
      aria-disabled={disabled || undefined}
      data-option={id}
      data-press=""
      onClick={() => {
        if (disabled) return feel('opor');
        if (value && role === 'radio') return;
        feel('zatrzask');
        onPress();
      }}
    >
      {icon ? <span className="k-square"><Icon name={icon} size={16} /></span> : null}
      <span className="k-option-main">{children}{sub ? <small>{sub}</small> : null}</span>
      <span className="k-tick" data-on={value || undefined}>{value ? <Icon name="check" size={12} weight={3.2} /> : null}</span>
    </button>
  );
}
