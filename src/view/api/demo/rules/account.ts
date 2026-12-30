import type { Id } from '../../contract';
import type { Ctx } from '../context';
import type { BookingRow, PersonRow, VenueRow } from '../schema';
import { ms } from '../time';
import { bookingVars } from './bookings';
import { notifyTeam } from './notify';
import { leaveRoom } from './rooms';

/** Venues that would be left without anybody responsible. */
export const onlyOwnerOf = (ctx: Ctx, personId: Id): VenueRow[] =>
  ctx.db.by('members', 'personId', personId)
    .filter((row) => row.access === 'active' && row.role === 'owner')
    .filter((row) => !ctx.db.by('members', 'venueId', row.venueId).some((other) => other.personId !== personId && other.access === 'active' && other.role === 'owner'))
    .flatMap((row) => ctx.db.get('venues', row.venueId) ?? [])
    .filter((venue) => venue.removedAt === null);

/** Cancels what the person still has ahead and tells the venue. */
export function cancelFutureBookings(ctx: Ctx, personId: Id, by: 'guest' | 'venue' = 'guest'): BookingRow[] {
  const ahead = ctx.db.by('bookings', 'personId', personId).filter((row) => (row.status === 'pending' || row.status === 'confirmed') && ms(row.startsAt) > ctx.now);
  return ahead.map((row) => {
    const cancelled = ctx.db.patch('bookings', row.id, { status: 'cancelled', cancelledBy: by, changedAt: ctx.at });
    const venue = ctx.db.get('venues', row.venueId);
    if (venue && by === 'guest') {
      notifyTeam(ctx, venue, {
        kind: 'biz_booking_cancelled', link: { to: 'biz_bookings', venueId: venue.id, date: row.date, bookingId: row.id }, vars: bookingVars(row, venue),
      });
    }
    return cancelled;
  });
}

/** The person disappears for good. What a venue counts stays, without the person. */
export function erasePerson(ctx: Ctx, person: PersonRow): void {
  const { db } = ctx;
  const id = person.id;
  for (const venue of onlyOwnerOf(ctx, id)) {
    // Nobody answers for it any more: an unfinished card goes away, a public one is hidden until somebody takes it over.
    db.patch('venues', venue.id, venue.publicSince === null ? { removedAt: ctx.at } : { hidden: true });
  }
  cancelFutureBookings(ctx, id);
  for (const row of db.by('bookings', 'personId', id)) db.patch('bookings', row.id, { personId: null, name: '—', phone: null, note: null });
  for (const row of db.by('taps', 'personId', id)) db.patch('taps', row.id, { personId: null });
  for (const row of db.by('claims', 'personId', id)) {
    if (row.status === 'used') db.patch('claims', row.id, { personId: null });
    else db.remove('claims', row.id);
  }
  for (const row of db.by('roomMembers', 'personId', id)) leaveRoom(ctx, row.roomId, id);
  for (const table of ['ledger', 'saves', 'plans', 'reviews', 'roomMessages', 'roomPhotos', 'notifications', 'push', 'storySeen', 'friendInvites', 'friends', 'blocks', 'members'] as const) {
    for (const row of db.by(table, 'personId', id)) db.remove(table, row.id);
  }
  for (const row of db.by('uploads', 'personId', id)) {
    // Pictures of a venue belong to the venue.
    if (['avatar', 'room', 'document', 'menu_scan'].includes(row.purpose) || !row.used) db.remove('uploads', row.id);
    else db.patch('uploads', row.id, { personId: '' });
  }
  for (const row of db.by('friends', 'friendId', id)) db.remove('friends', row.id);
  for (const row of db.by('blocks', 'blockedId', id)) db.remove('blocks', row.id);
  for (const row of db.by('reports', 'personId', id)) db.patch('reports', row.id, { personId: null });
  for (const row of db.by('queue', 'refId', id)) {
    if (row.kind === 'account_deletion' && row.open) db.patch('queue', row.id, { open: false, closedAt: ctx.at });
  }
  for (const row of db.all('once')) if (row.id.startsWith(`${id}|`)) db.remove('once', row.id);
  for (const row of db.by('attempts', 'who', id)) db.remove('attempts', row.id);
  db.remove('codes', person.email);
  db.remove('people', id);
  const session = db.get('session', 'me');
  if (session?.personId === id) db.put('session', { id: 'me', personId: null });
}

export function eraseDue(ctx: Ctx): void {
  for (const person of ctx.db.all('people')) {
    if (person.deletion && person.deletion.dueAt <= ctx.at) erasePerson(ctx, person);
  }
}
