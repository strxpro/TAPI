/** What a conversation looks like to one person and who hears of a message. The rules: docs/KONTRAKT.md, „Rozmowa”. */
import type {
  BookingRef, FlagKey, Id, L10n, Locale, Person, Talk, TalkCard, TalkContent, TalkKind, TalkLast, TalkMessage, TalkNight, TalkQuote, TalkSync,
} from '../../contract';
import { NOTIFICATIONS, POLL_QUESTIONS, STICKERS, TALK, TALK_LINES } from '../../../config/business';
import { firstName, wordsOf } from '../../talk';
import { localeOf, newest, notAllowed, notFound, type Ctx, type UserCtx } from '../context';
import type { BookingRow, PersonRow, RoomMemberRow, RoomMessageRow, RoomRow, TalkRow } from '../schema';
import { HOUR, iso, ms, toLocal } from '../time';
import { areFriends, blocks, eitherBlocks } from './friends';
import { fillTemplate, notify, shortDate, shortTime } from './notify';
import { talkMoment } from './moments';
import { DELETED_NAME, needFlag, personView } from './people';
import { change, headOf, isRevealed, memberId, membersOf } from './rooms';
import { eventCard, isLiveOffer, isPublic, isVisibleEvent, refById, venueRef } from './venues';
import { planCard } from '../methods/plans';

/* ─── one conversation, seen by one person ─── */

export interface Place {
  id: Id;
  kind: TalkKind;
  head: TalkRow;
  /** evening */
  room: RoomRow | null;
  mine: RoomMemberRow;
  /** pair */
  other: PersonRow | null;
}

const FLAG: Record<TalkKind, FlagKey> = { pair: 'friends', crew: 'rooms', evening: 'rooms' };
export const needKind = (ctx: Ctx, kind: TalkKind): void => needFlag(ctx, FLAG[kind]);

/** The conversation as `personId` finds it. `null`: not inside, or a pair with a block between. */
export function placeOf(ctx: Ctx, talkId: Id, personId: Id): Place | null {
  const mine = typeof talkId === 'string' ? ctx.db.get('roomMembers', memberId(talkId, personId)) : undefined;
  const head = mine && headOf(ctx, talkId);
  if (!mine || !head) return null;
  if (head.kind !== 'pair') return { id: talkId, kind: head.kind, head, room: ctx.db.get('rooms', talkId) ?? null, mine, other: null };
  const other = ctx.db.get('people', ctx.db.by('roomMembers', 'roomId', talkId).find((row) => row.personId !== personId)?.personId ?? '');
  return other && !eitherBlocks(ctx, personId, other.id) ? { id: talkId, kind: 'pair', head, room: null, mine, other } : null;
}
export const myPlace = (ctx: UserCtx, talkId: Id): Place => placeOf(ctx, talkId, ctx.me.id) ?? notFound();

/** Two who are no longer friends keep what they wrote and add nothing. */
export const isClosed = (ctx: Ctx, place: Place): boolean => place.other !== null && !areFriends(ctx, place.mine.personId, place.other.id);

/** For everything the others will see. */
export function openPlace(ctx: UserCtx, talkId: Id): Place {
  const place = myPlace(ctx, talkId);
  needKind(ctx, place.kind);
  if (isClosed(ctx, place)) notAllowed('state');
  return place;
}

export const nameOf = ({ kind, head, room, other }: Pick<Place, 'kind' | 'head' | 'room' | 'other'>): string =>
  kind === 'pair' ? (other?.name ?? DELETED_NAME) : kind === 'evening' ? (room?.name ?? '') : head.name;

const fromNo = (mine: RoomMemberRow): number => mine.fromNo ?? 0;
export const canSee = (ctx: Ctx, mine: RoomMemberRow, row: RoomMessageRow): boolean =>
  row.roomId === mine.roomId && row.no > fromNo(mine) && !blocks(ctx, mine.personId, row.personId);
/** Newest first. */
export const messagesFor = (ctx: Ctx, mine: RoomMemberRow): RoomMessageRow[] =>
  ctx.db.by('roomMessages', 'roomId', mine.roomId).filter((row) => canSee(ctx, mine, row)).sort((a, b) => b.no - a.no);

/** A message with something in it. Everything else cannot be answered, pinned or reacted to. */
export function messageIn(ctx: UserCtx, place: Place, messageId: Id): RoomMessageRow {
  const row = ctx.db.get('roomMessages', messageId);
  return row && canSee(ctx, place.mine, row) && isSaid(row) ? row : notFound();
}
export const isSaid = ({ content: { type } }: RoomMessageRow): boolean => type !== 'info' && type !== 'removed';

/* ─── messages ─── */

const NOBODY = (id: Id): Person => ({ id, name: DELETED_NAME, avatar: null });
const personBy = (ctx: Ctx, id: Id): Person => {
  const person = ctx.db.get('people', id);
  return person ? personView(person) : NOBODY(id);
};
const firstBy = (ctx: Ctx, id: Id): string => firstName(personBy(ctx, id).name);

/** `viewer` decides what is „mine”. A place that is gone for good leaves nothing to show. */
export function contentView(ctx: Ctx, viewer: Id, row: RoomMessageRow): TalkContent {
  const { content } = row;
  const gone: TalkContent = { type: 'removed', by: 'author' };
  const venue = (id: Id | null) => (id === null ? null : refById(ctx, id));
  switch (content.type) {
    case 'venue': {
      const place = venue(content.venueId);
      return place ? { type: 'venue', venue: place } : { type: 'removed', by: 'tapi' };
    }
    case 'plan': {
      const plan = ctx.db.get('plans', content.planId);
      return plan ? { type: 'plan', plan: planCard(ctx, plan) } : gone;
    }
    case 'poll': {
      const { topic, question, many, options, votes, closedAt } = content;
      const owner = ctx.db.get('roomMembers', memberId(row.roomId, viewer))?.owner ?? false;
      return {
        type: 'poll',
        poll: {
          topic, question, many, closedAt, voters: votes.length, canClose: closedAt === null && (row.personId === viewer || owner),
          options: options.map((option) => {
            const chosen = votes.filter(({ optionIds }) => optionIds.includes(option.id));
            return {
              id: option.id, text: option.text, venue: venue(option.venueId), at: option.at, mine: chosen.some(({ personId }) => personId === viewer),
              votes: chosen.map(({ personId }) => ({ personId, name: firstBy(ctx, personId) })),
            };
          }),
        },
      };
    }
    case 'eta':
      return { type: 'eta', eta: { arriveAt: content.arriveAt, moved: content.moved, arrivedAt: content.arrivedAt, venue: venue(content.venueId) } };
    case 'here':
      return { type: 'here', here: { venue: venue(content.venueId), point: content.until > ctx.at ? content.point : null, until: content.until } };
    case 'sticker':
      return { type: 'sticker', sticker: { key: content.key, venue: venue(content.venueId) } };
    case 'draw':
      return {
        type: 'draw',
        draw: {
          what: content.what, winner: content.winner,
          pool: content.ids.map((id) => {
            const place = content.what === 'venues' ? venue(id) : null;
            const person = content.what === 'people' ? personBy(ctx, id) : null;
            return { id, name: place?.name ?? person?.name ?? DELETED_NAME, venue: place, person };
          }),
        },
      };
    case 'event': {
      const event = ctx.db.get('events', content.eventId);
      if (!event) return { type: 'removed', by: 'tapi' };
      const { id, title, startsAt, endsAt, place, venue: at, cover, cancelled } = eventCard(ctx, event);
      return { type: 'event', event: { id, title, startsAt, endsAt, place: place.name, venue: at, cover, cancelled, gone: !isVisibleEvent(ctx, event) } };
    }
    case 'offer': {
      const offer = ctx.db.get('offers', content.offerId);
      const place = offer && ctx.db.get('venues', offer.venueId);
      if (!offer || !place) return { type: 'removed', by: 'tapi' };
      const { id, title, photo, reward, cost, validTo } = offer;
      return { type: 'offer', offer: { id, title, venue: venueRef(place), photo, reward, cost, validTo, live: isLiveOffer(ctx, offer) } };
    }
    case 'booking': {
      const booking = ctx.db.get('bookings', content.bookingId);
      const place = booking && refById(ctx, booking.venueId);
      if (!booking || !place) return gone;
      const { startsAt, date, time, party } = booking;
      return { type: 'booking', booking: { id: row.personId === viewer ? booking.id : null, venue: place, startsAt, date, time, party, state: bookingState(ctx, booking) } };
    }
    case 'moment':
      return { type: 'moment', moment: talkMoment(ctx, viewer, content.momentId, content.ownerId), text: content.text, reaction: content.reaction };
    case 'info':
      return { type: 'info', info: content.info, person: content.personId ? personBy(ctx, content.personId) : null, venue: venue(content.venueId), text: content.text ?? null };
    case 'removed':
      return { type: 'removed', by: content.by ?? 'author' };
    default:
      return content;
  }
}

const bookingState = (ctx: Ctx, { status, startsAt, endsAt }: BookingRow): BookingRef['state'] =>
  ['declined', 'cancelled', 'expired', 'no_show'].includes(status) ? 'off'
    : status === 'pending' ? (startsAt > ctx.at ? 'waiting' : 'off')
    : endsAt > ctx.at ? 'on' : 'past';

/** Cards show what is true now. When that changed, everybody who has the conversation open hears of it. */
export function tendCards(ctx: Ctx): void {
  for (const row of ctx.db.all('roomMessages')) {
    if (row.content.type !== 'event' && row.content.type !== 'offer' && row.content.type !== 'booking' && row.content.type !== 'moment') continue;
    const card = cardMark(ctx, row);
    if (row.card !== card) change(ctx, row, { card });
  }
}
export const cardMark = (ctx: Ctx, row: RoomMessageRow): string => JSON.stringify(contentView(ctx, row.personId, row));

/** As that message stands now. The words of somebody I block, and those from before my time, are not for me. */
function quoteView(ctx: Ctx, mine: RoomMemberRow, id: Id): TalkQuote | null {
  const row = ctx.db.get('roomMessages', id);
  if (!row) return null;
  const content = contentView(ctx, mine.personId, row);
  const seen = canSee(ctx, mine, row);
  return {
    id: row.id, author: personBy(ctx, row.personId), type: content.type, text: seen ? wordsOf(content, localeOf(ctx)) : null,
    photo: seen && content.type === 'photo' ? content.photo : null,
  };
}

export function messageView(ctx: Ctx, mine: RoomMemberRow, row: RoomMessageRow): TalkMessage {
  const me = row.personId === mine.personId;
  return {
    id: row.id, no: row.no, at: row.at, author: personBy(ctx, row.personId), me, key: me ? row.key : null,
    content: contentView(ctx, mine.personId, row),
    reply: row.replyId ? quoteView(ctx, mine, row.replyId) : null,
    reactions: (row.reactions ?? []).filter(({ personId }) => !blocks(ctx, mine.personId, personId))
      .map(({ personId, key }) => ({ personId, name: firstBy(ctx, personId), me: personId === mine.personId, key })),
    effect: row.effect ?? null, mentions: row.mentions ?? [], editedAt: row.editedAt ?? null,
    ...(row.forwarded ? { forwarded: true } : {}),
  };
}

/** A message in one line, in the reader's language: for notifications and for the old `rooms.messages`. */
export function lineOf(content: TalkContent, locale: Locale): string {
  const line = (key: keyof typeof TALK_LINES, vars: Record<string, string> = {}): string => fillTemplate((TALK_LINES[key] as L10n)[locale], vars);
  switch (content.type) {
    case 'text': return content.text;
    case 'photo': return content.text ?? line('photo');
    case 'voice': return line('voice', { length: `${Math.floor(content.voice.seconds / 60)}:${String(Math.floor(content.voice.seconds % 60)).padStart(2, '0')}` });
    case 'venue': return line('venue', { venue: content.venue.name });
    case 'plan': return line('plan', { plan: content.plan.name });
    case 'poll': return line('poll', { question: content.poll.question ?? (content.poll.topic === 'own' ? '' : POLL_QUESTIONS[content.poll.topic][locale]) });
    case 'eta': return content.eta.arrivedAt ? line('arrived') : line('eta', { time: shortTime(ms(content.eta.arriveAt)) });
    case 'here': return content.here.venue ? line('here', { venue: content.here.venue.name }) : line('point');
    case 'sticker': return line('sticker', { sticker: content.sticker.venue?.name ?? (content.sticker.key ? STICKERS[content.sticker.key][locale] : '') });
    case 'draw': return line('draw');
    case 'event': return line('event', { event: content.event.title[locale] || content.event.title.pl });
    case 'offer': return line('offer', { offer: content.offer.title[locale] || content.offer.title.pl });
    case 'booking': return line('booking', { venue: content.booking.venue.name, date: shortDate(ms(content.booking.startsAt), locale), time: content.booking.time });
    case 'moment': return content.text ?? line('moment');
    default: return '';
  }
}

/* ─── the card and the whole ─── */

/** Does this message speak to me: a mention, or an answer to something I wrote? */
export const callsMe = (ctx: Ctx, personId: Id, row: RoomMessageRow): boolean =>
  (row.mentions ?? []).some((one) => one.personId === personId) || (row.replyId ? ctx.db.get('roomMessages', row.replyId)?.personId === personId : false);

export const muteOf = (ctx: Ctx, { muted }: RoomMemberRow): TalkCard['muted'] => (muted && (muted.until === null || muted.until > ctx.at) ? muted : null);

/** The place on top of the vote, as in `rooms.mine`. */
export function leadingOf(ctx: Ctx, room: RoomRow): ReturnType<typeof venueRef> | null {
  const votes = membersOf(ctx, room.id).map(({ voteId }) => voteId);
  const counted = room.venueIds.flatMap((id) => {
    const venue = ctx.db.get('venues', id);
    return venue && isPublic(venue) ? [{ venue, count: votes.filter((vote) => vote === id).length }] : [];
  });
  const first = counted.sort((a, b) => b.count - a.count)[0];
  return first?.count ? venueRef(first.venue) : null;
}

export function cardOf(ctx: Ctx, place: Place): TalkCard {
  const { id, kind, head, room, mine, other } = place;
  const rows = messagesFor(ctx, mine);
  const members = membersOf(ctx, id);
  // A pair in which nobody has written yet is empty, whatever its colour.
  const last = kind === 'pair' && rows.every(({ content }) => content.type === 'info') ? undefined : rows[0];
  const fresh = rows.filter((row) => row.no > mine.readNo && row.personId !== mine.personId && isSaid(row));
  const wrote = [...new Set(rows.filter(({ content }) => content.type !== 'info').map(({ personId }) => personId))];
  const turn = (personId: Id): number => (wrote.includes(personId) ? wrote.indexOf(personId) : wrote.length);
  const faces = members.filter(({ personId }) => personId !== mine.personId && !blocks(ctx, mine.personId, personId)).sort((a, b) => turn(a.personId) - turn(b.personId));
  return {
    id, kind, name: nameOf(place), picture: head.picture, sign: kind === 'crew' && !head.picture ? head.sign : null, theme: head.theme ?? TALK.firstTheme[kind],
    faces: other ? [personView(other)] : faces.slice(0, 4).map(({ personId }) => personBy(ctx, personId)),
    members: members.length,
    evening: room && { startsAt: room.startsAt, revealAt: room.revealAt, leading: leadingOf(ctx, room) },
    last: last ? lastOf(ctx, mine, last) : null,
    at: last?.at ?? head.createdAt,
    unread: fresh.length, called: fresh.some((row) => callsMe(ctx, mine.personId, row)), muted: muteOf(ctx, mine), pinned: mine.pinned ?? false,
  };
}
function lastOf(ctx: Ctx, mine: RoomMemberRow, row: RoomMessageRow): TalkLast {
  const content = contentView(ctx, mine.personId, row);
  return {
    at: row.at, author: personBy(ctx, row.personId), me: row.personId === mine.personId, type: content.type, info: content.type === 'info' ? content.info : null, text: wordsOf(content, localeOf(ctx)),
  };
}

export function talkOf(ctx: Ctx, place: Place): Talk {
  const { id, kind, head, room, mine } = place;
  const closed = isClosed(ctx, place);
  const open = room === null || !isRevealed(ctx, room);
  const pin = head.pinId ? ctx.db.get('roomMessages', head.pinId) : undefined;
  return {
    ...cardOf(ctx, place),
    people: membersOf(ctx, id).map(({ personId, owner }) => ({ ...personBy(ctx, personId), owner: kind !== 'pair' && owner, me: personId === mine.personId })),
    code: kind === 'crew' ? head.code : room && open ? room.code : null,
    can: { write: !closed, add: kind !== 'pair' && open, edit: kind === 'crew' || (kind === 'evening' && mine.owner), removePeople: kind !== 'pair' && mine.owner },
    closed: closed ? 'not_friends' : null,
    pin: pin && canSee(ctx, mine, pin) && isSaid(pin) ? messageView(ctx, mine, pin) : null,
    receipts: mine.receipts ?? true,
    mentionsRing: mine.mentionsRing ?? false,
  };
}
/** After a change: the conversation as it is now. */
export const talkAgain = (ctx: UserCtx, talkId: Id): Talk => talkOf(ctx, myPlace(ctx, talkId));

/** Mine, pinned first, then the newest. A pair without a word is not there yet. */
export function myTalks(ctx: UserCtx): TalkCard[] {
  return ctx.db.by('roomMembers', 'personId', ctx.me.id)
    .flatMap(({ roomId }) => placeOf(ctx, roomId, ctx.me.id) ?? [])
    .map((place) => cardOf(ctx, place))
    .filter(({ kind, last }) => kind !== 'pair' || last !== null)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || newest<TalkCard>(({ at }) => at)(a, b));
}

/* ─── „Jestem tu” ─── */

type Here = Extract<RoomMessageRow['content'], { type: 'here' }>;
/** What this person says about themselves right now, in conversations of `personId`; the newest first. */
export function hereOf(ctx: Ctx, personId: Id, reader: Id = personId): { row: RoomMessageRow; content: Here; until: string }[] {
  return ctx.db.by('roomMessages', 'personId', personId).flatMap((row) => {
    if (row.content.type !== 'here') return [];
    const place = placeOf(ctx, row.roomId, reader);
    const until = [row.content.until, iso(ms(row.at) + TALK.hereShownHours * HOUR)].sort()[0] ?? row.content.until;
    return until > ctx.at && place && canSee(ctx, place.mine, row) ? [{ row, content: row.content, until }] : [];
  }).sort((a, b) => b.row.no - a.row.no);
}
/** „Już mnie tu nie ma”, everywhere at once, except where `stays` says yes. */
export function endHere(ctx: UserCtx, stays: (content: Here) => boolean = () => false): void {
  for (const row of ctx.db.by('roomMessages', 'personId', ctx.me.id)) {
    const { content } = row;
    if (content.type === 'here' && content.until > ctx.at && !stays(content)) change(ctx, row, { content: { ...content, until: ctx.at } });
  }
}

/* ─── who is there ─── */

const here = (talkId: Id, personId: Id): string => `${talkId}:${personId}`;
export const isPresent = (ctx: Ctx, talkId: Id, personId: Id): boolean => (ctx.live.seen.get(here(talkId, personId)) ?? 0) > ctx.now - TALK.presentSeconds * 1_000;

/** What a question of an open conversation says about the one who asks. */
export function signOfLife(ctx: UserCtx, talkId: Id, doing: TalkSync['doing'][number]['what'] | null): void {
  ctx.live.seen.set(here(talkId, ctx.me.id), ctx.now);
  if (doing) ctx.live.doing.set(here(talkId, ctx.me.id), { what: doing, until: ctx.now + TALK.doingSeconds * 1_000 });
  else ctx.live.doing.delete(here(talkId, ctx.me.id));
}
export function doingIn(ctx: UserCtx, talkId: Id): TalkSync['doing'] {
  return membersOf(ctx, talkId).flatMap(({ personId }): TalkSync['doing'] => {
    if (personId === ctx.me.id || blocks(ctx, ctx.me.id, personId)) return [];
    const said = ctx.live.doing.get(here(talkId, personId));
    if (said && said.until > ctx.now) return [{ personId, what: said.what }];
    // Sample friends have no phone that would ask: they are writing when they are about to say something.
    const writes = ctx.db.by('acts', 'roomId', talkId).some((row) => row.personId === personId && !row.done && row.from !== null && row.from <= ctx.at);
    return writes ? [{ personId, what: 'typing' }] : [];
  });
}

/* ─── who hears of it ─── */

export const nightOf = (person: PersonRow): TalkNight => person.night ?? { ...TALK.night };
/** The night may begin before midnight and end after it. */
export function isNight({ on, from, to }: TalkNight, at: number): boolean {
  const { time } = toLocal(at);
  return on && from !== to && (from < to ? time >= from && time < to : time >= from || time < to);
}

const varsOf = (ctx: Ctx, place: Place, author: PersonRow, message: RoomMessageRow) => (locale: Locale) =>
  ({ room: nameOf(place), name: firstName(author.name), text: lineOf(contentView(ctx, place.mine.personId, message), locale) });

/** After an edit the entry in the inbox says the same as the message, a read one too: the author had a reason to change the words. Nothing new comes to the phone. */
export function reword(ctx: Ctx, message: RoomMessageRow): void {
  const author = ctx.db.get('people', message.personId);
  for (const row of ctx.db.by('notifications', 'messageId', message.id)) {
    const place = placeOf(ctx, message.roomId, row.personId);
    const person = ctx.db.get('people', row.personId);
    if (!author || !place || !person) continue;
    ctx.db.patch('notifications', row.id, { body: fillTemplate(NOTIFICATIONS[row.kind].body[person.locale], varsOf(ctx, place, author, message)(person.locale)) });
  }
}

/** Everybody else in the conversation, unless they have it open, muted it, block the author or came after the message („Jestem” is about an older one). */
export function announce(ctx: Ctx, message: RoomMessageRow): void {
  const author = ctx.db.get('people', message.personId);
  if (!author) return;
  ctx.live.doing.delete(here(message.roomId, author.id));
  for (const member of membersOf(ctx, message.roomId)) {
    const person = ctx.db.get('people', member.personId);
    if (!person || person.id === author.id || !canSee(ctx, member, message) || isPresent(ctx, message.roomId, person.id)) continue;
    const place = placeOf(ctx, message.roomId, person.id);
    if (!place) continue;
    const called = callsMe(ctx, person.id, message);
    if (muteOf(ctx, member) && !(called && member.mentionsRing)) continue;
    const kind = place.kind === 'pair' ? 'pair_message' : called ? 'talk_mention' : place.kind === 'crew' ? 'crew_message' : 'room_message';
    notify(ctx, {
      to: person.id, kind, link: kind === 'room_message' ? { to: 'room', roomId: place.id } : { to: 'talk', talkId: place.id },
      vars: varsOf(ctx, place, author, message),
      talk: { id: place.id, messageId: message.id, quiet: isNight(nightOf(person), ctx.now) },
    });
  }
}
