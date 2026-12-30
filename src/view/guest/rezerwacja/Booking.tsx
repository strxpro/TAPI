import { useEffect, useRef, useState } from 'react';
import { data, engineInfo, useMutation, useProblem, useQuery } from '../../api';
import type { Booking as Reservation, Iso } from '../../api/contract';
import { BOOKING, CITY } from '../../config/business';
import { boot, notify, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, Item, Line, List, Photo, say, Screen, Text, TextButton, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { capital, Trouble } from '../lokal/parts';
import { SignedOut } from './SignedOut';
import { copy } from './copy';
import { knownBooking } from './known';
import { showBooking } from './table';
import '../lokal/lokal.css';
import './rezerwacja.css';

export default function Booking({ params }: ScreenProps<'guest.booking'>) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const booking = useQuery('bookings.get', params);
  const frame = { onClose: () => void router.back() };
  // While the server is asked the screen keeps what the touched block said.
  const [known] = useState(() => knownBooking(params.bookingId));
  const shown = booking.data ?? known;
  if (booking.status === 'loading' && !shown) return <Screen {...frame} left=" "><Wait blocks={[2, 0.8, 0.8, 0.8]} /></Screen>;
  if (booking.status === 'error' || !shown) {
    return <Screen {...frame}>{booking.error?.code === 'not_signed_in' ? <SignedOut reason="booking" title={t('noBookings')} /> : <Trouble error={booking.error} onAgain={booking.refetch} what="thing" />}</Screen>;
  }
  const { status, venue, cancelledBy } = shown;
  const line = status === 'pending' ? t('waits') : status === 'expired' ? t('noAnswer') : status === 'cancelled' && cancelledBy === 'venue' ? t('byVenue') : w.booking[status];
  return (
    <Screen {...frame} scroll left={<span key={status} role="status" className="b-status k-pop" data-state={status}>{line}</span>}>
      <Shown booking={shown} name={venue.name} />
    </Screen>
  );
}

function Shown({ booking, name }: { booking: Reservation; name: string }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { venue, status } = booking;
  const before = useRef(status);
  const cancel = useMutation('bookings.cancel');
  const problem = useProblem(cancel.error, data.serverNow());
  // The venue has answered while this was on screen.
  useEffect(() => {
    if (before.current === status) return;
    before.current = status;
    data.invalidate(['bookings.mine']);
    if (status === 'confirmed') feel('zgoda');
    else if (status === 'declined' || status === 'expired') feel('odmowa');
  }, [status]);

  const alive = status === 'pending' || status === 'confirmed';
  const day = capital(f.date(booking.date, 'weekday', { now: data.serverNow() }));
  const drop = async () => {
    const done = await cancel.run({ bookingId: booking.id });
    if (done.ok) {
      notify.cancel(reminderId(booking.id));
      feel('cofnij');
      say(w.done.bookingCancelled);
    } else if (done.error) feel('odmowa');
  };
  const anew = () => {
    void sheets.ask('book', { venueId: venue.id }).then((booked) => booked && showBooking(booked.bookingId));
  };
  const under = status === 'pending' ? <p>{t('waitsText')}</p> : booking.reason ? <p className="b-quote">{booking.reason}</p> : status === 'confirmed' ? <Reminder booking={booking} /> : null;
  return (
    <>
      <section className="v-card b-ticket" data-off={alive ? undefined : ''}>
        <p className="k-eyebrow" data-acc={alive ? '' : undefined}>{day}</p>
        <h1 className="b-time">{f.time(booking.time)}</h1>
        <p className="b-who">{t('people', { count: booking.party })}</p>
        {alive && booking.note ? <p className="b-note">{booking.note}</p> : null}
        {under ? <div className="b-under">{under}</div> : null}
      </section>
      {alive ? (
        <Line>
          <Button icon="pin" onPress={() => void phone.maps(venue.lat, venue.lng)}>{t('go')}</Button>
          {venue.phone ? <Button look="quiet" icon="phone" onPress={() => void phone.phone(venue.phone ?? '')}>{t('call')}</Button> : null}
        </Line>
      ) : (
        <Line>
          <Button icon="calendar" onPress={anew}>{t('again')}</Button>
          {venue.phone ? <Button look="quiet" icon="phone" onPress={() => void phone.phone(venue.phone ?? '')}>{t('call')}</Button> : null}
        </Line>
      )}
      <List>
        <Item start={<Photo photo={venue.cover} size={36} radius={11} shape="soft" />} sub={venue.address} morph={`venue-${venue.id}`} arrow onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)}>{name}</Item>
        {alive ? <Item icon="people" sub={t('inviteSub')} onPress={() => sheets.open('venue-invite', { venueId: venue.id })}>{t('invite')}</Item> : null}
      </List>
      {booking.canCancel ? (
        <Hold tone="card" busy={cancel.busy} label={t('cancelLabel', { name, when: `${day}, ${f.time(booking.time)}` })} onDone={() => void drop()}>
          <span className="b-cancel"><b>{t('cancel')}</b><span>{t('holdToCancel')}</span></span>
        </Hold>
      ) : null}
      {problem ? <div role="alert"><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
    </>
  );
}

const reminderId = (bookingId: string) => `booking-${bookingId}`;

/** Three hours before. Says it only when the phone has really taken it, or when the server sends it. */
function Reminder({ booking }: { booking: Reservation }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue } = booking;
  const at: Iso = new Date(Date.parse(booking.startsAt) - BOOKING.remindHours * 3_600_000).toISOString();
  const [state, setState] = useState<'unknown' | 'ask' | 'set' | 'none'>('unknown');
  const fromServer = engineInfo().mode === 'live' && boot.can.push === 'yes';
  const set = async () => {
    if (fromServer) return setState('set');
    const done = await notify.schedule({
      id: reminderId(booking.id), at, topic: 'bookings', link: { to: 'booking', bookingId: booking.id },
      title: t('remindTitle', { name: venue.name, time: f.time(booking.time) }), body: t('remindBody', { people: t('people', { count: booking.party }), address: venue.address }),
    });
    setState(done.status === 'scheduled' ? 'set' : 'none');
  };
  const latest = useRef(set);
  latest.current = set;
  useEffect(() => {
    if (Date.parse(at) <= data.serverNow() || !(boot.can.reminders || fromServer)) return setState('none');
    void notify.permission().then((permission) => (permission === 'granted' ? latest.current() : setState(permission === 'denied' ? 'none' : 'ask')), () => setState('none'));
  }, [at, fromServer]);
  if (state === 'set') return <p className="b-bell"><Icon name="bell" size={15} />{t('remind', { time: f.moment(at, { timeZone: CITY.timezone, now: data.serverNow() }) })}</p>;
  if (state !== 'ask') return null;
  return <TextButton onPress={() => void notify.ask().then((permission) => (permission === 'granted' ? set() : setState('none')))}>{t('remindMe')}</TextButton>;
}
