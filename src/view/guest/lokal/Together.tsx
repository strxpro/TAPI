/** What people do here with others: a table, and a word to the crew. */
import { data, useQuery, useSession } from '../../api';
import type { VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Item, List } from '../../kit';
import { router, sheets } from '../../shell/app';
import { isFree, showBooking, useTable, type BookedVenue } from '../rezerwacja/table';
import { copy } from './copy';
import { capital } from './parts';

const canBook = (venue: VenueDetail): venue is VenueDetail & BookedVenue => venue.booking !== null;

export function Together({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  return (
    <List>
      {canBook(venue) ? <TableRow venue={venue} /> : null}
      <Item icon="people" sub={t('inviteSub')} onPress={() => sheets.open('venue-invite', { venueId: venue.id })}>{t('invite')}</Item>
    </List>
  );
}

/** The next hours that are really free, or the table that is already mine. */
function TableRow({ venue }: { venue: VenueDetail & BookedVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  const mine = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: signedIn }).data?.items
    .find((one) => one.venue.id === venue.id && (one.status === 'confirmed' || one.status === 'pending'));
  const table = useTable(venue);
  const day = (date: string) => f.day(date, { timeZone: venue.timezone, now: data.serverNow() });
  if (mine) {
    return (
      <Item icon="calendar" strong sub={`${capital(day(mine.date))}, ${f.time(mine.time)}`} morph={`booking-${mine.id}`} onPress={(press) => router.push('guest.booking', { bookingId: mine.id }, press)}>{t('yourTable')}</Item>
    );
  }
  const free = (table.slots ?? []).filter(isFree);
  // The evening is what most people ask for on another day; today it is the nearest hour.
  const evening = table.date === table.today ? 0 : Math.max(0, free.findIndex(({ time }) => time >= '17:00'));
  const times = free.slice(evening, evening + 3).map(({ time }) => f.time(time)).join(', ');
  const book = () => void sheets.ask('book', { venueId: venue.id, ...(times && { date: table.date }) }).then((booked) => booked && showBooking(booked.bookingId));
  return <Item icon="calendar" sub={times ? t('tableFree', { day: day(table.date), times }) : t('tableAsk')} onPress={book}><span data-part="table">{t('table')}</span></Item>;
}
