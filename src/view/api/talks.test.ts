import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { TALK_PACE } from '../config/business';
import { DataClient } from './client';
import { ApiError, type Api, type CallOptions, type MethodName, type Session, type TalkDraft, type TalkMessage, type TalkSync } from './contract';
import { memoryNotes, NOTE } from './storage';
import type { TalkEvent } from './talk';
import { Talks } from './talks';

const START = Date.parse('2026-12-30T12:00:00Z');
type Call = { method: MethodName; args: Record<string, unknown>; onceKey: string | undefined; at: number };
const PEOPLE = [{ id: 'ola', name: 'Ola Nowak', avatar: null }, { id: 'jan', name: 'Jan Kos', avatar: null }];

/** A server with one conversation. `rev` grows with every change, like the cursor of the real one. */
function server(mode: 'live' | 'demo' = 'live') {
  const calls: Call[] = [];
  const listeners = new Set<(id: string | null) => void>();
  const at = {
    person: 'ola' as string | null, down: false, terms: true, refuse: null as ApiError | null,
    /** Done, but the answer never comes back. */
    loseAnswer: false, uploads: 0,
    /** How long this very call takes, in order; the usual 10 ms after that. */
    slow: {} as Partial<Record<MethodName, number[]>>,
  };
  let rev = 0;
  let no = 0;
  let readTo = 0;
  let doing: TalkSync['doing'] = [];
  const rows: (TalkMessage & { rev: number })[] = [];
  const done = new Map<string, TalkMessage>();
  const add = (personId: string, content: TalkMessage['content'], key: string | null = null, more: Partial<TalkMessage> = {}): TalkMessage => {
    const author = PEOPLE.find(({ id }) => id === personId)!;
    const row = { id: `m${++no}`, no, at: new Date().toISOString(), author, me: personId === 'ola', key, content, reply: null, reactions: [], effect: null, mentions: [], editedAt: null, ...more, rev: ++rev };
    rows.push(row);
    return row;
  };
  const plain = ({ rev: _, ...message }: TalkMessage & { rev: number }): TalkMessage => message;
  const talk = () => ({ id: 't', kind: 'pair', name: 'Jan Kos', theme: 'mint', people: PEOPLE.map((one) => ({ ...one, owner: false, me: one.id === 'ola' })) });
  const handlers: Partial<Record<MethodName, (args: Record<string, unknown>, options?: CallOptions) => unknown>> = {
    'session.get': () => ({ me: at.person ? { ...PEOPLE[0], termsAccepted: at.terms, blocked: null, isAdmin: false } : null, hasVenues: false, unread: 0, now: new Date().toISOString() }) as unknown as Session,
    'talks.sync': (args): TalkSync => {
      if (at.refuse) throw at.refuse;
      const since = args.since === undefined ? null : Number(args.since);
      const before = readTo;
      readTo = Math.max(readTo, Number(args.readTo ?? 0));
      const page = since === null ? rows.slice(-3) : rows.filter((row) => row.rev > since);
      return {
        cursor: String(rev), fresh: since === null, messages: [...page].reverse().map(plain), older: since === null && rows.length > 3 ? String(rows.at(-3)!.no) : null,
        talk: since === null ? (talk() as never) : null, reads: [{ personId: 'jan', no: 0 }], readTo: before, doing,
      };
    },
    'talks.messages': (args) => {
      const before = rows.filter((row) => row.no < Number(args.cursor));
      return { items: before.slice(-3).reverse().map(plain), cursor: before.length > 3 ? String(before.at(-3)!.no) : null };
    },
    'talks.send': (args, options) => {
      const key = options?.onceKey ?? '';
      if (!at.terms) throw new ApiError('not_allowed', { reason: 'terms' });
      const known = done.get(key);
      const content = args.content as TalkDraft;
      const message = known ?? add('ola', content.type === 'text' ? content : { type: 'text', text: content.type }, key);
      done.set(key, message);
      if (at.loseAnswer) throw new ApiError('offline', {});
      return message;
    },
    'talks.react': (args) => {
      const row = rows.find(({ id }) => id === args.messageId);
      if (!row) throw new ApiError('not_found', {});
      row.reactions = [...row.reactions.filter(({ me }) => !me), ...(args.key === null ? [] : [{ personId: 'ola', name: 'Ola', me: true, key: args.key as 'heart' }])];
      row.rev = ++rev;
      return plain(row);
    },
  };
  const api = {
    mode, demo: null,
    async call(method: MethodName, args: Record<string, unknown> = {}, options?: CallOptions) {
      calls.push({ method, args, onceKey: options?.onceKey, at: Date.now() });
      const late = at.slow[method]?.shift();
      // A slow answer was right when it left the server.
      const early = late === undefined ? null : structuredClone(await handlers[method]!(args, options));
      await new Promise((resolve) => setTimeout(resolve, late ?? 10));
      if (at.down) throw new ApiError('offline', {});
      return early ?? structuredClone(await handlers[method]!(args, options));
    },
    auth: {
      onChange(listener: (id: string | null) => void) {
        listeners.add(listener);
        queueMicrotask(() => listener(at.person));
        return () => void listeners.delete(listener);
      },
    },
    media: {
      async upload() {
        at.uploads++;
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (at.down) throw new ApiError('offline', {});
        return { ref: 'private/talk/a.jpg', width: 4, height: 3, color: '#ffffff', focal: { x: 0.5, y: 0.5 } };
      },
    },
  } as unknown as Api;
  return {
    api, calls, at, rows, done,
    jan: (text: string, more: Partial<TalkMessage> = {}) => add('jan', { type: 'text', text }, null, more),
    others: (now: TalkSync['doing']) => void (doing = now),
    become(id: string | null) {
      at.person = id;
      for (const listener of listeners) listener(id);
    },
    of: (method: MethodName) => calls.filter((one) => one.method === method),
  };
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
async function pass(ms: number): Promise<void> {
  await settle();
  for (let left = ms; left > 0; left -= 10) {
    mock.timers.tick(Math.min(10, left));
    await settle();
  }
}

let open: { client: DataClient; talks: Talks }[] = [];
async function start(from: ReturnType<typeof server>, notes = memoryNotes()) {
  const client = new DataClient();
  const talks = new Talks(client);
  open.push({ client, talks });
  await client.use(from.api, notes);
  const line = talks.line('t');
  const events: TalkEvent[] = [];
  line.onEvent((event) => events.push(event));
  const texts = () => line.view().items.map(({ message, state }) => `${message.content.type === 'text' ? message.content.text : message.content.type}${state === 'sent' ? '' : ` (${state})`}`);
  return { client, talks, line, events, texts, kinds: () => events.map(({ type }) => type), notes };
}

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }));
afterEach(() => {
  for (const { client, talks } of open) {
    talks.stop();
    client.stop();
  }
  open = [];
  mock.timers.reset();
});

describe('an open conversation', () => {
  test('asks every two seconds, only for what changed; closed asks nothing', async () => {
    const s = server();
    s.jan('raz');
    const { line, texts, kinds } = await start(s);
    await pass(5_000);
    assert.equal(s.of('talks.sync').length, 0, 'nobody looks');
    const close = line.show();
    assert.equal(line.view().status, 'loading');
    await pass(20);
    assert.deepEqual([line.view().status, texts()], ['ready', ['raz']]);
    s.jan('dwa');
    await pass(2_000);
    assert.deepEqual([texts(), kinds()], [['raz', 'dwa'], ['came']]);
    assert.deepEqual(s.of('talks.sync').map(({ args }) => args.since), [undefined, '1']);
    close();
    await pass(20_000);
    assert.equal(s.of('talks.sync').length, 2);
  });

  test('nothing new: the view stays the same object, so nothing is drawn', async () => {
    const s = server();
    s.jan('raz');
    const { line } = await start(s);
    line.show();
    await pass(20);
    let drawn = 0;
    line.subscribe(() => drawn++);
    const before = line.view();
    await pass(10_000);
    assert.ok(s.of('talks.sync').length >= 5);
    assert.deepEqual([drawn, line.view()], [0, before]);
    assert.equal(line.view(), before);
  });

  test('silence slows the questions down, the first sign of life brings the pace back', async () => {
    const s = server();
    const { line } = await start(s);
    line.show();
    await pass(TALK_PACE.calmAfterMs + 10_000);
    const calm = s.of('talks.sync').length;
    await pass(20_000);
    assert.equal(s.of('talks.sync').length - calm, 4);
    line.doing('typing');
    await pass(10_000);
    assert.ok(s.of('talks.sync').length - calm - 4 >= 5);
  });

  test('in the background it asks nothing; after a long break what came is „nowe”, not a row of buzzes', async () => {
    const s = server();
    s.jan('raz');
    const { client, line, kinds } = await start(s);
    line.show();
    await pass(20);
    line.seen(1);
    await pass(2_100);
    client.setActive(false);
    const before = s.of('talks.sync').length;
    s.jan('dwa');
    s.jan('trzy');
    await pass(60_000);
    assert.equal(s.of('talks.sync').length, before);
    client.setActive(true);
    await pass(20);
    assert.deepEqual(kinds(), []);
    assert.deepEqual(line.view().items.map(({ firstNew }) => firstNew), [false, true, false]);
  });

  test('what I have seen goes with the next question; leaving at once says it too', async () => {
    const s = server();
    s.jan('raz');
    s.jan('dwa');
    const { line } = await start(s);
    const close = line.show();
    await pass(20);
    line.seen(1);
    await pass(2_010);
    assert.equal(s.of('talks.sync').at(-1)?.args.readTo, 1);
    await pass(2_010);
    assert.equal(s.of('talks.sync').at(-1)?.args.readTo, undefined, 'once is enough');
    line.seen(2);
    close();
    await pass(20);
    assert.equal(s.of('talks.sync').at(-1)?.args.readTo, 2);
    const last = s.of('talks.sync').length;
    await pass(10_000);
    assert.equal(s.of('talks.sync').length, last);
  });

  test('„pisze” goes out at once, is repeated while keys are pressed and ends by itself', async () => {
    const s = server();
    const { line } = await start(s);
    line.show();
    await pass(20);
    line.doing('typing');
    await pass(20);
    assert.equal(s.of('talks.sync').at(-1)?.args.doing, 'typing');
    line.doing('typing');
    line.doing('typing');
    await pass(20);
    assert.equal(s.of('talks.sync').length, 2, 'one question for many keys');
    await pass(2_000);
    assert.equal(s.of('talks.sync').at(-1)?.args.doing, 'typing');
    await pass(5_000);
    assert.equal(s.of('talks.sync').at(-1)?.args.doing, undefined);
    s.others([{ personId: 'jan', what: 'recording' }, { personId: 'nobody', what: 'typing' }]);
    await pass(2_100);
    assert.deepEqual(line.view().doing.map(({ person, what }) => [person.name, what]), [['Jan Kos', 'recording']]);
  });

  test('older pages, also until a quoted message is found', async () => {
    const s = server();
    for (let i = 1; i <= 9; i++) s.jan(String(i));
    const { line, texts } = await start(s);
    line.show();
    await pass(20);
    assert.deepEqual([texts(), line.view().hasOlder], [['7', '8', '9'], true]);
    const found = line.find('m2');
    await pass(100);
    assert.equal(await found, 'm2');
    assert.deepEqual([texts().length, line.view().hasOlder], [9, false]);
    assert.equal(await line.find('gone'), null);
  });

  test('no connection: an error only when there is nothing to show; it comes back by itself', async () => {
    const s = server();
    s.jan('raz');
    s.at.down = true;
    const { line, texts } = await start(s);
    line.show();
    await pass(20);
    assert.deepEqual([line.view().status, line.view().error?.code], ['error', 'offline']);
    s.at.down = false;
    await pass(5_000);
    assert.deepEqual([line.view().status, texts()], ['ready', ['raz']]);
    s.at.down = true;
    await pass(3_000);
    assert.deepEqual([line.view().status, line.view().old, texts()], ['ready', true, ['raz']]);
  });

  test('taken out of the conversation: it says so once, shows nothing and stops asking', async () => {
    const s = server();
    s.jan('raz');
    const { line, kinds } = await start(s);
    line.show();
    await pass(20);
    s.at.refuse = new ApiError('not_found', {});
    await pass(2_100);
    assert.deepEqual([line.view().status, line.view().error?.code, line.view().items.length, kinds()], ['error', 'not_found', 0, ['gone']]);
    const before = s.of('talks.sync').length;
    await pass(20_000);
    assert.equal(s.of('talks.sync').length, before);
    s.at.refuse = null;
    line.retry();
    await pass(20);
    assert.equal(line.view().status, 'ready');
  });
});

describe('sending', () => {
  test('the row is there at once and keeps its key when it is confirmed', async () => {
    const s = server();
    s.jan('raz');
    const { line, texts, kinds } = await start(s);
    line.show();
    await pass(20);
    const key = line.send({ type: 'text', text: '  hej  ' }, { effect: 'confetti' });
    assert.deepEqual([texts(), kinds()], [['raz', 'hej (waiting)'], ['effect']]);
    await pass(100);
    assert.deepEqual([texts(), kinds()], [['raz', 'hej'], ['effect', 'sent']]);
    assert.equal(line.view().items.at(-1)?.key, key);
    assert.equal(line.send({ type: 'text', text: '   ' }), null);
    await pass(5_000);
    assert.deepEqual(texts(), ['raz', 'hej'], 'one row, also after the list has it');
  });

  test('one after another, in the order of writing', async () => {
    const s = server();
    const { line } = await start(s);
    line.show();
    await pass(20);
    for (const text of ['1', '2', '3']) line.send({ type: 'text', text });
    await pass(15);
    assert.equal(s.of('talks.send').length, 2, 'the third waits for the second');
    await pass(100);
    assert.deepEqual(s.rows.map(({ content }) => content.type === 'text' && content.text), ['1', '2', '3']);
  });

  test('the answer gets lost: the same key again, one message', async () => {
    const s = server();
    const { line, texts } = await start(s);
    line.show();
    await pass(20);
    s.at.loseAnswer = true;
    line.send({ type: 'text', text: 'hej' });
    await pass(20);
    s.at.loseAnswer = false;
    await pass(6_000);
    assert.equal(s.rows.length, 1);
    assert.equal(new Set(s.of('talks.send').map(({ onceKey }) => onceKey)).size, 1);
    assert.deepEqual(texts(), ['hej']);
  });

  test('without a connection it waits as long as it has to, then goes by itself', async () => {
    const s = server();
    const { line, talks, texts } = await start(s);
    const close = line.show();
    await pass(20);
    s.at.down = true;
    line.send({ type: 'text', text: 'z piwnicy' });
    await pass(10 * 60_000);
    assert.deepEqual([texts(), talks.unsent('t')], [['z piwnicy (waiting)'], 'waiting']);
    close();
    s.at.down = false;
    await pass(40_000);
    assert.deepEqual([s.rows.length, talks.unsent('t')], [1, null], 'also when the conversation is closed');
  });

  test('refused: it says why, the next one goes, and trying again sends it', async () => {
    const s = server();
    const { line, talks, texts, kinds } = await start(s);
    line.show();
    await pass(20);
    s.at.terms = false;
    const key = line.send({ type: 'text', text: 'hej' })!;
    await pass(50);
    assert.deepEqual([texts(), kinds(), talks.unsent('t')], [['hej (failed)'], ['failed'], 'failed']);
    assert.equal(line.view().items[0]?.error?.code, 'not_allowed');
    s.at.terms = true;
    line.send({ type: 'text', text: 'drugie' });
    await pass(50);
    assert.deepEqual(texts(), ['drugie', 'hej (failed)']);
    talks.again('t', key);
    await pass(50);
    assert.deepEqual(texts(), ['drugie', 'hej']);
  });

  test('a refused one can be thrown away, one on its way cannot', async () => {
    const s = server();
    const { line, talks, texts } = await start(s);
    line.show();
    await pass(20);
    const key = line.send({ type: 'text', text: 'hej' })!;
    await pass(5);
    assert.equal(talks.drop('t', key), false);
    await pass(50);
    s.at.terms = false;
    const other = line.send({ type: 'text', text: 'nie' })!;
    await pass(50);
    assert.equal(talks.drop('t', other), true);
    assert.deepEqual(texts(), ['hej']);
  });

  test('a photo is sent once, however often the message is tried', async () => {
    const s = server();
    const { line, texts } = await start(s);
    line.show();
    await pass(20);
    s.at.loseAnswer = true;
    line.send({ type: 'photo', file: new Blob(['x']), width: 4, height: 3 });
    assert.ok(line.view().items[0]?.file?.startsWith('blob:'), 'the picture from this phone');
    await pass(100);
    s.at.loseAnswer = false;
    await pass(8_000);
    assert.deepEqual([s.at.uploads, s.rows.length, texts().length], [1, 1, 1]);
    assert.ok(line.view().items[0]?.file?.startsWith('blob:'), 'and it stays, so the picture does not blink');
  });
});

describe('the phone', () => {
  test('the app dies with a message on its way: it goes at the next start, the half-written one is there too', async () => {
    const s = server();
    const notes = memoryNotes();
    const first = await start(s, notes);
    first.line.show();
    await pass(20);
    s.at.down = true;
    first.line.send({ type: 'text', text: 'hej' }, { replyTo: s.jan('tajne') });
    first.talks.setDraft('t', 'jutro o');
    await pass(1_000);
    assert.ok(!notes.get(NOTE.outbox)?.includes('tajne'), 'words of others do not stay on the phone');
    const key = s.of('talks.send')[0]?.onceKey;
    first.talks.stop();
    first.client.stop();
    s.at.down = false;
    const second = await start(s, notes);
    assert.equal(second.talks.draft('t'), 'jutro o');
    await pass(100);
    assert.equal(s.of('talks.send').at(-1)?.onceKey, key);
    assert.equal(s.rows.filter(({ me }) => me).length, 1);
  });

  test('another person on this phone finds nothing of the last one, and nothing goes out in their name', async () => {
    const s = server();
    const { line, talks, notes } = await start(s);
    line.show();
    await pass(20);
    s.at.down = true;
    line.send({ type: 'text', text: 'od Oli' });
    talks.setDraft('t', 'sekret');
    await pass(1_000);
    assert.ok(notes.get(NOTE.outbox));
    s.become(null);
    await pass(10);
    assert.deepEqual([notes.get(NOTE.outbox), talks.draft('t'), line.view().items.length, line.view().error?.code], [null, '', 0, 'not_signed_in']);
    s.at.down = false;
    s.become('ewa');
    await pass(60_000);
    assert.equal(s.rows.length, 0);
  });

  test('an answer meant for the last person comes too late', async () => {
    const s = server();
    s.jan('do Oli');
    const { line, texts } = await start(s);
    s.at.slow['talks.sync'] = [500];
    line.show();
    await pass(100);
    s.become(null);
    await pass(1_000);
    assert.deepEqual([texts(), line.view().status], [[], 'error']);
  });

  test('a day old: nobody knows whether it arrived, so a person decides', async () => {
    const s = server();
    const notes = memoryNotes();
    const first = await start(s, notes);
    s.at.down = true;
    first.talks.send('t', { type: 'text', text: 'hej' });
    await pass(1_000);
    first.talks.stop();
    first.client.stop();
    s.at.down = false;
    mock.timers.setTime(START + 25 * 3_600_000);
    const before = s.of('talks.send').length;
    const second = await start(s, notes);
    await pass(1_000);
    assert.deepEqual([second.talks.unsent('t'), s.of('talks.send').length], ['failed', before]);
  });

  test('the demo writes nothing down', async () => {
    const s = server('demo');
    const { talks, notes } = await start(s);
    talks.setDraft('t', 'hej');
    await pass(1_000);
    assert.equal(notes.get(NOTE.outbox), null);
  });
});

describe('changes', () => {
  test('a heart put on, taken off and changed quickly: three calls in order, the last one stays', async () => {
    const s = server();
    s.jan('raz');
    const { line } = await start(s);
    line.show();
    await pass(20);
    const mine = () => line.view().items[0]?.message.reactions.map(({ key }) => key);
    void line.react('m1', 'heart');
    assert.deepEqual(mine(), ['heart']);
    void line.react('m1', null);
    void line.react('m1', 'fire');
    const seen = new Set<string>();
    line.subscribe(() => seen.add(JSON.stringify(mine())));
    await pass(200);
    assert.deepEqual([...seen], [], 'the row does not blink through the older answers');
    assert.deepEqual([mine(), s.rows[0]?.reactions.map(({ key }) => key)], [['fire'], ['fire']]);
    assert.deepEqual(s.of('talks.react').map(({ args }) => args.key), ['heart', null, 'fire']);
    await pass(5_000);
    assert.deepEqual(mine(), ['fire']);
  });

  test('the calls about one message never overtake each other', async () => {
    const s = server();
    s.jan('raz');
    const { line } = await start(s);
    line.show();
    await pass(20);
    s.at.slow['talks.react'] = [300];
    void line.react('m1', 'heart');
    void line.react('m1', 'fire');
    await pass(100);
    assert.equal(s.of('talks.react').length, 1);
    await pass(300);
    assert.deepEqual(s.rows[0]?.reactions.map(({ key }) => key), ['fire']);
  });

  test('an answer that left before my change does not take it off the screen', async () => {
    const s = server();
    s.jan('raz');
    const { line } = await start(s);
    line.show();
    await pass(20);
    s.at.slow['talks.sync'] = [500, 500];
    s.jan('dwa');
    await pass(2_050);
    assert.equal(s.of('talks.sync').length, 2, 'the old answer is on its way');
    const seen = new Set<string>();
    void line.react('m1', 'heart');
    const off = line.subscribe(() => seen.add(line.view().items[0]!.message.reactions.map(({ key }) => key).join()));
    await pass(3_000);
    off();
    assert.deepEqual([...seen], ['heart']);
  });

  test('refused: it goes back and the caller learns why', async () => {
    const s = server();
    s.jan('raz');
    const { line } = await start(s);
    line.show();
    await pass(20);
    s.rows[0]!.id = 'other';
    const work = line.react('m1', 'heart');
    await pass(50);
    const outcome = await work;
    assert.ok(!outcome.ok && outcome.error?.code === 'not_found');
    assert.deepEqual(line.view().items[0]?.message.reactions, []);
  });
});
