/** „Kupony i stoliki”: what waits to be used, the tables first, and the way to all the old ones. */
import { data } from '../../api';
import type { Booking } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Empty, Wait, Wiersz } from '../../kit';
import { router } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { Coupon } from './Coupon';
import { useCoupons, useTables } from './mine';
import { Outside, Trouble, Who } from './parts';

export default function Pocket({ session }: CardProps) {
  const t = useT(copy);
  const { me } = session;
  if (!me?.termsAccepted || me.blocked) return <Outside session={session} title={t('couponsTitle')} text={t('couponsStranger')} reason="coupon" />;
  return <Kept />;
}

function TableRow({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const day = f.day(booking.date, { now: data.serverNow() });
  return (
    <Wiersz picture={booking.venue.cover} kind={booking.venue.kind} hue={booking.venue} end={f.time(booking.time)} morph={`booking-${booking.id}`}
      sub={<Who venue={booking.venue} {...(booking.status === 'pending' && { note: t('waiting') })} />} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}>
      {`${day.charAt(0).toUpperCase()}${day.slice(1)}, ${t('people', { count: booking.party })}`}
    </Wiersz>
  );
}

function Kept() {
  const t = useT(copy);
  const tables = useTables(true);
  const coupons = useCoupons(true);
  if (tables.list.status === 'loading' || coupons.list.status === 'loading') return <Wait rows={4} />;
  // Usually both fail for the same reason, and one sentence about it is enough.
  const broken = [tables.list, coupons.list].filter(({ status }) => status === 'error');
  if (broken.length === 2) return <Trouble list={{ ...broken[0]!, refetch: () => broken.forEach(({ refetch }) => refetch()) }} />;
  const old = (
    <Group>
      <Row icon="calendar" hue={5} onPress={(press) => router.push('guest.bookings', {}, press)}>{t('allTables')}</Row>
      <Row icon="ticket" hue={62} onPress={(press) => router.push('guest.coupons', {}, press)}>{t('usedCoupons')}</Row>
    </Group>
  );
  return (
    <div className="me-card">
      {!broken.length && !tables.ahead?.length && !coupons.live?.length ? (
        <Empty icon="ticket" title={t('nothingKept')} next={{ name: t('findPlaces'), onPress: () => router.select('guest.city') }}>{t('nothingKeptText')}</Empty>
      ) : null}
      {tables.list.status === 'error' ? <Trouble list={tables.list} /> : tables.ahead?.length ? <Group title={t('tables')}>{tables.ahead.map((booking) => <TableRow key={booking.id} booking={booking} />)}</Group> : null}
      {coupons.list.status === 'error' ? <Trouble list={coupons.list} /> : coupons.live?.length ? <Group title={t('kCoupons')}>{coupons.live.map((claim) => <Coupon key={claim.id} claim={claim} onOver={coupons.list.refetch} />)}</Group> : null}
      {old}
    </div>
  );
}
