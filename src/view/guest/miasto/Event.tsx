import { useRef } from 'react';
import { useProblem, useQuery, useTown } from '../../api';
import { makeLink, type EventCard, type EventDetail } from '../../api/contract';
import { boot, notify, open as phone, share } from '../../feel/bridge';
import { Button, Empty, feel, Icon, IconWord, Line, Nazwa, Offline, pressOf, Problem, Rzecz, say, Screen, Text, TextButton, useAct, Wait, ZnakLokalu } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Going, useGoing } from './going';
import { dyeOf, knownEvent, useLook } from './known';
import { useMinute } from './hours';
import { useNear } from './near';
import { useToPlan } from './plans';
import { eventKind, eventPrice, eventWhen, isOn, useSave } from './rows';
import { dropReminder, remindAt, setReminder, useReminders } from './remind';
import { words as said } from './words';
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
  const o = useT(said);
  const f = useFormat();
  const { town } = useTown();
  const dye = dyeOf(event.id);
  useLight(entryKey, dye);
  // At night the ground is the deep tone of the floors.
  const ground = useLook() === 'dark' ? 'glow' : 'full';
  const words = glossary[useLocale()];
  const now = useMinute(active);
  const list = useRef<HTMLDivElement>(null);
  useScroll(entryKey, list);
  const save = useSave('event', event);
  const reminders = useReminders();
  const going = useGoing(event);
  const plan = useToPlan(event, town, { name: o('plan'), done: o('inPlan') });
  const planned = plan.act.state === 'done';

  const on = isOn(event, now);
  const over = !on && Date.parse(event.endsAt ?? event.startsAt) <= now;
  const title = f.pick(event.title);
  const when = eventWhen(f, event, now, { now: t('nowOn'), till: (time) => t('till', { time }) });
  const place = event.venue?.name ?? event.place.name;
  const reminder = reminders[event.id];
  const at = remindAt(event.startsAt, now);
  const canRemind = boot.can.reminders && !event.cancelled && !over && (reminder !== undefined || at !== null);

  const remind = useAct(async () => {
    if (reminder) {
      dropReminder(event.id);
      feel('cofnij');
      return true;
    }
    if (!at) return false;
    if ((await notify.permission()) === 'undetermined') await notify.ask();
    const result = await setReminder({ id: event.id, title, body: t('remindBody', { time: f.time(event.startsAt), place }), at });
    if (result.status === 'scheduled') {
      say(t('remindSet', { when: f.moment(at, { now }) }));
      return true;
    }
    if (result.status === 'denied') say(t('remindOff'), { action: words.buttons.openSettings, undo: () => void phone.settings() });
    return false;
  });

  const price = eventPrice(f, event, o('free'));
  const ticket = event.ticketUrl?.startsWith('https://') ? event.ticketUrl : null;
  const about = event.about ? f.pick(event.about) : '';
  const gone = event.cancelled || over;
  const photo = event.cover ?? event.venue?.cover ?? null;
  const span = on || !event.endsAt ? null : f.time(event.endsAt);
  const away = event.distanceM === null ? null : f.distance(event.distanceM);
  const lead = () => sheets.open('way', { lat: event.place.lat, lng: event.place.lng, name: place, distanceM: event.distanceM });
  const buy = ticket && !gone ? () => void phone.url(ticket).catch(() => say(t('ticketFailed'))) : null;
  const toPlan = <IconWord icon={planned ? 'check' : 'plus'} on={planned} {...(planned ? { onPress: plan.open } : { act: plan.act })}>{o(planned ? 'inPlan' : 'toPlan')}</IconWord>;
  const keep = <IconWord icon="bookmark" on={event.saved} label={t(event.saved ? 'unsaveNamed' : 'saveNamed', { name: title })} onPress={save.toggle}>{o(event.saved ? 'remembered' : 'remember')}</IconWord>;
  return (
    <div className="od-dye" {...barwa(dye)}>
      <Screen scroll scrollRef={list} ground={ground} className="ev-page" left={<span className="ev-kind">{eventKind(words, event)}</span>} onClose={close}
        {...(!gone && { footer: (
          <div className="ev-foot">
            <Button look={going.on ? 'soft' : 'main'} busy={going.busy} {...(going.on && { icon: 'check' })} onPress={going.toggle}>{o(going.on ? 'youGo' : event.friendsGoing?.length ? 'goingToo' : 'goingWord')}</Button>
            {keep}
          </div>
        ) })}
      >
        <div className="ev-big" data-morph={`event-${event.id}`} data-off={gone || undefined}><Rzecz picture={photo} {...(event.venue && { kind: event.venue.kind })} size={Math.round(Math.max(140, Math.min(236, window.innerHeight * 0.225)))} /></div>
        <p className="ev-when"><b>{on ? t('nowOn') : f.time(event.startsAt)}</b><span>{[on ? when.time : when.day, span ? t('till', { time: span }) : null].filter(Boolean).join(', ')}{f.daysAway(event.startsAt, { now }) > 1 ? <> <small>{f.date(event.startsAt)}</small></> : null}</span></p>
        <div data-share="title"><Nazwa as="h1" max={46} lines={3}>{title}</Nazwa></div>
        {gone ? <div className="e-gone" role="status"><b>{event.cancelled ? t('cancelled') : t('over')}</b><span>{event.cancelled ? t('cancelledText') : t('overText')}</span></div> : null}
        {/* Where it is: the place itself at the left, the way there at the right. */}
        <div className="ev-place">
          <button type="button" data-press="" disabled={!event.venue} aria-label={`${place}, ${event.place.address}`} {...(event.venue && { 'data-morph': `venue-${event.venue.id}` })}
            onClick={(press) => { if (!event.venue) return; feel('rosnie'); router.push('guest.venue', { venueId: event.venue.id }, pressOf(press, press.currentTarget, `venue-${event.venue.id}`)); }}>
            {event.venue ? <ZnakLokalu venue={event.venue} size={46} /> : <Icon name="pin" size={26} weight={2.2} />}
            <span><b>{place}</b><small>{[event.place.address, away].filter(Boolean).join(', ')}</small></span>
          </button>
          <button type="button" data-press="" onClick={() => { feel('dotyk'); lead(); }}><Icon name="route" size={18} weight={2.3} />{t('way')}</button>
        </div>
        {gone ? null : <Going event={event} />}
        {about ? <Text read>{about}</Text> : null}
        {price && !(buy && event.priceGrosze) ? <p className="ev-price">{t('price')}: <b>{price}</b></p> : null}
        {buy ? <Button look="soft" icon="ticket" onPress={buy}>{price && event.priceGrosze ? `${t('ticket')}, ${price}` : t('ticket')}</Button> : null}
        <Line gap={6}>
          {gone ? keep : toPlan}
          {canRemind ? <IconWord icon={reminder ? 'check' : 'bell'} on={Boolean(reminder)} act={remind}>{reminder ? t('reminded') : t('remind')}</IconWord> : null}
          {event.cancelled ? null : <IconWord icon="share" onPress={() => void share({ text: `${title}, ${when.day}, ${when.time}, ${place}`, url: makeLink('event', event.id) }).catch(() => undefined)}>{words.buttons.invite}</IconWord>}
        </Line>
        {event.saved && event.remindAt && !gone ? <p className="ev-note" role="status">{o('dayBefore')}</p> : null}
        <div className="e-foot"><TextButton onPress={() => sheets.open('report', { target: 'event', targetId: event.id })}>{words.buttons.report}</TextButton></div>
      </Screen>
    </div>
  );
}
