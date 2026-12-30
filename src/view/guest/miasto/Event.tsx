import { useRef, useState } from 'react';
import { useMutation, useProblem, useQuery } from '../../api';
import type { EventCard, EventDetail } from '../../api/contract';
import { boot, notify, open as phone } from '../../feel/bridge';
import { Block, Empty, feel, Line, Offline, Pair, Photo, Problem, say, Screen, Stack, Text, TextButton, Wait, Word } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { knownEvent } from './known';
import { shortTime, useMinute } from './hours';
import { useNear } from './near';
import { eventPrice, eventTone, isOn } from './Places';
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
  if (event.status === 'loading') return <Screen onClose={close}><Wait blocks={[1, 0.6, 1.6, 0.4, 0.5]} /></Screen>;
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
  const save = useMutation('saves.set', { reason: 'save' });
  const reminders = useReminders();
  const [asking, setAsking] = useState(false);

  const on = isOn(event, now);
  const over = !on && Date.parse(event.endsAt ?? event.startsAt) <= now;
  const title = f.pick(event.title);
  const day = f.day(event.startsAt, { now });
  const when = on ? t('nowOn') : day.charAt(0).toUpperCase() + day.slice(1);
  const place = event.venue?.name ?? event.place.name;
  const reminder = reminders[event.id];
  const at = remindAt(event.startsAt, now);
  const canRemind = boot.can.reminders && !event.cancelled && !over && (reminder !== undefined || at !== null);

  const keep = async () => {
    const done = await save.run({ type: 'event', id: event.id, saved: !event.saved });
    // The block itself says it.
    if (done.ok) feel(done.value.saved ? 'zatrzask' : 'cofnij');
    else if (done.error) say(done.error.code === 'offline' ? words.errors.offline.title : words.errors.server.title, { urgent: true });
  };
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
  return (
    <Screen scroll scrollRef={list} tone={eventTone(event)} left={on ? when : `${when}, ${f.date(event.startsAt, 'short')}`} onClose={close}>
      <div className="e-title" data-share="time"><Word height={138}>{f.time(event.startsAt)}</Word></div>
      <div className="e-title" data-share="title"><Word heading={1} height={title.length > 14 ? 108 : 72} valign="middle">{title}</Word></div>
      {event.cancelled || over ? (
        <Block tone="flip" height={event.cancelled ? 148 : 124} role="status">
          <Word valign="middle">{event.cancelled ? t('cancelled') : t('over')}</Word>
          {event.cancelled ? <Text kind="small" style={{ flex: 'none', marginTop: 12 }}>{t('cancelledText')}</Text> : null}
        </Block>
      ) : null}
      {event.cover ? <Photo photo={event.cover} height={214} radius={44} /> : null}
      {event.cancelled || over ? null : (
        <Line height={92}>
          <Block tone={event.saved ? 'flip' : 'tint'} grow={event.saved ? 1.25 : 1} pad="14px 18px" pressed={event.saved} disabled={save.busy} onPress={() => void keep()}>
            <Word align="middle" valign="middle">{event.saved ? words.done.saved : words.buttons.save}</Word>
          </Block>
          {canRemind ? (
            <Block tone={reminder ? 'flip' : 'tint'} grow={reminder ? 1.25 : 1} pad="14px 18px" pressed={Boolean(reminder)} disabled={asking} onPress={() => void remind()}>
              <Word align="middle" valign="middle">{reminder ? t('reminded') : t('remind')}</Word>
            </Block>
          ) : null}
        </Line>
      )}
      <Stack height={164}>
        <Line>
          <Block tone="tint" grow={1.5} pad="18px 20px" {...(event.venue && { morph: `venue-${event.venue.id}` })} label={`${place}, ${event.place.address}`}
            {...(event.venue && { onPress: (press) => event.venue && router.push('guest.venue', { venueId: event.venue.id }, press) })}>
            <Word valign="middle">{place}</Word>
            <Text kind="small" style={{ marginTop: 10 }}>{event.place.address}{event.distanceM === null ? '' : `, ${f.distance(event.distanceM)}`}</Text>
          </Block>
          <Block tone="tint" pad="14px 16px" onPress={() => void phone.maps(event.place.lat, event.place.lng).catch(() => say(t('wayFailed')))}>
            <Word align="middle" valign="middle">{t('way')}</Word>
          </Block>
        </Line>
      </Stack>
      <Block tone="tint" grow={0} pad="20px 22px 24px">
        <Pair kind="row"><span>{`${shortTime(f, event.startsAt)}${event.endsAt ? `–${shortTime(f, event.endsAt)}` : ''}`}</span>{price ? <span>{price}</span> : <span />}</Pair>
        {about ? <Text read style={{ marginTop: 10 }}>{about}</Text> : null}
      </Block>
      {ticket && !event.cancelled && !over ? (
        <Block tone="flip" height={92} onPress={() => void phone.url(ticket).catch(() => say(t('ticketFailed')))}><Word align="middle" valign="middle">{t('ticket')}</Word></Block>
      ) : null}
      <Text align="middle" kind="small"><TextButton onPress={() => sheets.open('report', { target: 'event', targetId: event.id })}>{words.buttons.report}</TextButton></Text>
    </Screen>
  );
}
