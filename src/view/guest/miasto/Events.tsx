/** The calendar of the city: today, tomorrow, the weekend, in a week, free. Days one under another. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { usePages, useProblem, useTown } from '../../api';
import type { EventCard } from '../../api/contract';
import { Button, Empty, feel, Icon, Offline, Pasek, pressOf, Problem, Rzecz, Screen, Wait } from '../../kit';
import { dateKey, useFormat, useT, useLocale } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { useWanted, want } from '../szukaj/store';
import { barwa } from '../../theme';
import { Bar } from './Bar';
import { copy } from './copy';
import { useMinute } from './hours';
import { dyeOf, openEvent, rememberEvents, useLook } from './known';
import { useNear } from './near';
import { eventKind, eventPrice, eventWhen, useSave } from './rows';
import { weekendOf } from './weekend';
import { words } from './words';
import './miasto.css';

type When = 'all' | 'today' | 'tomorrow' | 'weekend' | 'free';
const LILAC = 296;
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
  useLight(entryKey, LILAC);
  // At night the ground is the deep tone of the floors.
  const ground = useLook() === 'dark' ? 'glow' : 'full';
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
  const body = () => {
    if (events.status === 'loading') return <Wait rows={5} />;
    if (events.status === 'error') return events.error.code === 'offline' ? <Offline onAgain={events.refetch} /> : <Problem onAgain={events.refetch}>{problem?.body}</Problem>;
    return (
      <>
        <Pasek<When> label={t('eventsWhen')} height={54} value={when} onChange={setWhen} options={WHENS.map(([id, word]) => ({ id, name: t(word) }))} />
        {district ? <div className="od-on"><button type="button" data-press="" aria-label={o('off', { name: district })} onClick={() => { feel('cofnij'); want({ district: null }); }}>{district}<Icon name="close" size={14} weight={2.6} /></button></div> : null}
        {days.map(([day, some]) => (
          <section key={day} className="e-day">
            <h2>{capital(f.day(day, { now }))}{f.daysAway(day, { now }) < 7 ? <small>{f.date(day, 'short')}</small> : null}</h2>
            {some.map((event, i) => <div key={event.id} className="k-rise" style={{ '--turn': Math.min(i, 8) } as CSSProperties}><Poster event={event} now={now} /></div>)}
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
    <div className="od-dye" {...barwa(LILAC)}>
      <Screen scroll scrollRef={box} ground={ground} className="ev">
        <Bar title={t('events')} under={f.pick(town.name)} />
        {body()}
      </Screen>
    </div>
  );
}

/** One event as a poster in its own colour: the hour, what it is, where and for how much, and the thing itself at the right. */
function Poster({ event, now }: { event: EventCard; now: number }) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const save = useSave('event', event);
  const card = useRef<HTMLElement>(null);
  const title = f.pick(event.title);
  const { day, time } = eventWhen(f, event, now, { now: t('nowOn'), till: (at) => t('till', { time: at }) });
  const place = event.venue?.name ?? event.place.name;
  const away = event.distanceM === null ? null : f.distance(event.distanceM);
  const price = event.cancelled ? null : eventPrice(f, event, o('free'))?.replaceAll(' ', '\u00a0');
  const tag = event.cancelled ? t('cancelled') : event.going ? o('youGo') : event.isNew ? o('fresh') : null;
  return (
    <article ref={card} className="ev-card" data-morph={`event-${event.id}`} data-off={event.cancelled || undefined} {...barwa(dyeOf(event.id))}>
      <button type="button" className="ev-in" data-press="" aria-label={[title, `${day}, ${time}`, place, price, tag].filter(Boolean).join(', ')} onClick={(press) => { feel('rosnie'); openEvent(event)(pressOf(press, card.current ?? press.currentTarget, `event-${event.id}`)); }}>
        <b>{time}{tag ? <i className="od-mark">{tag}</i> : null}</b>
        <strong>{title}</strong>
        <span>{[place, away].filter(Boolean).join(', ')}</span>
        <span>{[eventKind(w, event), price].filter(Boolean).join(', ')}</span>
      </button>
      <span className="ev-pic" aria-hidden="true"><Rzecz picture={event.cover ?? event.venue?.cover ?? null} {...(event.venue && { kind: event.venue.kind })} size={118} /></span>
      <button type="button" className="ms-save" data-press="" aria-pressed={event.saved} aria-busy={save.busy || undefined} aria-label={t(event.saved ? 'unsaveNamed' : 'saveNamed', { name: title })} onClick={save.toggle}><Icon name="bookmark" size={20} weight={2.2} filled={event.saved} /></button>
    </article>
  );
}
