import { useRef, useState } from 'react';
import { data, usePages } from '../../api';
import type { EventDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Empty, EventRow, Photo, Screen, Segments, Text, Wait, Word, type Press } from '../../kit';
import { dateTile } from '../../guest/miasto/rows';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useWords } from '../ludzie/shared';
import { Title } from '../parts';
import { copy } from './copy';
import './tresci.css';

export default function Events({ entryKey }: ScreenProps<'admin.events'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const events = usePages('admin.events.list', { when, limit: 30 }, { keepPrevious: true });
  const now = data.serverNow();
  const open = (event: EventDetail) => (press: Press) =>
    event.venue ? router.push('admin.venue', { venueId: event.venue.id }, press) : router.push('admin.event-edit', { eventId: event.id }, press);
  const add = (press: Press) => router.push('admin.event-edit', {}, press);
  const items = events.data?.items ?? [];
  const next = when === 'upcoming' ? items.find((event) => !event.cancelled) : undefined;
  const rest = items.filter((event) => event !== next);

  const place = (event: EventDetail) => event.venue?.name ?? event.place.name;

  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()} footer={<Button icon="plus" morph="event-new" onPress={add}>{t('add')}</Button>}>
      <Title>{t('events')}</Title>
      <Segments label={t('which')} value={when} onChange={setWhen} options={[{ id: 'upcoming', name: t('upcoming') }, { id: 'past', name: t('past') }]} />
      {events.status === 'loading' ? <Wait blocks={[1.8, 0.7, 0.7]} /> : events.status === 'error' ? <Trouble error={events.error} onAgain={events.refetch} height={330} />
        : items.length === 0 ? <Empty title={t('noEvents')}>{when === 'upcoming' ? t('noUpcoming') : t('noPast')}</Empty> : null}
      {next ? (
        <Block pad={0} morph={`event-${next.id}`} label={`${f.pick(next.title)}, ${f.moment(next.startsAt, { now })}`} onPress={open(next)}>
          {next.cover ? <Photo photo={next.cover} height={190} radius={0} /> : null}
          <div className="tr-next">
            <p className="k-eyebrow" data-acc="">{f.moment(next.startsAt, { now })}</p>
            <Word heading={2}>{f.pick(next.title)}</Word>
            <Text kind="note">{place(next)}</Text>
          </div>
        </Block>
      ) : null}
      {rest.map((event, turn) => (
        <EventRow key={event.id} turn={turn} morph={`event-${event.id}`} title={f.pick(event.title)} date={dateTile(f, event.startsAt)} tag={event.cancelled ? t('cancelled') : words.eventKinds[event.kind]} time={f.moment(event.startsAt, { now })}
          place={place(event)} quiet={event.cancelled} label={`${f.pick(event.title)}, ${f.moment(event.startsAt, { now })}${event.cancelled ? `, ${t('cancelled')}` : ''}`} onPress={open(event)} />
      ))}
      {events.status === 'ready' ? <More pages={events} /> : null}
    </Screen>
  );
}
