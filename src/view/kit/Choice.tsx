import type { ReactNode } from 'react';
import { feel } from '../feel/feel';
import type { Tone } from '../theme/tokens';
import { Block } from './Block';
import { OptionCard, Segments, walk } from './Segments';

export interface Option<T extends string> {
  id: T;
  /** One or two words. */
  name: string;
  /** One of a few that opens: what the card under the track shows when it is chosen. */
  open?: ReactNode;
  tone?: Tone;
  disabled?: boolean;
}
export interface ChoiceProps<T extends string> {
  options: readonly Option<NoInfer<T>>[];
  value: T | null;
  onChange(value: NoInfer<T>): void;
  /** What is being chosen, for a screen reader. */
  label: string;
  /** Side by side in one track (default) or one under another as cards with a tick. */
  axis?: 'x' | 'y';
  /** Kept for screens that have not been rebuilt yet. */
  big?: number;
  tone?: Tone;
  activeTone?: Tone;
  height?: number;
  grow?: number;
  letters?: 'word' | 'text';
}

/** One of a few. Side by side it is `Segments`; what the chosen one opens lies in a card under it. */
export function Choice<T extends string>({ options, value, onChange, label, axis = 'x' }: ChoiceProps<T>) {
  const opened = options.find((option) => option.id === value)?.open;
  if (axis === 'y')
    return (
      <div className="k-choice" role="radiogroup" aria-label={label} onKeyDown={walk}>
        {options.map((option) => (
          <div key={option.id} className="k-choice-one">
            <OptionCard id={option.id} value={option.id === value} disabled={option.disabled ?? false} onPress={() => onChange(option.id)}>{option.name}</OptionCard>
            {option.id === value && option.open !== undefined ? <Block className="k-rise">{option.open}</Block> : null}
          </div>
        ))}
      </div>
    );
  return (
    <div className="k-choice">
      <Segments options={options} value={value} onChange={onChange} label={label} />
      {opened !== undefined ? <Block key={value} className="k-rise">{opened}</Block> : null}
    </div>
  );
}

export interface ToggleProps {
  value: boolean;
  onChange(value: boolean): void;
  /** What is being switched, for a screen reader. */
  label: string;
  /** What each half says: ["Otwarte", "Zamknij"] while on, ["Otwórz", "Zamknięte dziś"] while off. */
  on: readonly [now: string, otherwise: string];
  off: readonly [now: string, otherwise: string];
  disabled?: boolean;
  /** Kept for screens that have not been rebuilt yet. */
  onTone?: Tone;
  offTone?: Tone;
  tone?: Tone;
  letters?: 'word' | 'text';
  height?: number;
  grow?: number;
}

function Halves({ value, onChange, label, words, disabled = false }: { value: boolean; onChange(value: boolean): void; label: string; words: readonly [string, string]; disabled?: boolean }) {
  return (
    <div className="k-segments" role="group" aria-label={label} data-halves="">
      {([true, false] as const).map((side, i) => {
        const now = side === value;
        return (
          <button
            key={String(side)}
            type="button"
            data-press=""
            data-on={now || undefined}
            aria-pressed={now}
            aria-disabled={disabled || undefined}
            onClick={() => {
              if (disabled) return feel('opor');
              if (now) return;
              feel('zatrzask');
              onChange(side);
            }}
          >
            <span>{words[i]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** On or off when both halves need a word of their own. For a plain setting use `SwitchRow`. */
export const Toggle = ({ value, onChange, label, on, off, disabled = false }: ToggleProps) => (
  <Halves value={value} onChange={onChange} label={label} disabled={disabled} words={[value ? on[0] : off[0], value ? on[1] : off[1]]} />
);

export interface BigToggleProps extends Omit<ToggleProps, 'off' | 'letters' | 'disabled'> {
  /** [what turns it on, how it is now]: left and right half, as they lie. */
  off: readonly [otherwise: string, now: string];
}

/** The same with the words of a radio group. */
export function BigToggle({ value, onChange, label, on, off }: BigToggleProps) {
  return (
    <Segments
      label={label}
      value={value ? 'on' : 'off'}
      onChange={(side) => onChange(side === 'on')}
      options={[{ id: 'on', name: value ? on[0] : off[0] }, { id: 'off', name: value ? on[1] : off[1] }]}
    />
  );
}
