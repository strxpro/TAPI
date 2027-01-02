import type { BizBooking, Booking, BookingStatus, Id, Slot } from '../../contract';
import { BOOKING } from '../../../config/business';
import type { Ctx } from '../context';
import type { BookingRow, VenueRow } from '../schema';
import { DAY, HOUR, MINUTE, addDays, dateOf, instant, iso, ms } from '../time';
import { slotStarts } from './hours';
import { notify, shortDate, shortTime } from './notify';
import { bookingHours, venueContact } from './venues';

/** These sit at a table, or will. */
const TAKES_SEATS: ReadonlySet<BookingStatus> = new Set(['pending', 'confirmed', 'arrived']);

/** Guests with a booking that overlaps with this time. */
export function seatsTaken(ctx: Ctx, venueId: Id, start: number, end: number, except?: Id): number {
  const from = iso(start);
  const to = iso(end);
  return ctx.db.by('bookings', 'venueId', venueId)
    .filter((row) => TAKES_SEATS.has(row.status) && row.id !== except && row.startsAt < to && row.endsAt > from)
    .reduce((guests, row) => guests + row.party, 0);
}

/** From when to when tables are given out on that day. */
export const bookingStarts = (venue: VenueRow, date: string) => slotStarts(bookingHours(venue), date, venue.booking.slotMin, BOOKING.lastSlotBeforeCloseMin);
/** Hours that can still be taken that day, full ones too. */
export const bookingSlots = (ctx: Ctx, venue: VenueRow, date: string, party: number): Slot[] =>
  bookingStarts(venue, date).filter(({ at }) => at >= ctx.now + venue.booking.leadMin * MINUTE).map(({ time, at }) => {
    const left = venue.booking.seats - seatsTaken(ctx, venue.id, at, at + venue.booking.stayMin * MINUTE) - party;
    return { time, startsAt: iso(at), state: left < 0 ? 'full' : left <= BOOKING.fewSeats ? 'few' : 'free' };
  });

/** Variables of all messages about a booking. */
export const bookingVars = (booking: BookingRow, venue: VenueRow, text = '') => (locale: 'pl' | 'en' | 'it') => ({
  venue: venue.name,
  date: shortDate(ms(booking.startsAt), locale, venue.timezone),
  time: shortTime(ms(booking.startsAt), venue.timezone),
  name: booking.name.trim().split(/\s+/)[0] ?? '',
  party: booking.party,
  text,
});

export const canCancel = (ctx: Ctx, booking: BookingRow): boolean =>
  (booking.status === 'pending' || booking.status === 'confirmed') && booking.startsAt > ctx.at;

const base = (row: BookingRow) => ({
  id: row.id, status: row.status, date: row.date, time: row.time, startsAt: row.startsAt, endsAt: row.endsAt, party: row.party, name: row.name,
  phone: row.phone, note: row.note, reason: row.reason, cancelledBy: row.cancelledBy, createdAt: row.createdAt,
});

export function bookingView(ctx: Ctx, row: BookingRow): Booking {
  const venue = ctx.db.get('venues', row.venueId);
  if (!venue) throw new Error(`booking ${row.id} without a venue`);
  return { ...base(row), venue: venueContact(venue), canCancel: canCancel(ctx, row) };
}

/** Where the team may move a booking now. */
export function nextStatuses(ctx: Ctx, row: BookingRow, zone: string): BookingStatus[] {
  const start = ms(row.startsAt);
  const canCorrect = ctx.now < instant(addDays(dateOf(start, zone), 1), BOOKING.correctUntil, zone);
  switch (row.status) {
    case 'pending':
      return ctx.now < start ? ['confirmed', 'declined'] : [];
    case 'confirmed': {
      const next: BookingStatus[] = [];
      if (canCorrect && ctx.now >= start - BOOKING.arriveEarlyMin * MINUTE) next.push('arrived');
      if (canCorrect && ctx.now >= start) next.push('no_show');
      if (ctx.now < start) next.push('cancelled');
      return next;
    }
    case 'arrived':
      return canCorrect && ctx.now >= start ? ['no_show'] : [];
    case 'no_show':
      return canCorrect ? ['arrived'] : [];
    case 'declined':
      return ctx.now < start && ctx.now < ms(row.changedAt) + BOOKING.undoDeclineMin * MINUTE ? ['confirmed'] : [];
    default:
      return [];
  }
}
export const bizBookingView = (ctx: Ctx, row: BookingRow, zone: string): BizBooking => ({
  ...base(row), source: row.source, staffNote: row.staffNote, next: nextStatuses(ctx, row, zone),
  avatar: row.personId !== null && row.endsAt >= iso(ctx.now - BOOKING.keepContactDays * DAY) ? (ctx.db.get('people', row.personId)?.avatar ?? null) : null,
});

/** An unanswered request runs out after a day, or at the start. */
export function expireBookings(ctx: Ctx): void {
  for (const row of ctx.db.by('bookings', 'status', 'pending')) {
    const end = Math.min(ms(row.createdAt) + BOOKING.answerHours * HOUR, ms(row.startsAt));
    if (end > ctx.now) continue;
    const venue = ctx.db.get('venues', row.venueId);
    ctx.db.patch('bookings', row.id, { status: 'expired', changedAt: iso(end) });
    if (row.personId !== null && venue) {
      notify(ctx, { to: row.personId, kind: 'booking_expired', link: { to: 'booking', bookingId: row.id }, vars: bookingVars(row, venue), at: iso(end) });
    }
  }
}

export function remindBookings(ctx: Ctx): void {
  const window = BOOKING.remindHours * HOUR;
  for (const row of ctx.db.by('bookings', 'status', 'confirmed')) {
    if (row.reminded || row.personId === null || row.startsAt <= ctx.at || ms(row.startsAt) - window > ctx.now) continue;
    ctx.db.patch('bookings', row.id, { reminded: true });
    const venue = ctx.db.get('venues', row.venueId);
    if (venue && ms(row.createdAt) <= ms(row.startsAt) - window) {
      notify(ctx, { to: row.personId, kind: 'booking_reminder', link: { to: 'booking', bookingId: row.id }, vars: bookingVars(row, venue) });
    }
  }
}

/** The phone and the notes of a guest are not kept longer than needed. */
export function forgetContacts(ctx: Ctx): void {
  const before = iso(ctx.now - BOOKING.keepContactDays * DAY);
  for (const row of ctx.db.all('bookings')) {
    if (row.endsAt < before && (row.phone !== null || row.note !== null || row.staffNote !== null)) {
      ctx.db.patch('bookings', row.id, { phone: null, note: null, staffNote: null });
    }
  }
}
