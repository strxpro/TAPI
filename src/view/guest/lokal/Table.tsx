/** A table without leaving the page: sit people down, touch an hour, ask. The sheet has the rest: other days, a phone, a note. */
import { useState } from 'react';
import { data, useQuery, useSession } from '../../api';
import type { Photo, VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Pasek, Stol, TextButton, useAct, Wait, Wiersz } from '../../kit';
import { router, sheets } from '../../shell/app';
import { startFrom } from '../rezerwacja/draft';
import { addDays, isFree, showBooking, useTable, type BookedVenue } from '../rezerwacja/table';
import { copy } from './copy';
import { capital, Trouble, weekdayOf } from './parts';

const DAYS = 4;
const HOURS = 6;
/** What most people ask for on a day that is not today. */
const EVENING = '18:00';

/** A thing cut out at the edge of its photograph (an arm, half a bowl) would end in the air on a plate: then the photograph itself lies there. */
const onPlate = (photo: Photo | null): Photo | null => {
  const at = photo?.cut?.at;
  return photo && at && (at.x < 0.02 || at.x + at.w > 0.98) ? { ...photo, cut: null } : photo;
};

export const canBook = (venue: VenueDetail): venue is VenueDetail & BookedVenue => venue.booking !== null;

export function Table({ venue }: { venue: VenueDetail & BookedVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  const mine = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: signedIn }).data?.items
    .find((one) => one.venue.id === venue.id && (one.status === 'confirmed' || one.status === 'pending'));
  const table = useTable(venue);
  const { date, today, party, slot, slots } = table;
  const free = (slots ?? []).filter(isFree);
  const [from, setFrom] = useState(0);
  // Today the nearest hours; on another day the evening, or the last hours there are.
  const evening = date === today ? 0 : Math.max(0, Math.min(free.findIndex(({ time }) => time >= EVENING), free.length - HOURS));
  const first = Math.min(from || evening, Math.max(0, free.length - HOURS));
  const hours = free.slice(first, first + HOURS);
  const day = f.day(date, { timeZone: venue.timezone, now: data.serverNow() });
  const more = () => {
    startFrom({ venueId: venue.id, date, party, time: slot?.time ?? null });
    void sheets.ask('book', { venueId: venue.id, date }).then((booked) => booked && showBooking(booked.bookingId));
  };
  const ask = useAct(async () => {
    if (!slot) return false;
    const name = await table.whoAmI();
    if (name === undefined) return false;
    if (!name) {
      more();
      return false;
    }
    const bookingId = await table.book({ name });
    // Its own screen says whether the venue still has to agree, and sets the reminder.
    if (bookingId) showBooking(bookingId);
    return bookingId !== null;
  }, { busy: t('asking'), done: t('asked') });

  if (mine) {
    return (
      <section className="l-part" data-part="table">
        <h2>{t('yourTable')}</h2>
        <Wiersz
          hue={venue} kind={venue.kind} picture={venue.cover} end={f.time(mine.time)} arrow morph={`booking-${mine.id}`} onPress={(press) => router.push('guest.booking', { bookingId: mine.id }, press)}
          sub={t(mine.status === 'pending' ? 'tableWaits' : 'tableSure')}
        >{capital(f.day(mine.date, { timeZone: venue.timezone, now: data.serverNow() }))}, {t('forPeople', { count: mine.party })}</Wiersz>
      </section>
    );
  }
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i)).filter((one) => one <= venue.booking.lastDate || one === date);
  if (!days.includes(date)) days.splice(-1, 1, date);
  const word = (one: string) => (one === today ? t('today') : one === addDays(today, 1) ? t('tomorrow') : f.weekday(weekdayOf(one), 'short'));
  return (
    <section className="l-part" data-part="table">
      <h2>{t('tableOn', { day })}</h2>
      <Stol label={t('tableAt', { name: venue.name })} people={party} onPeople={table.setParty} max={Math.min(8, venue.booking.maxParty)} tables={[{ id: venue.id, picture: onPlate(venue.cover), kind: venue.kind }]}>
        <b>{slot ? f.time(slot.time) : t('pickHour')}</b>{slot ? <>, {t('forPeople', { count: party })}</> : null}
      </Stol>
      <Pasek label={t('day')} height={48} value={date} onChange={(next) => { setFrom(0); table.setDate(next); }} options={days.map((one) => ({ id: one, name: capital(word(one)) }))} />
      <div className="l-hours">
        {table.error ? <Trouble error={table.error} onAgain={table.again} what="thing" />
          : !slots || table.looking ? <Wait blocks={[[1, 1, 1, 1, 1, 1]]} height={50} />
            : hours.length ? <Pasek label={t('hour')} height={50} value={slot?.time ?? null} onChange={table.setTime} options={hours.map(({ time, state }) => ({ id: time, name: f.time(time), ...(state === 'few' && { label: t('fewLeft', { time: f.time(time) }) }) }))} />
              : <p className="l-none">{t(slots.length || table.open ? 'fullDay' : 'closedDay')}</p>}
      </div>
      {table.problem ? (
        <p className="l-note" role="alert"><span><b>{table.problem.title}.</b> {table.problem.body}</span>{table.other ? <TextButton onPress={() => table.other && showBooking(table.other)}>{t('showOther')}</TextButton> : null}</p>
      ) : null}
      <Button look="full" icon="calendar" act={ask} disabled={!slot} onPress={undefined}>{slot ? t('bookAt', { time: f.time(slot.time) }) : t('bookWhen')}</Button>
      <TextButton onPress={more}>{t('otherTime')}</TextButton>
    </section>
  );
}
