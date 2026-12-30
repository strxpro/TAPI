import type { Friend, InvitePreview, Room, RoomCard, RoomMessage, VenueCard } from '../../contract';
import { cleanCode } from '../../contract';
import { FRIENDS, ROOM, TEXT } from '../../../config/business';
import {
  Check, fail, forUsers, invalid, localeOf, newCode, newId, newToken, notAllowed, notFound, overLimit, page, strangerName, type Ctx, type Handlers, type UserCtx,
} from '../context';
import type { FriendInviteRow, PersonRow, RoomMessageRow, RoomRow, VenueRow } from '../schema';
import { DAY, HOUR, MINUTE, dateOf, instant, isIso, iso, ms } from '../time';
import { attachPhoto } from '../rules/files';
import { notify } from '../rules/notify';
import { earnedBy, levelFor, needFlag, personView, visitsOf } from '../rules/people';
import { isRevealed, leaveRoom, memberId, membersOf, photoView, revealFor, say } from '../rules/rooms';
import { isPublic, refById, venueCard, venueRef } from '../rules/venues';
import { planCard } from './plans';
import { guardCodes, wrongCode } from './tap';

/* ─── friends ─── */

const areFriends = (ctx: Ctx, a: string, b: string): boolean => ctx.db.get('friends', `${a}:${b}`) !== undefined;
const blocks = (ctx: Ctx, by: string, whom: string): boolean => ctx.db.get('blocks', `${by}:${whom}`) !== undefined;
const eitherBlocks = (ctx: Ctx, a: string, b: string): boolean => blocks(ctx, a, b) || blocks(ctx, b, a);
export const shareRoom = (ctx: Ctx, a: string, b: string): boolean =>
  ctx.db.by('roomMembers', 'personId', a).some(({ roomId }) => ctx.db.get('roomMembers', memberId(roomId, b)) !== undefined);

const unfriend = (ctx: Ctx, a: string, b: string): void => {
  ctx.db.remove('friends', `${a}:${b}`);
  ctx.db.remove('friends', `${b}:${a}`);
};

function friendView(ctx: Ctx, person: PersonRow, since: string): Friend {
  const last = person.privacy.friendsSeeVisits ? visitsOf(ctx, person.id).at(-1) : undefined;
  const venue = last ? refById(ctx, last.venueId) : null;
  return {
    ...personView(person), since, level: levelFor(earnedBy(ctx, person.id)).level,
    lastVisit: last && venue ? { venue, date: dateOf(ms(last.at)) } : null,
  };
}

const inviteWorks = (ctx: Ctx, row: FriendInviteRow): boolean => !row.closed && row.expiresAt > ctx.at && row.uses < FRIENDS.inviteUses;

/* ─── rooms ─── */

/** The room, when I am in it. For everybody else it does not exist. */
function myRoom(ctx: UserCtx, roomId: string): RoomRow {
  const room = ctx.db.get('rooms', roomId);
  return room && ctx.db.get('roomMembers', memberId(room.id, ctx.me.id)) ? room : notFound();
}

const isChat = (row: RoomMessageRow): boolean => row.content.type !== 'info' && row.content.type !== 'removed';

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
  const [first] = votesOf(ctx, room);
  return {
    id: room.id, name: room.name, startsAt: room.startsAt, revealAt: room.revealAt, members: membersOf(ctx, room.id).length,
    unread: ctx.db.by('roomMessages', 'roomId', room.id).filter((row) => row.no > readNo && isChat(row) && row.personId !== ctx.me.id && !blocks(ctx, ctx.me.id, row.personId)).length,
    leading: first?.voters.length ? venueRef(first.venue) : null,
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

function messageView(ctx: UserCtx, row: RoomMessageRow): RoomMessage {
  const author = ctx.db.get('people', row.personId);
  const me = row.personId === ctx.me.id;
  const { content } = row;
  const view = ((): RoomMessage['content'] => {
    switch (content.type) {
      case 'venue': {
        const venue = refById(ctx, content.venueId);
        return venue ? { type: 'venue', venue } : { type: 'removed' };
      }
      case 'plan': {
        const plan = ctx.db.get('plans', content.planId);
        return plan ? { type: 'plan', plan: planCard(ctx, plan) } : { type: 'removed' };
      }
      case 'info':
        return { type: 'info', info: content.info, venue: content.venueId === null ? null : refById(ctx, content.venueId) };
      default:
        return content;
    }
  })();
  return { id: row.id, at: row.at, author: author ? personView(author) : { id: row.personId, name: '', avatar: null }, me, key: me ? row.key : null, content: view };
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
      if (!row || row.closed || !host || host.blocked || (ctx.me && eitherBlocks(ctx, ctx.me.id, host.id))) return notFound();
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
          return person ? [friendView(ctx, person, row.since)] : [];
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
      if (host.blocked || eitherBlocks(ctx, ctx.me.id, host.id)) return wrongCode(ctx);
      if (!inviteWorks(ctx, row)) return fail('expired', { at: row.expiresAt });
      if ([ctx.me.id, host.id].some((id) => ctx.db.by('friends', 'personId', id).length >= FRIENDS.max)) return overLimit('friends', FRIENDS.max);
      ctx.db.put('friends', { id: `${ctx.me.id}:${host.id}`, personId: ctx.me.id, friendId: host.id, since: ctx.at });
      ctx.db.put('friends', { id: `${host.id}:${ctx.me.id}`, personId: host.id, friendId: ctx.me.id, since: ctx.at });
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
      if (!areFriends(ctx, ctx.me.id, personId) && !shareRoom(ctx, ctx.me.id, personId)) return notFound();
      unfriend(ctx, ctx.me.id, personId);
      ctx.db.put('blocks', { id: `${ctx.me.id}:${personId}`, personId: ctx.me.id, blockedId: personId, at: ctx.at });
      return { ok: true };
    },
    'friends.unblock'(ctx, { personId }) {
      ctx.db.remove('blocks', `${ctx.me.id}:${personId}`);
      return { ok: true };
    },
    'friends.blocked': (ctx) => ctx.db.by('blocks', 'personId', ctx.me.id).flatMap(({ blockedId }) => ctx.db.get('people', blockedId) ?? []).map(personView),
    'friends.ranking'(ctx, { period }) {
      const check = new Check();
      check.oneOf('period', period, ['month', 'all']);
      check.done();
      const since = period === 'month' ? iso(instant(`${dateOf(ctx.now).slice(0, 7)}-01`, '00:00')) : '';
      const others = ctx.db.by('friends', 'personId', ctx.me.id).flatMap(({ friendId }) => ctx.db.get('people', friendId) ?? []).filter(({ privacy }) => privacy.inFriendsRanking);
      const rows = [ctx.me, ...others].map((person) => ({ person: personView(person), points: earnedBy(ctx, person.id, since), me: person.id === ctx.me.id }));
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
      if (owner && eitherBlocks(ctx, owner.personId, ctx.me.id)) return wrongCode(ctx);
      if (isRevealed(ctx, room)) return fail('expired', { at: room.revealAt });
      if (members.length >= ROOM.members) return fail('full', { left: 0 });
      ensureRoomLeft(ctx);
      const readNo = ctx.db.by('roomMessages', 'roomId', room.id).reduce((last, { no }) => Math.max(last, no), 0);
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
      if (!ctx.db.get('roomMembers', memberId(room.id, personId))) return roomView(ctx, room);
      leaveRoom(ctx, room.id, personId);
      return roomView(ctx, ctx.db.patch('rooms', room.id, { code: roomCode(ctx) }));
    },
    'rooms.messages'(ctx, args) {
      const room = myRoom(ctx, args.roomId);
      const rows = ctx.db.by('roomMessages', 'roomId', room.id).filter((row) => !blocks(ctx, ctx.me.id, row.personId)).sort((a, b) => b.no - a.no);
      if (!args.cursor) {
        const member = ctx.db.get('roomMembers', memberId(room.id, ctx.me.id));
        const newestNo = ctx.db.by('roomMessages', 'roomId', room.id).reduce((last, { no }) => Math.max(last, no), 0);
        if (member && member.readNo < newestNo) ctx.db.patch('roomMembers', member.id, { readNo: newestNo });
        for (const row of ctx.db.by('notifications', 'personId', ctx.me.id)) {
          if (!row.read && row.kind === 'room_message' && row.link.to === 'room' && row.link.roomId === room.id) ctx.db.patch('notifications', row.id, { read: true });
        }
      }
      return page(rows, args, (row) => row.id, (row) => messageView(ctx, row));
    },
    'rooms.send'(ctx, { roomId, content }) {
      const room = myRoom(ctx, roomId);
      const minute = ctx.db.by('roomMessages', 'personId', ctx.me.id).filter((row) => row.at > iso(ctx.now - MINUTE)).sort((a, b) => (a.at < b.at ? -1 : 1));
      const oldest = minute[minute.length - ROOM.messagesPerMinute];
      if (oldest) return overLimit('messages', ROOM.messagesPerMinute, iso(ms(oldest.at) + MINUTE));
      let row: RoomMessageRow;
      let words: string;
      if (content?.type === 'text') {
        const check = new Check();
        words = check.text('content.text', content.text, TEXT.message, { required: true });
        check.done();
        row = say(ctx, room.id, ctx.me.id, { type: 'text', text: words }, ctx.onceKey);
      } else if (content?.type === 'venue') {
        const venue = ctx.db.get('venues', content.venueId);
        if (!venue || !isPublic(venue)) return notFound();
        words = venue.name;
        row = say(ctx, room.id, ctx.me.id, { type: 'venue', venueId: venue.id }, ctx.onceKey);
      } else if (content?.type === 'plan') {
        const plan = ctx.db.get('plans', content.planId);
        if (plan?.personId !== ctx.me.id) return notFound();
        if (plan.shareCode === null) ctx.db.patch('plans', plan.id, { shareCode: newToken(ctx) });
        words = plan.name;
        row = say(ctx, room.id, ctx.me.id, { type: 'plan', planId: plan.id }, ctx.onceKey);
      } else return invalid('content', 'unknown');
      for (const member of membersOf(ctx, room.id)) {
        if (member.personId === ctx.me.id || blocks(ctx, member.personId, ctx.me.id)) continue;
        notify(ctx, {
          to: member.personId, kind: 'room_message', link: { to: 'room', roomId: room.id }, replace: true,
          vars: { room: room.name, name: ctx.me.name.split(/\s+/)[0] ?? '', text: words },
        });
      }
      return messageView(ctx, row);
    },
    'rooms.removeMessage'(ctx, { roomId, messageId }) {
      const row = ctx.db.get('roomMessages', messageId);
      if (row && row.roomId === roomId && row.personId === ctx.me.id && row.content.type !== 'info') ctx.db.patch('roomMessages', row.id, { content: { type: 'removed' } });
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
