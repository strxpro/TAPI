/**
 * The sample friends live: they read, write, react and answer what was sent, a few times and never first. Only in the demo,
 * only when somebody uses `talks.*`, always as people marked `demo`. What they will do waits in the table `acts`; time
 * carries it out (`clock.ts`), so it also happens when the app was closed, at the moment it was meant for.
 */
import type { Id, Iso } from '../../contract';
import { newId, plain, type Ctx, type UserCtx } from '../context';
import type { ActRow, MessageContent, PersonRow, RoomMessageRow } from '../schema';
import { HOUR, iso, ms } from '../time';
import { areFriends, eitherBlocks } from './friends';
import { FEELS, LINES, STICKER_FOR, TOPIC_OF_STICKER, castOf, topicOf, type Key, type Topic } from './life.lines';
import { visitsOf } from './people';
import { change, headOf, memberId, membersOf, say } from './rooms';
import { announce, isSaid } from './talks';
import { isPublic } from './venues';

/** In one conversation within `HOURS`: more would be chatter, and nobody asked for that. */
const HOURS = 6;
const SAYS = 5;
const REACTIONS = 8;

const between = (ctx: Ctx, from: number, to: number): number => from + ((ctx.random(1)[0] ?? 0) / 256) * (to - from);
const pick = <T>(ctx: Ctx, list: readonly T[]): T | undefined => list[Math.floor(between(ctx, 0, list.length))];
const chance = (ctx: Ctx, part: number): boolean => between(ctx, 0, 1) < part;

/** Sample friends in the conversation who know me and whom nobody blocks. */
function friendsIn(ctx: UserCtx, talkId: Id): PersonRow[] {
  if (ctx.me.demo) return [];
  return membersOf(ctx, talkId).flatMap(({ personId }) => {
    const person = ctx.db.get('people', personId);
    return person?.demo && castOf(person.id) && !eitherBlocks(ctx, ctx.me.id, person.id) ? [person] : [];
  });
}

const lately = (ctx: Ctx, talkId: Id, what: ActRow['act']['do']): number =>
  ctx.db.by('acts', 'roomId', talkId).filter((row) => row.act.do === what && ms(row.at) > ctx.now - HOURS * HOUR).length;

const plan = (ctx: Ctx, roomId: Id, personId: Id, messageId: Id | null, act: ActRow['act'], inMs: number, fromMs: number | null = null): ActRow =>
  ctx.db.put('acts', { id: newId(ctx), roomId, personId, messageId, act, at: iso(ctx.now + inMs), from: fromMs === null ? null : iso(ctx.now + fromMs), done: false });

/** A line of this person that has not been said here yet. None left: they stay silent. */
function lineFor(ctx: Ctx, talkId: Id, who: Key, topic: Topic): MessageContent | null {
  const said = new Set(ctx.db.by('roomMessages', 'roomId', talkId).flatMap(({ content }) => (content.type === 'text' ? [content.text] : [])));
  const text = pick(ctx, (LINES[topic]?.[who] ?? []).filter((line) => !said.has(line)));
  return text === undefined ? null : { type: 'text', text };
}

/** Somewhere they have really been and nobody has mentioned here yet. */
function placeFor(ctx: Ctx, talkId: Id, personId: Id): MessageContent | null {
  const named = new Set(ctx.db.by('roomMessages', 'roomId', talkId).flatMap(({ content }) => (content.type === 'venue' ? [content.venueId] : [])));
  const known = visitsOf(ctx, personId).map(({ venueId }) => venueId).filter((id) => {
    const venue = ctx.db.get('venues', id);
    return venue && isPublic(venue) && !named.has(id);
  });
  const venueId = pick(ctx, known);
  return venueId === undefined ? null : { type: 'venue', venueId };
}

function topicFor(ctx: Ctx, { content }: RoomMessageRow, person: PersonRow): Topic | null {
  switch (content.type) {
    case 'text': return topicOf(plain(content.text));
    case 'venue': return visitsOf(ctx, person.id).some(({ venueId }) => venueId === content.venueId) ? 'known' : 'unknown';
    case 'eta': return content.arrivedAt === null ? 'eta' : 'arrived';
    case 'here': return content.venueId === null ? 'point' : 'here';
    case 'sticker': return content.key ? TOPIC_OF_STICKER[content.key] : 'agree';
    case 'draw': return content.winner === person.id ? 'won' : 'drawn';
    case 'event': case 'offer': case 'booking': return 'plan';
    case 'info': case 'removed': return null;
    default: return content.type;
  }
}

/** Who feels spoken to: the one I call by name, the one I answer, the one who has just won, anybody. */
function whoAnswers(ctx: Ctx, friends: PersonRow[], { content, mentions, replyId }: RoomMessageRow): PersonRow | undefined {
  const called = new Set([...(mentions ?? []).map(({ personId }) => personId), ctx.db.get('roomMessages', replyId ?? '')?.personId, content.type === 'draw' ? content.winner : null]);
  return friends.find(({ id }) => called.has(id)) ?? pick(ctx, friends);
}

/** After something of mine: everybody reads it, one answers, somebody may react. */
export function enliven(ctx: UserCtx, message: RoomMessageRow): void {
  const talkId = message.roomId;
  const friends = friendsIn(ctx, talkId);
  const speaker = whoAnswers(ctx, friends, message);
  if (!speaker) return;
  const isPoll = message.content.type === 'poll';
  // I am still writing: whoever was about to answer the message before answers this one.
  for (const row of ctx.db.by('acts', 'roomId', talkId)) if (!row.done && row.act.do === 'say') ctx.db.remove('acts', row.id);
  const soon = between(ctx, 2_000, 5_000);
  for (const { id } of friends) plan(ctx, talkId, id, message.id, { do: 'read' }, id === speaker.id ? soon : between(ctx, 3_000, 25_000));
  if (isPoll) [speaker, ...friends.filter(({ id }) => id !== speaker.id)].forEach(({ id }, n) => plan(ctx, talkId, id, message.id, { do: 'vote' }, soon + n * 4_000 + between(ctx, 1_000, 4_000)));

  const who = castOf(speaker.id);
  const topic = topicFor(ctx, message, speaker);
  if (!who || !topic) return;
  const sticker = STICKER_FOR[topic];
  const answer = lately(ctx, talkId, 'say') >= SAYS ? null
    : sticker && (!LINES[topic] || chance(ctx, 0.25)) ? { type: 'sticker' as const, key: sticker, venueId: null } : lineFor(ctx, talkId, who, topic);
  const feeling = pick(ctx, FEELS[topic] ?? []);
  const wordless = answer === null;
  if (feeling && (wordless || chance(ctx, 0.5)) && lately(ctx, talkId, 'react') < REACTIONS) {
    const others = friends.filter(({ id }) => id !== speaker.id);
    const fan = wordless || !others.length ? speaker : (pick(ctx, others) ?? speaker);
    plan(ctx, talkId, fan.id, message.id, { do: 'react', key: feeling }, (fan.id === speaker.id ? soon : 6_000) + between(ctx, 800, 3_000));
  }
  if (answer === null) return;
  const place = topic === 'where' ? placeFor(ctx, talkId, speaker.id) : null;
  // First the vote, then the word about it.
  let from = soon + between(ctx, 700, 2_000) + (isPoll ? 4_000 : 0);
  for (const content of place ? [place, answer] : [answer]) {
    // About as long as it takes to type it, up to what one would still wait for.
    const until = from + (content.type === 'text' ? Math.min(5_500, 1_400 + content.text.length * 55) : 1_800);
    plan(ctx, talkId, speaker.id, message.id, { do: 'say', content }, until, from);
    from = until + 700;
  }
}

/** I have voted: one who has not yet does so too. */
export function voteAlong(ctx: UserCtx, message: RoomMessageRow): void {
  const { content, roomId } = message;
  if (content.type !== 'poll') return;
  const waiting = new Set(ctx.db.by('acts', 'roomId', roomId).filter((row) => !row.done && row.messageId === message.id && row.act.do === 'vote').map(({ personId }) => personId));
  const next = friendsIn(ctx, roomId).find(({ id }) => !waiting.has(id) && !content.votes.some(({ personId }) => personId === id));
  if (next) plan(ctx, roomId, next.id, message.id, { do: 'vote' }, between(ctx, 3_000, 8_000));
}

/** A new crew: one of those who were brought says something. */
export function greet(ctx: UserCtx, talkId: Id): void {
  const friends = friendsIn(ctx, talkId);
  const first = pick(ctx, friends);
  const who = first && castOf(first.id);
  const content = who ? lineFor(ctx, talkId, who, 'crew') : null;
  if (first && content) plan(ctx, talkId, first.id, null, { do: 'say', content }, between(ctx, 6_000, 9_000), 3_500);
}

/* ─── carrying it out ─── */

/** May this person still do it, or has something happened in between: gone, blocked, not a friend any more, or it is them who holds the phone. */
function stillThere(ctx: Ctx, { roomId, personId }: ActRow): boolean {
  if (ctx.me?.id === personId || !ctx.db.get('roomMembers', memberId(roomId, personId))) return false;
  const others = membersOf(ctx, roomId).filter((one) => one.personId !== personId);
  if (headOf(ctx, roomId)?.kind !== 'pair') return others.length > 0;
  return others.every((one) => areFriends(ctx, one.personId, personId) && !eitherBlocks(ctx, one.personId, personId));
}

function vote(ctx: Ctx, message: RoomMessageRow, personId: Id): void {
  const { content } = message;
  if (content.type !== 'poll' || content.closedAt !== null || content.votes.some((one) => one.personId === personId)) return;
  const been = new Set(visitsOf(ctx, personId).map(({ venueId }) => venueId));
  const liked = content.options.filter(({ venueId }) => venueId !== null && been.has(venueId));
  const first = pick(ctx, liked.length ? liked : content.options);
  if (!first) return;
  const second = content.many && chance(ctx, 0.35) ? content.options.find(({ id }) => id !== first.id) : undefined;
  const optionIds = content.options.map(({ id }) => id).filter((id) => id === first.id || id === second?.id);
  change(ctx, message, { content: { ...content, votes: [...content.votes, { personId, optionIds }] } });
}

function perform(ctx: Ctx, row: ActRow): void {
  const { roomId, personId, act } = row;
  const message = row.messageId === null ? undefined : ctx.db.get('roomMessages', row.messageId);
  if (row.messageId !== null && (!message || !isSaid(message))) return;
  const member = ctx.db.get('roomMembers', memberId(roomId, personId));
  const seen = act.do === 'say' ? (headOf(ctx, roomId)?.lastNo ?? 0) : (message?.no ?? 0);
  if (member && member.readNo < seen) ctx.db.patch('roomMembers', member.id, { readNo: seen });
  if (act.do === 'react' && message && !(message.reactions ?? []).some((one) => one.personId === personId)) {
    change(ctx, message, { reactions: [...(message.reactions ?? []), { personId, key: act.key }] });
  }
  if (act.do === 'vote' && message) vote(ctx, message, personId);
  if (act.do === 'say') {
    // Somebody has written in between: then it is said what this answers.
    const late = message !== undefined && seen > message.no && ctx.db.by('roomMessages', 'roomId', roomId).some((one) => one.no > message.no && one.personId !== personId && isSaid(one));
    announce(ctx, say(ctx, roomId, personId, act.content, null, { replyId: late ? message.id : null, effect: null, mentions: [] }));
  }
}

export function tendLife(ctx: Ctx): void {
  const rows = ctx.db.all('acts');
  if (!rows.length) return;
  const old: Iso = iso(ctx.now - HOURS * HOUR);
  for (const row of rows.filter(({ done, at }) => done && at < old)) ctx.db.remove('acts', row.id);
  const due = rows.filter(({ done, at }) => !done && at <= ctx.at).sort((a, b) => (a.at < b.at ? -1 : 1));
  for (const row of due) {
    // It happens at its own moment, also when nobody has asked for an hour.
    const then: Ctx = { ...ctx, at: row.at, now: ms(row.at) };
    if (!stillThere(then, row)) {
      ctx.db.remove('acts', row.id);
      continue;
    }
    ctx.db.patch('acts', row.id, { done: true });
    // This runs before every answer of the demo: one act that fails must not take the whole app with it.
    try {
      perform(then, row);
    } catch (error) {
      console.error(`demo: act ${row.id}`, error);
    }
  }
}
