/**
 * Twelve phones, one conversation, five hundred messages and a connection that breaks all the time. Questions get lost on
 * the way there, answers on the way back, a slow answer comes after a faster one, phones go down to the cellar, the system
 * kills the app, people leave the conversation and come back. At the end everybody has to have the same list as the server.
 * The same seed always gives the same storm, so whatever it finds can be found again: TAPI_SEED=7.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { TALK } from '../config/business';
import { DataClient } from './client';
import { ApiError, type Api, type ArgsOf, type CallOptions, type MethodName, type ReactionKey, type Session, type TalkMessage, type TalkSync } from './contract';
import { memoryNotes } from './storage';
import type { TalkEvent } from './talk';
import { Talks } from './talks';

const START = Date.parse('2026-12-30T18:00:00Z');
const PEOPLE = Array.from({ length: 12 }, (_, n) => ({ id: `p${n}`, name: `Osoba${n} Testowa`, avatar: null }));
const MESSAGES = 500;
const STEP_MS = 50;
const KEYS: ReactionKey[] = ['heart', 'haha', 'wow', 'fire'];

/** Small and repeatable (mulberry32). */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface Row {
  id: string; no: number; at: string; by: number; key: string; text: string | null; replyTo: string | null; editedAt: string | null;
  reactions: { by: number; key: ReactionKey }[]; rev: number;
}

/** The rules of `api_talks_sync`, `api_talks_messages` and `api_talks_send` in supabase/migrations/0020, nothing more. */
function server() {
  const rows: Row[] = [];
  const once = new Map<string, Row>();
  const read = PEOPLE.map(() => 0);
  let rev = 0;
  let no = 0;
  let twice = 0;
  const find = (id: string) => rows.find((row) => row.id === id && row.text !== null) ?? (() => { throw new ApiError('not_found', {}); })();
  const view = (row: Row, me: number): TalkMessage => {
    const reply = row.replyTo === null || row.text === null ? undefined : rows.find(({ id }) => id === row.replyTo);
    return {
      id: row.id, no: row.no, at: row.at, author: PEOPLE[row.by]!, me: row.by === me, key: row.by === me ? row.key : null,
      content: row.text === null ? { type: 'removed', by: 'author' } : { type: 'text', text: row.text },
      reply: reply ? { id: reply.id, author: PEOPLE[reply.by]!, type: reply.text === null ? 'removed' : 'text', text: reply.text, photo: null } : null,
      reactions: row.reactions.map(({ by, key }) => ({ personId: PEOPLE[by]!.id, name: PEOPLE[by]!.name, me: by === me, key })),
      effect: null, mentions: [], editedAt: row.editedAt,
    };
  };
  const page = (me: number, before: number, limit: number) => {
    const older = rows.filter((row) => row.no < before).slice(-limit - 1).reverse();
    const items = older.slice(0, limit);
    return { items: items.map((row) => view(row, me)), cursor: older.length > limit ? String(items.at(-1)!.no) : null };
  };
  const talk = (me: number) => ({ id: 't', kind: 'crew', name: 'Ekipa', theme: 'sky', people: PEOPLE.map((one, n) => ({ ...one, owner: n === 0, me: n === me })) }) as never;
  const own = (me: number, id: string): Row => {
    const row = find(id);
    if (row.by !== me) throw new ApiError('not_found', {});
    return row;
  };
  const handlers: { [M in MethodName]?: (me: number, args: ArgsOf<M>, onceKey: string) => unknown } = {
    'session.get': (me): Session => ({ me: { ...PEOPLE[me], termsAccepted: true, blocked: null, isAdmin: false }, hasVenues: false, unread: 0, now: new Date().toISOString() }) as unknown as Session,
    'talks.sync'(me, { since, readTo }): TalkSync {
      const before = read[me]!;
      read[me] = Math.max(before, Math.min(readTo ?? 0, no));
      const moved = since === undefined ? null : rows.filter((row) => row.rev > Number(since) || rows.some((quoted) => quoted.id === row.replyTo && quoted.rev > Number(since)));
      const fresh = moved === null || moved.length > TALK.syncMax;
      const first = fresh ? page(me, Infinity, TALK.page) : null;
      return {
        cursor: String(rev), fresh, messages: first ? first.items : moved!.map((row) => view(row, me)).reverse(), older: first?.cursor ?? null, talk: fresh ? talk(me) : null,
        reads: PEOPLE.flatMap(({ id }, n) => (n === me ? [] : [{ personId: id, no: read[n]! }])), readTo: before, doing: [],
      };
    },
    'talks.messages': (me, { cursor, limit }) => page(me, Number(cursor ?? Infinity), limit ?? TALK.page),
    'talks.send'(me, { content, replyTo }, key) {
      const known = once.get(`${me}:${key}`);
      if (known) {
        twice++;
        return view(known, me);
      }
      const minute = rows.filter((row) => row.by === me && Date.parse(row.at) > Date.now() - 60_000);
      const oldest = minute.at(-TALK.messagesPerMinute);
      if (oldest) throw new ApiError('limit', { what: 'messages', max: TALK.messagesPerMinute, retryAt: new Date(Date.parse(oldest.at) + 60_000).toISOString() });
      if (replyTo) find(replyTo);
      // Lines of the conversation itself take numbers too: they are not counted one by one.
      no += rows.length % 9 ? 1 : 2;
      const row: Row = { id: `m${no}`, no, at: new Date().toISOString(), by: me, key, text: content.type === 'text' ? content.text : content.type, replyTo: replyTo ?? null, editedAt: null, reactions: [], rev: ++rev };
      rows.push(row);
      once.set(`${me}:${key}`, row);
      return view(row, me);
    },
    'talks.react'(me, { messageId, key }) {
      const row = find(messageId);
      row.reactions = [...row.reactions.filter(({ by }) => by !== me), ...(key === null ? [] : [{ by: me, key }])];
      row.rev = ++rev;
      return view(row, me);
    },
    'talks.edit'(me, { messageId, text }) {
      const row = own(me, messageId);
      Object.assign(row, { text, editedAt: new Date().toISOString(), rev: ++rev });
      return view(row, me);
    },
    'talks.removeMessage'(me, { messageId }) {
      const row = rows.find(({ id, by }) => id === messageId && by === me);
      if (row?.text) Object.assign(row, { text: null, replyTo: null, editedAt: null, reactions: [], rev: ++rev });
      return { ok: true };
    },
  };
  return {
    rows, view,
    /** Messages that came again because their answer got lost: without them the storm proves nothing. */
    twice: () => twice,
    answer: (me: number, method: MethodName, args: unknown, key: string): unknown => (handlers[method] as (me: number, args: unknown, key: string) => unknown)(me, args, key),
  };
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

interface Phone { client: DataClient; talks: Talks; line: ReturnType<Talks['line']>; close: (() => void) | null; events: TalkEvent[]; drawn: number }

async function storm(seed: number) {
  const roll = dice(seed);
  // The client waits a little longer or shorter each time, so that a thousand phones do not come back at once.
  mock.method(Math, 'random', dice(seed + 1_000));
  const chance = (part: number) => roll() < part;
  const pick = <T>(list: readonly T[]): T | undefined => list[Math.floor(roll() * list.length)];
  const s = server();
  const weather = { bad: true, gone: PEOPLE.map(() => 0) };
  const down = (n: number) => weather.gone[n]! > Date.now();

  const api = (n: number): Api => ({
    mode: 'live', demo: null,
    async call(method: MethodName, args: unknown = {}, options?: CallOptions) {
      const trip = () => new Promise((resolve) => setTimeout(resolve, weather.bad ? 20 + roll() ** 3 * 1_500 : 20));
      const lost = (part: number) => {
        if (down(n)) throw new ApiError('offline', {});
        if (weather.bad && chance(part)) throw new ApiError(chance(0.5) ? 'offline' : 'server', {} as never);
      };
      await trip();
      lost(0.06);
      const answer = structuredClone(s.answer(n, method, args, options?.onceKey ?? ''));
      await trip();
      lost(0.08);
      return answer;
    },
    auth: { onChange: (listener: (id: string | null) => void) => (queueMicrotask(() => listener(PEOPLE[n]!.id)), () => {}) },
    media: {},
  }) as unknown as Api;

  const notes = PEOPLE.map(() => memoryNotes());
  const written = PEOPLE.map(() => new Set<string>());
  const events: { n: number; life: number; list: TalkEvent[] }[] = [];
  const life = PEOPLE.map(() => 0);
  const begin = async (n: number): Promise<Phone> => {
    const client = new DataClient();
    const talks = new Talks(client);
    const list: TalkEvent[] = [];
    events.push({ n, life: life[n]!++, list });
    void client.use(api(n), notes[n]!);
    await settle();
    const line = talks.line('t');
    line.onEvent((event) => list.push(event));
    const phone: Phone = { client, talks, line, close: line.show(), events: list, drawn: 0 };
    line.subscribe(() => phone.drawn++);
    return phone;
  };
  const phones: Phone[] = [];
  for (let n = 0; n < PEOPLE.length; n++) phones.push(await begin(n));
  const kill = async (n: number) => {
    phones[n]!.talks.stop();
    phones[n]!.client.stop();
    phones[n] = await begin(n);
  };

  /** What has to hold at every moment, not only at the end. */
  const look = (n: number, when: string) => {
    const { items, status } = phones[n]!.line.view();
    if (status !== 'ready') return;
    assert.equal(new Set(items.map(({ key }) => key)).size, items.length, `${when}: phone ${n} draws a row twice`);
    const sent = items.filter(({ state }) => state === 'sent').map(({ message }) => message);
    for (let i = 1; i < sent.length; i++) assert.ok(sent[i - 1]!.no < sent[i]!.no, `${when}: phone ${n} is out of order at ${sent[i]!.no}`);
    // My own last ones may be confirmed before the ones between them arrive. Up to the last one of somebody else nothing may be missing.
    const last = sent.findLast(({ me }) => !me)?.no ?? 0;
    const have = new Set(sent.map(({ no }) => no));
    const holes = s.rows.filter(({ no }) => no > (sent[0]?.no ?? 0) && no < last && !have.has(no)).map(({ no }) => no);
    assert.deepEqual(holes, [], `${when}: phone ${n} has holes`);
  };
  const pass = async (ms: number, everyStep?: () => void | Promise<void>) => {
    for (let left = ms; left > 0; left -= STEP_MS) {
      await everyStep?.();
      mock.timers.tick(STEP_MS);
      await settle();
    }
  };

  let count = 0;
  const write = (n: number, answered = false) => {
    const { line } = phones[n]!;
    const text = `${n}/${++count}`;
    const near = answered ? pick(line.view().items.filter(({ state, message }) => state === 'sent' && message.content.type === 'text')) : undefined;
    written[n]!.add(text);
    line.send({ type: 'text', text }, near ? { replyTo: near.message } : {});
  };

  let step = 0;
  while (count < MESSAGES) {
    await pass(STEP_MS, async () => {
      step++;
      if (chance(0.17)) write(Math.floor(roll() * PEOPLE.length), chance(0.15));
      // One of them has a lot to say: more than the server takes in a minute.
      if (count === 150) for (let i = 0; i < TALK.messagesPerMinute + 10; i++) write(3);
      if (chance(0.02)) weather.gone[Math.floor(roll() * PEOPLE.length)] = Date.now() + 1_000 + roll() ** 2 * 25_000;
      if (chance(0.004)) await kill(Math.floor(roll() * PEOPLE.length));
      const n = Math.floor(roll() * PEOPLE.length);
      const phone = phones[n]!;
      const sent = phone.line.view().items.filter(({ state, message }) => state === 'sent' && message.content.type === 'text');
      if (chance(0.03)) phone.close = phone.close ? (phone.close(), null) : phone.line.show();
      if (chance(0.03)) void phone.line.loadOlder();
      if (chance(0.1)) phone.line.seen(sent.at(-1)?.message.no ?? 0);
      const any = pick(sent)?.message;
      const mine = pick(sent.filter(({ message }) => message.me))?.message;
      if (any && chance(0.05)) void phone.line.react(any.id, chance(0.2) ? null : pick(KEYS)!);
      if (mine && chance(0.01)) void phone.line.edit(mine.id, `${mine.content.type === 'text' ? mine.content.text.split(' ')[0] : ''} poprawka ${step}`);
      if (mine && chance(0.004)) void phone.line.remove(mine.id);
      if (step % 5 === 0) phones.forEach((_, i) => look(i, `step ${step}`));
    });
  }

  weather.bad = false;
  weather.gone.fill(0);
  for (const phone of phones) phone.close ??= phone.line.show();
  await pass(150_000);
  for (const phone of phones) {
    for (let pages = 0; phone.line.view().hasOlder && pages < 40; pages++) {
      void phone.line.loadOlder();
      await pass(200);
    }
  }
  return { s, phones, written, events, look, step };
}

const seeds = process.env.TAPI_SEED ? [Number(process.env.TAPI_SEED)] : [1, 2];
let ends: Phone[] = [];
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }));
afterEach(() => {
  for (const { client, talks } of ends) {
    talks.stop();
    client.stop();
  }
  ends = [];
  mock.timers.reset();
  mock.restoreAll();
});

describe('a storm', () => {
  for (const seed of seeds) {
    test(`500 messages, 12 people, seed ${seed}: nothing lost, nothing twice, the same order for everybody`, async () => {
      const { s, phones, written, events, look } = await storm(seed);
      ends = phones;
      // The storm was one: answers did get lost, and more was written than one minute takes.
      assert.ok(s.twice() > 5, `only ${s.twice()} messages came again`);

      const keys = s.rows.map(({ by, key }) => `${by}:${key}`);
      assert.equal(new Set(keys).size, keys.length, 'the server has a message twice');
      written.forEach((texts, n) => {
        const there = s.rows.filter(({ by }) => by === n);
        assert.equal(there.length, texts.size, `person ${n} wrote ${texts.size}, the server has ${there.length}`);
        for (const { text } of there) if (text !== null) assert.ok(texts.has(text.split(' ')[0]!), text);
      });
      phones.forEach(({ line, talks }, n) => {
        look(n, 'at the end');
        const { items, hasOlder } = line.view();
        assert.deepEqual([hasOlder, talks.unsent('t'), talks.outgoing('t').length], [false, null, 0], `phone ${n} still has something to do`);
        assert.deepEqual(items.map(({ message }) => message), s.rows.map((row) => s.view(row, n)), `phone ${n} has another list`);
      });
      for (const { n, life, list } of events) {
        const who = `phone ${n}, life ${life}`;
        for (const type of ['came', 'sent'] as const) {
          const ids = list.flatMap((event) => (event.type === type ? [event.message.id] : []));
          assert.equal(new Set(ids).size, ids.length, `${who}: „${type}” twice for one message`);
        }
        assert.ok(!list.some((event) => event.type === 'came' && event.message.me), `${who}: my own message is no news`);
        assert.deepEqual(list.filter(({ type }) => type === 'failed' || type === 'gone'), [], who);
      }
    });
  }
});
