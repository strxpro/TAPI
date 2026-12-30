import type { KeyboardEvent, ReactNode } from 'react';
import { feel } from '../feel/feel';
import type { Tone } from '../theme/tokens';
import { Block } from './Block';
import { Stack, Line } from './Stack';
import { Text } from './Text';
import { LONG } from './lettering';
import { Word } from './Word';

export interface Option<T extends string> {
  id: T;
  /** One or two words. */
  name: string;
  /** What the block shows when it is chosen, instead of its name. */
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
  /** Side by side (default) or one under another. */
  axis?: 'x' | 'y';
  /** How much bigger the chosen one is. 1.9 by default, 3.4 when it opens. */
  big?: number;
  tone?: Tone;
  activeTone?: Tone;
  /** px. In a stack that divides its height give `grow` instead. */
  height?: number;
  grow?: number;
  /** Letters fill the block, or keep one size (`text`) for many or long names. */
  letters?: 'word' | 'text';
}

/** One of a few. The chosen block grows, the others give way. */
export function Choice<T extends string>({ options, value, onChange, label, axis = 'x', big, tone = 'block', activeTone = 'active', height, grow, letters = 'word' }: ChoiceProps<T>) {
  const opens = options.some((option) => option.open !== undefined);
  const more = big ?? (opens ? 3.4 : axis === 'x' ? 1.9 : 1.5);
  const Pack = axis === 'x' ? Line : Stack;
  const usable = options.filter((option) => !option.disabled);
  const choose = (id: T) => {
    if (id === value) return;
    feel('zatrzask');
    onChange(id);
  };
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!by || !usable.length || !(event.target instanceof HTMLElement) || event.target.getAttribute('role') !== 'radio') return;
    event.preventDefault();
    const at = usable.findIndex((option) => option.id === value);
    const next = usable[(at + by + usable.length) % usable.length];
    if (!next) return;
    choose(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-option="${CSS.escape(next.id)}"]`)?.focus();
  };
  const size = height ?? (grow === undefined ? (axis === 'x' ? 76 : options.length * 76) : undefined);
  return (
    <Pack role="radiogroup" aria-label={label} onKeyDown={keys} {...(size !== undefined && { height: size })} {...(grow !== undefined && { grow })}>
        {options.map((option) => {
          const on = option.id === value;
          const showsOpen = on && option.open !== undefined;
          return (
            <OptionBlock key={option.id} id={option.id} on={on} name={option.name} grow={on ? more : 1} tone={option.tone ?? (on && !opens ? activeTone : tone)} disabled={option.disabled ?? false} opened={showsOpen} onPress={() => choose(option.id)}>
              {showsOpen ? option.open : letters === 'word' ? <Word align="middle" valign="middle" lines={1} tall={!on && opens && value !== null} max={120}>{option.name}</Word> : <Text align="middle" kind="small" className="k-mid">{option.name}</Text>}
            </OptionBlock>
          );
        })}
    </Pack>
  );
}

function OptionBlock({ id, on, name, grow, tone, disabled, opened, onPress, children }: { id: string; on: boolean; name: string; grow: number; tone: Tone; disabled: boolean; opened: boolean; onPress(): void; children: ReactNode }) {
  return (
    <Block tone={tone} grow={grow} label={name} disabled={disabled} tempo="choose" pad={opened ? '14px 18px' : '14px 12px'} data={{ 'data-option': id }} {...(opened ? { role: 'group' } : { role: 'radio', checked: on, onPress })}>
      {children}
    </Block>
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
  onTone?: Tone;
  offTone?: Tone;
  /** The half that is not true now. Inside a coloured block: `tint` or `deep`. */
  tone?: Tone;
  /** Letters fill the halves, or keep one size. By itself: they fill when every word is short. */
  letters?: 'word' | 'text';
  height?: number;
  grow?: number;
  disabled?: boolean;
}

/** On or off: two blocks, the one that is true takes the room of the other. */
export function Toggle({ value, onChange, label, on, off, onTone = 'active', offTone = 'active', tone = 'block', letters, height, grow, disabled = false }: ToggleProps) {
  const big = (letters ?? ([...on, ...off].every((word) => word.length <= LONG) ? 'word' : 'text')) === 'word';
  const size = height ?? (grow === undefined ? 76 : undefined);
  const flip = () => {
    feel('zatrzask');
    onChange(!value);
  };
  return (
    <Line role="group" aria-label={label} {...(size !== undefined && { height: size })} {...(grow !== undefined && { grow })}>
      {([true, false] as const).map((side) => {
        const now = side === value;
        const word = side ? (value ? on[0] : off[0]) : value ? on[1] : off[1];
        return (
          <Block key={String(side)} grow={now ? 1.9 : 1} tempo="choose" tone={now ? (side ? onTone : offTone) : tone} pad={big ? '12px 14px' : '8px 14px'} disabled={disabled} pressed={now} onPress={() => !now && flip()}>
            {big ? <Word align="middle" valign="middle" lines={1} max={110}>{word}</Word> : <Text align="middle" kind="small" className="k-mid">{word}</Text>}
          </Block>
        );
      })}
    </Line>
  );
}

export interface BigToggleProps extends Omit<ToggleProps, 'off' | 'letters' | 'disabled'> {
  /** [what turns it on, how it is now]: left and right half, as they lie. */
  off: readonly [otherwise: string, now: string];
}

/** On or off in the biggest letters: the half that is true says how it is, the other says what to do. */
export function BigToggle({ value, onChange, label, on, off, onTone = 'open', offTone = 'active', tone = 'block', ...size }: BigToggleProps) {
  return (
    <Choice
      label={label}
      value={value ? 'on' : 'off'}
      onChange={(side) => onChange(side === 'on')}
      options={[{ id: 'on', name: value ? on[0] : off[0], tone: value ? onTone : tone }, { id: 'off', name: value ? on[1] : off[1], tone: value ? tone : offTone }]}
      {...size}
    />
  );
}
