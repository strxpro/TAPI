/** The calendar of the city: today, tomorrow, the weekend, in a week, free. Days one under another. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePages, useProblem, useTown } from '../../api';
import type { EventCard } from '../../api/contract';
import { Button, Chip, Empty, feel, Icon, Offline, PageHead, Problem, Screen, SectionHead, Wait } from '../../kit';
import { dateKey, useFormat, useT, useLocale } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { useWanted, want } from '../szukaj/store';
import { copy } from './copy';
import { useMinute } from './hours';
import { rememberEvents } from './known';
import { useNear } from './near';
import { EventLine } from './rows';
import { weekendOf } from './weekend';
import { words } from './words';
import './miasto.css';

type When = 'all' | 'today' | 'tomorrow' | 'weekend' | 'free';
const WHENS = [['all', 'eventsAll'], ['today', 'eventsToday'], ['tomorrow', 'eventsTomorrow'], ['weekend', 'eventsWeekend'], ['free', 'eventsFree']] as const;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The day under which an event stands: what has started before stands under today. */
const dayOf = (event: EventCard, today: string): string => {
  const day = dateKey(event.startsAt);
  return day < today ? today : day;
};

export default function Events({ entryKey, active }: ScreenProps<'guest.events'>) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const now = useMinute(active);
  const near = useNear();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, 296);
  const { town } = useTown();
  const { district } = useWanted();
  const events = usePages('events.list', { town: town.id, ...(district && { district }), ...(near.status === 'on' && { near: near.at }) }, { keepPrevious: true });
  const problem = useProblem(events.error);
  const items = events.data?.items;
  const [when, setWhen] = useState<When>('all');
  useEffect(() => { if (items) rememberEvents(items); }, [items]);

  const today = dateKey(now);
  const [saturday, sunday] = weekendOf(today);
  const has = (event: EventCard): boolean => {
    const day = dayOf(event, today);
    if (when === 'today') return day === today;
    if (when === 'tomorrow') return f.daysAway(day, { now }) === 1;
    if (when === 'weekend') return day >= saturday && day <= sunday;
    return when === 'all' || event.priceGrosze === 0;
  };

  // The pages come by date: read on until the chosen days are whole.
  const last = items?.at(-1);
  const { hasMore, loadMore, refreshing } = events;
  const short = Boolean(last && hasMore && when !== 'all' && (when === 'free' || dayOf(last, today) <= sunday));
  useEffect(() => {
    if (short && !refreshing) void loadMore();
  }, [short, refreshing, loadMore]);

  const days = useMemo(() => {
    const all = new Map<string, EventCard[]>();
    for (const event of items ?? []) {
      if (!has(event)) continue;
      const day = dayOf(event, today);
      all.set(day, [...(all.get(day) ?? []), event]);
    }
    return [...all].sort(([a], [b]) => (a < b ? -1 : 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `has` is made of these
  }, [items, when, today]);

  const nearest = items?.find((one) => !one.cancelled);
  let turn = 0;
  const body = () => {
    if (events.status === 'loading') return <Wait rows={5} />;
    if (events.status === 'error') return events.error.code === 'offline' ? <Offline onAgain={events.refetch} /> : <Problem onAgain={events.refetch}>{problem?.body}</Problem>;
    return (
      <>
        <div className="k-chips" data-line="" role="group" aria-label={t('eventsWhen')}>
          {WHENS.map(([id, word]) => <Chip key={id} on={when === id} onPress={() => setWhen(id)}>{t(word)}</Chip>)}
        </div>
        {district ? <div className="od-on"><button type="button" data-press="" aria-label={o('off', { name: district })} onClick={() => { feel('cofnij'); want({ district: null }); }}>{district}<Icon name="close" size={14} weight={2.6} /></button></div> : null}
        {days.map(([day, some]) => (
          <section key={day} className="e-day">
            <SectionHead aside={f.daysAway(day, { now }) < 7 ? f.date(day, 'short') : null}>{capital(f.day(day, { now }))}</SectionHead>
            {some.map((event) => <EventLine key={event.id} event={event} now={now} turn={turn++} />)}
          </section>
        ))}
        {days.length ? null : short ? <Wait rows={3} /> : district && !items?.length ? (
          <Empty title={t('eventsNone')} next={{ name: o('wholeTown'), onPress: () => { feel('cofnij'); want({ district: null }); } }}>{o('noEventsIn', { district })}</Empty>
        ) : (
          <Empty title={when === 'today' ? t('eventsNoneToday') : t('eventsNone')} {...(when !== 'all' && nearest && { next: { name: t('eventsAll'), onPress: () => setWhen('all') } })}>
            {when !== 'all' && nearest ? t('eventsNearest', { title: f.pick(nearest.title), when: f.moment(nearest.startsAt, { now }) }) : t('eventsNoneText')}
          </Empty>
        )}
        {when === 'all' && hasMore ? <Button look="quiet" busy={refreshing} onPress={() => void loadMore()}>{w.buttons.show}</Button> : null}
      </>
    );
  };
  return (
    <Screen scroll scrollRef={box} left={<span className="k-eyebrow">{f.pick(town.name)}</span>} onClose={() => void router.back()}>
      <PageHead bar={false} title={t('events')} />
      {body()}
    </Screen>
  );
}
