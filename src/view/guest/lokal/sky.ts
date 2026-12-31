/** The day of a venue as an arc from six in the morning to six in the morning: a night that ends at three belongs to the evening it began. */
import type { HoursRange } from '../../api/contract';

export const FROM = 6 * 60;
export const TO = 30 * 60;
const DAY = 24 * 60;
export const STEP = 15;

export interface Span {
  start: number;
  end: number;
}
const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** `open === close` is the whole day. */
export const spansOf = (ranges: readonly HoursRange[]): Span[] =>
  ranges.map(({ open, close }) => {
    const [start, end] = [minutes(open), minutes(close)];
    return start === end ? { start: Math.min(start, FROM), end: Math.max(TO, start + DAY) } : { start, end: end < start ? end + DAY : end };
  }).sort((a, b) => a.start - b.start);

export const isWhole = ({ start, end }: Span): boolean => end - start >= DAY;
/** What is true at this minute: open and until when, or closed and when it opens that day. */
export function stateAt(spans: readonly Span[], minute: number): { open: true; until: number | null } | { open: false; from: number | null } {
  const on = spans.find(({ start, end }) => start <= minute && minute < end);
  if (on) return { open: true, until: isWhole(on) ? null : on.end };
  return { open: false, from: spans.find(({ start }) => start > minute)?.start ?? null };
}
/** 1530 → „01:30”. */
export const clockOf = (minute: number): string => {
  const m = ((Math.round(minute) % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** Where the hour stands on the arc: 180° = six in the morning on the left, 0° = the next one on the right. */
export const angleOf = (minute: number): number => Math.PI * (1 - (minute - FROM) / (TO - FROM));
export const minuteAt = (angle: number): number => FROM + (1 - angle / Math.PI) * (TO - FROM);
/** How much of the night there is, and of the glow before and after it: 0–1. */
export function skyAt(minute: number): { night: number; glow: number } {
  const hour = minute / 60;
  const up = (a: number, b: number) => Math.min(1, Math.max(0, (hour - a) / (b - a)));
  const night = Math.max(1 - up(6, 7), up(19, 21) * (1 - up(29, 30.5)));
  const glow = Math.max(up(5.5, 6.5) * (1 - up(7.5, 9)), up(16.5, 18.5) * (1 - up(20.5, 21.5)));
  return { night, glow };
}
