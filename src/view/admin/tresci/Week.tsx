import { useState } from 'react';
import type { WeekHours, Weekday } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Field, Item, Line, List, Text, Toggle } from '../../kit';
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
  const rows = (days: readonly Weekday[]) => days.length ? (
    <List tone="card" label={t('hours')}>
      {days.map((day) => <Item key={day} strong={week[day].length === 0} end={f.dayHours(week[day])} {...(errors[`week.${day}`] && { sub: errors[`week.${day}`] })} onPress={() => setOpened(day)}>{f.weekday(day)}</Item>)}
    </List>
  ) : null;
  if (!opened) return rows(DAYS);
  const range = week[opened][0];
  return (
    <>
      {rows(DAYS.slice(0, opened - 1))}
      <Block tone="card" grow={0} pad="18px 14px 14px">
        <div style={{ display: 'grid', gap: 10 }}>
          <Text kind="body" style={{ padding: '0 8px' }}>{f.weekday(opened)}</Text>
          <Toggle label={f.weekday(opened)} height={60} value={Boolean(range)} onChange={(on) => set(opened, on ? [{ ...USUAL }] : [])} on={[t('dayOpen'), t('close')]} off={[t('open'), t('dayClosed')]} onTone="yes" offTone="no" />
          {range ? (
            <Line>
              <Field type="time" label={t('opens')} value={range.open} onChange={(open) => open && set(opened, [{ ...range, open }, ...week[opened].slice(1)])} />
              <Field type="time" label={t('closes')} value={range.close} onChange={(close) => close && set(opened, [{ ...range, close }, ...week[opened].slice(1)])} />
            </Line>
          ) : null}
          <Button size="small" tone="block" onPress={() => { onChange(Object.fromEntries(DAYS.map((day) => [day, week[opened].map((one) => ({ ...one }))])) as unknown as WeekHours); setOpened(null); }}>{t('sameAll')}</Button>
        </div>
      </Block>
      {rows(DAYS.slice(opened))}
    </>
  );
}
