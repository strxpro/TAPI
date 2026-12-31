/** The days of a trip: a tab each, with its date and what it costs. A finger slides along them. */
import { useEffect, useRef } from 'react';
import { PLANNER } from '../../config/business';
import { calm } from '../../motion';
import { useFormat, useT } from '../../i18n/core';
import { Chip, feel, Icon, say } from '../../kit';
import { barwa } from '../../theme';
import type { Bench } from './bench';
import { copy } from './copy';
import { gapOf } from './days';
import { dayHue, usePlanCurrency } from './Purse';

const weekdayOf = (date: string, locale: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));

export function DayRow({ bench, editable, times }: { bench: Bench; editable: boolean; times: number }) {
  const t = useT(copy);
  const f = useFormat();
  const row = useRef<HTMLDivElement>(null);
  const { days, day } = bench;
  const currency = usePlanCurrency(bench.draft);
  useEffect(() => {
    // Sideways only: the page itself stays where the finger left it.
    const box = row.current;
    const tab = box?.querySelector<HTMLElement>('[aria-selected=true]');
    if (box && tab) box.scrollTo({ left: tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
  }, [day, days.length]);
  if (days.length < 2) return null;
  const gap = gapOf(days);
  return (
    <>
      <div ref={row} className="pl-days" role="tablist" aria-label={t('daysLabel')}>
        {days.map((one) => (
          <button key={one.day} type="button" role="tab" data-press="" data-day={one.day} aria-selected={one.day === day} {...barwa(dayHue(one.day))} onClick={() => { if (one.day !== day) feel('zatrzask'); bench.setDay(one.day); }}>
            <small>{weekdayOf(one.date, f.locale)}</small><b>{Number(one.date.slice(8))}</b><small>{one.stops ? (one.costGrosze ? f.money(one.costGrosze * times, { currency }) : one.partly ? '?' : t('free')) : t('emptyShort')}</small>
          </button>
        ))}
        {editable && days.length < PLANNER.maxDays ? <button type="button" className="pl-days-more" data-press="" aria-label={t('addDay')} onClick={() => { feel('klocek'); bench.addDay(); }}><Icon name="plus" size={24} weight={2.8} /></button> : null}
      </div>
      {gap?.empty ? <p className="pl-note" role="status">{t('gap', { count: gap.empty })}</p> : null}
    </>
  );
}

/** What can be done with the whole day that is open. */
export function DayTools({ bench }: { bench: Bench }) {
  const t = useT(copy);
  const { day, days } = bench;
  if (days.length < 2) return null;
  const drop = () => {
    const { refs, stays, request } = bench;
    feel('cofnij');
    bench.dropDay(day);
    say(t('dayDropped'), { undo: () => bench.put(refs, stays, request) });
  };
  const carry = (to: number) => {
    feel('klocek');
    bench.moveDay(day, to);
  };
  return (
    <div className="pl-tools">
      {day > 0 ? <Chip icon="back" label={t('dayEarlier')} onPress={() => carry(day - 1)}>{t('dayEarlier')}</Chip> : null}
      {day < days.length - 1 ? <Chip icon="next" label={t('dayLater')} onPress={() => carry(day + 1)}>{t('dayLater')}</Chip> : null}
      <Chip icon="trash" onPress={drop}>{t('dropDay')}</Chip>
    </div>
  );
}
