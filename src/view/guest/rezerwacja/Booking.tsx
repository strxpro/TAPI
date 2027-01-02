/** One booking. The colour of the place, the hour as big as the phone, its photograph in the frame; what to do with it on the card. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { data, engineInfo, useMutation, useProblem, useQuery } from '../../api';
import type { Booking as Reservation, Iso } from '../../api/contract';
import { BOOKING, CITY } from '../../config/business';
import { boot, notify, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, Nazwa, PinShape, say, Screen, Text, TextButton, Wait, Wiersz, type IconName } from '../../kit';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { goThere } from '../lokal/Card';
import { InFrame } from '../lokal/InFrame';
import { Named } from '../lokal/Named';
import { capital, Trouble, useMetres } from '../lokal/parts';
import { SignedOut } from './SignedOut';
import { copy } from './copy';
import { startFrom } from './draft';
import { knownBooking } from './known';
import { showBooking } from './table';
import '../lokal/lokal.css';
import './rezerwacja.css';

export default function Booking({ params, entryKey }: ScreenProps<'guest.booking'>) {
  const t = useT(copy);
  const booking = useQuery('bookings.get', params);
  const onClose = () => void router.back();
  // While the server is asked the screen keeps what the touched block said.
  const [known] = useState(() => knownBooking(params.bookingId));
  const shown = booking.data ?? known;
  useLight(entryKey, shown?.venue ?? null);
  if (booking.status === 'error' || (booking.status !== 'loading' && !shown)) {
    return <Screen onClose={onClose} ground="white" left={t('bookings')}>{booking.error?.code === 'not_signed_in' ? <SignedOut reason="booking" title={t('noBookings')} /> : <Trouble error={booking.error} onAgain={booking.refetch} what="thing" />}</Screen>;
  }
  if (!shown) return <Screen onClose={onClose} ground="white" left={t('bookings')}><Wait blocks={[2, 0.8, 0.8, 0.8]} /></Screen>;
  return (
    <div className="l-room b-room" {...barwa(shown.venue)}>
      <Screen onClose={onClose} ground="full" scroll left={<Named venue={shown.venue} />}><Shown booking={shown} /></Screen>
    </div>
  );
}

function Shown({ booking }: { booking: Reservation }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { venue, status, cancelledBy } = booking;
  const metres = useMetres(venue);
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
  const line = status === 'pending' ? t('waits') : status === 'expired' ? t('noAnswer') : status === 'cancelled' && cancelledBy === 'venue' ? t('byVenue') : w.booking[status];
  const drop = async () => {
    const done = await cancel.run({ bookingId: booking.id });
    if (done.ok) {
      notify.cancel(reminderId(booking.id));
      feel('cofnij');
      say(w.done.bookingCancelled);
    } else if (done.error) feel('odmowa');
  };
  const choose = (instead: boolean) => {
    startFrom({ venueId: venue.id, date: booking.date, party: booking.party, time: instead ? booking.time : null, ...(instead && { instead: booking.id }) });
    void sheets.ask('book', { venueId: venue.id }).then((booked) => {
      if (!booked) return;
      if (instead) {
        notify.cancel(reminderId(booking.id));
        router.replace('guest.booking', { bookingId: booked.bookingId });
      } else showBooking(booked.bookingId);
    });
  };
  return (
    <>
      <div className="b-when" data-off={alive ? undefined : ''}>
        <p>{day}</p>
        <Nazwa as="h1" max={148} lines={1}>{f.time(booking.time)}</Nazwa>
      </div>
      <div className="b-frame"><InFrame photo={venue.cover} kind={venue.kind} alive={alive} /></div>
      <div className="l-card bk-paper">
        <p key={status} role="status" className="b-state k-pop" data-state={status}><span className="l-sign"><Icon name={SIGNS[status]} size={24} weight={2.4} /></span><b>{line}</b></p>
        <p className="b-people"><span aria-hidden="true">{Array.from({ length: Math.min(12, booking.party) }, (_, i) => <PinShape key={i} size={20} />)}</span>{t('people', { count: booking.party })}</p>
        {status === 'pending' ? <p className="b-text">{t('waitsText')}</p> : booking.reason ? <p className="b-text">„{booking.reason}”</p> : null}
        {alive && booking.note ? <p className="b-text">{t('yourNote')} {booking.note}</p> : null}
        {status === 'confirmed' ? <Reminder booking={booking} /> : null}
        <div className="l-do">
          {alive ? <Button icon="near" onPress={() => goThere(venue, metres)}>{t('go')}</Button> : <Button icon="calendar" onPress={() => choose(false)}>{t('again')}</Button>}
          {venue.phone ? <Button look="full" icon="phone" onPress={() => void phone.phone(venue.phone ?? '')}>{t('call')}</Button> : null}
        </div>
        <div className="l-rows b-rows">
          {booking.canCancel ? <Do icon="calendar" sub={t('changeSub')} onPress={() => choose(true)}>{t('change')}</Do> : null}
          {alive ? <Do icon="people" sub={t('inviteSub')} onPress={() => sheets.open('venue-invite', { venueId: venue.id })}>{t('invite')}</Do> : null}
          <Wiersz picture={venue.cover} kind={venue.kind} hue={venue} sub={venue.address} morph={`venue-${venue.id}`} onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)}>{venue.name}</Wiersz>
        </div>
        {booking.canCancel ? (
          <Hold tone="card" busy={cancel.busy} label={t('cancelLabel', { name: venue.name, when: `${day}, ${f.time(booking.time)}` })} onDone={() => void drop()}>
            <span className="b-cancel"><b>{t('cancel')}</b><span>{t('holdToCancel')}</span></span>
          </Hold>
        ) : null}
        {problem ? <div role="alert"><Text kind="small">{problem.title}. {problem.body}</Text></div> : null}
      </div>
    </>
  );
}

const SIGNS: Record<Reservation['status'], IconName> = { pending: 'clock', confirmed: 'check', declined: 'close', cancelled: 'close', expired: 'clock', arrived: 'check', no_show: 'close' };

const Do = ({ icon, sub, onPress, children }: { icon: IconName; sub: string; onPress(): void; children: ReactNode }) => (
  <Wiersz start={<span className="l-sign"><Icon name={icon} size={22} weight={2} /></span>} sub={sub} onPress={onPress}>{children}</Wiersz>
);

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
  if (state === 'set') return <p className="b-text b-bell"><Icon name="bell" size={17} weight={2.2} />{t('remind', { time: f.moment(at, { timeZone: CITY.timezone, now: data.serverNow() }) })}</p>;
  if (state !== 'ask') return null;
  return <TextButton onPress={() => void notify.ask().then((permission) => (permission === 'granted' ? set() : setState('none')))}>{t('remindMe')}</TextButton>;
}
