/** A week of opening hours: one pair of giant hours for the marked days, the days say what they have. */
import { useState } from 'react';
import type { HoursRange, WeekHours, Weekday } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, feel, Line, Text, Toggle, Word } from '../../kit';
import { TimeBlock } from '../dzis/TimeBlock';
import { copy } from './copy';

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
  const lead = marked[0] ?? 1;
  const ranges = week[lead];
  const range = ranges[0];
  const put = (next: HoursRange[]) => onChange({ ...week, ...Object.fromEntries(marked.map((day) => [day, next])) });
  const edit = (patch: Partial<HoursRange>) => put([{ ...(range ?? USUAL), ...patch }, ...ranges.slice(1)]);
  return (
    <>
      {range ? (
        <Line height={196}>
          <TimeBlock title={t('opens')} label={t('opens')} earlier={t('earlier')} later={t('later')} step={30} value={range.open} onChange={(open) => edit({ open })} height={196} />
          <TimeBlock title={t('closes')} label={t('closes')} earlier={t('earlier')} later={t('later')} step={30} value={range.close} onChange={(close) => edit({ close })} height={196} />
        </Line>
      ) : null}
      <Toggle height={76} label={t('openOn')} value={ranges.length > 0} onChange={(open) => put(open ? [USUAL] : [])} on={[t('openOn'), t('closedOn')]} off={[t('openOn'), t('closedOn')]} onTone="open" offTone="active" />
      <Line height={104} role="group" aria-label={t('days')} gap={4}>
        {WEEKDAYS.map((day) => {
          const on = marked.includes(day);
          const hours = week[day][0];
          return (
            <Block
              key={day}
              tone={on ? 'number' : 'block'}
              grow={on ? 1.25 : 1}
              radius={20}
              pad="8px 4px"
              pressed={on}
              tempo="choose"
              label={`${f.weekday(day, 'long')}: ${hours ? `${hours.open}–${hours.close}` : t('closedOn')}`}
              onPress={() => {
                feel('zatrzask');
                setMarked(on && marked.length > 1 ? marked.filter((one) => one !== day) : on ? marked : [...marked, day].sort((a, b) => a - b));
              }}
            >
              <Word align="middle" valign="middle" lines={1} maxSize={30}>{f.weekday(day, 'short')}</Word>
              <Text kind="note" align="middle" style={{ fontSize: 13, lineHeight: 1.1 }}>{hours ? <>{hours.open.replace(':00', '')}<br />{hours.close.replace(':00', '')}</> : '×'}</Text>
            </Block>
          );
        })}
      </Line>
    </>
  );
}
