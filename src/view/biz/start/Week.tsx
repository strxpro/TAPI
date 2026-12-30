/** A week of opening hours: mark the days that share the hours, set the two hours, done. */
import { useState } from 'react';
import type { HoursRange, WeekHours, Weekday } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, SwitchRow } from '../../kit';
import { TimeBlock } from '../dzis/TimeBlock';
import '../rezerwacje/rezerwacje.css';
import { copy } from './copy';
import './start.css';

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const USUAL: HoursRange = { open: '10:00', close: '20:00' };
const same = (a: readonly HoursRange[], b: readonly HoursRange[]) => JSON.stringify(a) === JSON.stringify(b);

export function WeekBlocks({ week, onChange }: { week: WeekHours; onChange(week: WeekHours): void }) {
  const t = useT(copy);
  const f = useFormat();
  // The days that share the hours of Monday are set together, until somebody touches one of them.
  const [marked, setMarked] = useState<readonly Weekday[]>(() => {
    const first = WEEKDAYS.find((day) => week[day].length) ?? 1;
    const alike = WEEKDAYS.filter((day) => same(week[day], week[first]));
    return alike.length ? alike : WEEKDAYS;
  });
  const ranges = week[marked[0] ?? 1];
  const range = ranges[0];
  const put = (next: HoursRange[]) => onChange({ ...week, ...Object.fromEntries(marked.map((day) => [day, next])) });
  const edit = (patch: Partial<HoursRange>) => put([{ ...(range ?? USUAL), ...patch }, ...ranges.slice(1)]);
  return (
    <>
      <div className="st-week" role="group" aria-label={t('days')}>
        {WEEKDAYS.map((day) => {
          const on = marked.includes(day);
          const hours = week[day][0];
          return (
            <button
              key={day}
              type="button"
              data-press=""
              aria-pressed={on}
              aria-label={`${f.weekday(day, 'long')}: ${hours ? `${hours.open}–${hours.close}` : t('closedOn')}`}
              onClick={() => {
                feel('zatrzask');
                setMarked(on && marked.length > 1 ? marked.filter((one) => one !== day) : on ? marked : [...marked, day].sort((a, b) => a - b));
              }}
            >
              <b>{f.weekday(day, 'short').replace('.', '')}</b>
              <small>{hours ? <>{hours.open.replace(':00', '')}<br />{hours.close.replace(':00', '')}</> : '–'}</small>
            </button>
          );
        })}
      </div>
      <SwitchRow value={ranges.length > 0} onChange={(open) => put(open ? [USUAL] : [])}>{ranges.length ? t('openOn') : t('closedOn')}</SwitchRow>
      {range ? (
        <div className="rz-dials">
          <TimeBlock label={t('opens')} earlier={t('earlier')} later={t('later')} step={30} value={range.open} onChange={(open) => edit({ open })} />
          <TimeBlock label={t('closes')} earlier={t('earlier')} later={t('later')} step={30} value={range.close} onChange={(close) => edit({ close })} />
        </div>
      ) : null}
    </>
  );
}
