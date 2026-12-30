/** What goes on in the city: today, at the weekend, later. Days one under another, the first event of a day shows its photo. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePages, useProblem } from '../../api';
import type { EventCard } from '../../api/contract';
import { Block, Choice, Empty, Offline, Problem, Screen, Stack, Text, Wait, Word } from '../../kit';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { useMinute } from './hours';
import { openEvent, rememberEvents } from './known';
import { useNear } from './near';
import { EventBlock, eventPrice, eventTone, eventWhen } from './Places';
import { weekendOf } from './weekend';
import './miasto.css';

type When = 'today' | 'weekend' | 'all';

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The day under which an event stands: what has started before stands under today. */
const dayOf = (event: EventCard, today: string): string => {
  const day = dateKey(event.startsAt);
  return day < today ? today : day;
};

export default function Events({ entryKey, active }: ScreenProps<'guest.events'>) {
  const t = useT(copy);
  const f = useFormat();
  const now = useMinute(active);
  const near = useNear();
  const list = useRef<HTMLDivElement>(null);
  useScroll(entryKey, list);
  const events = usePages('events.list', { ...(near.status === 'on' && { near: near.at }) }, { keepPrevious: true });
  const problem = useProblem(events.error);
  const items = events.data?.items;
  const [wanted, setWanted] = useState<When | null>(null);
  useEffect(() => { if (items) rememberEvents(items); }, [items]);

  const today = dateKey(now);
  const [saturday, sunday] = weekendOf(today);
  const has = (when: When, day: string): boolean => when === 'all' || (when === 'today' ? day === today : day >= saturday && day <= sunday);
  // It opens where something is.
  const when = wanted ?? (items?.some((one) => has('today', dayOf(one, today))) ? 'today' : items?.some((one) => has('weekend', dayOf(one, today))) ? 'weekend' : 'all');

  // The pages come by date: read on until the chosen days are whole.
  const last = items?.at(-1);
  const { hasMore, loadMore, refreshing } = events;
  const short = Boolean(last && hasMore && (when === 'all' ? false : dayOf(last, today) <= (when === 'today' ? today : sunday)));
  useEffect(() => {
    if (short && !refreshing) void loadMore();
  }, [short, refreshing, loadMore]);

  const days = useMemo(() => {
    const all = new Map<string, EventCard[]>();
    for (const event of items ?? []) {
      const day = dayOf(event, today);
      if (has(when, day)) all.set(day, [...(all.get(day) ?? []), event]);
    }
    return [...all].sort(([a], [b]) => (a < b ? -1 : 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `has` is made of these
  }, [items, when, today]);

  const frame = { left: t('events'), onClose: () => void router.back() };
  if (events.status === 'loading') return <Screen {...frame}><Wait blocks={[0.4, 1.6, 0.6, 0.6]} /></Screen>;
  if (events.status === 'error')
    return <Screen {...frame}>{events.error.code === 'offline' ? <Offline onAgain={events.refetch} /> : <Problem onAgain={events.refetch}>{problem?.body}</Problem>}</Screen>;

  // A quiet day is not the end of the city: what comes after it stands below.
  const next = when === 'today' && days.length > 0 && days.flatMap(([, some]) => some).length < 3
    ? (items ?? []).filter((one) => !one.cancelled && dayOf(one, today) > today).slice(0, 2) : [];
  const nearest = items?.find((one) => !one.cancelled);
  return (
    <Screen {...frame} scroll scrollRef={list}>
      <Choice<When>
        label={t('eventsWhen')} value={when} onChange={setWanted} height={84}
        options={[{ id: 'today', name: t('eventsToday') }, { id: 'weekend', name: t('eventsWeekend') }, { id: 'all', name: t('eventsAll') }]}
      />
      {days.map(([day, some]) => (
        <Stack key={day}>
          {when === 'today' ? null : <Text kind="row" as="h2" className="e-day">{capital(f.day(day, { now }))}{f.daysAway(day, { now }) < 7 ? <span>{f.date(day, 'short')}</span> : null}</Text>}
          {some.map((event, i) => (i === 0 && event.cover && !event.cancelled
            ? <EventBlock key={event.id} event={event} now={now} height={when === 'today' ? 372 : 318} under />
            : <EventRow key={event.id} event={event} now={now} />))}
        </Stack>
      ))}
      {next.length ? (
        <Stack>
          <Text kind="row" as="h2" className="e-day">{t('eventsNext')}</Text>
          {next.map((event) => <EventRow key={event.id} event={event} now={now} day />)}
        </Stack>
      ) : null}
      {days.length ? null : short ? <Wait blocks={[1, 1]} height={320} /> : (
        <Empty height={380} title={when === 'today' ? t('eventsNoneToday') : t('eventsNone')} {...(when !== 'all' && nearest ? { next: { name: t('eventsAll'), onPress: () => setWanted('all') } } : { next: { name: t('city'), onPress: () => router.back() } })}>
          {when !== 'all' && nearest ? t('eventsNearest', { title: f.pick(nearest.title), when: f.moment(nearest.startsAt, { now }) }) : t('eventsNoneText')}
        </Empty>
      )}
      {when === 'all' && hasMore ? <Block height={76} disabled={refreshing} onPress={() => void loadMore()}><Word align="middle" valign="middle">{t('eventsMore')}</Word></Block> : null}
    </Screen>
  );
}

/** The hour is the picture here. */
function EventRow({ event, now, day: named = false }: { event: EventCard; now: number; day?: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const title = f.pick(event.title);
  const { day, time } = eventWhen(f, event, now, t('nowOn'));
  const facts = [event.cancelled ? t('cancelled') : named ? day : null, event.venue?.name ?? event.place.name, eventPrice(f, event, t('free').toLowerCase()), event.distanceM === null ? null : f.distance(event.distanceM)].filter(Boolean).join(', ');
  return (
    <Block tone={event.cancelled ? 'block' : eventTone(event)} height={128} radius={40} pad="16px 20px 14px" morph={`event-${event.id}`} label={`${title}, ${day} ${time}, ${facts}`} onPress={openEvent(event)}>
      <div className="e-row">
        <div data-share="time"><Word valign="middle" lines={1}>{f.time(event.startsAt)}</Word></div>
        <div data-share="title"><Word valign="middle">{title}</Word></div>
      </div>
      <Text kind="note" lines={2} style={{ flex: 'none', marginTop: 8 }}>{facts}</Text>
    </Block>
  );
}

