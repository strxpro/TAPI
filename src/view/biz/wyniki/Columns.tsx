import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { feel } from '../../kit';

export interface Column {
  id: string;
  value: number;
  /** Under the bar. Left out when there is no room for it. */
  name?: string;
  /** What a screen reader says: "poniedziałek, 12 stuknięć". */
  label: string;
}

/**
 * Rounded bars, drawn like the ones of the kit. The one under the finger takes the accent and shows its number.
 * The finger can slide across all of them; another tap on the open one closes it.
 */
export function Columns({ columns, label, value, onChange, height }: {
  columns: readonly Column[];
  label: string;
  value: string | null;
  onChange(id: string | null): void;
  height: number;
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
      <div className="k-bars" role="group" aria-label={label} onKeyDown={keys} style={{ height }} data-many={many || undefined}>
        {columns.map((column, i) => {
          const on = column.id === value;
          // Thirty names do not fit: the open one, and one a week from today back.
          const named = !many || on || (columns.length - 1 - i) % (columns.length > 20 ? 7 : 2) === 0;
          return (
            <button key={column.id} type="button" className="k-bar" data-column={column.id} data-on={on || undefined} aria-pressed={on} aria-label={column.label} onClick={() => press(column.id)}>
              <span className="k-bar-value" aria-hidden="true">{on || columns.length <= 7 ? column.value : ''}</span>
              <span className="k-bar-room"><i style={{ height: `${Math.max(4, (column.value / most) * 100).toFixed(1)}%`, animationDelay: `${Math.min(i, 12) * 0.03}s` }} /></span>
              <span className="k-bar-name">{named ? column.name : ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
