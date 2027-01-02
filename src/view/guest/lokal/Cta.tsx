/**
 * The one wide button of a venue. It lies over the menu from the first moment and through the whole page: a ticket with the nearest
 * free hour where tables are booked, the hour of my table once I have one, otherwise the place on the map.
 */
import { useEffect } from 'react';
import { data, useQuery, useSession } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, sheets } from '../../shell/app';
import { preload } from '../../shell/routes';
import { Bilet } from '../rezerwacja/Bilet';
import { showBooking, useTable, type BookedVenue } from '../rezerwacja/table';
import { copy } from './copy';
import type { Shown } from './Head';
import { streetOf, useOpenWords } from './parts';

const withTables = (venue: Shown): venue is Shown & BookedVenue => Boolean(venue.booking);

export function Cta({ venue, refetch }: { venue: Shown; refetch(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const open = useOpenWords(venue, refetch);
  const signedIn = Boolean(useSession()?.me);
  // The card that was touched knows already whether tables are booked here, so the button never changes its word.
  const books = venue.booking ? true : venue.offers !== undefined ? false : venue.takesBookings;
  const mine = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: signedIn && books }).data?.items
    .find((one) => one.venue.id === venue.id && (one.status === 'confirmed' || one.status === 'pending'));
  useEffect(() => void (books && preload('guest.booking')), [books]);
  const shut = !open.now && venue.open.why !== 'no_hours';
  return (
    <button
      type="button" className="l-cta" data-press="" data-part="cta" {...(mine && { 'data-morph': `booking-${mine.id}` })}
      onClick={(event) => {
        feel('dotyk');
        if (mine) router.push('guest.booking', { bookingId: mine.id }, pressOf(event, event.currentTarget, `booking-${mine.id}`));
        else if (books) void sheets.ask('book', { venueId: venue.id }).then((booked) => booked && showBooking(booked.bookingId));
        else router.open({ name: 'guest.map', params: { venueId: venue.id } });
      }}
    >
      {mine ? (
        <Bilet stub={<><small>{f.day(mine.date, { now: data.serverNow(), ...(venue.timezone && { timeZone: venue.timezone }) })}</small><b>{f.time(mine.time)}</b></>}><b>{t('yourTable')}</b><small>{t(mine.status === 'pending' ? 'tableWaits' : 'tableSure')}</small></Bilet>
      ) : books ? (
        <Bilet stub={withTables(venue) ? <Nearest venue={venue} /> : <Icon name="calendar" size={28} weight={2.2} />}><b>{t('bookWhen')}</b><small>{t('forPeople', { count: 2 })}</small></Bilet>
      ) : (
        <Bilet plain stub={<Icon name="pin" size={30} weight={2.2} />}><b>{t('iceMap')}</b><small>{shut ? open.text : streetOf(venue.address, venue.town ? f.pick(venue.town.name) : '')}</small></Bilet>
      )}
    </button>
  );
}

/** The first hour with a table for two. None for two weeks: only the calendar, and the sheet says the rest. */
function Nearest({ venue }: { venue: BookedVenue }) {
  const f = useFormat();
  const { slot, date } = useTable(venue);
  if (!slot) return <Icon name="calendar" size={28} weight={2.2} />;
  return <><small className="k-quick">{f.day(date, { timeZone: venue.timezone, now: data.serverNow() })}</small><b className="k-quick">{f.time(slot.time)}</b></>;
}
