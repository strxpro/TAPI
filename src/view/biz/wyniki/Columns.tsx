import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Block, feel, Line, Text, Word, type Tone } from '../../kit';

export interface Column {
  id: string;
  value: number;
  /** Under the bar. Left out when there is no room for it. */
  name?: string;
  /** What a screen reader says: "poniedziałek, 12 stuknięć". */
  label: string;
}

/** Room that stays under every bar, so a zero is a bar too and can be touched. */
const BASE = 46;

/**
 * Bars made of blocks. The one under the finger swells and shows its number, the others are squeezed.
 * The finger can slide across all of them; another tap on the open one closes it.
 */
export function Columns({ columns, label, value, onChange, height, tone = 'block', activeTone = 'active' }: {
  columns: readonly Column[];
  label: string;
  value: string | null;
  onChange(id: string | null): void;
  height: number;
  tone?: Tone;
  activeTone?: Tone;
}) {
  const many = columns.length > 10;
  const most = Math.max(1, ...columns.map((column) => column.value));
  const finger = useRef({ on: false, was: null as string | null, now: null as string | null, x: 0, slid: false, upAt: -Infinity });

  const pick = (event: PointerEvent<HTMLElement>): string | null => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    // Equal shares of the width, not the bars themselves: they move while the finger does.
    const at = Math.floor(((event.clientX - left) / width) * columns.length);
    return columns[Math.min(columns.length - 1, Math.max(0, at))]?.id ?? null;
  };
  const go = (id: string | null) => {
    if (id === null || id === finger.current.now) return;
    finger.current.now = id;
    feel('przeskok');
    onChange(id);
  };
  const press = (id: string) => {
    const { upAt, was, slid } = finger.current;
    if (performance.now() - upAt > 450) return onChange(id === value ? null : id);
    finger.current.upAt = -Infinity;
    if (was === id && !slid) onChange(null);
  };
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const at = columns.findIndex((column) => column.id === value);
    const next = columns[Math.min(columns.length - 1, Math.max(0, at + by))];
    if (!next) return;
    onChange(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-column="${CSS.escape(next.id)}"]`)?.focus();
  };

  return (
    <div
      data-own-drag=""
      style={{ touchAction: 'pan-y', flex: 'none' }}
      onPointerDown={(event) => {
        if (event.button) return;
        finger.current = { on: true, was: value, now: value, x: event.clientX, slid: false, upAt: -Infinity };
        go(pick(event));
      }}
      onPointerMove={(event) => {
        if (!finger.current.on) return;
        if (Math.abs(event.clientX - finger.current.x) > 6) finger.current.slid = true;
        if (finger.current.slid) go(pick(event));
      }}
      onPointerUp={() => Object.assign(finger.current, { on: false, upAt: performance.now() })}
      onPointerLeave={() => void (finger.current.on = false)}
      onPointerCancel={() => void (finger.current.on = false)}
    >
      <Line height={height} gap={many ? 2 : 6} role="group" aria-label={label} onKeyDown={keys} className="k-bars">
        {columns.map((column) => {
          const on = column.id === value;
          return (
            <Block
              key={column.id}
              tone={on ? activeTone : tone}
              grow={on ? (many ? Math.max(4.6, columns.length * 0.26) : 2.5) : 1}
              tempo="choose"
              radius={many && !on ? 5 : 20}
              pad={0}
              className="k-bar"
              data={{ 'data-column': column.id }}
              label={column.label}
              pressed={on}
              onPress={() => press(column.id)}
              style={{ height: Math.round(BASE + (height - BASE) * (column.value / most)) }}
            >
              <div className="k-bar-in">
                {on ? <Word height={34} align="middle" lines={1} max={110}>{column.value}</Word> : null}
                {column.name && (!many || on) ? <Text kind="note" align="middle" style={{ whiteSpace: 'nowrap', fontSize: 'min(var(--t-nav), 3.9vw)' }}>{column.name}</Text> : null}
              </div>
            </Block>
          );
        })}
      </Line>
    </div>
  );
}
