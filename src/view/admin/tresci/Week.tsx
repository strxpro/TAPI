import { useState } from 'react';
import type { WeekHours, Weekday } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Field, Item, List, SwitchRow, TextButton } from '../../kit';
import { copy } from './copy';

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const USUAL = { open: '10:00', close: '18:00' };
export const usualWeek = (): WeekHours => Object.fromEntries(DAYS.map((day) => [day, [{ ...USUAL }]])) as unknown as WeekHours;

/** Seven lines; the touched one opens in place. */
export function Week({ week, onChange, errors }: { week: WeekHours; onChange(week: WeekHours): void; errors: Record<string, string | undefined> }) {
  const t = useT(copy);
  const f = useFormat();
  const [opened, setOpened] = useState<Weekday | null>(null);
  const set = (day: Weekday, ranges: WeekHours[Weekday]) => onChange({ ...week, [day]: ranges });
  const name = (day: Weekday) => f.weekday(day).replace(/^./, (letter) => letter.toUpperCase());
  const rows = (days: readonly Weekday[]) => days.length ? (
    <List label={t('hours')}>
      {days.map((day) => <Item key={day} end={f.dayHours(week[day])} {...(errors[`week.${day}`] && { sub: errors[`week.${day}`] })} onPress={() => setOpened(day)}>{name(day)}</Item>)}
    </List>
  ) : null;
  if (!opened) return rows(DAYS);
  const range = week[opened][0];
  return (
    <>
      {rows(DAYS.slice(0, opened - 1))}
      <div className="tr-day">
        <SwitchRow sub={f.dayHours(week[opened])} value={Boolean(range)} onChange={(on) => set(opened, on ? [{ ...USUAL }] : [])}>{name(opened)}</SwitchRow>
        {range ? (
          <div className="tr-times">
            <Field type="time" label={t('opens')} value={range.open} onChange={(open) => open && set(opened, [{ ...range, open }, ...week[opened].slice(1)])} />
            <Field type="time" label={t('closes')} value={range.close} onChange={(close) => close && set(opened, [{ ...range, close }, ...week[opened].slice(1)])} />
          </div>
        ) : null}
        <TextButton onPress={() => { onChange(Object.fromEntries(DAYS.map((day) => [day, week[opened].map((one) => ({ ...one }))])) as unknown as WeekHours); setOpened(null); }}>{t('sameAll')}</TextButton>
      </div>
      {rows(DAYS.slice(opened))}
    </>
  );
}
