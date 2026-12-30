import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { Booking } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Item, List, PageHead, Photo, Screen, SectionHead, Wait } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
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
  const frame = { onClose: () => void router.back(), scrollRef: box, left: ' ' };
  const head = <PageHead bar={false} title={w.notifyTopic.bookings} />;
  if (next.status === 'error') {
    return <Screen {...frame}>{head}{next.error.code === 'not_signed_in' ? <SignedOut reason="booking" title={t('noBookings')} /> : <Trouble error={next.error} onAgain={next.refetch} what="thing" />}</Screen>;
  }
  if (next.status === 'loading' || past.status === 'loading') return <Screen {...frame}>{head}<Wait blocks={[2, 0.5, 0.5, 0.5]} /></Screen>;
  const [first, ...rest] = next.data.items;
  const old = past.data?.items ?? [];
  const now = data.serverNow();
  const row = (booking: Booking) => (
    <Item
      arrow={false}
      key={booking.id} start={<Photo photo={booking.venue.cover} size={44} radius={12} shape="soft" />} morph={`booking-${booking.id}`}
      sub={capital(`${Math.abs(f.daysAway(booking.date, { now })) > 6 ? f.date(booking.date, 'short', { now }) : f.day(booking.date, { now })}, ${f.time(booking.time)}, ${t('people', { count: booking.party })}`)} end={w.booking[booking.status]} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}
    >
      {booking.venue.name}
    </Item>
  );
  const find = { name: w.buttons.findPlaces, onPress: () => router.select('guest.city') };
  if (!first && !old.length) return <Screen {...frame}>{head}<Empty title={t('noBookings')} next={find}>{w.empty.bookings.body}</Empty></Screen>;
  return (
    <Screen {...frame} scroll>
      {head}
      {first ? <Next booking={first} /> : <Empty title={t('noBookings')} next={find} />}
      {rest.length ? <><SectionHead>{t('upcoming')}</SectionHead><List>{rest.map(row)}</List></> : null}
      {old.length ? <><SectionHead>{t('past')}</SectionHead><List>{old.map(row)}</List></> : null}
      {past.hasMore || past.moreError ? <Button look="quiet" busy={past.loadingMore} onPress={() => void past.loadMore()}>{past.moreError ? w.buttons.retry : t('showMore')}</Button> : null}
    </Screen>
  );
}

/** The one that comes next: the photograph of the place and the hour. */
function Next({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const day = capital(f.day(booking.date, { now: data.serverNow() }));
  const morph = `booking-${booking.id}`;
  return (
    <button
      type="button" className="b-next k-rise" data-press="" data-morph={morph} aria-label={`${booking.venue.name}, ${day}, ${f.time(booking.time)}`}
      onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('guest.booking', { bookingId: booking.id }, pressOf(event, event.currentTarget, morph))}
    >
      {booking.venue.cover ? <span className="b-next-photo"><Photo photo={booking.venue.cover} /></span> : null}
      <span className="b-next-in">
        <span className="k-eyebrow" data-acc="">{day}</span>
        <b className="b-time">{f.time(booking.time)}</b>
        <span className="b-who">{booking.venue.name} · {t('people', { count: booking.party })}</span>
        <span className="b-status" data-state={booking.status}>{booking.status === 'pending' ? t('waits') : w.booking[booking.status]}</span>
      </span>
    </button>
  );
}
