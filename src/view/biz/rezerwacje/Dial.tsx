import { useEffect, useRef } from 'react';
import { Block, feel, Line, Text, Word, type Tone } from '../../kit';

/** How long a finger rests before the numbers run, and how fast they do. Not a motion: a pace to stop at. */
const WAIT_MS = 420;
const RUN_MS = 110;

/** A value in letters, and two halves for the thumb under it. */
export function Dial({ name, value, text, min, max, step = 1, tone = 'block', onChange }: { name: string; value: number; text: string; min: number; max: number; step?: number; tone?: Tone; onChange(value: number): void }) {
  const go = (by: number) => onChange(Math.min(max, Math.max(min, value + by)));
  return (
    <Block tone={tone} radius={38} pad="12px 8px 8px" role="group" label={`${name}: ${text}`}>
      <Text kind="note" lines={2} style={{ padding: '0 8px' }}>{name}</Text>
      <Word align="middle" valign="middle" lines={text.length > 9 ? 2 : 1} max={110} style={{ margin: '6px 8px' }}>{text}</Word>
      <Line height={58}>
        <Step sign="−" label={`− ${name}`} tone={tone === 'block' ? 'deep' : 'tint'} disabled={value <= min} onPress={() => go(-step)} />
        <Step sign="+" label={`+ ${name}`} tone={tone === 'block' ? 'deep' : 'tint'} disabled={value >= max} onPress={() => go(step)} />
      </Line>
    </Block>
  );
}

/** One step at a touch; held, it runs on by itself. */
export function Step({ sign, label, tone = 'deep', disabled = false, onPress }: { sign: string; label: string; tone?: Tone; disabled?: boolean; onPress(): void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ran = useRef(false);
  const now = useRef({ disabled, onPress });
  now.current = { disabled, onPress };
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const go = () => {
    if (now.current.disabled) return;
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
    <Block tone={tone} radius={30} pad={0} label={label} disabled={disabled} onPress={() => (ran.current ? undefined : go())}>
      <div
        style={{ flex: 1, display: 'flex', minHeight: 0, padding: '4px 0' }}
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
        <Word align="middle" valign="middle" maxSize={64}>{sign}</Word>
      </div>
    </Block>
  );
}
