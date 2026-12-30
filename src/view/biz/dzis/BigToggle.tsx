/** On or off in letters that fill the blocks: the half that is true is bigger and says how it is, the other says what to do. */
import { Choice, type Tone } from '../../kit';

interface Props {
  value: boolean;
  onChange(value: boolean): void;
  label: string;
  on: readonly [now: string, otherwise: string];
  off: readonly [otherwise: string, now: string];
  onTone?: Tone;
  offTone?: Tone;
  grow?: number;
  height?: number;
}

export function BigToggle({ value, onChange, label, on, off, onTone = 'open', offTone = 'active', ...size }: Props) {
  return (
    <Choice
      label={label}
      value={value ? 'on' : 'off'}
      onChange={(side) => onChange(side === 'on')}
      options={[{ id: 'on', name: value ? on[0] : off[0], tone: value ? onTone : 'block' }, { id: 'off', name: value ? on[1] : off[1], tone: value ? 'block' : offTone }]}
      {...size}
    />
  );
}
