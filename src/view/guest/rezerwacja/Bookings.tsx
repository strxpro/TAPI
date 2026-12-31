import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { Booking } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Nazwa, PageHead, PodpisLokalu, Screen, Wait, Wiersz } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { InFrame } from '../lokal/InFrame';
import { capital, Trouble } from '../lokal/parts';
import '../lokal/lokal.css';
import './rezerwacja.css';
import { SignedOut } from './SignedOut';
import { copy } from './copy';

export default function Bookings({ entryKey }: ScreenProps<'guest.bookings'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const next = usePages('bookings.mine', { when: 'upcoming' });
  const past = usePages('bookings.mine', { when: 'past' });
  const frame = { onClose: () => void router.back(), scrollRef: box, ground: 'white' as const, left: ' ' };
  const head = <PageHead bar={false} title={t('bookings')} />;
  if (next.status === 'error') {
    return <Screen {...frame}>{head}{next.error.code === 'not_signed_in' ? <SignedOut reason="booking" title={t('noBookings')} /> : <Trouble error={next.error} onAgain={next.refetch} what="thing" />}</Screen>;
  }
  if (next.status === 'loading' || past.status === 'loading') return <Screen {...frame}>{head}<Wait blocks={[2, 0.5, 0.5, 0.5]} /></Screen>;
  const [first, ...rest] = next.data.items;
  const old = past.data?.items ?? [];
  const now = data.serverNow();
  const day = (booking: Booking) => capital(Math.abs(f.daysAway(booking.date, { now })) > 6 ? f.date(booking.date, 'short', { now }) : f.day(booking.date, { now }));
  const row = (booking: Booking, gone: boolean) => (
    <Wiersz
      key={booking.id} hue={booking.venue} kind={booking.venue.kind} picture={booking.venue.cover} morph={`booking-${booking.id}`} dim={gone && booking.status !== 'arrived'} arrow={false}
      sub={`${day(booking)}, ${t('people', { count: booking.party })}, ${w.booking[booking.status].toLowerCase()}`} end={f.time(booking.time)} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}
    >
      {booking.venue.name}
    </Wiersz>
  );
  const find = { name: w.buttons.findPlaces, onPress: () => router.select('guest.city') };
  if (!first && !old.length) return <Screen {...frame}>{head}<Empty title={t('noBookings')} next={find}>{w.empty.bookings.body}</Empty></Screen>;
  return (
    <Screen {...frame} scroll>
      {head}
      {first ? <Next booking={first} /> : <Empty title={t('noBookings')} next={find} />}
      {rest.length ? <section className="l-part"><h2>{t('upcoming')}</h2><div className="l-rows">{rest.map((one) => row(one, false))}</div></section> : null}
      {old.length ? <section className="l-part"><h2>{t('past')}</h2><div className="l-rows">{old.map((one) => row(one, true))}</div></section> : null}
      {past.hasMore || past.moreError ? <Button look="soft" busy={past.loadingMore} onPress={() => void past.loadMore()}>{past.moreError ? w.buttons.retry : t('showMore')}</Button> : null}
    </Screen>
  );
}

/** The one that comes next: a block in the colour of the place, the hour, its photograph in the frame. */
function Next({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { venue } = booking;
  const day = capital(f.day(booking.date, { now: data.serverNow() }));
  const morph = `booking-${booking.id}`;
  return (
    <button
      type="button" className="b-next" {...barwa(venue)} data-press="" data-morph={morph} aria-label={`${venue.name}, ${day}, ${f.time(booking.time)}`}
      onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('guest.booking', { bookingId: booking.id }, pressOf(event, event.currentTarget, morph))}
    >
      <span className="b-next-day">{day}</span>
      <Nazwa max={120} lines={1}>{f.time(booking.time)}</Nazwa>
      <span className="b-next-frame"><InFrame photo={venue.cover} kind={venue.kind} corner={32} alive /></span>
      <span className="b-next-foot"><PodpisLokalu venue={venue} size={44} note={`${t('people', { count: booking.party })}, ${(booking.status === 'pending' ? t('waits') : w.booking[booking.status]).toLowerCase()}`} /></span>
    </button>
  );
}
