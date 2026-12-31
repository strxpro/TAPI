import type { Weekday, WeekHours } from '../api/contract';
import { useFormat, useT } from '../i18n/core';
import { barwa, type Barwa } from '../theme/tokens';
import { clamp } from '../motion/spring';
import { copy } from './copy';

export interface GodzinyProps {
  week: WeekHours;
  /** 1–7 and minutes since midnight, in the time of the venue. Today stands first and carries the line of "now". */
  today: Weekday;
  now?: number | null;
  hue?: Barwa;
}

/** 0–30: a night that ends at six belongs to the day it began. */
const SCALE = 30 * 60;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const shown = (time: string) => time.replace(/^0(\d)/, '$1');

/** The week as bars on one scale: who opens late and who sleeps can be seen without reading. */
export function Godziny({ week, today, now = null, hue }: GodzinyProps) {
  const t = useT(copy);
  const f = useFormat();
  const days = Array.from({ length: 7 }, (_, i) => (((today - 1 + i) % 7) + 1) as Weekday);
  // 5 January 2026 is a Monday.
  const name = (day: number) => new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + day)));
  return (
    <ul className="godziny" {...(hue !== undefined && barwa(hue))}>
      {days.map((day) => {
        const spans = week[day];
        const on = day === today;
        const bars = spans.map(({ open, close }) => {
          const start = minutes(open);
          const end = minutes(close);
          return { start, end: end <= start ? end + 1440 : end, text: open === close ? t('allDay') : `${shown(open)}–${shown(close)}` };
        });
        return (
          <li key={day} data-today={on || undefined} data-shut={!spans.length || undefined}>
            <span className="godziny-day">{on ? t('today') : name(day)}</span>
            <span className="godziny-bar" aria-hidden="true">
              {bars.map(({ start, end }) => <i key={start} style={{ left: `${(start / SCALE) * 100}%`, width: `${((clamp(end, 0, SCALE) - start) / SCALE) * 100}%` }} />)}
              {on && now !== null ? <u style={{ left: `${(clamp(now, 0, SCALE) / SCALE) * 100}%` }} /> : null}
            </span>
            <span className="godziny-time">{bars.length ? bars.map(({ text }) => <span key={text}>{text}</span>) : t('dayOff')}</span>
          </li>
        );
      })}
    </ul>
  );
}
