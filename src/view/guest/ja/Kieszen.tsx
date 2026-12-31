/** „Kupony”: the nearest tables, the coupons that run now, and all the old ones. */
import { data, useQuery } from '../../api';
import type { Booking } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Wiersz } from '../../kit';
import { router } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { Coupons, Plans } from './Kept';
import { Outside, Who } from './parts';

const ready = ({ session: { me } }: CardProps) => Boolean(me?.termsAccepted && !me.blocked);

export default function Pocket(props: CardProps) {
  const t = useT(copy);
  if (!ready(props)) return <Outside session={props.session} title={t('couponsTitle')} text={t('couponsStranger')} reason="coupon" />;
  return <div className="me-card"><Kept /></div>;
}
export function PlansRoom(props: CardProps) {
  const t = useT(copy);
  if (!ready(props)) return <Outside session={props.session} title={t('plansTitle')} text={t('noPlansText')} reason="plan" />;
  return <div className="me-card"><Plans /></div>;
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

/** A table that is waiting stands first. Without coupons there is then one line about them, not a whole empty page. */
function Kept() {
  const t = useT(copy);
  const bookings = useQuery('bookings.mine', { when: 'upcoming' });
  const now = data.serverNow();
  const tables = (bookings.data?.items ?? []).filter(({ status, endsAt }) => (status === 'confirmed' || status === 'pending') && Date.parse(endsAt) > now);
  return <>{tables.length ? <Group title={t('tables')}>{tables.map((booking) => <TableRow key={booking.id} booking={booking} />)}</Group> : null}<Coupons brief={tables.length > 0} /></>;
}
