import type { Friend, InvitePreview, Person, Room, RoomCard, RoomMessage, VenueCard } from '../../contract';
import { cleanCode } from '../../contract';
import { FRIENDS, ROOM, TEXT } from '../../../config/business';
import {
  Check, fail, forUsers, invalid, localeOf, newCode, newId, notAllowed, notFound, overLimit, page, strangerName, type Ctx, type Handlers, type UserCtx,
} from '../context';
import type { FriendInviteRow, PersonRow, RoomMessageRow, RoomRow, VenueRow } from '../schema';
import { DAY, HOUR, MINUTE, dateOf, instant, isIso, iso, ms } from '../time';
import { attachPhoto } from '../rules/files';
import { areFriends, askOf, befriend, blocks, dropAsks, eitherBlocks, friendsOf, unfriend } from '../rules/friends';
import { asksIn, dropGroupAsks } from '../rules/groups';
import { hideEntries, notify, readEntries } from '../rules/notify';
import { earnedBy, isAsleep, isIn, levelFor, needFlag, personView, visitsOf } from '../rules/people';
import { headOf, isRevealed, leaveRoom, memberId, membersOf, photoView, revealFor, say, shutOut, wipe } from '../rules/rooms';
import { announce, contentView, isSaid, leadingOf, lineOf } from '../rules/talks';
import { isPublic, refById, venueCard, venueRef } from '../rules/venues';
import { checkTown } from '../towns';
import { sharedPlan } from './plans';
import { guardCodes, wrongCode } from './tap';

/* ─── friends ─── */

export const shareRoom = (ctx: Ctx, a: string, b: string): boolean =>
  ctx.db.by('roomMembers', 'personId', a).some(({ roomId }) => ctx.db.get('roomMembers', memberId(roomId, b)) !== undefined);

export function friendView(ctx: Ctx, person: PersonRow, since: string): Friend {
  const last = person.privacy.friendsSeeVisits ? visitsOf(ctx, person.id).at(-1) : undefined;
  const venue = last ? refById(ctx, last.venueId) : null;
  return {
    ...personView(person), since, level: levelFor(earnedBy(ctx, person.id)).level,
    lastVisit: last && venue ? { venue, date: dateOf(ms(last.at)) } : null,
    handle: person.handle ?? null,
  };
}

const inviteWorks = (ctx: Ctx, row: FriendInviteRow): boolean => !row.closed && row.expiresAt > ctx.at && row.uses < FRIENDS.inviteUses;

/* ─── rooms ─── */

/** The room, when I am in it. For everybody else it does not exist. */
function myRoom(ctx: UserCtx, roomId: string): RoomRow {
  const room = ctx.db.get('rooms', roomId);
  return room && ctx.db.get('roomMembers', memberId(room.id, ctx.me.id)) ? room : notFound();
}

function votesOf(ctx: UserCtx, room: RoomRow): { venue: VenueRow; voters: string[] }[] {
  const members = membersOf(ctx, room.id);
  return room.venueIds
    .flatMap((id) => ctx.db.get('venues', id) ?? [])
    .filter(isPublic)
    .map((venue) => ({ venue, voters: members.filter(({ voteId }) => voteId === venue.id).map(({ personId }) => personId) }))
    // Equal votes: the place proposed earlier stays first.
    .sort((a, b) => b.voters.length - a.voters.length);
}

function roomCard(ctx: UserCtx, room: RoomRow): RoomCard {
  const readNo = ctx.db.get('roomMembers', memberId(room.id, ctx.me.id))?.readNo ?? 0;
  return {
    id: room.id, name: room.name, startsAt: room.startsAt, revealAt: room.revealAt, members: membersOf(ctx, room.id).length,
    unread: ctx.db.by('roomMessages', 'roomId', room.id).filter((row) => row.no > readNo && isSaid(row) && row.personId !== ctx.me.id && !blocks(ctx, ctx.me.id, row.personId)).length,
    leading: leadingOf(ctx, room),
  };
}

function roomView(ctx: UserCtx, room: RoomRow): Room {
  const photos = ctx.db.by('roomPhotos', 'roomId', room.id);
  const members = membersOf(ctx, room.id);
  return {
    ...roomCard(ctx, room),
    code: isRevealed(ctx, room) ? null : room.code,
    mine: members.some(({ personId, owner }) => owner && personId === ctx.me.id),
    people: members.flatMap(({ personId, owner }) => {
      const person = ctx.db.get('people', personId);
      return person ? [{ ...personView(person), owner, me: personId === ctx.me.id }] : [];
    }),
    votes: votesOf(ctx, room).map(({ venue, voters }): { venue: VenueCard; count: number; voters: string[]; mine: boolean } => ({
      venue: venueCard(ctx, venue), count: voters.length, voters, mine: voters.includes(ctx.me.id),
    })),
    photos: { total: photos.length, mine: photos.filter(({ personId }) => personId === ctx.me.id).length },
  };
}

/** The old view of an evening: five kinds of lines about people and votes, a text, a place, a plan. Everything newer is said in words. */
function messageView(ctx: UserCtx, row: RoomMessageRow): RoomMessage | null {
  const view = contentView(ctx, ctx.me.id, row);
  const me = row.personId === ctx.me.id;
  const by = (author: Person, content: RoomMessage['content']): RoomMessage => ({ id: row.id, at: row.at, author, me: author.id === ctx.me.id, key: me ? row.key : null, content });
  const person = ctx.db.get('people', row.personId);
  const author = person ? personView(person) : { id: row.personId, name: '', avatar: null };
  if (view.type === 'removed') return by(author, { type: 'removed' });
  if (view.type === 'text' || view.type === 'venue' || view.type === 'plan') return by(author, view);
  if (view.type !== 'info') return by(author, { type: 'text', text: lineOf(view, ctx.me.locale) });
  switch (view.info) {
    case 'added': return view.person && by(view.person, { type: 'info', info: 'joined', venue: null });
    case 'removed': return view.person && by(view.person, { type: 'info', info: 'left', venue: null });
    case 'created': case 'joined': case 'left': case 'voted': case 'photo': return by(author, { type: 'info', info: view.info, venue: view.venue });
    default: return null;
  }
}

const roomsNow = (ctx: UserCtx): RoomRow[] =>
  ctx.db.by('roomMembers', 'personId', ctx.me.id).flatMap(({ roomId }) => ctx.db.get('rooms', roomId) ?? []);
function ensureRoomLeft(ctx: UserCtx): void {
  if (roomsNow(ctx).filter((room) => !isRevealed(ctx, room)).length >= ROOM.perPerson) overLimit('rooms', ROOM.perPerson);
}
const roomCode = (ctx: Ctx): string => newCode(ctx, 8, (code) => ctx.db.by('rooms', 'code', code).length > 0);

export const friends: Handlers = {
  'invites.preview'(ctx, { kind, code }): InvitePreview {
    const key = cleanCode(String(code));
    const locale = localeOf(ctx);
    if (kind === 'friend') {
      needFlag(ctx, 'friends');
      const row = ctx.db.get('friendInvites', key);
      const host = row ? ctx.db.get('people', row.personId) : undefined;
      if (!row || row.closed || !host || host.blocked || isAsleep(host) || (ctx.me && eitherBlocks(ctx, ctx.me.id, host.id))) return notFound();
      return inviteWorks(ctx, row) ? { kind, name: strangerName(host, locale), avatar: host.avatar } : fail('expired', { at: row.expiresAt });
    }
    if (kind === 'room') {
      needFlag(ctx, 'rooms');
      const room = ctx.db.by('rooms', 'code', key)[0];
      if (!room) return notFound();
      const members = membersOf(ctx, room.id);
      const host = ctx.db.get('people', members.find(({ owner }) => owner)?.personId ?? '');
      if (!host || (ctx.me && eitherBlocks(ctx, ctx.me.id, host.id))) return notFound();
      if (isRevealed(ctx, room)) return fail('expired', { at: room.revealAt });
      return { kind, host: strangerName(host, locale), room: room.name, startsAt: room.startsAt, members: members.length };
    }
    if (kind !== 'team') return invalid('kind', 'unknown');
    const invite = ctx.db.by('teamInvites', 'code', key)[0];
    const venue = invite ? ctx.db.get('venues', invite.venueId) : undefined;
    if (!invite || !venue || venue.removedAt !== null) return notFound();
    if (invite.usedAt !== null || invite.expiresAt <= ctx.at) return fail('expired', { at: invite.usedAt ?? invite.expiresAt });
    return { kind, venue: venueRef(venue), role: invite.role };
  },

  ...forUsers({
    'friends.list': (ctx) =>
      ctx.db.by('friends', 'personId', ctx.me.id)
        .flatMap((row) => {
          const person = ctx.db.get('people', row.friendId);
          return person && areFriends(ctx, ctx.me.id, person.id) ? [friendView(ctx, person, row.since)] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'pl')),
    'friends.invite'(ctx, { renew }) {
      needFlag(ctx, 'friends');
      const current = ctx.db.by('friendInvites', 'personId', ctx.me.id).find((row) => inviteWorks(ctx, row));
      if (current && !renew) return { code: current.id, expiresAt: current.expiresAt };
      if (current) ctx.db.patch('friendInvites', current.id, { closed: true });
      const row = ctx.db.put('friendInvites', {
        id: newCode(ctx, 8, (code) => ctx.db.get('friendInvites', code) !== undefined), personId: ctx.me.id, createdAt: ctx.at,
        expiresAt: iso(ctx.now + FRIENDS.inviteDays * DAY), uses: 0, closed: false,
      });
      return { code: row.id, expiresAt: row.expiresAt };
    },
    'friends.accept'(ctx, { code }) {
      needFlag(ctx, 'friends');
      guardCodes(ctx);
      const row = ctx.db.get('friendInvites', cleanCode(String(code)));
      const host = row ? ctx.db.get('people', row.personId) : undefined;
      if (!row || !host || row.closed) return wrongCode(ctx);
      if (host.id === ctx.me.id) return fail('conflict', { reason: 'already_member', id: null });
      const known = ctx.db.get('friends', `${ctx.me.id}:${host.id}`);
      if (known) return friendView(ctx, host, known.since);
      if (host.blocked || isAsleep(host) || eitherBlocks(ctx, ctx.me.id, host.id)) return wrongCode(ctx);
      if (!inviteWorks(ctx, row)) return fail('expired', { at: row.expiresAt });
      befriend(ctx, host.id, host.id);
      ctx.db.patch('friendInvites', row.id, { uses: row.uses + 1 });
      notify(ctx, { to: host.id, kind: 'friend_joined', link: { to: 'friends' }, vars: { name: ctx.me.name.split(/\s+/)[0] ?? '' } });
      return friendView(ctx, host, ctx.at);
    },
    'friends.remove'(ctx, { personId }) {
      unfriend(ctx, ctx.me.id, personId);
      return { ok: true };
    },
    'friends.block'(ctx, { personId }) {
      if (blocks(ctx, ctx.me.id, personId)) return { ok: true };
      if (personId === ctx.me.id) return invalid('personId', 'unknown');
      // Whoever asks me can be blocked too: a refusal alone would hold only until the next request.
      if (!areFriends(ctx, ctx.me.id, personId) && !shareRoom(ctx, ctx.me.id, personId) && !asksIn(ctx, ctx.me.id, personId) && (askOf(ctx, personId, ctx.me.id)?.state ?? 'taken_back') === 'taken_back') return notFound();
      unfriend(ctx, ctx.me.id, personId);
      dropAsks(ctx, ctx.me.id, personId);
      dropGroupAsks(ctx, ctx.me.id, personId);
      ctx.db.put('blocks', { id: `${ctx.me.id}:${personId}`, personId: ctx.me.id, blockedId: personId, at: ctx.at });
      hideEntries(ctx, ctx.me.id, personId);
      return { ok: true };
    },
    'friends.unblock'(ctx, { personId }) {
      ctx.db.remove('blocks', `${ctx.me.id}:${personId}`);
      return { ok: true };
    },
    'friends.blocked': (ctx) => ctx.db.by('blocks', 'personId', ctx.me.id).flatMap(({ blockedId }) => ctx.db.get('people', blockedId) ?? []).map(personView),
    'friends.ranking'(ctx, { period, town: id }) {
      const check = new Check();
      const town = checkTown(check, id);
      check.oneOf('period', period, ['month', 'all']);
      check.done();
      const since = period === 'month' ? iso(instant(`${dateOf(ctx.now, town?.timezone).slice(0, 7)}-01`, '00:00', town?.timezone)) : '';
      const others = friendsOf(ctx, ctx.me.id).filter(({ privacy }) => privacy.inFriendsRanking);
      const rows = [ctx.me, ...others].map((person) => ({
        person: personView(person), points: earnedBy(ctx, person.id, since, town), me: person.id === ctx.me.id,
        places: person.id !== ctx.me.id && person.privacy.friendsSeePlaces === false ? null : new Set(visitsOf(ctx, person.id).flatMap(({ venueId }) => (isIn(ctx, venueId, town) ? [venueId] : []))).size, level: levelFor(earnedBy(ctx, person.id)).level,
      }));
      return { rows: rows.sort((a, b) => b.points - a.points || a.person.name.localeCompare(b.person.name, 'pl')) };
    },

    'rooms.mine': (ctx) =>
      // Evenings ahead first, soonest on top; the past ones after them, newest first.
      roomsNow(ctx).sort((a, b) => {
        const over = Number(isRevealed(ctx, a)) - Number(isRevealed(ctx, b));
        return over || (a.startsAt < b.startsAt ? -1 : 1) * (isRevealed(ctx, a) ? -1 : 1);
      }).map((room) => roomCard(ctx, room)),
    'rooms.create'(ctx, { name, startsAt }) {
      needFlag(ctx, 'rooms');
      const check = new Check();
      const title = check.text('name', name, TEXT.roomName, { required: true });
      if (!isIso(startsAt)) check.add('startsAt', 'format');
      // „Już siedzimy”: an evening that began a few hours ago can still get a room.
      else if (ms(startsAt) < ctx.now - 6 * HOUR || revealFor(ms(startsAt)) <= ctx.now) check.add('startsAt', 'in_past');
      else if (ms(startsAt) > ctx.now + ROOM.daysAhead * DAY) check.add('startsAt', 'too_far_ahead');
      check.done();
      ensureRoomLeft(ctx);
      const room = ctx.db.put('rooms', {
        id: newId(ctx), name: title, startsAt: iso(ms(startsAt)), revealAt: iso(revealFor(ms(startsAt))), code: roomCode(ctx), createdAt: ctx.at, venueIds: [], revealed: false,
      });
      ctx.db.put('roomMembers', { id: memberId(room.id, ctx.me.id), roomId: room.id, personId: ctx.me.id, owner: true, joinedAt: ctx.at, readNo: 0, voteId: null });
      say(ctx, room.id, ctx.me.id, { type: 'info', info: 'created', venueId: null });
      return roomView(ctx, room);
    },
    'rooms.join'(ctx, { code }) {
      needFlag(ctx, 'rooms');
      guardCodes(ctx);
      const room = ctx.db.by('rooms', 'code', cleanCode(String(code)))[0];
      if (!room) return wrongCode(ctx);
      if (ctx.db.get('roomMembers', memberId(room.id, ctx.me.id))) return roomView(ctx, room);
      const members = membersOf(ctx, room.id);
      const owner = members.find((member) => member.owner);
      // As in a crew: whom the owner has shown the door only the owner brings back.
      if ((owner && eitherBlocks(ctx, owner.personId, ctx.me.id)) || ctx.db.get('talkLeavers', memberId(room.id, ctx.me.id))?.by === 'owner') return wrongCode(ctx);
      if (isRevealed(ctx, room)) return fail('expired', { at: room.revealAt });
      if (members.length >= ROOM.members) return fail('full', { left: 0 });
      ensureRoomLeft(ctx);
      const readNo = headOf(ctx, room.id)?.lastNo ?? 0;
      ctx.db.remove('talkLeavers', memberId(room.id, ctx.me.id));
      ctx.db.put('roomMembers', { id: memberId(room.id, ctx.me.id), roomId: room.id, personId: ctx.me.id, owner: false, joinedAt: ctx.at, readNo, voteId: null });
      say(ctx, room.id, ctx.me.id, { type: 'info', info: 'joined', venueId: null });
      return roomView(ctx, room);
    },
    'rooms.get': (ctx, { roomId }) => roomView(ctx, myRoom(ctx, roomId)),
    'rooms.leave'(ctx, { roomId }) {
      leaveRoom(ctx, roomId, ctx.me.id);
      return { ok: true };
    },
    'rooms.removeMember'(ctx, { roomId, personId }) {
      const room = myRoom(ctx, roomId);
      if (!ctx.db.get('roomMembers', memberId(room.id, ctx.me.id))?.owner) return notAllowed('role');
      if (personId === ctx.me.id) return invalid('personId', 'unknown');
      // Asked again after a lost answer: the person is out, which is what was wanted.
      if (ctx.db.get('roomMembers', memberId(room.id, personId))) leaveRoom(ctx, room.id, personId, ctx.me.id);
      else if (!shutOut(ctx, room.id, personId)) return roomView(ctx, room);
      return roomView(ctx, ctx.db.patch('rooms', room.id, { code: roomCode(ctx) }));
    },
    'rooms.messages'(ctx, args) {
      const room = myRoom(ctx, args.roomId);
      if (!args.cursor) {
        const member = ctx.db.get('roomMembers', memberId(room.id, ctx.me.id));
        const newestNo = headOf(ctx, room.id)?.lastNo ?? 0;
        if (member && member.readNo < newestNo) ctx.db.patch('roomMembers', member.id, { readNo: newestNo });
        readEntries(ctx, room.id, ctx.me.id);
      }
      const rows = ctx.db.by('roomMessages', 'roomId', room.id).filter((row) => !blocks(ctx, ctx.me.id, row.personId)).sort((a, b) => b.no - a.no);
      return page(rows.flatMap((row) => messageView(ctx, row) ?? []), args, (message) => message.id, (message) => message);
    },
    'rooms.send'(ctx, { roomId, content }) {
      const room = myRoom(ctx, roomId);
      const minute = ctx.db.by('roomMessages', 'personId', ctx.me.id).filter((row) => row.at > iso(ctx.now - MINUTE)).sort((a, b) => (a.at < b.at ? -1 : 1));
      const oldest = minute[minute.length - ROOM.messagesPerMinute];
      if (oldest) return overLimit('messages', ROOM.messagesPerMinute, iso(ms(oldest.at) + MINUTE));
      const row = ((): RoomMessageRow => {
        if (content?.type === 'text') {
          const check = new Check();
          const text = check.text('content.text', content.text, TEXT.message, { required: true });
          check.done();
          return say(ctx, room.id, ctx.me.id, { type: 'text', text }, ctx.onceKey);
        }
        if (content?.type === 'venue') {
          const venue = ctx.db.get('venues', content.venueId);
          return venue && isPublic(venue) ? say(ctx, room.id, ctx.me.id, { type: 'venue', venueId: venue.id }, ctx.onceKey) : notFound();
        }
        return content?.type === 'plan' ? say(ctx, room.id, ctx.me.id, { type: 'plan', planId: sharedPlan(ctx, content.planId).id }, ctx.onceKey) : invalid('content', 'unknown');
      })();
      announce(ctx, row);
      return messageView(ctx, row) ?? notFound();
    },
    'rooms.removeMessage'(ctx, { roomId, messageId }) {
      const row = ctx.db.get('roomMessages', messageId);
      if (row && row.roomId === roomId && row.personId === ctx.me.id) wipe(ctx, row, 'author');
      return { ok: true };
    },
    'rooms.vote'(ctx, { roomId, venueId }) {
      const room = myRoom(ctx, roomId);
      const member = ctx.db.get('roomMembers', memberId(room.id, ctx.me.id));
      if (!member || member.voteId === venueId) return roomView(ctx, room);
      if (venueId !== null) {
        const venue = ctx.db.get('venues', venueId);
        if (!venue || !isPublic(venue)) return notFound();
        if (!room.venueIds.includes(venueId)) ctx.db.patch('rooms', room.id, { venueIds: [...room.venueIds, venueId] });
        say(ctx, room.id, ctx.me.id, { type: 'info', info: 'voted', venueId });
      }
      ctx.db.patch('roomMembers', member.id, { voteId: venueId, readNo: ctx.db.get('roomMembers', member.id)?.readNo ?? member.readNo });
      return roomView(ctx, ctx.db.get('rooms', room.id) ?? room);
    },
    'rooms.photos'(ctx, { roomId }) {
      const room = myRoom(ctx, roomId);
      return ctx.db.by('roomPhotos', 'roomId', room.id)
        .filter(({ personId }) => !blocks(ctx, ctx.me.id, personId))
        .sort((a, b) => (a.at < b.at ? -1 : 1))
        .map((row) => photoView(ctx, room, row));
    },
    'rooms.addPhoto'(ctx, { roomId, photo }) {
      needFlag(ctx, 'room_photos');
      const room = myRoom(ctx, roomId);
      // Once everybody has seen them, the album is closed.
      if (isRevealed(ctx, room)) return notAllowed('state');
      if (ctx.db.by('roomPhotos', 'roomId', room.id).filter(({ personId }) => personId === ctx.me.id).length >= ROOM.photosPerPerson) return overLimit('photos', ROOM.photosPerPerson);
      const row = ctx.db.put('roomPhotos', { id: newId(ctx), roomId: room.id, personId: ctx.me.id, at: ctx.at, photo: attachPhoto(ctx, 'photo', photo, 'room') });
      say(ctx, room.id, ctx.me.id, { type: 'info', info: 'photo', venueId: null });
      return photoView(ctx, room, row);
    },
    'rooms.removePhoto'(ctx, { roomId, photoId }) {
      const row = ctx.db.get('roomPhotos', photoId);
      if (row && row.roomId === roomId && row.personId === ctx.me.id) ctx.db.remove('roomPhotos', row.id);
      return { ok: true };
    },
  }),
};
