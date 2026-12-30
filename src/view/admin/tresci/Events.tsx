import { useRef, useState } from 'react';
import { data, usePages } from '../../api';
import type { EventDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Choice, Empty, Item, List, Pair, Photo, Screen, toneFor, Wait, Word, type Press } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble } from '../ludzie/shared';
import { copy } from './copy';

export default function Events({ entryKey }: ScreenProps<'admin.events'>) {
  const t = useT(copy);
  const f = useFormat();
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

  return (
    <Screen scroll scrollRef={box} left={t('events')} onClose={() => router.back()} footer={<Button morph="event-new" onPress={add}>{t('add')}</Button>}>
      <Choice label={t('which')} value={when} onChange={setWhen} height={64} letters="text" options={[{ id: 'upcoming', name: t('upcoming') }, { id: 'past', name: t('past') }]} />
      {events.status === 'loading' ? <Wait blocks={[1.6, 0.7, 0.7]} height={420} /> : events.status === 'error' ? <Trouble error={events.error} onAgain={events.refetch} height={330} />
        : items.length === 0 ? <Empty height={330} title={t('noEvents')} {...(when === 'upcoming' && { next: { name: t('add'), onPress: () => router.push('admin.event-edit', {}) } })}>{when === 'upcoming' ? t('noUpcoming') : t('noPast')}</Empty> : null}
      {next ? (
        <Block tone={toneFor(next.venue?.id ?? next.id)} height={next.cover ? 400 : 240} pad={10} morph={`event-${next.id}`} label={`${f.pick(next.title)}, ${f.moment(next.startsAt, { now })}`} onPress={open(next)}>
          {next.cover ? <Photo photo={next.cover} radius={34} grow={1.5} /> : null}
          <div style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', padding: '14px 10px 8px', minHeight: 0 }}>
            <Word>{f.pick(next.title)}</Word>
            <div style={{ height: 8 }} />
            <Pair kind="small"><span>{f.moment(next.startsAt, { now })}</span><span>{next.venue?.name ?? next.place.name}</span></Pair>
          </div>
        </Block>
      ) : null}
      {rest.length ? (
        <List tone="card" label={t('events')}>
          {rest.map((event) => (
            <Item key={event.id} morph={`event-${event.id}`} start={<Photo photo={event.cover} shape="round" size={48} />} strong={event.cancelled} sub={`${f.moment(event.startsAt, { now })} · ${event.venue?.name ?? event.place.name}`} end={event.cancelled ? t('cancelled') : undefined} onPress={open(event)}>
              {f.pick(event.title)}
            </Item>
          ))}
        </List>
      ) : null}
      {events.status === 'ready' ? <More pages={events} /> : null}
    </Screen>
  );
}
