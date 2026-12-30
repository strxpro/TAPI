/** What is being written is the whole block: letters grow and shrink so they always fill it. */
import { useRef, type InputHTMLAttributes, type Ref } from 'react';
import { Block, Word, type Tone } from '../../kit';

type Native = Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'autoComplete' | 'autoCapitalize' | 'enterKeyHint' | 'maxLength'>;
interface Props extends Native {
  value: string;
  /** What is seen, when it is not the bare value: a phone number in groups. */
  shown?: string;
  onChange(value: string): void;
  onEnter?(): void;
  /** Lies there while it is empty, pale. */
  label: string;
  grow?: number;
  tone?: Tone;
  ref?: Ref<HTMLInputElement>;
}

export function BigType({ value, shown = value, onChange, onEnter, label, grow = 1, tone = 'number', ref, ...native }: Props) {
  const own = useRef<HTMLInputElement>(null);
  return (
    <Block tone={tone} grow={grow}>
      <label className="st-name" data-empty={value ? undefined : ''}>
        <Word valign="middle">{shown || label}</Word>
        <input
          ref={ref ?? own}
          data-autofocus=""
          autoFocus
          value={value}
          aria-label={label}
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.currentTarget.blur();
            onEnter?.();
          }}
          {...native}
        />
        {value ? null : <i className="st-caret" aria-hidden="true" />}
      </label>
    </Block>
  );
}
