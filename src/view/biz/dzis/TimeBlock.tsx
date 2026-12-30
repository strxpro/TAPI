/** An hour that is set with two big keys: the letters are the answer. */
import { Block, feel, Line, Text, Word, type Tone } from '../../kit';

const two = (n: number) => String(n).padStart(2, '0');
export const toMinutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** Around the clock: after 23:45 comes 00:00. */
export const toTime = (minutes: number): string => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
};

interface Props {
  value: string;
  onChange(value: string): void;
  step: number;
  label: string;
  earlier: string;
  later: string;
  tone?: Tone;
  /** px. Without it the block shares the room of its stack or line. */
  height?: number;
  title?: string;
}

export function TimeBlock({ value, onChange, step, label, earlier, later, tone = 'card', height, title }: Props) {
  const move = (by: number) => {
    feel('przeskok');
    onChange(toTime(toMinutes(value) + by * step));
  };
  return (
    <Block tone={tone} pad={10} {...(height !== undefined && { height })}>
      {title ? <Text kind="small" style={{ padding: '4px 10px 0' }}>{title}</Text> : null}
      <Word align="middle" valign="middle" lines={1} label={`${label}: ${value}`} style={{ margin: '2px 8px 6px' }}>{value}</Word>
      <Line height={58}>
        <Block tone="tint" radius={28} pad={0} label={`${label}: ${earlier}`} onPress={() => move(-1)}><Word align="middle" valign="middle" maxSize={52}>−</Word></Block>
        <Block tone="tint" radius={28} pad={0} label={`${label}: ${later}`} onPress={() => move(1)}><Word align="middle" valign="middle" maxSize={52}>+</Word></Block>
      </Line>
    </Block>
  );
}
