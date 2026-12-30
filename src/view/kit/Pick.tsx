import { useEffect, useRef, type KeyboardEvent } from 'react';
import { feel } from '../feel/feel';
import { useFormat, useT } from '../i18n/core';
import type { Tone } from '../theme/tokens';
import { copy } from './copy';

/** Arrows walk through a group of radios, as everywhere else. */
function walk(event: KeyboardEvent<HTMLElement>): void {
  const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (!by) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not([aria-disabled])')];
  const at = all.indexOf(document.activeElement as HTMLElement);
  const next = all[(at + by + all.length) % all.length];
  if (at < 0 || !next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

export interface Day {
  /** YYYY-MM-DD */
  date: string;
  disabled?: boolean;
  /** Small, under the number: how many bookings, "wolne". */
  note?: string;
}
export interface DaysProps {
  days: readonly Day[];
  value: string | null;
  onChange(date: string): void;
  label: string;
  /** Today in the time of the venue, YYYY-MM-DD: that day says "Dziś". */
  today?: string;
  /** `tint` or `deep` inside a coloured block. */
  tone?: Tone;
  activeTone?: Tone;
}

/** Days in one line that scrolls under the finger. */
export function Days({ days, value, onChange, label, today, tone = 'block', activeTone = 'active' }: DaysProps) {
  const t = useT(copy);
  const f = useFormat();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-checked=true]');
    if (on && row.current) row.current.scrollTo({ left: on.offsetLeft - row.current.clientWidth / 2 + on.offsetWidth / 2, behavior: 'instant' });
    // Only where it starts; after that the finger decides.
  }, []);
  return (
    <div ref={row} className="k-days" role="radiogroup" aria-label={label} onKeyDown={walk}>
      {days.map(({ date, disabled, note }) => {
        const on = date === value;
        // Noon, so no time zone can move it to another day.
        const noon = new Date(`${date}T12:00:00Z`);
        const parts = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(f.locale, { ...options, timeZone: 'UTC' }).format(noon);
        return (
          <button
            key={date}
            type="button"
            role="radio"
            data-press=""
            data-tone={on ? activeTone : tone}
            aria-checked={on}
            aria-disabled={disabled || undefined}
            aria-label={`${parts({ weekday: 'long', day: 'numeric', month: 'long' })}${note ? `, ${note}` : ''}`}
            tabIndex={on || (value === null && date === days[0]?.date) ? 0 : -1}
            onClick={() => {
              if (disabled) return feel('opor');
              if (on) return;
              feel('zatrzask');
              onChange(date);
            }}
          >
            <span className="k-text k-note">{date === today ? t('today') : parts({ weekday: 'short' })}</span>
            <b>{Number(date.slice(8))}</b>
            {note ? <span className="k-text k-note k-days-note">{note}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export interface TimesProps {
  times: readonly { time: string; disabled?: boolean }[];
  value: string | null;
  onChange(time: string): void;
  label: string;
  /** In a line. Default 3. */
  columns?: number;
  tone?: Tone;
  activeTone?: Tone;
}

/** Hours to choose from. A taken one stays visible, crossed out. */
export function Times({ times, value, onChange, label, columns = 3, tone = 'deep', activeTone = 'flip' }: TimesProps) {
  const t = useT(copy);
  return (
    <div className="k-times" role="radiogroup" aria-label={label} onKeyDown={walk} style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
      {times.map(({ time, disabled }, i) => {
        const on = time === value;
        return (
          <button
            key={time}
            type="button"
            role="radio"
            className="k-key"
            data-press=""
            data-tone={on ? activeTone : tone}
            aria-checked={on}
            aria-disabled={disabled || undefined}
            aria-label={disabled ? t('full', { time }) : time}
            tabIndex={on || (value === null && i === 0) ? 0 : -1}
            onClick={() => {
              if (disabled) return feel('opor');
              if (on) return;
              feel('zatrzask');
              onChange(time);
            }}
          >
            {time}
          </button>
        );
      })}
    </div>
  );
}

export interface ChipsProps<T extends string> {
  options: readonly { id: T; name: string; disabled?: boolean }[];
  value: readonly T[];
  onChange(value: T[]): void;
  label: string;
  /** At most this many. One more tap says no with the hand. */
  max?: number;
  /** One line that scrolls, for filters above a list. Default: wraps. */
  line?: boolean;
  /** `tint` or `deep` inside a coloured block. */
  tone?: Tone;
  activeTone?: Tone;
}

/** Any number of small things: filters, interests. */
export function Chips<T extends string>({ options, value, onChange, label, max = Infinity, line = false, tone = 'block', activeTone = 'active' }: ChipsProps<T>) {
  return (
    <div className="k-chips" role="group" aria-label={label} data-line={line || undefined}>
      {options.map(({ id, name, disabled }) => {
        const on = value.includes(id);
        return (
          <button
            key={id}
            type="button"
            data-press=""
            data-tone={on ? activeTone : tone}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => {
              if (!on && value.length >= max) return feel('opor');
              feel('dotyk');
              onChange(on ? value.filter((other) => other !== id) : [...value, id]);
            }}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
