/** Conversations: two friends, a crew, an evening. The same rules as in the database; docs/KONTRAKT.md, „Rozmowa”. */
import type { Id, LatLng, MethodName, NewPhoto, TalkContent, TalkDraft, TalkMention, TalkSync, VenueRef } from '../../contract';
import { cleanCode } from '../../contract';
import { REACTIONS, ROOM, STICKERS, TALK, TALK_EFFECTS, TALK_SIGNS, TALK_THEMES, TEXT, findAlcohol } from '../../../config/business';
import { canForward, firstName, mentionsIn } from '../../talk';
import {
  Check, count, ensureBelow, fail, forUsers, invalid, localeOf, newCode, newId, notAllowed, notFound, overLimit, page, pageSize, plain, strangerName, uniq,
  type Ctx, type Handlers, type UserCtx,
} from '../context';
import type { MessageContent, RoomMemberRow, RoomMessageRow, TalkRow } from '../schema';
import { DAY, HOUR, MINUTE, isIso, isTime, instant, addDays, dateOf, iso, ms } from '../time';
import { attachPhoto, attachVoice } from '../rules/files';
import { areFriends, blocks, eitherBlocks, pairOf } from '../rules/friends';
import { dropEntries, notify, readEntries } from '../rules/notify';
import { enliven, greet, voteAlong } from '../rules/life';
import { needFlag, visitsOf } from '../rules/people';
import { change, changeHead, headOf, isRevealed, keepSample, leaveRoom, memberId, membersOf, newHead, say, shutOut, wipe, type MessageExtras } from '../rules/rooms';
import {
  announce, cardMark, contentView, doingIn, endHere, isClosed, isSaid, messageIn, messageView, messagesFor, myPlace, myTalks, needKind, nightOf, openPlace, reword, signOfLife, talkAgain, talkOf,
  type Place,
} from '../rules/talks';
import { eventEnd, isLiveOffer, isPublic, isVisibleEvent, venueRef } from '../rules/venues';
import { sharedPlan } from './plans';
import { guardCodes, wrongCode } from './tap';

const keys = (words: Record<string, unknown>): string[] => Object.keys(words);

/* ─── people ─── */

const crewsOf = (ctx: Ctx, personId: Id): number => ctx.db.by('roomMembers', 'personId', personId).filter(({ roomId }) => ctx.db.get('talks', roomId)?.kind === 'crew').length;
const crewCode = (ctx: Ctx): string => newCode(ctx, 8, (code) => ctx.db.by('talks', 'code', code).length > 0);

function enter(ctx: Ctx, talkId: Id, personId: Id, from: Partial<RoomMemberRow> = {}): RoomMemberRow {
  ctx.db.remove('talkLeavers', memberId(talkId, personId));
  return ctx.db.put('roomMembers', { id: memberId(talkId, personId), roomId: talkId, personId, owner: false, joinedAt: ctx.at, readNo: 0, voteId: null, ...from });
}

/** The ids of people I may bring. One that is not my friend and not here yet spoils the whole call: „I do not know them” sounds like „nobody like that”. */
function friendIds(ctx: UserCtx, ids: unknown, here: ReadonlySet<Id> = new Set()): Id[] {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return invalid('personIds', 'format');
  const wanted = uniq(ids as Id[]).filter((id) => !here.has(id) && id !== ctx.me.id);
  return wanted.every((id) => areFriends(ctx, ctx.me.id, id) && !eitherBlocks(ctx, ctx.me.id, id)) ? wanted : notFound();
}

function tellAdded(ctx: UserCtx, talkId: Id, personId: Id, room: string): void {
  notify(ctx, { to: personId, kind: 'talk_added', link: { to: 'talk', talkId }, vars: { name: firstName(ctx.me.name), room } });
}

function talkPhoto(ctx: UserCtx, photo: NewPhoto) {
  needFlag(ctx, 'room_photos');
  return attachPhoto(ctx, 'picture', photo, 'talk_picture');
}

/** Changing a colour ten times in a row leaves one line, with the last one. */
function tellLook(ctx: UserCtx, talkId: Id, info: 'renamed' | 'picture' | 'theme', text: string | null = null): void {
  const last = ctx.db.by('roomMessages', 'roomId', talkId).reduce<RoomMessageRow | null>((newest, row) => (newest && newest.no > row.no ? newest : row), null);
  if (last?.personId === ctx.me.id && last.content.type === 'info' && last.content.info === info) change(ctx, last, { at: ctx.at, content: { ...last.content, text } });
  else say(ctx, talkId, ctx.me.id, { type: 'info', info, venueId: null, text });
}

/* ─── what is sent ─── */

/** Places with a stand this person has really tapped. A name with alcohol in it makes no sticker. */
function stickerVenues(ctx: UserCtx): VenueRef[] {
  return uniq(visitsOf(ctx, ctx.me.id).reverse().map(({ venueId }) => venueId))
    .flatMap((id) => ctx.db.get('venues', id) ?? [])
    .filter((venue) => isPublic(venue) && !findAlcohol(venue.name).length)
    .slice(0, TALK.stickerVenues)
    .map(venueRef);
}

const publicVenue = (ctx: Ctx, id: unknown): Id => {
  const venue = typeof id === 'string' ? ctx.db.get('venues', id) : undefined;
  return venue && isPublic(venue) ? venue.id : notFound();
};

/** Mentions of people who are here, exactly as they stand in the text. The rest is left out without a word. */
function mentionsFor(ctx: UserCtx, place: Place, text: string, mentions: unknown): TalkMention[] {
  if (!Array.isArray(mentions)) return [];
  const right: TalkMention[] = [];
  for (const one of mentions.slice(0, 50) as TalkMention[]) {
    const person = typeof one?.personId === 'string' && ctx.db.get('roomMembers', memberId(place.id, one.personId)) ? ctx.db.get('people', one.personId) : undefined;
    if (!person || person.id === ctx.me.id || right.length >= TALK.mentions || right.some(({ personId }) => personId === person.id)) continue;
    if (one.name !== person.name && one.name !== firstName(person.name)) continue;
    const { personId, name } = one;
    if (mentionsIn(text, [{ personId, name }]).some((part) => part.personId === personId)) right.push({ personId, name });
  }
  return right;
}

function checkArrival(ctx: Ctx, check: Check, field: string, at: unknown): void {
  if (!isIso(at)) return check.add(field, 'format');
  // A phone whose clock is a minute fast is no reason to refuse.
  if (ms(at) > ctx.now + (TALK.etaMaxMin + 1) * MINUTE) check.add(field, 'too_far_ahead');
  // It may have waited for a connection, but not for ever.
  if (ms(at) < ctx.now - TALK.etaMaxMin * MINUTE) check.add(field, 'in_past');
}

const isPoint = (point: unknown): point is LatLng => {
  const { lat, lng } = (point ?? {}) as Partial<LatLng>;
  return typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
};

type Poll = Extract<MessageContent, { type: 'poll' }>;
function pollFrom(ctx: UserCtx, { topic, question, many, options }: Extract<TalkDraft, { type: 'poll' }>): Poll {
  const check = new Check();
  check.oneOf('content.topic', topic, ['where', 'when', 'own']);
  check.oneOf('content.many', many, [true, false]);
  const asked = check.text('content.question', topic === 'own' ? question : '', TEXT.pollQuestion, { required: topic === 'own' });
  const [least, most] = TALK.pollOptions;
  if (options === undefined || options === null) check.add('content.options', 'required');
  else if (!Array.isArray(options)) check.add('content.options', 'format');
  else if (options.length < least) check.add('content.options', 'too_small');
  else if (options.length > most) check.add('content.options', 'too_big');
  check.done();
  const made = options.map((option, n): Poll['options'][number] => {
    const none = { id: String(n + 1), text: null, venueId: null, at: null };
    if (option && 'venueId' in option && topic === 'where') return { ...none, venueId: publicVenue(ctx, option.venueId) };
    if (option && 'at' in option && topic === 'when') return isIso(option.at) ? { ...none, at: iso(ms(option.at)) } : invalid('content.options', 'format');
    if (!option || !('text' in option)) return invalid('content.options', 'format');
    const text = check.text('content.options', option.text, TEXT.pollOption, { required: true });
    check.done();
    return { ...none, text };
  });
  // The same answer twice would split the votes.
  if (new Set(made.map(({ text, venueId, at }) => JSON.stringify([text, venueId, at]))).size !== made.length) return invalid('content.options', 'format');
  return { type: 'poll', topic, question: asked || null, many, closedAt: null, options: made, votes: [] };
}

function drawFrom(ctx: UserCtx, place: Place, draft: Extract<TalkDraft, { type: 'draw' }>): MessageContent {
  const [what, field, ids] = 'personIds' in draft ? (['people', 'content.personIds', draft.personIds] as const) : (['venues', 'content.venueIds', draft.venueIds] as const);
  if (ids === undefined || ids === null) return invalid(field, 'required');
  const [least, most] = TALK.drawEntries;
  if (!Array.isArray(ids) || uniq(ids).length < ids.length) return invalid(field, 'format');
  if (ids.length < least) return invalid(field, 'too_small');
  if (ids.length > most) return invalid(field, 'too_big');
  for (const id of ids) {
    if (what === 'venues') publicVenue(ctx, id);
    else if (!ctx.db.get('roomMembers', memberId(place.id, id))) return notFound();
  }
  // Bytes above the last whole round would make the first entries more likely.
  const fair = 256 - (256 % ids.length);
  let byte = 256;
  while (byte >= fair) byte = ctx.random(1)[0] ?? 0;
  const winner = ids[byte % ids.length];
  return winner === undefined ? invalid(field, 'format') : { type: 'draw', what, ids: [...ids], winner };
}

/** The draft as it is kept, everything in it checked again. */
function contentFrom(ctx: UserCtx, place: Place, draft: TalkDraft): MessageContent {
  const check = new Check();
  switch (draft?.type) {
    case 'text': {
      const text = check.text('content.text', draft.text, TEXT.message, { required: true });
      check.done();
      return { type: 'text', text };
    }
    case 'photo': {
      needFlag(ctx, 'room_photos');
      const text = check.optional('content.text', draft.text, TEXT.caption);
      check.done();
      ensureBelow(ctx, ctx.me.id, 'talk_photo', DAY, 'photos', TALK.photosPerDay);
      count(ctx, ctx.me.id, 'talk_photo');
      return { type: 'photo', photo: attachPhoto(ctx, 'content.photo', draft.photo, 'talk'), text };
    }
    case 'voice':
      needFlag(ctx, 'room_photos');
      ensureBelow(ctx, ctx.me.id, 'talk_voice', DAY, 'messages', TALK.voicesPerDay);
      count(ctx, ctx.me.id, 'talk_voice');
      return { type: 'voice', voice: attachVoice(ctx, 'content.voice', draft.voice) };
    case 'venue':
      return { type: 'venue', venueId: publicVenue(ctx, draft.venueId) };
    case 'plan':
      return { type: 'plan', planId: sharedPlan(ctx, draft.planId).id };
    case 'poll':
      return pollFrom(ctx, draft);
    case 'eta':
      checkArrival(ctx, check, 'content.arriveAt', draft.arriveAt);
      check.done();
      return { type: 'eta', arriveAt: iso(ms(draft.arriveAt)), moved: false, arrivedAt: null, venueId: draft.venueId === undefined ? null : publicVenue(ctx, draft.venueId) };
    case 'here': {
      const until = iso(ctx.now + TALK.hereKeepHours * HOUR);
      if ('venueId' in draft) {
        const venueId = publicVenue(ctx, draft.venueId);
        const since = iso(ctx.now - TALK.hereAfterTapMin * MINUTE);
        return visitsOf(ctx, ctx.me.id).some((tap) => tap.venueId === venueId && tap.at > since) ? { type: 'here', venueId, point: null, until } : notAllowed('needs_tap');
      }
      return isPoint(draft.point) ? { type: 'here', venueId: null, point: { lat: draft.point.lat, lng: draft.point.lng }, until } : invalid('content.point', 'format');
    }
    case 'sticker':
      if ('venueId' in draft) return stickerVenues(ctx).some(({ id }) => id === draft.venueId) ? { type: 'sticker', key: null, venueId: draft.venueId } : notFound();
      check.oneOf('content.key', draft.key, keys(STICKERS));
      check.done();
      return { type: 'sticker', key: draft.key, venueId: null };
    case 'draw':
      return drawFrom(ctx, place, draft);
    case 'event':
      return contentEvent(ctx, draft.eventId);
    case 'offer': {
      const offer = ctx.db.get('offers', draft.offerId);
      return offer && isLiveOffer(ctx, offer) ? { type: 'offer', offerId: offer.id } : notFound();
    }
    case 'booking': {
      const booking = ctx.db.get('bookings', draft.bookingId);
      const ahead = booking?.personId === ctx.me.id && booking.startsAt > ctx.at && (booking.status === 'pending' || booking.status === 'confirmed');
      return ahead ? { type: 'booking', bookingId: booking.id } : notFound();
    }
    default:
      return invalid('content', 'unknown');
  }
}

/** Not more than so many in a minute, in one conversation. */
function ensurePace(ctx: UserCtx, talkId: Id): void {
  const minute = ctx.db.by('roomMessages', 'roomId', talkId)
    .filter((row) => row.personId === ctx.me.id && row.content.type !== 'info' && row.at > iso(ctx.now - MINUTE)).sort((a, b) => a.no - b.no);
  const oldest = minute[minute.length - TALK.messagesPerMinute];
  if (oldest) overLimit('messages', TALK.messagesPerMinute, iso(ms(oldest.at) + MINUTE));
}

/** Says it, tells the others, wakes the sample friends. */
function post(ctx: UserCtx, place: Place, content: MessageContent, extras: MessageExtras): RoomMessageRow {
  // Nobody is in two places: the one said before in another conversation is over.
  if (content.type === 'here') endHere(ctx, (old) => old.venueId === content.venueId && JSON.stringify(old.point) === JSON.stringify(content.point));
  const said = say(ctx, place.id, ctx.me.id, content, ctx.onceKey, extras);
  const row = ['event', 'offer', 'booking'].includes(content.type) ? ctx.db.patch('roomMessages', said.id, { card: cardMark(ctx, said) }) : said;
  announce(ctx, row);
  enliven(ctx, row);
  return row;
}

/** Everything a message can be found by. */
function wordsIn(content: TalkContent): string {
  switch (content.type) {
    case 'text': return content.text;
    case 'photo': return content.text ?? '';
    case 'venue': return content.venue.name;
    case 'plan': return content.plan.name;
    case 'poll': return [content.poll.question, ...content.poll.options.flatMap(({ text, venue }) => [text, venue?.name])].join(' ');
    case 'eta': return content.eta.venue?.name ?? '';
    case 'here': return content.here.venue?.name ?? '';
    case 'draw': return content.draw.what === 'venues' ? content.draw.pool.map(({ name }) => name).join(' ') : '';
    case 'event': return [...Object.values(content.event.title), content.event.place].join(' ');
    case 'offer': return [...Object.values(content.offer.title), content.offer.venue.name].join(' ');
    case 'booking': return content.booking.venue.name;
    default: return '';
  }
}

/** What goes on, as a message of mine. The words stay, who said them does not. */
function copyOf(ctx: UserCtx, row: RoomMessageRow): MessageContent {
  const { content } = row;
  if (!canForward({ content: contentView(ctx, ctx.me.id, row), me: row.personId === ctx.me.id })) return notAllowed('state');
  if (content.type === 'venue') return { type: 'venue', venueId: publicVenue(ctx, content.venueId) };
  if (content.type === 'event') return contentEvent(ctx, content.eventId);
  if (content.type === 'plan' && row.personId === ctx.me.id) return { type: 'plan', planId: sharedPlan(ctx, content.planId).id };
  return content;
}
function contentEvent(ctx: Ctx, eventId: Id): MessageContent {
  const event = ctx.db.get('events', eventId);
  return event && !event.cancelled && eventEnd(event) > ctx.now && isVisibleEvent(ctx, event) ? { type: 'event', eventId: event.id } : notFound();
}

/* ─── sync ─── */

/** A short name for a value: another value, another name. */
function mark(value: unknown): string {
  let [a, b] = [0x811c9dc5, 0x1000193];
  for (const letter of JSON.stringify(value)) {
    const code = letter.codePointAt(0) ?? 0;
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b + code, 0x5bd1e995) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** `world.view.talk.rev`. The view is what decides which messages exist for me: another one, and the phone starts anew. */
function cursorOf(ctx: UserCtx, place: Place): { world: string; talk: string; rev: number } {
  const blocked = ctx.db.by('blocks', 'personId', ctx.me.id).map(({ blockedId }) => blockedId).filter((id) => ctx.db.by('roomMessages', 'roomId', place.id).some((row) => row.personId === id) || ctx.db.get('roomMembers', memberId(place.id, id)));
  const { last: _last, at: _at, unread: _unread, called: _called, faces: _faces, ...lasting } = talkOf(ctx, place);
  return { world: `${ctx.live.world}.${mark([place.mine.fromNo ?? 0, place.mine.joinedAt, blocked.sort()])}`, talk: mark(lasting), rev: headOf(ctx, place.id)?.rev ?? 0 };
}

function readTo(ctx: UserCtx, place: Place, no: number): void {
  const upTo = Math.min(no, place.head.lastNo);
  if (upTo <= place.mine.readNo) return;
  // What I have read does not change its date any more.
  keepSample(ctx, place.id);
  ctx.db.patch('roomMembers', place.mine.id, { readNo: upTo });
}

function sync(ctx: UserCtx, { talkId, since, readTo: upTo, doing }: { talkId: Id; since?: string; readTo?: number; doing?: TalkSync['doing'][number]['what'] }): TalkSync {
  const before = myPlace(ctx, talkId);
  const check = new Check();
  if (upTo !== undefined && !(Number.isInteger(upTo) && upTo >= 0)) check.add('readTo', 'format');
  if (doing !== undefined) check.oneOf('doing', doing, ['typing', 'recording']);
  check.done();
  // Who cannot write any more is not writing.
  signOfLife(ctx, talkId, isClosed(ctx, before) ? null : (doing ?? null));
  if (upTo !== undefined) {
    readTo(ctx, before, upTo);
    readEntries(ctx, talkId, ctx.me.id, Math.max(upTo, before.mine.readNo));
  }

  const place = myPlace(ctx, talkId);
  const now = cursorOf(ctx, place);
  const [world, view, talk, rev] = typeof since === 'string' ? since.split('.') : [];
  const rows = messagesFor(ctx, place.mine);
  const moved = `${world}.${view}` === now.world && rev !== undefined && /^\d+$/.test(rev) ? rows.filter((row) => (row.rev ?? row.no) > Number(rev)) : null;
  const ids = new Set(moved?.map(({ id }) => id));
  const changed = moved && rows.filter((row) => ids.has(row.id) || (row.replyId ? ids.has(row.replyId) : false));
  const fresh = changed === null || changed.length > TALK.syncMax;
  const first = fresh ? page(rows, { limit: TALK.page }, ({ id }) => id, (row) => messageView(ctx, place.mine, row)) : null;
  return {
    cursor: `${now.world}.${now.talk}.${now.rev}`,
    fresh,
    messages: first ? first.items : (changed ?? []).map((row) => messageView(ctx, place.mine, row)),
    older: first ? first.cursor : null,
    talk: fresh || talk !== now.talk ? talkOf(ctx, place) : null,
    reads: place.mine.receipts === false ? [] : membersOf(ctx, talkId)
      .filter((one) => one.personId !== ctx.me.id && one.receipts !== false && !blocks(ctx, ctx.me.id, one.personId))
      .map(({ personId, readNo }) => ({ personId, no: readNo })),
    readTo: before.mine.readNo,
    doing: doingIn(ctx, talkId),
  };
}

export const talks: Handlers = {
  'talks.preview'(ctx, { code }) {
    needFlag(ctx, 'rooms');
    const head = ctx.db.by('talks', 'code', cleanCode(String(code)))[0];
    const members = head ? membersOf(ctx, head.id) : [];
    const host = ctx.db.get('people', members.find(({ owner }) => owner)?.personId ?? '');
    if (!head || !host || (ctx.me && eitherBlocks(ctx, ctx.me.id, host.id))) return notFound();
    return { host: strangerName(host, localeOf(ctx)), name: head.name, sign: head.picture ? null : head.sign, theme: head.theme ?? TALK.firstTheme.crew, members: members.length };
  },

  ...forUsers({
    'talks.list'(ctx, args) {
      const all = myTalks(ctx);
      return { ...page(all, args, ({ id }) => id, (card) => card), unread: all.filter(({ unread, called, muted }) => unread > 0 && (!muted || called)).length };
    },
    'talks.get': (ctx, { talkId }) => talkOf(ctx, myPlace(ctx, talkId)),
    'talks.messages'(ctx, args) {
      const { mine } = myPlace(ctx, args.talkId);
      return page(messagesFor(ctx, mine), { ...args, limit: pageSize({ limit: args.limit ?? TALK.page }) }, ({ id }) => id, (row) => messageView(ctx, mine, row));
    },
    'talks.sync': sync,
    'talks.search'(ctx, args) {
      const { mine } = myPlace(ctx, args.talkId);
      const check = new Check();
      const wanted = check.text('text', args.text, TEXT.message, { required: true, min: TALK.searchMin });
      check.done();
      const parts = plain(wanted).split(/\s+/).filter(Boolean);
      const found = messagesFor(ctx, mine).filter((row) => {
        const said = isSaid(row) ? plain(wordsIn(contentView(ctx, ctx.me.id, row))) : '';
        return said !== '' && parts.every((part) => said.includes(part));
      });
      return page(found, args, ({ id }) => id, (row) => messageView(ctx, mine, row));
    },
    'talks.around'(ctx, { talkId, messageId }) {
      const { mine } = myPlace(ctx, talkId);
      const rows = messagesFor(ctx, mine).reverse();
      const place = rows.findIndex(({ id }) => id === messageId);
      return place < 0 ? notFound() : rows.slice(Math.max(0, place - TALK.around), place + TALK.around + 1).map((row) => messageView(ctx, mine, row));
    },
    'talks.photos'(ctx, args) {
      const { mine } = myPlace(ctx, args.talkId);
      return page(messagesFor(ctx, mine).filter(({ content }) => content.type === 'photo'), args, ({ id }) => id, (row) => {
        const { id, no, at, author, me, content } = messageView(ctx, mine, row);
        return content.type === 'photo' ? { messageId: id, no, at, author, me, photo: content.photo, text: content.text } : notFound();
      });
    },
    'talks.stickers': stickerVenues,
    'talks.night': (ctx) => nightOf(ctx.me),
    'talks.setNight'(ctx, change) {
      const night = { ...nightOf(ctx.me), ...Object.fromEntries(Object.entries({ on: change.on, from: change.from, to: change.to }).filter(([, value]) => value !== undefined)) };
      const check = new Check();
      check.oneOf('on', night.on, [true, false]);
      if (!isTime(night.from)) check.add('from', 'format');
      if (!isTime(night.to)) check.add('to', 'format');
      check.done();
      ctx.db.patch('people', ctx.me.id, { night });
      return night;
    },

    'talks.openPair'(ctx, { personId }) {
      needKind(ctx, 'pair');
      if (!areFriends(ctx, ctx.me.id, personId) || eitherBlocks(ctx, ctx.me.id, personId) || !ctx.db.get('people', personId)) return notFound();
      const pair = pairOf(ctx.me.id, personId);
      const known = ctx.db.by('talks', 'pair', pair)[0];
      if (known) return talkAgain(ctx, known.id);
      const head = ctx.db.put('talks', newHead(ctx, { id: newId(ctx), kind: 'pair', pair }));
      for (const one of [ctx.me.id, personId]) enter(ctx, head.id, one);
      return talkAgain(ctx, head.id);
    },
    'talks.create'(ctx, { name, personIds, picture, sign, theme }) {
      needKind(ctx, 'crew');
      const check = new Check();
      const title = check.text('name', name, TEXT.roomName, { required: true });
      if (sign !== undefined) check.oneOf('sign', sign, keys(TALK_SIGNS));
      if (theme !== undefined) check.oneOf('theme', theme, keys(TALK_THEMES));
      check.done();
      const people = friendIds(ctx, personIds);
      if (people.length >= TALK.crewMembers) return overLimit('members', TALK.crewMembers);
      if (crewsOf(ctx, ctx.me.id) >= TALK.crewsPerPerson) return overLimit('talks', TALK.crewsPerPerson);
      // Making and leaving in circles: the same brake as for the evenings.
      const most = 4 * TALK.crewsPerPerson;
      ensureBelow(ctx, ctx.me.id, 'talk_new', DAY, 'talks', most);
      count(ctx, ctx.me.id, 'talk_new');
      const photo = picture === undefined || picture === null ? null : talkPhoto(ctx, picture);
      const head = ctx.db.put('talks', newHead(ctx, {
        id: newId(ctx), kind: 'crew', name: title, code: crewCode(ctx), sign: sign ?? null, theme: theme ?? TALK.firstTheme.crew, picture: photo,
      }));
      enter(ctx, head.id, ctx.me.id, { owner: true });
      say(ctx, head.id, ctx.me.id, { type: 'info', info: 'created', venueId: null });
      for (const id of people) {
        // Somebody who is in enough crews already: the rest goes on without them.
        if (crewsOf(ctx, id) >= TALK.crewsPerPerson) continue;
        enter(ctx, head.id, id);
        tellAdded(ctx, head.id, id, title);
      }
      greet(ctx, head.id);
      return talkAgain(ctx, head.id);
    },
    'talks.join'(ctx, { code }) {
      needKind(ctx, 'crew');
      guardCodes(ctx);
      const head = ctx.db.by('talks', 'code', cleanCode(String(code)))[0];
      if (!head) return wrongCode(ctx);
      if (ctx.db.get('roomMembers', memberId(head.id, ctx.me.id))) return talkAgain(ctx, head.id);
      const members = membersOf(ctx, head.id);
      const owner = members.find((member) => member.owner);
      // Whom the owner has shown the door only the owner brings back: a new link from somebody else is not enough.
      if ((owner && eitherBlocks(ctx, owner.personId, ctx.me.id)) || ctx.db.get('talkLeavers', memberId(head.id, ctx.me.id))?.by === 'owner') return wrongCode(ctx);
      if (members.length >= TALK.crewMembers) return fail('full', { left: 0 });
      if (crewsOf(ctx, ctx.me.id) >= TALK.crewsPerPerson) return overLimit('talks', TALK.crewsPerPerson);
      enter(ctx, head.id, ctx.me.id, { fromNo: head.lastNo, readNo: head.lastNo });
      say(ctx, head.id, ctx.me.id, { type: 'info', info: 'joined', venueId: null });
      return talkAgain(ctx, head.id);
    },
    'talks.update'(ctx, { talkId, name, picture, sign, theme }) {
      const place = openPlace(ctx, talkId);
      const { kind, head, room, mine } = place;
      const check = new Check();
      const title = name === undefined ? null : check.text('name', name, TEXT.roomName, { required: true });
      if (sign !== undefined) check.oneOf('sign', sign, keys(TALK_SIGNS));
      if (theme !== undefined) check.oneOf('theme', theme, keys(TALK_THEMES));
      check.done();
      if (kind === 'pair' && (title !== null || picture !== undefined || sign !== undefined)) return notAllowed('state');
      if (kind === 'evening' && sign !== undefined) return notAllowed('state');
      if (kind === 'evening' && (title !== null || picture !== undefined) && !mine.owner) return notAllowed('role');
      if (title !== null && title !== (room?.name ?? head.name)) {
        if (room) ctx.db.patch('rooms', room.id, { name: title });
        changeHead(ctx, talkId, room ? {} : { name: title });
        tellLook(ctx, talkId, 'renamed', title);
      }
      const look: Partial<TalkRow> = {};
      if (picture) look.picture = talkPhoto(ctx, picture);
      else if (picture === null && head.picture) look.picture = null;
      if (sign !== undefined && sign !== head.sign) look.sign = sign;
      if (Object.keys(look).length) {
        changeHead(ctx, talkId, look);
        tellLook(ctx, talkId, 'picture');
      }
      if (theme !== undefined && theme !== (head.theme ?? TALK.firstTheme[kind])) {
        changeHead(ctx, talkId, { theme });
        tellLook(ctx, talkId, 'theme');
      }
      return talkAgain(ctx, talkId);
    },
    'talks.setPrefs'(ctx, { talkId, mute, pinned, receipts, mentionsRing }) {
      const { mine } = myPlace(ctx, talkId);
      const check = new Check();
      if (mute !== undefined && mute !== null) check.oneOf('mute', mute, ['hour', 'morning', 'always']);
      for (const [key, value] of Object.entries({ pinned, receipts, mentionsRing })) if (value !== undefined) check.oneOf(key, value, [true, false]);
      check.done();
      const set: Partial<RoomMemberRow> = {};
      if (mute !== undefined) set.muted = mute === null ? null : { until: mute === 'always' ? null : iso(mute === 'hour' ? ctx.now + HOUR : morningAfter(ctx.now)) };
      if (pinned !== undefined) set.pinned = pinned;
      if (receipts !== undefined) set.receipts = receipts;
      if (mentionsRing !== undefined) set.mentionsRing = mentionsRing;
      if (pinned && !mine.pinned && ctx.db.by('roomMembers', 'personId', ctx.me.id).filter((row) => row.pinned).length >= TALK.pinnedPerPerson) {
        return overLimit('talks', TALK.pinnedPerPerson);
      }
      ctx.db.patch('roomMembers', mine.id, set);
      return talkAgain(ctx, talkId);
    },
    'talks.addPeople'(ctx, { talkId, personIds }) {
      const place = openPlace(ctx, talkId);
      const { kind, head, room, mine } = place;
      if (kind === 'pair') return notAllowed('state');
      const members = membersOf(ctx, talkId);
      const wanted = friendIds(ctx, personIds, new Set(members.map(({ personId }) => personId)));
      if (room && isRevealed(ctx, room)) return fail('expired', { at: room.revealAt });
      const owner = members.find((member) => member.owner);
      const people = wanted.filter((id) => {
        const left = ctx.db.get('talkLeavers', memberId(talkId, id));
        if (left && !(left.by === 'owner' && mine.owner)) return false;
        return !(owner && eitherBlocks(ctx, owner.personId, id)) && (kind !== 'crew' || crewsOf(ctx, id) < TALK.crewsPerPerson);
      });
      const most = kind === 'crew' ? TALK.crewMembers : ROOM.members;
      if (members.length + people.length > most) return fail('full', { left: most - members.length });
      // Into a crew one comes from now on, an evening shows everything.
      const { lastNo } = head;
      for (const id of people) {
        enter(ctx, talkId, id, kind === 'crew' ? { fromNo: lastNo, readNo: lastNo } : { readNo: lastNo });
        say(ctx, talkId, ctx.me.id, { type: 'info', info: 'added', venueId: null, personId: id });
        tellAdded(ctx, talkId, id, room?.name ?? head.name);
      }
      return talkAgain(ctx, talkId);
    },
    'talks.removePerson'(ctx, { talkId, personId }) {
      const place = myPlace(ctx, talkId);
      if (!place.mine.owner) return notAllowed('role');
      if (personId === ctx.me.id) return invalid('personId', 'unknown');
      // Asked again after a lost answer: the person is out, which is what was wanted.
      if (ctx.db.get('roomMembers', memberId(talkId, personId))) {
        leaveRoom(ctx, talkId, personId, ctx.me.id);
        renew(ctx, place);
      } else if (shutOut(ctx, talkId, personId)) renew(ctx, place);
      return talkAgain(ctx, talkId);
    },
    'talks.renewCode'(ctx, { talkId }) {
      const place = openPlace(ctx, talkId);
      if (!place.mine.owner) return notAllowed('role');
      if (place.kind === 'pair' || (place.room && isRevealed(ctx, place.room))) return notAllowed('state');
      renew(ctx, place);
      return talkAgain(ctx, talkId);
    },
    'talks.leave'(ctx, { talkId }) {
      const mine = ctx.db.get('roomMembers', memberId(talkId, ctx.me.id));
      const head = mine && headOf(ctx, talkId);
      if (!mine || !head) return { ok: true };
      if (head.kind !== 'pair') {
        leaveRoom(ctx, talkId, ctx.me.id);
        return { ok: true };
      }
      // Works also when one of the two blocks the other: clearing my side tells nobody anything.
      keepSample(ctx, talkId);
      const { lastNo } = head;
      ctx.db.patch('roomMembers', mine.id, { fromNo: lastNo, readNo: lastNo, pinned: false });
      dropEntries(ctx, talkId, ctx.me.id);
      // What neither of the two can see any more has no reason to be kept.
      const unseen = Math.min(...membersOf(ctx, talkId).map((member) => member.fromNo ?? 0));
      for (const row of ctx.db.by('roomMessages', 'roomId', talkId)) if (row.no <= unseen) ctx.db.remove('roomMessages', row.id);
      return { ok: true };
    },
    'talks.markRead'(ctx, { talkId }) {
      const place = myPlace(ctx, talkId);
      readTo(ctx, place, place.head.lastNo);
      readEntries(ctx, talkId, ctx.me.id);
      return { ok: true };
    },

    'talks.send'(ctx, { talkId, content: draft, replyTo, effect, mentions }) {
      // The key of the call is remembered for a day, a phone without a connection may come back later.
      const inside = myPlace(ctx, talkId);
      const sent = ctx.onceKey === null ? undefined : ctx.db.by('roomMessages', 'roomId', talkId).find((row) => row.personId === ctx.me.id && row.key === ctx.onceKey);
      if (sent) return messageView(ctx, inside.mine, sent);
      const place = openPlace(ctx, talkId);
      if (effect !== undefined && effect !== null && !keys(TALK_EFFECTS).includes(effect)) return invalid('effect', 'unknown');
      ensurePace(ctx, talkId);
      const answered = replyTo === undefined || replyTo === null ? null : messageIn(ctx, place, replyTo);
      const content = contentFrom(ctx, place, draft);
      const words = content.type === 'text' || content.type === 'photo' ? (content.text ?? '') : '';
      return messageView(ctx, place.mine, post(ctx, place, content, { replyId: answered?.id ?? null, effect: effect ?? null, mentions: mentionsFor(ctx, place, words, mentions) }));
    },
    'talks.forward'(ctx, { talkId, messageId, to }) {
      const row = messageIn(ctx, myPlace(ctx, talkId), messageId);
      if (!Array.isArray(to) || to.some((id) => typeof id !== 'string')) return invalid('to', 'format');
      const talkIds = uniq(to);
      if (!talkIds.length) return invalid('to', 'required');
      if (talkIds.length > TALK.forwardTo) return invalid('to', 'too_big');
      const content = copyOf(ctx, row);
      const places = talkIds.map((id) => openPlace(ctx, id));
      const what = content.type === 'photo' ? 'talk_photo' : content.type === 'voice' ? 'talk_voice' : null;
      if (what) needFlag(ctx, 'room_photos');
      for (const place of places) {
        ensurePace(ctx, place.id);
        if (what) {
          ensureBelow(ctx, ctx.me.id, what, DAY, what === 'talk_photo' ? 'photos' : 'messages', what === 'talk_photo' ? TALK.photosPerDay : TALK.voicesPerDay);
          count(ctx, ctx.me.id, what);
        }
        post(ctx, place, content, { forwarded: true });
      }
      return { talkIds };
    },
    'talks.edit'(ctx, { talkId, messageId, text, mentions }) {
      const place = openPlace(ctx, talkId);
      const row = messageIn(ctx, place, messageId);
      const { content } = row;
      if (row.personId !== ctx.me.id) return notFound();
      if (content.type !== 'text' && content.type !== 'photo') return notAllowed('state');
      if (ms(row.at) + TALK.editMin * MINUTE < ctx.now) return fail('conflict', { reason: 'too_late', id: row.id });
      const check = new Check();
      const words = check.text('text', text, content.type === 'text' ? TEXT.message : TEXT.caption, { required: content.type === 'text' });
      check.done();
      const called = mentionsFor(ctx, place, words, mentions);
      if (words === (content.text ?? '') && JSON.stringify(called) === JSON.stringify(row.mentions ?? [])) return messageView(ctx, place.mine, row);
      const now: MessageContent = content.type === 'text' ? { type: 'text', text: words } : { ...content, text: words || null };
      const edited = change(ctx, row, { content: now, mentions: called, editedAt: ctx.at });
      reword(ctx, edited);
      return messageView(ctx, place.mine, edited);
    },
    'talks.removeMessage'(ctx, { talkId, messageId }) {
      const row = ctx.db.get('roomMessages', messageId);
      if (row && row.roomId === talkId && row.personId === ctx.me.id) wipe(ctx, row, 'author');
      return { ok: true };
    },
    'talks.react'(ctx, { talkId, messageId, key }) {
      const place = openPlace(ctx, talkId);
      if (key !== null && !keys(REACTIONS).includes(key)) return invalid('key', 'unknown');
      const row = messageIn(ctx, place, messageId);
      const reactions = row.reactions ?? [];
      if ((reactions.find(({ personId }) => personId === ctx.me.id)?.key ?? null) === key) return messageView(ctx, place.mine, row);
      const others = reactions.filter(({ personId }) => personId !== ctx.me.id);
      return messageView(ctx, place.mine, change(ctx, row, { reactions: key === null ? others : [...others, { personId: ctx.me.id, key }] }));
    },
    'talks.pin'(ctx, { talkId, messageId }) {
      const place = openPlace(ctx, talkId);
      const pinId = messageId === null ? null : messageIn(ctx, place, messageId).id;
      if (pinId !== place.head.pinId) {
        changeHead(ctx, talkId, { pinId });
        if (pinId !== null) say(ctx, talkId, ctx.me.id, { type: 'info', info: 'pinned', venueId: null });
      }
      return talkAgain(ctx, talkId);
    },
    'talks.votePoll'(ctx, { talkId, messageId, optionIds }) {
      const place = openPlace(ctx, talkId);
      const row = messageIn(ctx, place, messageId);
      const { content } = row;
      if (content.type !== 'poll') return notFound();
      if (content.closedAt !== null) return notAllowed('state');
      if (!Array.isArray(optionIds)) return invalid('optionIds', 'format');
      const chosen = content.options.map(({ id }) => id).filter((id) => optionIds.includes(id));
      if (chosen.length !== uniq(optionIds).length) return invalid('optionIds', 'unknown');
      if (!content.many && chosen.length > 1) return invalid('optionIds', 'too_big');
      const mine = content.votes.find(({ personId }) => personId === ctx.me.id)?.optionIds ?? [];
      if (mine.join() === chosen.join()) return messageView(ctx, place.mine, row);
      const vote = { personId: ctx.me.id, optionIds: chosen };
      const others = content.votes.filter(({ personId }) => personId !== ctx.me.id);
      // Whoever keeps one of the answers keeps the place beside it: faces do not jump when somebody adds a second one.
      const votes = mine.some((id) => chosen.includes(id)) ? content.votes.map((one) => (one.personId === ctx.me.id ? vote : one)) : chosen.length ? [...others, vote] : others;
      const voted = change(ctx, row, { content: { ...content, votes } });
      if (chosen.length) voteAlong(ctx, voted);
      return messageView(ctx, place.mine, voted);
    },
    'talks.closePoll'(ctx, { talkId, messageId }) {
      const place = openPlace(ctx, talkId);
      const row = messageIn(ctx, place, messageId);
      const { content } = row;
      if (content.type !== 'poll') return notFound();
      if (row.personId !== ctx.me.id && !place.mine.owner) return notAllowed('role');
      if (content.closedAt !== null) return messageView(ctx, place.mine, row);
      return messageView(ctx, place.mine, change(ctx, row, { content: { ...content, closedAt: ctx.at } }));
    },
    'talks.setEta'(ctx, { talkId, messageId, arriveAt }) {
      const place = openPlace(ctx, talkId);
      const row = messageIn(ctx, place, messageId);
      const { content } = row;
      if (content.type !== 'eta' || row.personId !== ctx.me.id) return notFound();
      if (arriveAt === null) {
        if (content.arrivedAt !== null) return messageView(ctx, place.mine, row);
        const there = change(ctx, row, { content: { ...content, arrivedAt: ctx.at } });
        announce(ctx, there);
        enliven(ctx, there);
        return messageView(ctx, place.mine, there);
      }
      if (content.arrivedAt !== null) return notAllowed('state');
      const check = new Check();
      checkArrival(ctx, check, 'arriveAt', arriveAt);
      check.done();
      const moment = iso(ms(arriveAt));
      if (moment === content.arriveAt) return messageView(ctx, place.mine, row);
      const moved = change(ctx, row, { content: { ...content, arriveAt: moment, moved: true } });
      reword(ctx, moved);
      return messageView(ctx, place.mine, moved);
    },
  }),
};

/** A repeated key gives the conversation or the message as it is now: words taken back must not come back with it. */
export const AGAIN: Partial<Record<MethodName, (ctx: UserCtx, id: Id) => unknown>> = {
  'talks.create': talkAgain,
  'talks.renewCode': talkAgain,
  'talks.send': (ctx, id) => {
    const row = ctx.db.get('roomMessages', id) ?? notFound();
    return messageView(ctx, myPlace(ctx, row.roomId).mine, row);
  },
};

/** The next eight in the morning. */
function morningAfter(now: number): number {
  const today = instant(dateOf(now), TALK.morning);
  return today > now ? today : instant(addDays(dateOf(now), 1), TALK.morning);
}
/** The old link stops working. */
function renew(ctx: Ctx, { id, room }: Place): void {
  if (room) ctx.db.patch('rooms', id, { code: newCode(ctx, 8, (code) => ctx.db.by('rooms', 'code', code).length > 0) });
  else changeHead(ctx, id, { code: crewCode(ctx) });
}
