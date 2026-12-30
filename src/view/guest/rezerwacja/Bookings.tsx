import { useRef } from 'react';
import { data, usePages } from '../../api';
import type { Booking } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Empty, Item, List, Pair, Photo, Screen, Text, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { capital, Trouble } from '../lokal/parts';
import '../lokal/lokal.css';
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
  const frame = { onClose: () => void router.back(), scrollRef: box, left: w.notifyTopic.bookings };
  if (next.status === 'error') {
    return <Screen {...frame}>{next.error.code === 'not_signed_in' ? <SignedOut reason="booking" title={t('noBookings')} /> : <Trouble error={next.error} onAgain={next.refetch} what="thing" />}</Screen>;
  }
  if (next.status === 'loading' || past.status === 'loading') return <Screen {...frame}><Wait blocks={[2, 0.5, 0.5, 0.5]} /></Screen>;
  const [first, ...rest] = next.data.items;
  const old = past.data?.items ?? [];
  const now = data.serverNow();
  const row = (booking: Booking) => (
    <Item
      key={booking.id} start={<Photo photo={booking.venue.cover} size={44} shape="round" />} morph={`booking-${booking.id}`}
      sub={capital(`${Math.abs(f.daysAway(booking.date, { now })) > 6 ? f.date(booking.date, 'short', { now }) : f.day(booking.date, { now })}, ${f.time(booking.time)}, ${t('people', { count: booking.party })}`)} end={w.booking[booking.status]} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}
    >
      {booking.venue.name}
    </Item>
  );
  const find = { name: w.buttons.findPlaces, onPress: () => router.select('guest.city') };
  if (!first && !old.length) return <Screen {...frame}><Empty title={t('noBookings')} next={find}>{w.empty.bookings.body}</Empty></Screen>;
  return (
    <Screen {...frame} scroll>
      {first ? (
        <Block tone={toneFor(first.venue.id)} height={420} morph={`booking-${first.id}`} label={`${first.venue.name}, ${f.day(first.date, { now })}, ${f.time(first.time)}`} onPress={(press) => router.push('guest.booking', { bookingId: first.id }, press)}>
          <Pair className="v-cap"><span>{f.day(first.date, { now })}</span><span>{t('people', { count: first.party })}</span></Pair>
          <Word valign="middle" align="middle" heading={1} grow={1.5}>{f.time(first.time)}</Word>
          <Word valign="middle">{first.venue.name}</Word>
          <Text style={{ flex: 'none', marginTop: 14 }}>{first.status === 'pending' ? t('waits') : w.booking[first.status]}</Text>
        </Block>
      ) : <Empty height={300} title={t('noBookings')} next={find} />}
      {rest.length ? <List title={t('upcoming')}>{rest.map(row)}</List> : null}
      {old.length ? <List title={t('past')}>{old.map(row)}</List> : null}
      {past.hasMore || past.moreError ? <Button tone="block" busy={past.loadingMore} onPress={() => void past.loadMore()}>{past.moreError ? w.buttons.retry : t('showMore')}</Button> : null}
    </Screen>
  );
}
