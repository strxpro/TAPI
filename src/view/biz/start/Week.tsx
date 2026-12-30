/** A week of opening hours: one pair of giant hours for the marked days, the days say what they have. */
import { useState } from 'react';
import type { HoursRange, WeekHours, Weekday } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, feel, Line, Stack, Text, Word } from '../../kit';
import { BigToggle } from '../dzis/BigToggle';
import { useShort } from '../dzis/short';
import { TimeBlock } from '../dzis/TimeBlock';
import { copy } from './copy';

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const USUAL: HoursRange = { open: '10:00', close: '20:00' };
const same = (a: readonly HoursRange[], b: readonly HoursRange[]) => JSON.stringify(a) === JSON.stringify(b);

/** `fill`: takes the whole screen, otherwise it has its own height and lies in a scrolled one. */
export function WeekBlocks({ week, onChange, fill = false }: { week: WeekHours; onChange(week: WeekHours): void; fill?: boolean }) {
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
  const row = useShort() && fill;
  const Pack = fill ? Stack : Line;
  const edit = (patch: Partial<HoursRange>) => put([{ ...(range ?? USUAL), ...patch }, ...ranges.slice(1)]);
  return (
    <>
      {range ? (
        <Pack {...(fill ? { grow: 3.4 } : { height: 196 })}>
          <TimeBlock row={row} title={t('opens')} label={t('opens')} earlier={t('earlier')} later={t('later')} step={30} value={range.open} onChange={(open) => edit({ open })} />
          <TimeBlock row={row} title={t('closes')} label={t('closes')} earlier={t('earlier')} later={t('later')} step={30} value={range.close} onChange={(close) => edit({ close })} />
        </Pack>
      ) : fill ? <Block tone="active" grow={3.4}><Word align="middle" valign="middle">{t('closedOn')}</Word></Block> : null}
      <BigToggle {...(fill ? { grow: 0.62 } : { height: 76 })} label={t('openOn')} value={ranges.length > 0} onChange={(open) => put(open ? [USUAL] : [])} on={[t('openOn'), t('closedOn')]} off={[t('openOn'), t('closedOn')]} />
      <Line {...(fill ? { grow: 0.9 } : { height: 104 })} role="group" aria-label={t('days')} gap={4}>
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
