import type { Slot } from '../../contract';
import { BOOKING, TEXT } from '../../../config/business';
import { Check, fail, forUsers, newId, notAllowed, notFound, overLimit, page, type Ctx, type Handlers } from '../context';
import type { VenueRow } from '../schema';
import { MINUTE, addDays, dateOf, exactInstant, iso, isDate, isTime, ms } from '../time';
import { bookingVars, bookingView, canCancel, seatsTaken } from '../rules/bookings';
import { openSpans, openState, slotStarts } from '../rules/hours';
import { notifyTeam } from '../rules/notify';
import { bookingHours, isPublic, takesBookings } from '../rules/venues';

const publicVenue = (ctx: Ctx, venueId: string): VenueRow => {
  const venue = ctx.db.get('venues', venueId);
  return venue && isPublic(venue) ? venue : notFound();
};
const lastDate = (ctx: Ctx, venue: VenueRow): string => addDays(dateOf(ctx.now, venue.timezone), BOOKING.daysAhead);

function checkParty(check: Check, venue: VenueRow, party: number): void {
  check.int('party', party, 1, venue.booking.maxParty);
}
const starts = (venue: VenueRow, date: string) => slotStarts(bookingHours(venue), date, venue.booking.slotMin, BOOKING.lastSlotBeforeCloseMin);

export const bookings: Handlers = {
  'bookings.slots'(ctx, { venueId, date, party }) {
    const venue = publicVenue(ctx, venueId);
    const check = new Check();
    if (!isDate(date)) check.add('date', 'format');
    checkParty(check, venue, party);
    check.done();
    const open = openSpans(bookingHours(venue), addDays(date, -1), 3).some(({ start, end }) => dateOf(start, venue.timezone) <= date && dateOf(end - 1, venue.timezone) >= date);
    if (!takesBookings(ctx, venue) || date > lastDate(ctx, venue)) return { slots: [], open };
    const earliest = ctx.now + venue.booking.leadMin * MINUTE;
    const slots = starts(venue, date).filter(({ at }) => at >= earliest).map(({ time, at }): Slot => {
      const left = venue.booking.seats - seatsTaken(ctx, venue.id, at, at + venue.booking.stayMin * MINUTE) - party;
      return { time, startsAt: iso(at), state: left < 0 ? 'full' : left <= BOOKING.fewSeats ? 'few' : 'free' };
    });
    return { slots, open };
  },

  ...forUsers({
    'bookings.create'(ctx, { venueId, date, time, party, name, phone, note }) {
      const venue = publicVenue(ctx, venueId);
      if (!takesBookings(ctx, venue)) return notAllowed('off');
      const settings = venue.booking;
      const check = new Check();
      if (!isDate(date)) check.add('date', 'format');
      else if (date > lastDate(ctx, venue)) check.add('date', 'too_far_ahead');
      else if (date < dateOf(ctx.now, venue.timezone)) check.add('date', 'in_past');
      if (!isTime(time)) check.add('time', 'format');
      checkParty(check, venue, party);
      const who = check.text('name', name, TEXT.bookingName, { required: true });
      const number = check.phone('phone', phone);
      const words = check.optional('note', note, TEXT.bookingNote);
      check.done();

      const at = exactInstant(date, time, venue.timezone);
      const slot = starts(venue, date).find((one) => one.time === time);
      if (!slot) {
        // Shut at that hour, or an hour that is simply not on the list?
        const open = at !== null && openSpans(bookingHours(venue), addDays(date, -1), 3).some(({ start, end }) => start <= at && at < end);
        if (open || at === null) check.add('time', 'unknown');
        else return fail('closed', { opensAt: openState(bookingHours(venue), at).opensAt });
      } else if (slot.at < ctx.now + settings.leadMin * MINUTE) check.add('time', 'in_past');
      check.done();
      const start = slot?.at ?? 0;
      const end = start + settings.stayMin * MINUTE;

      const ahead = ctx.db.by('bookings', 'personId', ctx.me.id).filter((row) => (row.status === 'pending' || row.status === 'confirmed') && ms(row.endsAt) > ctx.now);
      const overlapping = ahead.find((row) => row.venueId === venue.id && ms(row.startsAt) < end && ms(row.endsAt) > start);
      if (overlapping) return fail('conflict', { reason: 'already_open', id: overlapping.id });
      if (ahead.filter((row) => row.startsAt > ctx.at).length >= BOOKING.perGuest) return overLimit('bookings', BOOKING.perGuest);
      const left = settings.seats - seatsTaken(ctx, venue.id, start, end);
      if (left < party) return fail('full', { left: Math.max(0, left) });

      const row = ctx.db.put('bookings', {
        id: newId(ctx), venueId: venue.id, personId: ctx.me.id, source: 'app', status: party <= settings.autoConfirmUpTo ? 'confirmed' : 'pending', date, time,
        startsAt: iso(start), endsAt: iso(end), party, name: who, phone: number, note: words, staffNote: null, reason: null, cancelledBy: null,
        createdAt: ctx.at, changedAt: ctx.at, reminded: false,
      });
      notifyTeam(ctx, venue, { kind: 'biz_booking_new', link: { to: 'biz_bookings', venueId: venue.id, date, bookingId: row.id }, vars: bookingVars(row, venue) });
      return bookingView(ctx, row);
    },

    'bookings.mine'(ctx, args) {
      const check = new Check();
      check.oneOf('when', args.when, ['upcoming', 'past']);
      check.done();
      const upcoming = args.when === 'upcoming';
      const rows = ctx.db.by('bookings', 'personId', ctx.me.id)
        .filter((row) => (['pending', 'confirmed', 'arrived'].includes(row.status) && row.endsAt > ctx.at) === upcoming)
        .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1) * (upcoming ? 1 : -1));
      return page(rows, args, (row) => row.id, (row) => bookingView(ctx, row));
    },
    'bookings.get'(ctx, { bookingId }) {
      const row = ctx.db.get('bookings', bookingId);
      return row?.personId === ctx.me.id ? bookingView(ctx, row) : notFound();
    },
    'bookings.cancel'(ctx, { bookingId }) {
      const row = ctx.db.get('bookings', bookingId);
      if (row?.personId !== ctx.me.id) return notFound();
      if (row.status === 'cancelled') return bookingView(ctx, row);
      if (!canCancel(ctx, row)) return notAllowed('state');
      const cancelled = ctx.db.patch('bookings', row.id, { status: 'cancelled', cancelledBy: 'guest', changedAt: ctx.at });
      const venue = ctx.db.get('venues', row.venueId);
      if (venue) {
        notifyTeam(ctx, venue, {
          kind: 'biz_booking_cancelled', link: { to: 'biz_bookings', venueId: venue.id, date: row.date, bookingId: row.id }, vars: bookingVars(row, venue),
        });
      }
      return bookingView(ctx, cancelled);
    },
  }),
};
