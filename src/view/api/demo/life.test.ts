import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { ALCOHOL, findAlcohol } from '../../config/business';
import type { Id, TalkDraft, TalkMessage } from '../contract';
import { plain } from './context';
import { FEELS, LINES, topicOf, type Topic } from './rules/life.lines';
import { M4A, bench, refusal, type Bench } from './testing';
import { DAY, HOUR, MINUTE, iso } from './time';

const SECOND = 1_000;
const text = (words: string): TalkDraft => ({ type: 'text', text: words });
const said = ({ content }: TalkMessage): string => (content.type === 'text' ? content.text : content.type);
// A failed act is skipped and written to the console, so here a word in the console is a failed test.
beforeEach(() => void mock.method(console, 'error', () => undefined));
afterEach(() => {
  const { calls } = (console.error as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock;
  const said = calls.map((call) => call.arguments);
  mock.restoreAll();
  assert.deepEqual(said, []);
});

/** What came after my last message, oldest first, by whom it came. */
async function answers(b: Bench, talkId: Id): Promise<TalkMessage[]> {
  const { items } = await b.api.call('talks.messages', { talkId });
  return items.slice(0, items.findIndex(({ me }) => me)).reverse();
}
/** The conversation stays open, a question every two seconds, as the screen does it. */
async function watch(b: Bench, talkId: Id, seconds: number) {
  let cursor: string | undefined;
  const seen = { typing: 0, read: 0, came: [] as TalkMessage[] };
  for (let passed = 0; passed < seconds; passed += 2) {
    const state = await b.api.call('talks.sync', { talkId, readTo: 999, ...(cursor ? { since: cursor } : {}) });
    if (cursor) seen.came.push(...state.messages);
    cursor = state.cursor;
    if (state.doing.length) seen.typing++;
    seen.read = Math.max(0, ...state.reads.map(({ no }) => no));
    b.pass(2 * SECOND);
  }
  return seen;
}

test('a friend reads, writes for a while and answers once', async () => {
  for (let n = 0; n < 6; n++) {
    const b = await bench();
    await b.enter('Ania');
    const mine = await b.api.call('talks.send', { talkId: 't-ola', content: text('Idziemy gdzieś dziś?') });
    assert.deepEqual(await answers(b, 't-ola'), []);
    const { typing, read, came } = await watch(b, 't-ola', 40);
    assert.ok(typing >= 1 && read >= mine.no);
    const got = await answers(b, 't-ola');
    assert.equal(got.length, 1);
    const [reply] = got;
    assert.ok(reply && LINES.propose?.ola.includes(said(reply)), reply && said(reply));
    assert.ok(came.some(({ id }) => id === reply.id));
    // The talk was open all the time, so nothing waits in the inbox.
    assert.equal((await b.api.call('inbox.list')).items.some(({ kind }) => kind === 'pair_message'), false);
    b.pass(3 * HOUR);
    assert.equal((await answers(b, 't-ola')).length, 1);
  }
});

test('nobody starts by themselves, and the old way of writing wakes nobody', async () => {
  const b = await bench();
  await b.enter('Ania');
  const all = async () => Promise.all(['t-ekipa', 't-ola', 't-zosia', 'r-piatek'].map(async (talkId) => (await b.api.call('talks.get', { talkId })).last?.text));
  const before = await all();
  await b.api.call('rooms.send', { roomId: 'r-piatek', content: { type: 'text', text: 'Po staremu' } });
  b.pass(5 * HOUR);
  const after = await all();
  assert.deepEqual(after.slice(0, 3), before.slice(0, 3));
  assert.equal(after[3], 'Po staremu');
});

test('a burst gets one answer, a long evening only a few, and no line twice', async () => {
  const b = await bench();
  await b.enter('Ania');
  for (const words of ['Hej', 'Jesteś?', 'Mam sprawę']) {
    await b.api.call('talks.send', { talkId: 't-ola', content: text(words) });
    b.pass(SECOND);
  }
  b.pass(MINUTE);
  assert.equal((await answers(b, 't-ola')).length, 1);
  for (let n = 0; n < 25; n++) {
    await b.api.call('talks.send', { talkId: 't-ola', content: text(`Myśl numer ${n}`) });
    b.pass(2 * MINUTE);
  }
  const { items } = await b.api.call('talks.messages', { talkId: 't-ola', limit: 50 });
  const hers = items.filter(({ me, at }) => !me && at > iso(b.now() - HOUR));
  assert.ok(hers.length >= 2 && hers.length <= 6, String(hers.length));
  assert.equal(new Set(hers.map(said)).size, hers.length);
  assert.ok(items.filter(({ reactions, me }) => me && reactions.some((one) => !one.me)).length <= 10);
});

test('everything sent gets something that fits', async () => {
  const b = await bench();
  await b.enter('Ania');
  const { api } = b;
  const mlask = (await api.demo.stands()).find(({ venue }) => venue.slug === 'mlask')?.code ?? '';
  const drafts: [() => TalkDraft | Promise<TalkDraft>, Topic[]][] = [
    [() => ({ type: 'venue', venueId: 'v-zarko' }), ['known']],
    [() => ({ type: 'venue', venueId: 'v-knotek' }), ['unknown']],
    [() => ({ type: 'eta', arriveAt: iso(b.now() + 15 * MINUTE) }), ['eta']],
    [async () => (await api.call('tap.checkIn', { code: mlask }), { type: 'here', venueId: 'v-mlask' }), ['here']],
    [() => ({ type: 'here', point: { lat: 50.05, lng: 19.94 } }), ['point']],
    [async () => ({ type: 'photo', photo: await api.media.upload(new Blob([new Uint8Array(9)], { type: 'image/jpeg' }), 'talk') }), ['photo']],
    [async () => ({ type: 'voice', voice: await api.media.uploadVoice(M4A, { seconds: 3, wave: Array<number>(48).fill(5) }) }), ['voice']],
    [() => ({ type: 'plan', planId: 'pl-sobota' }), ['plan']],
    [() => ({ type: 'sticker', key: 'coffee' }), ['coffee']],
    [() => ({ type: 'draw', venueIds: ['v-siorb', 'v-zarko'] }), ['drawn']],
    [() => ({ type: 'draw', personIds: ['p-first', 'p-ola'] }), ['won', 'drawn']],
    [() => ({ type: 'poll', topic: 'where', many: false, options: [{ venueId: 'v-knotek' }, { venueId: 'v-siorb' }] }), ['poll']],
  ];
  for (const [n, [draft, topics]] of drafts.entries()) {
    b.set(`2027-03-${String(6 + n).padStart(2, '0')}`, '20:00');
    const content = await draft();
    const sent = await api.call('talks.send', { talkId: 't-ola', content });
    b.pass(MINUTE);
    const got = await answers(b, 't-ola');
    const fits = topics.flatMap((topic) => [...(LINES[topic]?.ola ?? [])]);
    assert.ok(got.length === 1 && got.every((one) => one.content.type === 'sticker' || fits.includes(said(one))), `${content.type}: ${got.map(said).join(' / ')}`);
    if (content.type === 'poll') {
      const poll = (await api.call('talks.messages', { talkId: 't-ola' })).items.find(({ id }) => id === sent.id)?.content;
      // Ola was in Siorb and never in Knotek.
      assert.deepEqual(poll?.type === 'poll' && poll.poll.options.map(({ votes }) => votes.map(({ name }) => name)), [[], ['Ola']]);
    }
  }
});

describe('in a crew', () => {
  test('everybody reads and votes, one answers, the one I call by name', async () => {
    const b = await bench();
    await b.enter('Ania');
    const crew = await b.api.call('talks.create', { name: 'Próba', personIds: ['p-ola', 'p-kuba', 'p-zosia'] });
    b.pass(MINUTE);
    assert.equal((await b.api.call('talks.messages', { talkId: crew.id })).items.length, 2);
    await b.api.call('talks.send', { talkId: crew.id, content: text('@Zosia co robisz?'), mentions: [{ personId: 'p-zosia', name: 'Zosia' }] });
    b.pass(MINUTE);
    const got = await answers(b, crew.id);
    assert.deepEqual(got.map(({ author }) => author.name), ['Zosia Kredka']);
    const poll = await b.api.call('talks.send', { talkId: crew.id, content: { type: 'poll', topic: 'own', question: 'Gramy?', many: false, options: [{ text: 'Tak' }, { text: 'Nie' }] } });
    b.pass(MINUTE);
    const { reads, messages } = await b.api.call('talks.sync', { talkId: crew.id });
    assert.ok(reads.length === 3 && reads.every(({ no }) => no >= poll.no));
    const now = messages.find(({ id }) => id === poll.id)?.content;
    assert.equal(now?.type === 'poll' && now.poll.voters, 3);
  });

  test('my vote in the sample poll moves the one who had not voted', async () => {
    const b = await bench();
    await b.enter('Ania');
    const poll = (await b.api.call('talks.messages', { talkId: 't-ekipa' })).items.find(({ content }) => content.type === 'poll' && content.poll.closedAt === null);
    assert.ok(poll);
    await b.api.call('talks.votePoll', { talkId: 't-ekipa', messageId: poll.id, optionIds: ['2'] });
    b.pass(20 * SECOND);
    const now = (await b.api.call('talks.messages', { talkId: 't-ekipa' })).items.find(({ id }) => id === poll.id)?.content;
    assert.ok(now?.type === 'poll' && now.poll.voters === 5 && now.poll.options.some(({ votes }) => votes.some(({ name }) => name === 'Mati')));
  });
});

test('it happens at its own moment also when the app was closed, and waits in the inbox', async () => {
  const b = await bench();
  await b.enter('Ania');
  const mine = await b.api.call('talks.send', { talkId: 't-zosia', content: text('Kiedy masz czas?') });
  await new Promise((done) => setImmediate(done));
  b.pass(2 * HOUR);
  await b.restart();
  const [reply, ...rest] = await answers(b, 't-zosia');
  assert.ok(reply && rest.length === 0);
  assert.ok(Date.parse(reply.at) - Date.parse(mine.at) < 30 * SECOND);
  const entry = (await b.api.call('inbox.list')).items.find(({ kind }) => kind === 'pair_message');
  assert.deepEqual([entry?.at, entry?.link], [reply.at, { to: 'talk', talkId: 't-zosia' }]);
});

test('one that fails is skipped, the rest of the app goes on', async () => {
  const b = await bench();
  await b.enter('Ania');
  await b.api.call('talks.send', { talkId: 't-ola', content: text('Hejka') });
  await new Promise((done) => setImmediate(done));
  const state = JSON.parse(b.storage.get('demo.state') ?? '') as { overlay: { acts: Record<string, { act: unknown }> } };
  const [first] = Object.values(state.overlay.acts);
  assert.ok(first);
  first.act = null;
  b.storage.set('demo.state', JSON.stringify(state));
  b.pass(MINUTE);
  await b.restart();
  await b.api.call('session.get');
  assert.equal((await b.api.call('talks.messages', { talkId: 't-ola' })).items.some(({ content }) => content.type === 'text' && content.text === 'Hejka'), true);
  const { mock: log } = console.error as unknown as ReturnType<typeof mock.fn>;
  assert.equal(log.callCount(), 1);
  log.resetCalls();
});

test('stops at once when I take it back, block them, go or am them', async () => {
  const b = await bench();
  await b.enter('Ania');
  const send = (talkId: Id) => b.api.call('talks.send', { talkId, content: text('Halo, halo') });
  const { id } = await send('t-ola');
  await b.api.call('talks.removeMessage', { talkId: 't-ola', messageId: id });
  b.pass(MINUTE);
  assert.deepEqual((await answers(b, 't-ola')).map(said), []);

  await send('t-zosia');
  await b.api.call('friends.remove', { personId: 'p-zosia' });
  b.pass(MINUTE);
  assert.deepEqual((await answers(b, 't-zosia')).map(said), []);

  await send('t-ekipa');
  await b.api.call('talks.leave', { talkId: 't-ekipa' });
  b.pass(MINUTE);
  await refusal(b.api.call('talks.get', { talkId: 't-ekipa' }), 'not_found');

  // Whoever signs in as a sample person speaks for themselves.
  await send('t-ola');
  await b.enter('Ola');
  b.pass(MINUTE);
  assert.equal((await b.api.call('talks.messages', { talkId: 't-ola' })).items[0]?.author.id, 'p-first');
  await send('t-ola');
  b.pass(MINUTE);
  assert.equal((await b.api.call('talks.messages', { talkId: 't-ola' })).items[0]?.me, true);
});

test('a day without anybody leaves the sample as it was', async () => {
  const b = await bench();
  await b.enter('Ania');
  b.pass(3 * DAY);
  const { items } = await b.api.call('talks.messages', { talkId: 't-ola' });
  assert.equal(items[0]?.at, '2027-03-07T20:47:00.000Z');
  assert.equal(items.length, 14);
});

describe('the lines', () => {
  const lines = Object.values(LINES).flatMap((one) => Object.values(one).flat());
  test('are all different, short and without alcohol', () => {
    assert.ok(ALCOHOL);
    assert.equal(new Set(lines).size, lines.length);
    for (const line of lines) {
      assert.ok(line.length <= 80, line);
      assert.deepEqual(findAlcohol(line), [], line);
    }
    for (const [topic, one] of Object.entries(LINES)) assert.ok(Object.values(one).every((list) => list.length > 0), topic);
  });

  test('fit what was said', () => {
    const cases: [string, Topic][] = [
      ['Hejka!', 'hello'], ['Cześć, co tam?', 'mood'], ['Dzięki wielkie', 'thanks'], ['Spóźnię się 10 minut', 'late'], ['Stoję w korku', 'late'], ['Nie mogę dziś', 'cannot'], ['Jestem chory', 'cannot'],
      ['Gdzie się widzimy?', 'where'], ['Dokąd idziemy?', 'where'], ['O której?', 'when'], ['Kto idzie na lody?', 'who'], ['Chodźmy na kawę', 'coffee'], ['Zjadłbym pizzę', 'food'], ['Ale jestem głodna', 'food'],
      ['Wpadniesz do mnie? Wpadaj!', 'question'], ['Idziemy w piątek', 'propose'], ['Hahaha', 'laugh'], ['xDDD', 'laugh'], ['Dobranoc', 'night'], ['Pa pa', 'bye'], ['Ok', 'agree'], ['Dobra', 'agree'],
      ['Czy to prawda?', 'question'], ['Kupiłem kaktusa', 'other'],
    ];
    for (const [words, topic] of cases) assert.equal(topicOf(plain(words)), topic, words);
    const mute = ([...new Set(cases.map(([, topic]) => topic))]).filter((topic) => !LINES[topic] && !FEELS[topic]);
    assert.deepEqual(mute, []);
  });
});
