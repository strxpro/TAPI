/** An hour that is set with two keys: a line of a card, like every other value. */
import { Step } from '../rezerwacje/Dial';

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
}

export function TimeBlock({ value, onChange, step, label, earlier, later }: Props) {
  const key = (by: 1 | -1) => <Step sign={by < 0 ? '−' : '+'} label={`${label}: ${by < 0 ? earlier : later}`} onPress={() => onChange(toTime(toMinutes(value) + by * step))} />;
  return (
    <div className="rz-dial" role="group" aria-label={`${label}: ${value}`}>
      <span><small>{label}</small><b key={value} className="k-quick">{value}</b></span>
      {key(-1)}
      {key(1)}
    </div>
  );
}
