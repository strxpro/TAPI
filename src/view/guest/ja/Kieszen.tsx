/** „Kupony i stoliki”: one list, what waits for me first, the soonest at the top, and under it everything that is over. */
import type { ReactNode } from 'react';
import { data, usePages } from '../../api';
import type { Booking, Claim } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, Wait, Wiersz } from '../../kit';
import { openPanel, router } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import type { ScreenProps } from '../../shell/routes';
import { Group } from '../ustawienia/parts';
import { copy } from './copy';
import { Coupon } from './Coupon';
import { useCoupons, useJoined, useTables } from './mine';
import { Miejsce, Outside, RoomScreen, Trouble, Who } from './parts';

const SIZE = 54;
const PAGE = 8;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default function Pocket({ session }: CardProps) {
  const t = useT(copy);
  const { me } = session;
  if (!me?.termsAccepted || me.blocked) return <Outside session={session} title={t('couponsTitle')} text={t('couponsStranger')} reason="coupon" />;
  return <Kept />;
}

export function PocketScreen(props: ScreenProps<'guest.coupons'> | ScreenProps<'guest.bookings'>) {
  const t = useT(copy);
  return <RoomScreen {...props} title={t('rTables')}>{(room) => <Pocket {...room} />}</RoomScreen>;
}

function TableRow({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <Wiersz start={<Miejsce venue={booking.venue} size={SIZE} />} end={f.time(booking.time)} morph={`booking-${booking.id}`}
      sub={<>{booking.venue.name}{booking.status === 'pending' ? `, ${t('waiting')}` : ''}</>} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}>
      {`${capital(f.day(booking.date, { now: data.serverNow() }))}, ${t('people', { count: booking.party })}`}
    </Wiersz>
  );
}

function Kept() {
  const t = useT(copy);
  const tables = useTables(true);
  const coupons = useCoupons(true);
  const joined = useJoined();
  if (tables.list.status === 'loading' || coupons.list.status === 'loading') return <Wait rows={4} />;
  // Usually both fail for the same reason, and one sentence about it is enough.
  const broken = [tables.list, coupons.list].filter(({ status }) => status === 'error');
  if (broken.length === 2) return <Trouble list={{ ...broken[0]!, refetch: () => broken.forEach(({ refetch }) => refetch()) }} />;
  const ahead: { id: string; at: number; row: ReactNode }[] = [
    ...(tables.ahead ?? []).map((booking) => ({ id: booking.id, at: Date.parse(booking.startsAt), row: <TableRow booking={booking} /> })),
    ...(coupons.live ?? []).map((claim) => ({ id: claim.id, at: Date.parse(claim.expiresAt), row: <Coupon claim={claim} onOver={coupons.list.refetch} /> })),
  ].sort((a, b) => a.at - b.at);
  return (
    <div className="me-card">
      {broken.map((list, i) => <Trouble key={i} list={list} />)}
      {ahead.length ? <div className="me-ahead">{ahead.map(({ id, row }) => <div key={id}>{row}</div>)}</div> : broken.length ? null : (
        <Empty icon="ticket" title={t('nothingKept')} next={joined === false ? { name: t('findPlaces'), onPress: () => router.select('guest.city') } : { name: t('seePrizes'), onPress: () => openPanel('rewards') }}>{t('nothingKeptText')}</Empty>
      )}
      <Past />
    </div>
  );
}

/** Both histories as one, the latest first. */
function Past() {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const pages = [usePages('bookings.mine', { when: 'past', limit: PAGE }), usePages('coupons.mine', { limit: PAGE })] as const;
  const [tables, claims] = pages;
  if (pages.some(({ status }) => status === 'loading')) return null;
  const now = data.serverNow();
  const over: { id: string; at: number; booking?: Booking; claim?: Claim }[] = [
    ...(tables.data?.items ?? []).map((booking) => ({ id: booking.id, at: Date.parse(booking.startsAt), booking })),
    ...(claims.data?.items ?? []).filter(({ status, expiresAt }) => status !== 'active' || Date.parse(expiresAt) <= now).map((claim) => ({ id: claim.id, at: Date.parse(claim.createdAt), claim })),
  ];
  // Until the next page of one history is here, nothing older than its end may be shown from the other.
  const ends = [tables.hasMore ? Date.parse(tables.data?.items.at(-1)?.startsAt ?? '') : NaN, claims.hasMore ? Date.parse(claims.data?.items.at(-1)?.createdAt ?? '') : NaN].filter((at) => !Number.isNaN(at));
  const since = ends.length ? Math.max(...ends) : -Infinity;
  const shown = over.filter(({ at }) => at >= since).sort((a, b) => b.at - a.at);
  const more = pages.filter(({ hasMore, moreError }) => hasMore || moreError);
  if (!shown.length && !more.length) return null;
  const day = (at: string) => f.day(at, { now });
  return (
    <Group title={t('over')}>
      {shown.map(({ id, booking, claim }) => booking ? (
        <Wiersz key={id} start={<Miejsce venue={booking.venue} size={SIZE} dim />} morph={`booking-${id}`} sub={`${day(booking.date)}, ${words.booking[booking.status].toLowerCase()}`} onPress={(press) => router.push('guest.booking', { bookingId: id }, press)}>{booking.venue.name}</Wiersz>
      ) : claim ? (
        <Wiersz key={id} picture={claim.venue.cover} kind={claim.venue.kind} hue={claim.venue} dim morph={`claim-${id}`} sub={<Who venue={claim.venue} note={`${day(claim.createdAt)}, ${words.claim[claim.status].toLowerCase()}`} />} onPress={(press) => router.push('guest.claim', { claimId: id }, press)}>{f.pick(claim.title)}</Wiersz>
      ) : null)}
      {more.length ? <Button look="soft" busy={more.some(({ loadingMore }) => loadingMore)} onPress={() => more.forEach((one) => void one.loadMore())}>{t('older')}</Button> : null}
    </Group>
  );
}
