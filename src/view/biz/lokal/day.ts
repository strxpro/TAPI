/** One day of opening hours as pieces of a line that may run past midnight. Minutes from 00:00 of that day. */
import type { HHmm, HoursRange } from '../../api/contract';

export const DAY = 1440;
export const STEP = 15;
export interface Span { from: number; to: number }

const minutes = (time: HHmm): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const clock = (at: number): HHmm => `${String(Math.floor((at % DAY) / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;

export const spansOf = (ranges: readonly HoursRange[]): Span[] =>
  ranges.map(({ open, close }) => {
    const from = minutes(open);
    const to = minutes(close);
    return { from, to: to <= from ? to + DAY : to };
  });
export const rangesOf = (spans: readonly Span[]): HoursRange[] => spans.map(({ from, to }) => ({ open: clock(from), close: clock(to) }));

/** The part of the day that is drawn: always a whole day, from five in the morning unless somebody opens earlier. */
export function frameOf(days: readonly (readonly Span[])[]): Span {
  const all = days.flat();
  const from = Math.floor(Math.min(300, ...all.map((span) => span.from)) / 60) * 60;
  return { from, to: Math.ceil(Math.max(from + DAY, ...all.map((span) => span.to)) / 60) * 60 };
}

/** Moves one end of one piece as far as it may go: at least a quarter long, never over a neighbour, never over 24 hours. */
export function pull(spans: readonly Span[], index: number, end: 'from' | 'to' | 'both', goal: number): Span[] {
  const span = spans[index];
  if (!span) return [...spans];
  const before = spans[index - 1]?.to ?? 0;
  const after = spans[index + 1]?.from ?? Infinity;
  const first = spans[0] ?? span;
  const at = Math.round(goal / STEP) * STEP;
  let next = span;
  if (end === 'from') next = { ...span, from: Math.max(before, span.to - DAY, 0, Math.min(at, span.to - STEP, DAY - STEP)) };
  else if (end === 'to') next = { ...span, to: Math.min(after, (index === 0 ? span.from : first.from) + DAY, Math.max(at, span.from + STEP)) };
  else {
    const long = span.to - span.from;
    const from = Math.max(before, 0, Math.min(at, after - long, DAY - STEP, (index === 0 ? Infinity : first.from + DAY - long)));
    next = { from, to: from + long };
  }
  return spans.map((one, i) => (i === index ? next : one));
}

/** Cuts the longest piece in two with an hour between. `null` = too short, or three pieces already. */
export function cut(spans: readonly Span[]): Span[] | null {
  if (!spans.length || spans.length >= 3) return null;
  const long = [...spans].sort((a, b) => b.to - b.from - (a.to - a.from))[0] as Span;
  if (long.to - long.from < 180) return null;
  const middle = Math.round((long.from + long.to) / 2 / 60) * 60;
  if (middle + 60 >= DAY) return null;
  return spans.flatMap((span) => (span === long ? [{ from: span.from, to: middle }, { from: middle + 60, to: span.to }] : [span]));
}
/** One piece from the first opening to the last closing. */
export const whole = (spans: readonly Span[]): Span[] => (spans.length ? [{ from: (spans[0] as Span).from, to: (spans.at(-1) as Span).to }] : []);
