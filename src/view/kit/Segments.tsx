import type { ReactNode } from 'react';
import { feel } from '../feel/feel';
import { Icon, type IconName } from './icons';
import { PIN, pinPath } from './okno/shape';
import { Pasek, type PasekOption } from './Pasek';

export { walk } from './Pasek';

export interface SegmentsProps<T extends string> {
  options: readonly PasekOption<T>[];
  value: NoInfer<T> | null;
  onChange(value: NoInfer<T>): void;
  label: string;
  className?: string;
}

/** One of two to four words: the rubber row of tabs. */
export const Segments = <T extends string>(props: SegmentsProps<T>) => <Pasek {...props} />;

const Pin = () => (
  <svg viewBox={`0 0 26 ${26 * PIN}`} aria-hidden="true"><path d={pinPath(26)} /></svg>
);

/** On or off: a pin that slides in its track. */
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
        feel(value ? 'dotyk' : 'wybor');
        onChange(!value);
      }}
    >
      <Pin />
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
        feel(value ? 'dotyk' : 'wybor');
        onChange(!value);
      }}
    >
      {icon ? <span className="k-square"><Icon name={icon} size={20} weight={2.1} /></span> : null}
      <span className="k-switchrow-main">{children}{sub ? <small>{sub}</small> : null}</span>
      <span className="k-switch" aria-hidden="true"><Pin /></span>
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

/** One choice with a sentence under it: the field takes the colour of the place and a tick when it is chosen. */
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
        if (disabled) return feel('odmowa');
        if (value && role === 'radio') return;
        feel(value ? 'dotyk' : 'wybor');
        onPress();
      }}
    >
      {icon ? <span className="k-square"><Icon name={icon} size={20} weight={2.1} /></span> : null}
      <span className="k-option-main">{children}{sub ? <small>{sub}</small> : null}</span>
      <span className="k-tick" data-on={value || undefined}>{value ? <Icon name="check" size={15} weight={3} /> : null}</span>
    </button>
  );
}
