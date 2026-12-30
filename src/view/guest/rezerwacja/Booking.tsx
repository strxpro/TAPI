import { useEffect, useRef, useState } from 'react';
import { data, engineInfo, useMutation, useProblem, useQuery } from '../../api';
import type { Booking as Reservation, Iso } from '../../api/contract';
import { BOOKING, CITY } from '../../config/business';
import { boot, notify, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Hold, Line, Pair, say, Screen, Stack, Text, TextButton, toneFor, Wait, Word, type BlockHandle } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, weekdayOf } from '../lokal/parts';
import { SignedOut } from './SignedOut';
import { copy } from './copy';
import { knownBooking } from './known';
import { showBooking } from './table';
import '../lokal/lokal.css';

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
  return <Screen {...frame} tone={toneFor(venue.id)} left={<span role="status">{line}</span>}><Shown booking={shown} /></Screen>;
}

function Shown({ booking }: { booking: Reservation }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { venue, status } = booking;
  const time = useRef<BlockHandle>(null);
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
    time.current?.hit(status === 'confirmed' ? 160 : -90);
  }, [status]);

  const alive = status === 'pending' || status === 'confirmed';
  const day = `${f.weekday(weekdayOf(booking.date))}, ${f.date(booking.date, 'short', { now: data.serverNow() })}`;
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
  return (
    <Stack>
      <Block ref={time} tone={alive ? 'flip' : 'tint'} grow={2.4} pad="22px 22px 20px">
        <Pair className="v-cap"><span>{day}</span><span>{t('people', { count: booking.party })}</span></Pair>
        <Word heading={1} valign="middle" align="middle">{f.time(booking.time)}</Word>
        {status === 'pending' ? <Text kind="small">{t('waitsText')}</Text> : booking.reason ? <Text kind="quote">{booking.reason}</Text> : booking.note && alive ? <Text kind="small">{booking.note}</Text> : status === 'confirmed' ? <Reminder booking={booking} /> : null}
      </Block>
      <Block tone="tint" grow={0.95} morph={`venue-${venue.id}`} label={venue.name} onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)}>
        <Word valign="middle">{venue.name}</Word>
        <Text kind="small" style={{ marginTop: 10 }}>{venue.address}</Text>
      </Block>
      <Line grow={0.62}>
        {alive ? <Block tone="tint" pad="14px 12px" onPress={() => void phone.maps(venue.lat, venue.lng)}><Word align="middle" valign="middle" lines={1} max={110}>{t('go')}</Word></Block> : <Block tone="flip" pad="14px 12px" onPress={anew}><Word align="middle" valign="middle">{t('again')}</Word></Block>}
        {venue.phone ? <Block tone="tint" pad="14px 12px" onPress={() => void phone.phone(venue.phone ?? '')}><Word align="middle" valign="middle" lines={1} max={110}>{t('call')}</Word></Block> : null}
      </Line>
      {booking.canCancel ? (
        <Hold tone="tint" grow={0.5} pad="0 24px" busy={cancel.busy} label={t('cancelLabel', { name: venue.name, when: `${day}, ${f.time(booking.time)}` })} onDone={() => void drop()}>
          <Pair className="k-mid"><span>{t('cancel')}</span><span>{t('holdToCancel')}</span></Pair>
        </Hold>
      ) : null}
      {problem ? <Text kind="small" style={{ padding: '4px 16px' }}>{problem.title}. {problem.body}</Text> : null}
    </Stack>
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
  if (state === 'set') return <Text kind="small">{t('remind', { time: f.moment(at, { timeZone: CITY.timezone, now: data.serverNow() }) })}</Text>;
  if (state !== 'ask') return null;
  return (
    <div className="k-text k-small">
      <TextButton onPress={() => void notify.ask().then((permission) => (permission === 'granted' ? set() : setState('none')))}>{t('remindMe')}</TextButton>
    </div>
  );
}
