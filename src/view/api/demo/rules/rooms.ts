/** The people and the messages of every conversation: an evening, a crew, two friends. What only `talks.*` needs is in `talks.ts`. */
import type { Id, RoomPhoto } from '../../contract';
import { ROOM, TALK } from '../../../config/business';
import { newId, type Ctx } from '../context';
import type { MessageContent, RoomMemberRow, RoomMessageRow, RoomPhotoRow, RoomRow, TalkRow } from '../schema';
import { DAY, addDays, instant, iso, ms, workDayOf } from '../time';
import { dropEntries, notify } from './notify';
import { leaveCapsulesOf } from './capsules';
import { closeGroup } from './groups';
import { personView } from './people';

export const memberId = (roomId: Id, personId: Id): Id => `${roomId}:${personId}`;
/** Longest in the room first; of those who came together, the one who started it, then as they were added. */
export const membersOf = (ctx: Ctx, roomId: Id): RoomMemberRow[] =>
  [...ctx.db.by('roomMembers', 'roomId', roomId)].sort((a, b) =>
    (a.joinedAt === b.joinedAt ? Number(b.owner) - Number(a.owner) : a.joinedAt < b.joinedAt ? -1 : 1));

/** Crews this person is in. */
export const crewsOf = (ctx: Ctx, personId: Id): number => ctx.db.by('roomMembers', 'personId', personId).filter(({ roomId }) => ctx.db.get('talks', roomId)?.kind === 'crew').length;
export function enter(ctx: Ctx, talkId: Id, personId: Id, from: Partial<RoomMemberRow> = {}): RoomMemberRow {
  ctx.db.remove('talkLeavers', memberId(talkId, personId));
  return ctx.db.put('roomMembers', { id: memberId(talkId, personId), roomId: talkId, personId, owner: false, joinedAt: ctx.at, readNo: 0, voteId: null, ...from });
}

/** The next day at ten. An evening that starts after midnight belongs to the day before. */
export const revealFor = (startsAt: number): number => instant(addDays(workDayOf(startsAt), 1), ROOM.revealAt);

/* ─── the head of a conversation ─── */

const NEW_HEAD = { pair: null, name: '', code: null, sign: null, theme: null, picture: null, pinId: null } as const;
export const newHead = (ctx: Ctx, change: Pick<TalkRow, 'id' | 'kind'> & Partial<TalkRow>): TalkRow =>
  ({ ...NEW_HEAD, createdAt: ctx.at, lastNo: 0, rev: 0, ...change });

/** An evening nobody has touched with `talks.*` yet has no row of its own: then this is what the row would say. */
export function headOf(ctx: Ctx, id: Id): TalkRow | undefined {
  const head = ctx.db.get('talks', id);
  if (head) return head;
  const room = ctx.db.get('rooms', id);
  if (!room) return undefined;
  const last = ctx.db.by('roomMessages', 'roomId', id).reduce((most, { no }) => Math.max(most, no), 0);
  return newHead(ctx, { id, kind: 'evening', createdAt: room.createdAt, lastNo: last, rev: last });
}

/**
 * Sample conversations are made again at every start, always „from yesterday”. From the first thing that happens in one it
 * stands still: otherwise the sample messages would soon be younger than the answers to them.
 */
export function keepSample(ctx: Ctx, id: Id): void {
  const head = headOf(ctx, id);
  if (!head || head.kept) return;
  const room = ctx.db.get('rooms', id);
  ctx.db.put('talks', { ...head, kept: true });
  if (!head.demo && !room?.demo) return;
  if (room) ctx.db.put('rooms', room);
  for (const row of ctx.db.by('roomMembers', 'roomId', id)) ctx.db.put('roomMembers', row);
  for (const row of ctx.db.by('roomPhotos', 'roomId', id)) ctx.db.put('roomPhotos', row);
  let next = ctx.at;
  for (const row of [...ctx.db.by('roomMessages', 'roomId', id)].sort((a, b) => b.no - a.no)) {
    next = row.at > next ? next : row.at;
    ctx.db.put('roomMessages', { ...row, at: next });
  }
}

/** One more change. The row it gives back is already saved. */
export function changeHead(ctx: Ctx, id: Id, change: Partial<TalkRow> = {}): TalkRow {
  keepSample(ctx, id);
  const head = headOf(ctx, id);
  if (!head) throw new Error(`no conversation ${id}`);
  return ctx.db.put('talks', { ...head, ...change, rev: head.rev + 1 });
}

/* ─── messages ─── */

export type MessageExtras = Pick<RoomMessageRow, 'replyId' | 'effect' | 'mentions' | 'forwarded'>;

export function say(ctx: Ctx, roomId: Id, personId: Id, content: MessageContent, key: string | null = null, extras: MessageExtras = {}): RoomMessageRow {
  const { rev, lastNo } = changeHead(ctx, roomId);
  const no = lastNo + 1;
  ctx.db.patch('talks', roomId, { lastNo: no });
  const message = ctx.db.put('roomMessages', { id: newId(ctx), roomId, no, personId, at: ctx.at, key, content, rev, ...extras });
  const member = ctx.db.get('roomMembers', memberId(roomId, personId));
  // My own words are read by definition, but only when I was up to date.
  if (member && member.readNo === no - 1) ctx.db.patch('roomMembers', member.id, { readNo: no });
  return message;
}

/** Changes a message so that everybody hears of it. */
export function change(ctx: Ctx, message: RoomMessageRow, fields: Partial<RoomMessageRow>): RoomMessageRow {
  const { rev } = changeHead(ctx, message.roomId);
  return ctx.db.patch('roomMessages', message.id, { ...fields, rev });
}

/** What was in it goes everywhere it could still be read. A trace stays, its file is swept away by `clock.ts`. */
export function wipe(ctx: Ctx, message: RoomMessageRow, by: 'author' | 'tapi'): void {
  if (message.content.type === 'info' || message.content.type === 'removed') return;
  change(ctx, message, { content: { type: 'removed', by }, replyId: null, reactions: [], mentions: [], effect: null, editedAt: null });
  if (headOf(ctx, message.roomId)?.pinId === message.id) changeHead(ctx, message.roomId, { pinId: null });
  for (const row of ctx.db.by('notifications', 'messageId', message.id)) ctx.db.remove('notifications', row.id);
  // The answer `rooms.send` keeps for a repeated key would still have the words in it.
  for (const row of ctx.db.all('once')) {
    const said = row.result as { id?: Id; at?: string } | null;
    if (said?.id === message.id && said.at) ctx.db.put('once', { ...row, result: { ...said, content: { type: 'removed' } } });
  }
}

/* ─── coming and going ─── */

export function closeRoom(ctx: Ctx, roomId: Id): void {
  for (const table of ['roomMembers', 'roomMessages', 'roomPhotos', 'talkLeavers', 'acts'] as const) {
    for (const row of ctx.db.by(table, 'roomId', roomId)) ctx.db.remove(table, row.id);
  }
  closeGroup(ctx, roomId);
  ctx.db.remove('groups', roomId);
  dropEntries(ctx, roomId);
  ctx.db.remove('talks', roomId);
  ctx.db.remove('rooms', roomId);
}

/** Going out, by oneself or shown the door by the owner. The room passes to the longest member, the last one closes it. */
export function leaveRoom(ctx: Ctx, roomId: Id, personId: Id, owner: Id | null = null): void {
  const member = ctx.db.get('roomMembers', memberId(roomId, personId));
  if (!member) return;
  leaveCapsulesOf(ctx, roomId, personId);
  ctx.db.remove('roomMembers', member.id);
  dropEntries(ctx, roomId, personId);
  const rest = membersOf(ctx, roomId);
  const next = rest[0];
  if (!next) return closeRoom(ctx, roomId);
  if (member.owner && !rest.some((one) => one.owner)) ctx.db.patch('roomMembers', next.id, { owner: true });
  ctx.db.put('talkLeavers', { id: member.id, roomId, personId, by: owner === null ? 'self' : 'owner' });
  say(ctx, roomId, owner ?? personId, owner === null ? { type: 'info', info: 'left', venueId: null } : { type: 'info', info: 'removed', venueId: null, personId });
}

/**
 * The owner shows the door to somebody who is out already: the call is repeated, or the person has just gone to come back by the
 * old link. Either way it is as the owner wanted. `true`: the link has to change.
 */
export function shutOut(ctx: Ctx, roomId: Id, personId: Id): boolean {
  const left = ctx.db.get('talkLeavers', memberId(roomId, personId));
  if (left?.by !== 'self') return false;
  ctx.db.patch('talkLeavers', left.id, { by: 'owner' });
  return true;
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

/** Pairs and crews have no end, their messages do. The point of „Jestem tu” is forgotten much sooner. */
export function tendMessages(ctx: Ctx): void {
  const old = iso(ctx.now - TALK.keepDays * DAY);
  for (const row of ctx.db.all('roomMessages')) {
    if (row.at < old && !ctx.db.get('rooms', row.roomId)) ctx.db.remove('roomMessages', row.id);
    // The invented point of a sample gives nobody away, and touching it would stop the sample in time.
    else if (!row.demo && row.content.type === 'here' && row.content.point && row.content.until <= ctx.at) change(ctx, row, { content: { ...row.content, point: null } });
  }
}
