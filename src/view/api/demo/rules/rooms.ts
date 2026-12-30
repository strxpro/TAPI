import type { Id, RoomPhoto } from '../../contract';
import { ROOM } from '../../../config/business';
import { newId, type Ctx } from '../context';
import type { RoomMemberRow, RoomMessageRow, RoomPhotoRow, RoomRow } from '../schema';
import { DAY, addDays, instant, iso, ms, workDayOf } from '../time';
import { notify } from './notify';
import { personView } from './people';

export const memberId = (roomId: Id, personId: Id): Id => `${roomId}:${personId}`;
/** Longest in the room first. */
export const membersOf = (ctx: Ctx, roomId: Id): RoomMemberRow[] =>
  [...ctx.db.by('roomMembers', 'roomId', roomId)].sort((a, b) => (a.joinedAt === b.joinedAt ? (a.id < b.id ? -1 : 1) : a.joinedAt < b.joinedAt ? -1 : 1));

/** The next day at ten. An evening that starts after midnight belongs to the day before. */
export const revealFor = (startsAt: number): number => instant(addDays(workDayOf(startsAt), 1), ROOM.revealAt);

export function say(ctx: Ctx, roomId: Id, personId: Id, content: RoomMessageRow['content'], key: string | null = null): RoomMessageRow {
  const no = ctx.db.by('roomMessages', 'roomId', roomId).reduce((last, row) => Math.max(last, row.no), 0) + 1;
  const message = ctx.db.put('roomMessages', { id: newId(ctx), roomId, no, personId, at: ctx.at, key, content });
  const member = ctx.db.get('roomMembers', memberId(roomId, personId));
  // My own words are read by definition, but only when I was up to date.
  if (member && member.readNo === no - 1) ctx.db.patch('roomMembers', member.id, { readNo: no });
  return message;
}

export function closeRoom(ctx: Ctx, roomId: Id): void {
  for (const table of ['roomMembers', 'roomMessages', 'roomPhotos'] as const) {
    for (const row of ctx.db.by(table, 'roomId', roomId)) ctx.db.remove(table, row.id);
  }
  ctx.db.remove('rooms', roomId);
}

/** Going out, by oneself or shown the door. The room passes to the longest member, the last one closes it. */
export function leaveRoom(ctx: Ctx, roomId: Id, personId: Id): void {
  const member = ctx.db.get('roomMembers', memberId(roomId, personId));
  if (!member) return;
  ctx.db.remove('roomMembers', member.id);
  const rest = membersOf(ctx, roomId);
  const next = rest[0];
  if (!next) return closeRoom(ctx, roomId);
  if (member.owner && !rest.some(({ owner }) => owner)) ctx.db.patch('roomMembers', next.id, { owner: true });
  say(ctx, roomId, personId, { type: 'info', info: 'left', venueId: null });
}

export const isRevealed = (ctx: Ctx, room: RoomRow): boolean => room.revealAt <= ctx.at;

/** The file of a locked photo never leaves the engine, not even to its author. */
export function photoView(ctx: Ctx, room: RoomRow, row: RoomPhotoRow): RoomPhoto {
  const author = ctx.db.get('people', row.personId);
  if (!author) throw new Error(`photo ${row.id} without an author`);
  return { id: row.id, at: row.at, author: personView(author), mine: row.personId === ctx.me?.id, photo: isRevealed(ctx, room) ? row.photo : null };
}

export function tendRooms(ctx: Ctx): void {
  for (const room of ctx.db.all('rooms')) {
    if (iso(ms(room.revealAt) + ROOM.keepDays * DAY) <= ctx.at) {
      closeRoom(ctx, room.id);
    } else if (!room.revealed && isRevealed(ctx, room)) {
      ctx.db.patch('rooms', room.id, { revealed: true });
      if (!ctx.db.by('roomPhotos', 'roomId', room.id).length) continue;
      for (const member of membersOf(ctx, room.id)) {
        notify(ctx, { to: member.personId, kind: 'room_photos', link: { to: 'room', roomId: room.id }, vars: { room: room.name }, at: room.revealAt });
      }
    }
  }
}
