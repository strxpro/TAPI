import type { Id } from '../../contract';
import { newId, type Ctx } from '../context';
import type { BookingRow, PersonRow, VenueRow } from '../schema';
import { ms } from '../time';
import { bookingVars } from './bookings';
import { leaveCapsule } from './capsules';
import { dropThread } from './letters';
import { notifyTeam } from './notify';
import { change, closeRoom, changeHead, headOf, leaveRoom } from './rooms';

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

/**
 * What a person said goes everywhere: a conversation of two as a whole, in groups the messages, reactions, votes and the name.
 * Before `erasePerson` removes the messages themselves.
 */
function eraseFromTalks(ctx: Ctx, id: Id): void {
  const { db } = ctx;
  for (const row of db.by('roomMembers', 'personId', id)) {
    if (headOf(ctx, row.roomId)?.kind === 'pair') closeRoom(ctx, row.roomId);
    else leaveRoom(ctx, row.roomId, id);
  }
  const own = new Set(db.by('uploads', 'personId', id).map((row) => row.id));
  for (const head of db.all('talks')) if (head.picture && own.has(head.picture.ref)) changeHead(ctx, head.id, { picture: null });
  for (const row of db.all('roomMessages')) {
    if (row.personId === id) {
      for (const entry of db.by('notifications', 'messageId', row.id)) db.remove('notifications', entry.id);
      continue;
    }
    const { content } = row;
    const not = (one: { personId: Id }): boolean => one.personId !== id;
    const left = content.type === 'poll' ? { ...content, votes: content.votes.filter(not) }
      : content.type === 'draw' && content.what === 'people' ? { ...content, ids: content.ids.map(noOne), winner: noOne(content.winner) }
      : content.type === 'info' && content.personId === id ? { ...content, personId: null }
      : content;
    const said = JSON.stringify([content, row.reactions, row.mentions]);
    if (said.includes(id)) change(ctx, row, { content: left, reactions: (row.reactions ?? []).filter(not), mentions: (row.mentions ?? []).filter(not) });
  }
  // Rows went without a trace: whoever has them on the screen has to start anew.
  ctx.live.renew();

  function noOne(one: Id): Id {
    return one === id ? `nobody-${newId(ctx).slice(0, 8)}` : one;
  }
}

/** What the owner wrote about the company: it goes away with the last owner and with the venue. */
export const FORGET_PAPERS: Partial<VenueRow> = { email: null, emailPublic: false, nip: null, invoice: null, averageBillGrosze: null };

/** The person disappears for good. What a venue counts stays, without the person. */
export function erasePerson(ctx: Ctx, person: PersonRow): void {
  const { db } = ctx;
  const id = person.id;
  for (const venue of onlyOwnerOf(ctx, id)) {
    // Nobody answers for it any more: an unfinished card goes away, a public one is hidden until somebody takes it over.
    db.patch('venues', venue.id, { ...FORGET_PAPERS, ...(venue.publicSince === null ? { removedAt: ctx.at } : { hidden: true }) });
  }
  cancelFutureBookings(ctx, id);
  for (const row of db.by('bookings', 'personId', id)) db.patch('bookings', row.id, { personId: null, name: '—', phone: null, note: null });
  for (const row of db.by('taps', 'personId', id)) db.patch('taps', row.id, { personId: null });
  for (const row of db.by('claims', 'personId', id)) {
    if (row.status === 'used') db.patch('claims', row.id, { personId: null });
    else db.remove('claims', row.id);
  }
  eraseFromTalks(ctx, id);
  for (const row of db.by('capsulePeople', 'personId', id)) leaveCapsule(ctx, row.capsuleId, id);
  for (const row of db.by('moments', 'personId', id)) for (const seen of db.by('momentSeen', 'momentId', row.id)) db.remove('momentSeen', seen.id);
  for (const row of db.all('moments')) if (row.hiddenFrom.includes(id)) db.patch('moments', row.id, { hiddenFrom: row.hiddenFrom.filter((one) => one !== id) });
  for (const row of db.by('notifications', 'byId', id)) db.remove('notifications', row.id);
  for (const row of db.by('letterThreads', 'personId', id)) dropThread(ctx, row);
  for (const row of db.by('momentHidden', 'hiddenId', id)) db.remove('momentHidden', row.id);
  for (const table of ['ledger', 'daily', 'saves', 'follows', 'newsSent', 'plans', 'reviews', 'roomMessages', 'roomPhotos', 'talkLeavers', 'acts', 'notifications', 'push', 'storySeen', 'friendInvites', 'friendAsks', 'handles', 'collections', 'wishes', 'moments', 'momentSeen', 'momentHidden', 'groupAsks', 'friends', 'blocks', 'members'] as const) {
    for (const row of db.by(table, 'personId', id)) db.remove(table, row.id);
  }
  for (const row of db.by('uploads', 'personId', id)) {
    // Pictures of a venue belong to the venue.
    if (['avatar', 'room', 'document', 'menu_scan', 'talk', 'talk_picture', 'moment', 'capsule'].includes(row.purpose) || !row.used) db.remove('uploads', row.id);
    else db.patch('uploads', row.id, { personId: '' });
  }
  for (const row of db.by('friends', 'friendId', id)) db.remove('friends', row.id);
  for (const row of db.by('friendAsks', 'toId', id)) db.remove('friendAsks', row.id);
  for (const row of db.by('blocks', 'blockedId', id)) db.remove('blocks', row.id);
  for (const row of db.by('reports', 'personId', id)) db.patch('reports', row.id, { personId: null });
  for (const row of db.by('queue', 'refId', id)) {
    if (row.kind === 'account_deletion' && row.open) db.patch('queue', row.id, { open: false, closedAt: ctx.at });
  }
  // Also the kept answers of others in which this person stands.
  for (const row of db.all('once')) if (row.id.startsWith(`${id}|`) || JSON.stringify(row.result ?? null).includes(id)) db.remove('once', row.id);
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
