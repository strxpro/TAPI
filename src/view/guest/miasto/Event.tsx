import { useRef, useState } from 'react';
import { useProblem, useQuery } from '../../api';
import type { EventCard, EventDetail } from '../../api/contract';
import { boot, notify, open as phone } from '../../feel/bridge';
import { Button, Empty, feel, IconButton, Item, Line, List, Offline, PageHead, Photo, Problem, say, Screen, SectionHead, Text, TextButton, toneFor, Wait } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { knownEvent } from './known';
import { useMinute } from './hours';
import { useNear } from './near';
import { dateTile, eventPrice, EVENT_ICON, eventWhen, isOn, useSave } from './rows';
import { dropReminder, remindAt, setReminder, useReminders } from './remind';
import './miasto.css';

export default function Event({ params, entryKey, active }: ScreenProps<'guest.event'>) {
  const t = useT(copy);
  const near = useNear();
  const event = useQuery('events.get', { eventId: params.eventId, ...(near.status === 'on' && { near: near.at }) });
  const problem = useProblem(event.error);
  const close = () => void router.back();
  const card = knownEvent(params.eventId);
  if (event.status === 'loading' && card) return <Sheet event={card} entryKey={entryKey} active={active} close={close} />;
  if (event.status === 'loading') return <Screen onClose={close}><Wait blocks={[2, 0.7, 1, 0.6]} /></Screen>;
  if (event.status === 'error') {
    const gone = event.error.code === 'not_found';
    return (
      <Screen onClose={close}>
        {gone ? <Empty title={t('eventGone')} next={{ name: t('city'), onPress: () => router.select('guest.city') }}>{t('eventGoneText')}</Empty>
          : event.error.code === 'offline' ? <Offline onAgain={event.refetch} /> : <Problem onAgain={event.refetch}>{problem?.body}</Problem>}
      </Screen>
    );
  }
  return <Sheet event={event.data} entryKey={entryKey} active={active} close={close} />;
}

function Sheet({ event, entryKey, active, close }: { event: EventCard & Partial<EventDetail>; entryKey: string; active: boolean; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const now = useMinute(active);
  const list = useRef<HTMLDivElement>(null);
  useScroll(entryKey, list);
  const save = useSave('event', event);
  const reminders = useReminders();
  const [asking, setAsking] = useState(false);

  const on = isOn(event, now);
  const over = !on && Date.parse(event.endsAt ?? event.startsAt) <= now;
  const title = f.pick(event.title);
  const when = eventWhen(f, event, now, { now: t('nowOn'), till: (time) => t('till', { time }) });
  const place = event.venue?.name ?? event.place.name;
  const reminder = reminders[event.id];
  const at = remindAt(event.startsAt, now);
  const canRemind = boot.can.reminders && !event.cancelled && !over && (reminder !== undefined || at !== null);

  const remind = async () => {
    if (asking) return;
    if (reminder) {
      dropReminder(event.id);
      return feel('cofnij');
    }
    if (!at) return;
    setAsking(true);
    try {
      const permission = await notify.permission();
      if (permission === 'undetermined') await notify.ask();
      const result = await setReminder({ id: event.id, title, body: t('remindBody', { time: f.time(event.startsAt), place }), at });
      if (result.status === 'scheduled') {
        feel('zatrzask');
        say(t('remindSet', { when: f.moment(at, { now }) }));
      } else if (result.status === 'denied') say(t('remindOff'), { action: words.buttons.openSettings, undo: () => void phone.settings() });
    } catch {
      say(words.errors.server.title, { urgent: true });
    } finally {
      setAsking(false);
    }
  };

  const price = eventPrice(f, event, t('free'));
  const ticket = event.ticketUrl?.startsWith('https://') ? event.ticketUrl : null;
  const about = event.about ? f.pick(event.about) : '';
  const gone = event.cancelled || over;
  const photo = event.cover ?? event.venue?.cover ?? null;
  const tile = dateTile(f, event.startsAt);
  const span = on || !event.endsAt ? null : `${f.time(event.startsAt)}–${f.time(event.endsAt)}`;
  const away = event.distanceM === null ? null : f.distance(event.distanceM);
  const lead = () => void phone.maps(event.place.lat, event.place.lng).catch(() => say(t('wayFailed')));
  return (
    <Screen
      scroll scrollRef={list} left={<span className="k-eyebrow">{words.eventKinds[event.kind]}</span>} onClose={close}
      {...(ticket && !gone && { footer: <Button icon="ticket" onPress={() => void phone.url(ticket).catch(() => say(t('ticketFailed')))}>{price && event.priceGrosze ? `${t('ticket')}, ${price}` : t('ticket')}</Button> })}
    >
      {photo ? (
        <div className="e-photo" data-tone={toneFor(event.venue?.id ?? event.id)}>
          <Photo photo={photo} height={232} />
          <span className="k-date e-tile" aria-hidden="true"><small>{tile.month}</small><b>{tile.day}</b><small>{tile.weekday}</small></span>
        </div>
      ) : null}
      <div data-share="title"><PageHead bar={false} title={title} /></div>
      {gone ? (
        <div className="e-gone" role="status"><b>{event.cancelled ? t('cancelled') : t('over')}</b><span>{event.cancelled ? t('cancelledText') : t('overText')}</span></div>
      ) : (
        <Line className="e-do">
          <Button look={ticket ? 'quiet' : 'main'} icon="route" onPress={lead}>{t('way')}</Button>
          {canRemind ? <Button look={reminder ? 'soft' : 'quiet'} icon={reminder ? 'check' : 'bell'} busy={asking} onPress={() => void remind()}>{reminder ? t('reminded') : t('remind')}</Button> : null}
          <IconButton icon="bookmark" size={56} on={event.saved} label={t(event.saved ? 'unsaveNamed' : 'saveNamed', { name: title })} onPress={save.toggle} />
        </Line>
      )}
      <List label={t('when')}>
        <Item icon="calendar" sub={span ?? f.date(event.startsAt, 'weekday')}>{span ? `${when.day}, ${f.date(event.startsAt)}` : `${when.day}, ${when.time}`}</Item>
        <Item
          icon={event.venue ? 'pin' : 'map'} sub={away ? `${event.place.address} · ${away}` : event.place.address} label={`${place}, ${event.place.address}`}
          {...(event.venue && { morph: `venue-${event.venue.id}`, onPress: (press) => event.venue && router.push('guest.venue', { venueId: event.venue.id }, press) })}
        >{place}</Item>
        {price ? <Item icon={EVENT_ICON[event.kind]} sub={t('price')}>{price}</Item> : null}
      </List>
      {about ? <><SectionHead>{t('about')}</SectionHead><Text read>{about}</Text></> : null}
      <div className="e-foot"><TextButton onPress={() => sheets.open('report', { target: 'event', targetId: event.id })}>{words.buttons.report}</TextButton></div>
    </Screen>
  );
}
