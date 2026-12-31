import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Person, TalkContent, TalkMessage, TalkPoll, TalkReaction, TalkSync } from './contract';
import {
  NOTHING, closing, draftOf, itemsOf, mentionsIn, messageOf, moving, quoteOf, reacting, readersOf, removing, rewriting, take, takeOlder, tally, voting, wordsOf,
  type Drawing, type LocalDraft, type Outgoing, type TalkState,
} from './talk';

const ME: Person = { id: 'me', name: 'Ola Nowak', avatar: null };
const JAN: Person = { id: 'jan', name: 'Jan Kos', avatar: null };
const EWA: Person = { id: 'ewa', name: 'Ewa Lis', avatar: null };
/** Local noon, so that a day is the same day in every time zone the tests run in. */
const NOON = new Date(2026, 11, 30, 12).getTime();
const at = (minutes: number): string => new Date(NOON + minutes * 60_000).toISOString();

const say = (no: number, author: Person, more: Partial<TalkMessage> = {}): TalkMessage => ({
  id: `m${no}`, no, at: at(no), author, me: author === ME, key: author === ME ? `k${no}` : null, content: { type: 'text', text: `nr ${no}` },
  reply: null, reactions: [], effect: null, mentions: [], editedAt: null, ...more,
});
const answer = (more: Partial<TalkSync>): TalkSync => ({ cursor: 'c', fresh: false, messages: [], older: null, talk: null, reads: [], readTo: 0, doing: [], ...more });
const opened = (...messages: TalkMessage[]): TalkState => take(NOTHING, answer({ fresh: true, messages: [...messages].reverse(), readTo: 999 })).state;
const nos = (state: TalkState) => state.messages.map(({ no }) => no);
const poll = (more: Partial<TalkPoll> = {}): TalkContent => ({
  type: 'poll',
  poll: {
    topic: 'own', question: 'Kto bierze auto?', many: false, voters: 1, closedAt: null, canClose: true, ...more,
    options: [{ id: 'a', text: 'Ja', venue: null, at: null, votes: [{ personId: 'jan', name: 'Jan' }], mine: false }, { id: 'b', text: 'Nikt', venue: null, at: null, votes: [], mine: false }],
  },
});
const write = (draft: LocalDraft, more: Partial<Outgoing> = {}): Outgoing => ({
  key: 'k', talkId: 't', at: at(60), draft, reply: null, effect: null, mentions: [], state: 'waiting', error: null, photo: null, voice: null, file: null, message: null, ...more,
});
const drawing = (state: TalkState, more: Partial<Drawing> = {}): Drawing =>
  ({ state, changes: new Map(), out: [], me: ME, newAfter: null, files: new Map(), togetherMs: 5 * 60_000, ...more });

describe('what comes in', () => {
  test('the order is the number, not the order of arrival; a row that did not change stays the same object', () => {
    const state = opened(say(1, JAN), say(2, ME));
    const next = take(state, answer({ messages: [say(4, JAN), say(3, EWA)] })).state;
    assert.deepEqual(nos(next), [1, 2, 3, 4]);
    assert.equal(next.messages[0], state.messages[0]);
    assert.equal(take(next, answer({})).state.messages, next.messages, 'nothing new, the same list');
  });

  test('a changed message takes the place of the old one', () => {
    const next = take(opened(say(1, JAN), say(2, ME)), answer({ messages: [say(1, JAN, { content: { type: 'removed', by: 'author' } })] })).state;
    assert.deepEqual(next.messages.map(({ content }) => content.type), ['removed', 'text']);
  });

  test('a fresh start throws away what was there, also the old end of history', () => {
    const state = { ...opened(say(1, JAN), say(2, ME)), older: 'old' };
    const { state: next } = take(state, answer({ fresh: true, messages: [say(9, JAN), say(8, JAN)], older: 'newer' }));
    assert.deepEqual([nos(next), next.older], [[8, 9], 'newer']);
  });

  test('a difference says nothing about history', () => {
    assert.equal(take({ ...opened(say(5, JAN)), older: 'x' }, answer({ messages: [say(6, JAN)] })).state.older, 'x');
  });

  test('an older page goes in front; one asked for before a fresh start is thrown away', () => {
    const state = { ...opened(say(5, JAN)), older: 'x' };
    const next = takeOlder(state, { items: [say(4, JAN), say(3, ME)], cursor: 'y' }, 'x');
    assert.deepEqual([nos(next), next.older], [[3, 4, 5], 'y']);
    assert.equal(takeOlder(state, { items: [say(1, JAN)], cursor: null }, 'before'), state);
  });

  test('somebody changed a message from before the loaded ones: it waits for its page, the list has no hole', () => {
    const state = { ...opened(say(8, JAN), say(9, ME)), older: 'x' };
    const liked = say(3, JAN, { reactions: [{ personId: 'ewa', name: 'Ewa', me: false, key: 'heart' }] });
    const next = take(state, answer({ messages: [liked, say(10, EWA)] })).state;
    assert.deepEqual(nos(next), [8, 9, 10]);
    // The page may have left the server before the heart did.
    const near = takeOlder(next, { items: [say(7, ME), say(6, JAN)], cursor: 'y' }, 'x');
    assert.deepEqual(nos(near), [6, 7, 8, 9, 10], 'not in this page: still waiting');
    const far = takeOlder(near, { items: [say(5, JAN), say(4, ME), say(3, JAN)], cursor: null }, 'y');
    assert.deepEqual(nos(far), [3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(far.messages[0]?.reactions.length, 1, 'what came later wins over the page');
    assert.deepEqual(nos(take(next, answer({ fresh: true, messages: [say(12, JAN)], older: 'z' })).state), [12]);
    assert.deepEqual(nos(takeOlder(take(next, answer({ fresh: true, messages: [say(12, JAN)], older: 'z' })).state, { items: [say(11, JAN), say(3, JAN)], cursor: null }, 'z')), [3, 11, 12]);
  });

  test('how far I have read never goes back', () => {
    assert.equal(take({ ...opened(say(5, JAN)), readTo: 5 }, answer({ readTo: 3 })).state.readTo, 5);
    assert.equal(take({ ...opened(say(5, JAN)), readTo: 5 }, answer({ readTo: 7 })).state.readTo, 7);
  });
});

describe('what happened', () => {
  const kinds = (state: TalkState, sync: Partial<TalkSync>, back = false) => take(state, answer(sync), back).events.map(({ type }) => type);

  test('somebody wrote; mine and the lines of the conversation itself are no news', () => {
    const state = opened(say(1, JAN));
    assert.deepEqual(kinds(state, { messages: [say(2, JAN)] }), ['came']);
    assert.deepEqual(kinds(state, { messages: [say(2, ME)] }), []);
    assert.deepEqual(kinds(state, { messages: [say(2, JAN, { content: { type: 'info', info: 'joined', person: JAN, venue: null, text: null } })] }), []);
  });

  test('an old message seen for the first time, because somebody reacted to it, is no news', () => {
    const like: TalkReaction = { personId: 'ewa', name: 'Ewa', me: false, key: 'heart' };
    assert.deepEqual(kinds({ ...opened(say(5, JAN)), older: 'x' }, { messages: [say(2, JAN, { reactions: [like] })] }), []);
  });

  test('many at once come in the order they were written', () => {
    const { events } = take(opened(say(1, JAN)), answer({ messages: [say(3, EWA, { effect: 'rain' }), say(2, JAN)] }));
    assert.deepEqual(events.map((event) => [event.type, 'message' in event && event.message.no]), [['came', 2], ['came', 3], ['effect', 3]]);
  });

  test('after opening: only the newest effect and the newest draw among the unread', () => {
    const draw: TalkContent = { type: 'draw', draw: { what: 'people', pool: [], winner: 'jan' } };
    const messages = [say(5, JAN, { content: draw }), say(4, JAN, { effect: 'confetti' }), say(3, JAN, { effect: 'loud' }), say(2, JAN, { content: draw })];
    const { events } = take(NOTHING, answer({ fresh: true, messages, readTo: 2 }));
    assert.deepEqual(events.map((event) => [event.type, 'message' in event && event.message.no]), [['effect', 4], ['draw', 5]]);
    assert.deepEqual(kinds(NOTHING, { fresh: true, messages, readTo: 5 }), [], 'all read');
    assert.deepEqual(kinds(opened(say(1, JAN)), { messages: [say(3, JAN), say(2, JAN)], readTo: 1 }, true), [], 'came back: no row of buzzes');
  });

  test('a reaction of somebody else, once; mine and one taken back say nothing', () => {
    const heart = (person: Person): TalkReaction => ({ personId: person.id, name: person.name, me: person === ME, key: 'heart' });
    const state = opened(say(1, ME));
    const liked = take(state, answer({ messages: [say(1, ME, { reactions: [heart(JAN)] })] }));
    assert.deepEqual(liked.events.map(({ type }) => type), ['reaction']);
    assert.deepEqual(kinds(liked.state, { messages: [say(1, ME, { reactions: [heart(JAN), heart(ME)] })] }), []);
    assert.deepEqual(kinds(liked.state, { messages: [say(1, ME, { reactions: [{ ...heart(JAN), key: 'wow' }] })] }), ['reaction'], 'another key is news');
    assert.deepEqual(kinds(liked.state, { messages: [say(1, ME)] }), []);
  });

  test('a poll closes and somebody arrives, each once', () => {
    const eta = (arrivedAt: string | null): TalkContent => ({ type: 'eta', eta: { arriveAt: at(30), moved: false, arrivedAt, venue: null } });
    const state = opened(say(1, ME, { content: poll() }), say(2, JAN, { content: eta(null) }));
    const next = take(state, answer({ messages: [say(2, JAN, { content: eta(at(20)) }), say(1, ME, { content: poll({ closedAt: at(20) }) })] }));
    assert.deepEqual(next.events.map(({ type }) => type), ['pollClosed', 'arrived']);
    assert.deepEqual(kinds(next.state, { messages: [say(2, JAN, { content: eta(at(20)) })] }), []);
  });
});

describe('changes before the server agrees', () => {
  const twice = (change: (message: TalkMessage) => TalkMessage, message: TalkMessage) => {
    const once = change(message);
    assert.deepEqual(change(once), once, 'the same when applied twice');
    return once;
  };

  test('a reaction: put on, changed in the same place, taken off', () => {
    const jan: TalkReaction = { personId: 'jan', name: 'Jan', me: false, key: 'fire' };
    const on = twice(reacting(ME, 'heart'), say(1, JAN));
    assert.deepEqual(on.reactions, [{ personId: 'me', name: 'Ola', me: true, key: 'heart' }]);
    const other = twice(reacting(ME, 'wow'), { ...on, reactions: [...on.reactions, jan] });
    assert.deepEqual(other.reactions.map(({ key }) => key), ['wow', 'fire']);
    assert.deepEqual(twice(reacting(ME, null), other).reactions, [jan]);
  });

  test('a vote: one person counts once, a second vote replaces the first', () => {
    const first = twice(voting(ME, ['b']), say(1, JAN, { content: poll() }));
    assert.ok(first.content.type === 'poll');
    assert.deepEqual(first.content.poll.options.map(({ mine, votes }) => [mine, votes.length]), [[false, 1], [true, 1]]);
    assert.equal(first.content.poll.voters, 2);
    const second = twice(voting(ME, ['a']), first);
    assert.ok(second.content.type === 'poll');
    assert.deepEqual(second.content.poll.options.map(({ votes }) => votes.length), [2, 0]);
    const none = twice(voting(ME, []), second);
    assert.ok(none.content.type === 'poll');
    assert.equal(none.content.poll.voters, 1);
  });

  test('an edit, a removal, a closed poll, „jestem”', () => {
    const edited = twice(rewriting('inaczej', [], at(5)), say(1, ME));
    assert.deepEqual([edited.content, edited.editedAt], [{ type: 'text', text: 'inaczej' }, at(5)]);
    const gone = twice(removing, say(1, ME, { effect: 'rain', reactions: [{ personId: 'jan', name: 'Jan', me: false, key: 'fire' }] }));
    assert.deepEqual([gone.content, gone.reactions, gone.effect], [{ type: 'removed', by: 'author' }, [], null]);
    const closed = twice(closing(at(9)), say(1, ME, { content: poll() }));
    assert.ok(closed.content.type === 'poll' && closed.content.poll.closedAt === at(9) && !closed.content.poll.canClose);
    const coming = say(1, ME, { content: { type: 'eta', eta: { arriveAt: at(20), moved: false, arrivedAt: null, venue: null } } });
    const later = twice(moving(at(40), at(1)), coming);
    assert.ok(later.content.type === 'eta' && later.content.eta.moved && later.content.eta.arriveAt === at(40));
    const here = twice(moving(null, at(33)), later);
    assert.ok(here.content.type === 'eta' && here.content.eta.arrivedAt === at(33));
  });

  test('a change meant for another kind of message does nothing', () => {
    const text = say(1, ME);
    for (const change of [voting(ME, ['a']), closing(at(1)), moving(null, at(1))]) assert.equal(change(text), text);
  });
});

describe('what stands on the screen', () => {
  test('mine without an answer stand at the end, in the order of writing, also when somebody writes meanwhile', () => {
    const out = [write({ type: 'text', text: 'raz' }, { key: 'x' }), write({ type: 'text', text: 'dwa' }, { key: 'y', state: 'failed' })];
    const items = itemsOf(drawing(opened(say(1, JAN), say(900, JAN)), { out }));
    assert.deepEqual(items.map(({ key, state }) => [key, state]), [['m1', 'sent'], ['m900', 'sent'], ['x', 'waiting'], ['y', 'failed']]);
  });

  test('confirmed, but not on the list yet: one row, in its place, with the same key; then the list takes over', () => {
    const sent = write({ type: 'text', text: 'raz' }, { key: 'x', message: say(2, ME, { id: 'real', key: 'x' }) });
    const before = itemsOf(drawing(opened(say(1, JAN), say(3, JAN)), { out: [sent] }));
    assert.deepEqual(before.map(({ key, state }) => [key, state]), [['m1', 'sent'], ['x', 'sent'], ['m3', 'sent']]);
    const after = itemsOf(drawing(opened(say(1, JAN), say(2, ME, { id: 'real', key: 'x' }), say(3, JAN)), { out: [sent] }));
    assert.deepEqual(after.map(({ key }) => key), ['m1', 'x', 'm3']);
  });

  test('confirmed, but from before the loaded ones: it belongs to history, not above the first row', () => {
    const state = { ...opened(say(8, JAN), say(9, JAN)), older: 'x' };
    const mine = write({ type: 'text', text: 'stara' }, { message: say(4, ME, { key: 'k' }) });
    assert.deepEqual(itemsOf(drawing(state, { out: [mine] })).map(({ message }) => message.no), [8, 9]);
    assert.deepEqual(itemsOf(drawing({ ...state, older: null }, { out: [mine] })).map(({ message }) => message.no), [4, 8, 9]);
  });

  test('the list has it, the answer got lost: still one row', () => {
    const out = [write({ type: 'text', text: 'raz' }, { key: 'x' })];
    assert.equal(itemsOf(drawing(opened(say(2, ME, { key: 'x' })), { out })).length, 1);
  });

  test('blocks of one person, broken by time, by a line of the conversation and by a new day', () => {
    const info: TalkContent = { type: 'info', info: 'renamed', person: JAN, venue: null, text: 'Piątek' };
    const items = itemsOf(drawing(opened(
      say(1, JAN), say(2, JAN), say(3, ME), say(4, ME, { at: at(20) }), say(5, ME, { at: at(21), content: info }), say(6, ME, { at: at(21) }), say(7, ME, { at: at(60 * 24) }),
    )));
    assert.deepEqual(items.map(({ above, below }) => `${above ? '^' : ''}${below ? 'v' : ''}`), ['v', '^', '', '', '', '', '']);
    assert.deepEqual(items.map(({ day }) => day), ['2026-12-30', null, null, null, null, null, '2026-12-31']);
  });

  test('„nowe” stands above the first one from somebody else that I have not read, and cuts the block', () => {
    const state = opened(say(1, JAN), say(2, ME), say(3, JAN), say(4, JAN), say(5, JAN));
    const items = itemsOf(drawing(state, { newAfter: 3 }));
    assert.deepEqual(items.map(({ firstNew }) => firstNew), [false, false, false, true, false]);
    assert.deepEqual([items[2]?.below, items[3]?.above, items[3]?.below], [false, false, true]);
    assert.ok(itemsOf(drawing(state)).every(({ firstNew }) => !firstNew));
    assert.ok(itemsOf(drawing({ ...state, older: 'x' }, { newAfter: 0 })).every(({ firstNew }) => !firstNew), 'the first new one may be on an older page');
    assert.equal(itemsOf(drawing(state, { newAfter: 0 }))[0]?.firstNew, true);
  });

  test('a face stands where the person stopped reading', () => {
    const state = { ...opened(say(1, ME), say(2, ME), say(4, ME)), reads: [{ personId: 'jan', no: 3 }, { personId: 'ewa', no: 4 }] };
    assert.deepEqual(itemsOf(drawing(state)).map(({ readBy }) => readBy), [[], ['jan'], ['ewa']]);
    assert.deepEqual(readersOf(say(2, ME), state.reads, [ME, JAN, EWA]), [JAN, EWA]);
    assert.deepEqual(readersOf(say(4, ME), state.reads, [ME, JAN, EWA]), [EWA]);
  });

  test('my change lies on top of what the server says', () => {
    const items = itemsOf(drawing(opened(say(1, JAN)), { changes: new Map([['m1', [reacting(ME, 'heart'), reacting(ME, 'fire')]]]) }));
    assert.deepEqual(items[0]?.message.reactions.map(({ key }) => key), ['fire']);
  });
});

describe('writing', () => {
  const file = new Blob(['x']);
  test('a file goes first, everything else goes at once', () => {
    assert.equal(draftOf(write({ type: 'photo', file, width: 4, height: 3 })), null);
    assert.equal(draftOf(write({ type: 'voice', file, seconds: 2, wave: [1] })), null);
    const photo = { ref: 'private/talk/a.jpg', width: 4, height: 3, color: '#fff', focal: { x: 0.5, y: 0.5 } } as unknown as NonNullable<Outgoing['photo']>;
    assert.deepEqual(draftOf(write({ type: 'photo', file, width: 4, height: 3, text: '' }, { photo })), { type: 'photo', photo });
    assert.deepEqual(draftOf(write({ type: 'draw', people: [JAN, EWA] })), { type: 'draw', personIds: ['jan', 'ewa'] });
    assert.deepEqual(draftOf(write({ type: 'poll', topic: 'when', many: true, options: [{ at: at(1) }, { at: at(2) }] })), { type: 'poll', topic: 'when', many: true, options: [{ at: at(1) }, { at: at(2) }] });
  });

  test('the bubble has everything before the server has heard of it; the result of a draw is not made up', () => {
    const draw = messageOf(write({ type: 'draw', people: [JAN, EWA] }), ME).content;
    assert.ok(draw.type === 'draw' && draw.draw.winner === null && draw.draw.pool.length === 2);
    const voice = messageOf(write({ type: 'voice', file, seconds: 7, wave: [1, 2] }), ME);
    assert.deepEqual([voice.content, voice.me, voice.author], [{ type: 'voice', voice: { ref: '', seconds: 7, wave: [1, 2] } }, true, ME]);
  });

  test('a quote is one short line', () => {
    assert.equal(wordsOf({ type: 'text', text: 'raz\n\ndwa' }), 'raz dwa');
    assert.equal([...(wordsOf({ type: 'text', text: 'ż'.repeat(300) }) ?? '')].length, 120);
    assert.deepEqual(quoteOf(say(1, JAN)), { id: 'm1', author: JAN, type: 'text', text: 'nr 1', photo: null });
    assert.equal(wordsOf({ type: 'voice', voice: { ref: '', seconds: 1, wave: [] } }), null);
  });

  test('reactions counted: the most frequent first, then the older', () => {
    const one = (personId: string, key: TalkReaction['key']): TalkReaction => ({ personId, name: personId, me: personId === 'me', key });
    assert.deepEqual(tally([one('jan', 'wow'), one('ewa', 'heart'), one('me', 'heart')]), [
      { key: 'heart', count: 2, mine: true, names: ['ewa', 'me'] }, { key: 'wow', count: 1, mine: false, names: ['jan'] },
    ]);
  });

  test('mentions are cut out of the text by name, never out of an e-mail or a longer name', () => {
    const people = [{ personId: 'o', name: 'Ola' }, { personId: 'n', name: 'Ola Nowak' }];
    assert.deepEqual(mentionsIn('Hej @Ola Nowak, @Ola!', people), [
      { text: 'Hej ', personId: null }, { text: '@Ola Nowak', personId: 'n' }, { text: ', ', personId: null }, { text: '@Ola', personId: 'o' }, { text: '!', personId: null },
    ]);
    assert.deepEqual(mentionsIn('a@Ola @Olaf', people), [{ text: 'a@Ola @Olaf', personId: null }]);
  });
});
