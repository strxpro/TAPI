/**
 * The logic of one conversation without React, timers or the network: what comes in, what I have written and what is
 * drawn. Everything here is a plain function, so every rule has a test in `talk.test.ts`. The clock, the queue and the
 * polling are in `talks.ts`, the hook is in `useTalk.ts`, the guide for screens is docs/CZAT.md.
 */
import type {
  BookingRef, EventRef, OfferRef, Locale,
  ApiError, DateKey, Id, Iso, LatLng, NewPhoto, NewVoice, Page, Person, PlanCard, ReactionKey, StickerKey, Talk, TalkContent, TalkDraft, TalkEffect,
  TalkMention, TalkMessage, TalkPollOption, TalkPollTopic, TalkQuote, TalkReaction, TalkSync, VenueRef,
} from './contract';

/* ═════════════════════════════════════════════════════════════ what I have written ═══ */

/**
 * What a screen hands over. It carries what the bubble needs at once (the whole place, not only its id), because the
 * bubble stands there before the server has heard of it, also without a connection.
 */
export type LocalDraft =
  | { type: 'text'; text: string }
  /** `file` from the camera or the library. */
  | { type: 'photo'; file: Blob; width: number; height: number; text?: string }
  | { type: 'voice'; file: Blob; seconds: number; wave: number[] }
  | { type: 'venue'; venue: VenueRef }
  | { type: 'plan'; plan: PlanCard }
  | { type: 'poll'; topic: TalkPollTopic; question?: string; many: boolean; options: LocalOption[] }
  | { type: 'eta'; arriveAt: Iso; venue?: VenueRef }
  | { type: 'here'; venue: VenueRef }
  | { type: 'here'; point: LatLng }
  | { type: 'sticker'; key: StickerKey }
  | { type: 'sticker'; venue: VenueRef }
  | { type: 'draw'; venues: VenueRef[] }
  | { type: 'draw'; people: Person[] }
  | { type: 'event'; event: EventRef }
  | { type: 'offer'; offer: OfferRef }
  /** One of mine, so its `id` is there. */
  | { type: 'booking'; booking: BookingRef & { id: Id } };
export type LocalOption = { text: string } | { venue: VenueRef } | { at: Iso };

export interface SendMore {
  /** The message it answers. */
  replyTo?: TalkMessage | null;
  effect?: TalkEffect | null;
  mentions?: TalkMention[];
}

export interface Outgoing {
  /** The `onceKey` of the call and the `key` of the message: one for all tries, so nothing is ever sent twice. */
  key: string;
  talkId: Id;
  /** By the clock of the server. */
  at: Iso;
  draft: LocalDraft;
  reply: TalkQuote | null;
  effect: TalkEffect | null;
  mentions: TalkMention[];
  state: 'waiting' | 'failed';
  error: ApiError | null;
  /** The file is already there: another try does not send it again. */
  photo: NewPhoto | null;
  voice: NewVoice | null;
  /** An address of the file inside this phone, for `<img src>` and `<audio src>`. */
  file: string | null;
  /** What the server answered. Shown until the list itself brings it. */
  message: TalkMessage | null;
}

/** For `talks.send`. `null` = the file has to go first. */
export function draftOf({ draft, photo, voice }: Pick<Outgoing, 'draft' | 'photo' | 'voice'>): TalkDraft | null {
  switch (draft.type) {
    case 'text':
      return { type: 'text', text: draft.text };
    case 'photo':
      return photo && { type: 'photo', photo, ...(draft.text ? { text: draft.text } : {}) };
    case 'voice':
      return voice && { type: 'voice', voice };
    case 'venue':
      return { type: 'venue', venueId: draft.venue.id };
    case 'plan':
      return { type: 'plan', planId: draft.plan.id };
    case 'poll':
      return {
        type: 'poll', topic: draft.topic, many: draft.many, ...(draft.question === undefined ? {} : { question: draft.question }),
        options: draft.options.map((one) => ('venue' in one ? { venueId: one.venue.id } : one)),
      };
    case 'eta':
      return { type: 'eta', arriveAt: draft.arriveAt, ...(draft.venue ? { venueId: draft.venue.id } : {}) };
    case 'here':
      return 'venue' in draft ? { type: 'here', venueId: draft.venue.id } : { type: 'here', point: draft.point };
    case 'sticker':
      return 'venue' in draft ? { type: 'sticker', venueId: draft.venue.id } : { type: 'sticker', key: draft.key };
    case 'draw':
      return 'venues' in draft ? { type: 'draw', venueIds: draft.venues.map(({ id }) => id) } : { type: 'draw', personIds: draft.people.map(({ id }) => id) };
    case 'event':
      return { type: 'event', eventId: draft.event.id };
    case 'offer':
      return { type: 'offer', offerId: draft.offer.id };
    case 'booking':
      return { type: 'booking', bookingId: draft.booking.id };
  }
}

function contentOf({ draft, photo, voice, key, at }: Outgoing): TalkContent {
  switch (draft.type) {
    case 'text':
      return { type: 'text', text: draft.text };
    case 'photo': {
      const picture = photo ?? { ref: '', width: draft.width, height: draft.height, color: '#808080', focal: { x: 0.5, y: 0.5 } };
      return { type: 'photo', photo: { id: key, ...picture }, text: draft.text || null };
    }
    case 'voice':
      return { type: 'voice', voice: voice ?? { ref: '', seconds: draft.seconds, wave: draft.wave } };
    case 'venue':
      return { type: 'venue', venue: draft.venue };
    case 'plan':
      return { type: 'plan', plan: draft.plan };
    case 'poll':
      return {
        type: 'poll',
        poll: {
          topic: draft.topic, question: draft.question ?? null, many: draft.many, voters: 0, closedAt: null, canClose: false,
          options: draft.options.map((one, i): TalkPollOption => ({
            id: String(i), text: 'text' in one ? one.text : null, venue: 'venue' in one ? one.venue : null, at: 'at' in one ? one.at : null, votes: [], mine: false,
          })),
        },
      };
    case 'eta':
      return { type: 'eta', eta: { arriveAt: draft.arriveAt, moved: false, arrivedAt: null, venue: draft.venue ?? null } };
    case 'here':
      return { type: 'here', here: { venue: 'venue' in draft ? draft.venue : null, point: 'point' in draft ? draft.point : null, until: at } };
    case 'sticker':
      return { type: 'sticker', sticker: { key: 'key' in draft ? draft.key : null, venue: 'venue' in draft ? draft.venue : null } };
    case 'draw':
      return {
        type: 'draw',
        draw: 'venues' in draft
          ? { what: 'venues', winner: null, pool: draft.venues.map((venue) => ({ id: venue.id, name: venue.name, venue, person: null })) }
          : { what: 'people', winner: null, pool: draft.people.map((person) => ({ id: person.id, name: person.name, venue: null, person })) },
      };
    default:
      return draft;
  }
}

/** The bubble drawn at once. Its `no` is behind everything that has a number. */
export const messageOf = (out: Outgoing, me: Person): TalkMessage => ({
  id: out.key, no: Number.MAX_SAFE_INTEGER, at: out.at, author: me, me: true, key: out.key, content: contentOf(out),
  reply: out.reply, reactions: [], effect: out.effect, mentions: out.mentions, editedAt: null,
});

/* ═══════════════════════════════════════════════════════════════════ small things ═══ */

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

const QUOTE_LENGTH = 120;
/** The words in a message, without any of ours. `null` = it has none (a recording, a sticker, a point). A title comes in the language of the reader. */
export function wordsOf(content: TalkContent, locale: Locale = 'pl'): string | null {
  const text = content.type === 'text' || content.type === 'photo' || content.type === 'moment' ? content.text
    : content.type === 'venue' ? content.venue.name
    : content.type === 'plan' ? content.plan.name
    : content.type === 'poll' ? content.poll.question
    : content.type === 'here' ? (content.here.venue?.name ?? null)
    : content.type === 'event' ? content.event.title[locale] || content.event.title.pl
    : content.type === 'offer' ? content.offer.title[locale] || content.offer.title.pl
    : content.type === 'booking' ? content.booking.venue.name
    : null;
  if (!text) return null;
  const letters = [...text.replace(/\s+/g, ' ').trim()];
  return letters.length > QUOTE_LENGTH ? `${letters.slice(0, QUOTE_LENGTH - 1).join('').trimEnd()}…` : letters.join('');
}

/**
 * May this message go to another conversation (`talks.forward`)? Words and cards of things everybody may see. A photo and a
 * recording only my own: somebody else's was meant for these people. A booking, a poll and „Jestem tu” belong here.
 */
export function canForward({ content, me }: Pick<TalkMessage, 'content' | 'me'>): boolean {
  switch (content.type) {
    case 'text': case 'venue': case 'event': return true;
    case 'offer': return content.offer.live;
    case 'plan': return me || content.plan.shareCode !== null;
    case 'sticker': return content.sticker.key !== null;
    case 'photo': case 'voice': return me;
    default: return false;
  }
}

export const quoteOf = ({ id, author, content }: TalkMessage): TalkQuote =>
  ({ id, author, type: content.type, text: wordsOf(content), photo: content.type === 'photo' ? content.photo : null });

/** Reactions as they stand under a bubble: one entry for a key, the most frequent first, the older one before a newer one. */
export function tally(reactions: readonly TalkReaction[]): { key: ReactionKey; count: number; mine: boolean; names: string[] }[] {
  const groups = new Map<ReactionKey, { key: ReactionKey; count: number; mine: boolean; names: string[] }>();
  for (const { key, me, name } of reactions) {
    const group = groups.get(key) ?? { key, count: 0, mine: false, names: [] };
    group.count++;
    group.mine ||= me;
    group.names.push(name);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

/** The text cut into plain parts and mentions, for drawing. Longer names first, so „@Ola Nowak” is not read as „@Ola”. */
export function mentionsIn(text: string, mentions: readonly TalkMention[]): { text: string; personId: Id | null }[] {
  const names = [...mentions].filter(({ name }) => name).sort((a, b) => b.name.length - a.name.length);
  const parts: { text: string; personId: Id | null }[] = [];
  let plain = '';
  for (let i = 0; i < text.length;) {
    const found = text[i] === '@' && !/[\p{L}\p{N}]/u.test(text[i - 1] ?? '')
      ? names.find(({ name }) => text.startsWith(name, i + 1) && !/[\p{L}\p{N}]/u.test(text[i + 1 + name.length] ?? '')) : undefined;
    if (!found) {
      plain += text[i++];
      continue;
    }
    if (plain) parts.push({ text: plain, personId: null });
    plain = '';
    parts.push({ text: `@${found.name}`, personId: found.personId });
    i += 1 + found.name.length;
  }
  if (plain) parts.push({ text: plain, personId: null });
  return parts;
}

/* ═════════════════════════════════════════════════════════════════ what comes in ═══ */

export interface TalkState {
  talk: Talk | null;
  /** Oldest first, without holes from the first one to the newest. */
  messages: readonly TalkMessage[];
  /** Changed since the start, but older than the first one above: somebody put a heart far up. They wait for their page. */
  aside: readonly TalkMessage[];
  /** For the next `talks.sync`. `null` = never asked. */
  cursor: string | null;
  /** For `talks.messages`. */
  older: string | null;
  reads: TalkSync['reads'];
  doing: TalkSync['doing'];
  readTo: number;
}
export const NOTHING: TalkState = { talk: null, messages: [], aside: [], cursor: null, older: null, reads: [], doing: [], readTo: 0 };

/** Something to feel or to animate. Each comes once, only while the conversation is open. Nothing here is needed to draw the list. */
export type TalkEvent =
  /** Somebody else wrote. Not for `info` lines. */
  | { type: 'came'; message: TalkMessage }
  /** Mine is on the server. */
  | { type: 'sent'; message: TalkMessage }
  /** `null` = the person closed the sheet that asked them to sign in or to accept the terms. */
  | { type: 'failed'; key: string; error: ApiError | null }
  /** Play it. My own at the moment of sending; after opening only the newest of the unread. */
  | { type: 'effect'; effect: TalkEffect; message: TalkMessage }
  /** Somebody else reacted. */
  | { type: 'reaction'; message: TalkMessage; reaction: TalkReaction }
  /** The result has just come: let it spin and stop on `winner`. */
  | { type: 'draw'; message: TalkMessage }
  | { type: 'pollClosed'; message: TalkMessage }
  /** Somebody else said „jestem”. */
  | { type: 'arrived'; message: TalkMessage }
  /** I am not in this conversation any more, or it is gone. */
  | { type: 'gone' };

const byNo = (a: TalkMessage, b: TalkMessage): number => a.no - b.no;

/** `next` wins over what we have. Rows that did not change stay the same objects. */
function join(have: readonly TalkMessage[], next: readonly TalkMessage[]): readonly TalkMessage[] {
  if (!next.length) return have;
  const fresh = new Map(next.map((one) => [one.id, one]));
  const merged = have.map((one) => {
    const newer = fresh.get(one.id);
    fresh.delete(one.id);
    return newer ?? one;
  });
  return fresh.size ? [...merged, ...fresh.values()].sort(byNo) : merged;
}

function changesIn(before: TalkMessage, now: TalkMessage): TalkEvent[] {
  const events: TalkEvent[] = [];
  for (const reaction of now.reactions) {
    if (!reaction.me && !before.reactions.some((old) => old.personId === reaction.personId && old.key === reaction.key)) events.push({ type: 'reaction', message: now, reaction });
  }
  const [was, is] = [before.content, now.content];
  if (was.type === 'poll' && is.type === 'poll' && !was.poll.closedAt && is.poll.closedAt) events.push({ type: 'pollClosed', message: now });
  if (was.type === 'eta' && is.type === 'eta' && !was.eta.arrivedAt && is.eta.arrivedAt && !now.me) events.push({ type: 'arrived', message: now });
  return events;
}

/**
 * One answer of `talks.sync` on top of what we have. `back`: the person has just opened the conversation or come back to
 * it. Ten messages from before do not buzz ten times, but the newest effect and the newest draw are worth seeing.
 */
export function take(state: TalkState, sync: TalkSync, back = false): { state: TalkState; events: TalkEvent[] } {
  const known = new Map(state.messages.map((one) => [one.id, one]));
  const newest = state.messages.at(-1)?.no ?? 0;
  const incoming = [...sync.messages].sort(byNo);
  const oldest = sync.fresh || state.older === null ? 0 : (state.messages[0]?.no ?? 0);

  const events: TalkEvent[] = [];
  if (back || state.cursor === null) {
    const unread = incoming.filter(({ me, no }) => !me && no > sync.readTo);
    const loud = unread.findLast(({ effect }) => effect !== null);
    const draw = unread.findLast(({ content }) => content.type === 'draw');
    if (loud?.effect) events.push({ type: 'effect', effect: loud.effect, message: loud });
    if (draw) events.push({ type: 'draw', message: draw });
  } else {
    for (const message of incoming) {
      const before = known.get(message.id);
      if (before) events.push(...changesIn(before, message));
      // An older one we have never seen is history that a new page uncovered, not news.
      else if (message.no > newest && !message.me && message.content.type !== 'info' && message.content.type !== 'removed') {
        events.push({ type: 'came', message });
        if (message.effect) events.push({ type: 'effect', effect: message.effect, message });
        if (message.content.type === 'draw') events.push({ type: 'draw', message });
      }
    }
  }
  return {
    events,
    state: {
      talk: sync.talk ?? state.talk,
      messages: sync.fresh ? incoming : join(state.messages, incoming.filter(({ no }) => no >= oldest)),
      aside: sync.fresh ? [] : join(state.aside, incoming.filter(({ no }) => no < oldest)),
      cursor: sync.cursor,
      older: sync.fresh ? sync.older : state.older,
      reads: sync.reads,
      doing: sync.doing,
      readTo: Math.max(state.readTo, sync.readTo),
    },
  };
}

/** A page of history. Useless when the list was started anew in the meantime: `asked` is the cursor it was asked with. */
export function takeOlder(state: TalkState, page: Page<TalkMessage>, asked: string): TalkState {
  if (state.older !== asked) return state;
  // What has changed since comes from the later answer, also when the page left the server before it.
  const later = new Map(state.aside.map((one) => [one.id, one]));
  const items = page.items.map((one) => later.get(one.id) ?? one).sort(byNo);
  const oldest = items[0]?.no ?? 0;
  return { ...state, messages: join(items, state.messages), aside: page.cursor === null ? [] : state.aside.filter(({ no }) => no < oldest), older: page.cursor };
}

/* ══════════════════════════════════════════════ changes shown before the server agrees ═══ */

/** Each gives the same when applied twice: it is laid again over every new answer until the server has caught up. */
export type Change = (message: TalkMessage) => TalkMessage;

export const reacting = (me: Person, key: ReactionKey | null): Change => (message) => {
  const mine = message.reactions.find((one) => one.me);
  if ((mine?.key ?? null) === key) return message;
  const reaction = (now: ReactionKey): TalkReaction => ({ personId: me.id, name: firstName(me.name), me: true, key: now });
  return {
    ...message,
    // Another key takes the same place, so the others do not jump.
    reactions: key === null ? message.reactions.filter((one) => !one.me)
      : mine ? message.reactions.map((one) => (one.me ? reaction(key) : one))
      : [...message.reactions, reaction(key)],
  };
};

export const rewriting = (text: string, mentions: TalkMention[], at: Iso): Change => (message) => {
  const { content } = message;
  if (content.type !== 'text' && content.type !== 'photo') return message;
  return { ...message, content: content.type === 'text' ? { type: 'text', text } : { ...content, text: text || null }, mentions, editedAt: message.editedAt ?? at };
};

export const removing: Change = (message) =>
  ({ ...message, content: { type: 'removed', by: 'author' }, reply: null, reactions: [], effect: null, mentions: [], editedAt: null });

export const voting = (me: Person, optionIds: readonly Id[]): Change => (message) => {
  if (message.content.type !== 'poll') return message;
  const { poll } = message.content;
  const options = poll.options.map((option): TalkPollOption => {
    const mine = optionIds.includes(option.id);
    if (mine === option.mine) return option;
    return { ...option, mine, votes: mine ? [...option.votes, { personId: me.id, name: firstName(me.name) }] : option.votes.filter(({ personId }) => personId !== me.id) };
  });
  const voters = new Set(options.flatMap(({ votes }) => votes.map(({ personId }) => personId))).size;
  return { ...message, content: { type: 'poll', poll: { ...poll, options, voters } } };
};

export const closing = (at: Iso): Change => (message) =>
  message.content.type === 'poll'
    ? { ...message, content: { type: 'poll', poll: { ...message.content.poll, closedAt: message.content.poll.closedAt ?? at, canClose: false } } } : message;

/** `null` = „jestem”. */
export const moving = (arriveAt: Iso | null, now: Iso): Change => (message) => {
  if (message.content.type !== 'eta') return message;
  const { eta } = message.content;
  if (arriveAt === null) return { ...message, content: { type: 'eta', eta: { ...eta, arrivedAt: eta.arrivedAt ?? now } } };
  return arriveAt === eta.arriveAt ? message : { ...message, content: { type: 'eta', eta: { ...eta, arriveAt, moved: true } } };
};

/* ═══════════════════════════════════════════════════════════════ what stands on the screen ═══ */

export interface TalkItem {
  /** For React: the same from the first drawing to the confirmed message, so the bubble does not jump. */
  key: string;
  message: TalkMessage;
  state: 'sent' | 'waiting' | 'failed';
  /** Why it failed: `useProblem(item.error)`. */
  error: ApiError | null;
  /** My own file still in this phone: show it instead of `useMedia(ref)`, also after it is sent. */
  file: string | null;
  /** The first of its day, by the clock of the phone: write the day above it. */
  day: DateKey | null;
  /** The line „nowe” stands above it. */
  firstNew: boolean;
  /** One block with the previous / the next one: the same person, a few minutes. */
  above: boolean;
  below: boolean;
  /** People who have read as far as here and no further. */
  readBy: Id[];
}

export function dayOf(at: Iso): DateKey {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export interface Drawing {
  state: TalkState;
  /** By the id of the message, in the order they were made. */
  changes: ReadonlyMap<Id, readonly Change[]>;
  out: readonly Outgoing[];
  me: Person;
  /** I had read up to here when I opened it. `null` = no line. */
  newAfter: number | null;
  /** Files of my own messages, by `key`. */
  files: ReadonlyMap<string, string>;
  /** Messages of one person closer than this make one block. */
  togetherMs: number;
}

const alone = ({ content }: TalkMessage): boolean => content.type === 'info';

export function itemsOf({ state, changes, out, me, newAfter, files, togetherMs }: Drawing): TalkItem[] {
  const arrived = new Set(state.messages.flatMap(({ id, key }) => (key ? [id, key] : [id])));
  // One that turns out to be older than the first loaded row stands in history, not above it with a hole in between.
  const oldest = state.older === null ? 0 : (state.messages[0]?.no ?? 0);
  const mine = out.filter(({ key, message }) => !arrived.has(key) && !(message && (arrived.has(message.id) || message.no < oldest)));
  const row = (message: TalkMessage, from?: Outgoing): TalkItem => ({
    key: message.key ?? message.id,
    message: (changes.get(message.id) ?? []).reduce((now, change) => change(now), message),
    state: from && !from.message ? from.state : 'sent',
    error: from && !from.message ? from.error : null,
    file: from?.file ?? (message.key && files.get(message.key)) ?? null,
    day: null, firstNew: false, above: false, below: false, readBy: [],
  });
  const items = [
    ...[...state.messages.map((message) => row(message)), ...mine.flatMap((one) => (one.message ? [row(one.message, one)] : []))].sort((a, b) => byNo(a.message, b.message)),
    ...mine.flatMap((one) => (one.message ? [] : [row(messageOf(one, me), one)])),
  ];

  // Without the message before it nobody knows whether this is the first new one: the line waits for the older page.
  const from = newAfter === null ? -1 : items.findIndex(({ message, state: how }) => how === 'sent' && message.no > newAfter && !message.me);
  const line = from > 0 || state.older === null ? items[from] : undefined;
  if (line) line.firstNew = true;

  items.forEach((item, i) => {
    const before = items[i - 1];
    const day = dayOf(item.message.at);
    if (!before || dayOf(before.message.at) !== day) item.day = day;
    if (!before || item.day || item.firstNew || alone(item.message) || alone(before.message)) return;
    const near = Date.parse(item.message.at) - Date.parse(before.message.at) < togetherMs;
    if (near && before.message.author.id === item.message.author.id) item.above = before.below = true;
  });

  for (const { personId, no } of state.reads) items.findLast(({ message }) => message.no <= no)?.readBy.push(personId);
  return items;
}

/** Everybody who has read this message, not only those who stopped at it. */
export const readersOf = (message: TalkMessage, reads: TalkSync['reads'], people: readonly Person[]): Person[] =>
  reads.flatMap(({ personId, no }) => (no >= message.no && personId !== message.author.id ? (people.find(({ id }) => id === personId) ?? []) : []));
