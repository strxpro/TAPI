import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { DataClient } from './client';
import { ApiError, type Api, type CallOptions, type MethodName, type Session } from './contract';
import { CODE_LIFE_MS, codeToType } from './session';
import { memoryNotes, NOTE } from './storage';
import { isRealTime, toUtc, toVenueTime, venueToday } from './time';

const START = Date.parse('2026-12-30T12:00:00Z');
type Handler = (args: Record<string, unknown>, options: CallOptions | undefined) => unknown;
type Sent = { method: MethodName; args: Record<string, unknown>; onceKey: string | undefined };

/** An engine that answers what the test tells it to, a few milliseconds later. */
function fake(mode: 'live' | 'demo', handlers: Partial<Record<MethodName, Handler>>, person: string | null = 'ola') {
  const sent: Sent[] = [];
  const listeners = new Set<(id: string | null) => void>();
  const at = { person, down: false, terms: true };
  const session = (): Session =>
    ({ me: at.person ? { id: at.person, termsAccepted: at.terms, blocked: null, isAdmin: false } : null, hasVenues: false, unread: 0, now: new Date().toISOString() }) as unknown as Session;
  const all: Partial<Record<MethodName, Handler>> = { 'session.get': session, ...handlers };
  const api = {
    mode, demo: null,
    async call(method: MethodName, args: Record<string, unknown> = {}, options?: CallOptions) {
      sent.push({ method, args, onceKey: options?.onceKey });
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (at.down) throw new ApiError('offline', {});
      const handler = all[method];
      if (!handler) throw new Error(`no answer for ${method}`);
      return structuredClone(await handler(args, options));
    },
    auth: {
      onChange(listener: (id: string | null) => void) {
        listeners.add(listener);
        queueMicrotask(() => listener(at.person));
        return () => void listeners.delete(listener);
      },
    },
    media: {},
  } as unknown as Api;
  return {
    api, sent, at,
    become(id: string | null) {
      at.person = id;
      for (const listener of listeners) listener(id);
    },
    count: (method: MethodName) => sent.filter((one) => one.method === method).length,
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

let open: DataClient[] = [];
async function start(engine: ReturnType<typeof fake>, notes = memoryNotes()) {
  const client = new DataClient();
  open.push(client);
  await client.use(engine.api, notes);
  return client;
}
const list = (...ids: string[]) => ({ items: ids.map((id) => ({ id, name: id, saved: false })), cursor: null });
const names = (client: DataClient) => {
  const { data } = client.peek('venues.list', {});
  return data?.items.map((item) => item.name);
};
const look = (client: DataClient, notify = () => {}) => client.watch('venues.list', {}, {}, notify);

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }));
afterEach(() => {
  for (const client of open) client.stop();
  open = [];
  mock.timers.reset();
});

describe('reading', () => {
  test('two screens, one request', async () => {
    const engine = fake('live', { 'venues.list': () => list('a') });
    const client = await start(engine);
    look(client);
    look(client);
    assert.equal(client.peek('venues.list', {}).status, 'loading');
    await pass(20);
    assert.deepEqual(names(client), ['a']);
    assert.equal(engine.count('venues.list'), 1);
  });

  test('an old answer is shown at once while it is asked for again; rows that did not change stay the same objects', async () => {
    let answer = list('a', 'b');
    const engine = fake('live', { 'venues.list': () => answer });
    const client = await start(engine);
    look(client)();
    await pass(20);
    const before = client.peek('venues.list', {});
    await pass(5_000);
    look(client)();
    assert.equal(engine.count('venues.list'), 1, 'still fresh');
    await pass(31_000);
    answer = { ...answer, items: [answer.items[0]!, { id: 'b', name: 'nowa', saved: false }] };
    look(client);
    const during = client.peek('venues.list', {});
    assert.equal(during.data, before.data);
    assert.equal(during.refreshing, true);
    await pass(20);
    const after = client.peek('venues.list', {});
    assert.equal(after.data?.items[0], before.data?.items[0]);
    assert.equal(after.data?.items[1]?.name, 'nowa');
  });

  test('a broken server: tried again quietly, then the error, then growing gaps', async () => {
    const engine = fake('live', { 'venues.list': () => { throw new ApiError('server', { ref: 'x1' }); } });
    const client = await start(engine);
    look(client);
    await pass(500);
    assert.equal(client.peek('venues.list', {}).status, 'loading');
    await pass(4_500);
    assert.equal(client.peek('venues.list', {}).error?.code, 'server');
    await pass(60_000);
    const tries = engine.count('venues.list');
    assert.ok(tries >= 5 && tries <= 8, `${tries} tries in a minute`);
  });

  test('a clear "no" is not repeated and old data disappears', async () => {
    let gone = false;
    const engine = fake('live', { 'venues.get': () => { if (gone) throw new ApiError('not_found', {}); return { id: 'v' }; } });
    const client = await start(engine);
    client.watch('venues.get', { venueId: 'v' }, {}, () => {});
    await pass(20);
    gone = true;
    void client.refetch('venues.get', { venueId: 'v' });
    await pass(20_000);
    const state = client.peek('venues.get', { venueId: 'v' });
    assert.equal(state.data, undefined);
    assert.equal(state.error?.code, 'not_found');
    assert.equal(engine.count('venues.get'), 2);
  });

  test('a lost connection: old answers stay and say so, its return asks again without a touch', async () => {
    const engine = fake('live', { 'venues.list': () => list('a') });
    const client = await start(engine);
    look(client);
    await pass(20);
    engine.at.down = true;
    void client.refetch('venues.list', {});
    await pass(20);
    const lost = client.peek('venues.list', {});
    assert.equal(client.online, false);
    assert.equal(lost.old, true);
    assert.equal(lost.data?.items.length, 1);
    engine.at.down = false;
    await pass(40_000);
    assert.equal(client.online, true);
    const back = client.peek('venues.list', {});
    assert.equal(back.old, false);
    assert.equal(back.error, null);
  });

  test('pages: more at the end, and "more" pressed during a refresh is not lost', async () => {
    const engine = fake('live', { 'venues.list': ({ cursor }) => (cursor ? list('c') : { ...list('a', 'b'), cursor: 'next' }) });
    const client = await start(engine);
    client.watch('venues.list', {}, {}, () => {}, true);
    await pass(20);
    void client.refetch('venues.list', {}, true);
    void client.loadMore('venues.list', {});
    await pass(50);
    const { data } = client.peek('venues.list', {}, true);
    assert.deepEqual(data?.items.map((item) => item.id), ['a', 'b', 'c']);
    assert.equal(data?.cursor, null);
  });
});

describe('writing', () => {
  const heart = (client: DataClient) =>
    client.write('saves.set', { type: 'venue', id: 'a', saved: true }, {
      optimistic: (change, { id, saved }) => change('venues.list', (page) => ({ ...page, items: page.items.map((item) => (item.id === id ? { ...item, saved } : item)) })),
    });
  const saved = (client: DataClient) => client.peek('venues.list', {}).data?.items[0]?.saved;

  test('shown at once, taken back when refused', async () => {
    const engine = fake('live', { 'venues.list': () => list('a'), 'saves.set': () => { throw new ApiError('not_found', {}); } });
    const client = await start(engine);
    look(client);
    await pass(20);
    const work = heart(client);
    await settle();
    assert.equal(saved(client), true);
    await pass(20);
    assert.equal(saved(client), false);
    const outcome = await work;
    assert.equal(!outcome.ok && outcome.error?.code, 'not_found');
  });

  test('confirmed: does not blink before the fresh answer, then the fresh answer wins', async () => {
    let on = false;
    const engine = fake('live', { 'venues.list': () => ({ ...list('a'), items: [{ id: 'a', name: 'a', saved: on }] }), 'saves.set': () => ((on = true), { saved: true }) });
    const client = await start(engine);
    const seen: unknown[] = [];
    look(client, () => seen.push(saved(client)));
    await pass(20);
    seen.length = 0;
    void heart(client);
    await pass(60);
    assert.ok(seen.length && seen.every((value) => value === true), JSON.stringify(seen));
    assert.equal(engine.count('venues.list'), 2);
  });

  const booking = { venueId: 'v', date: '2026-12-31', time: '19:00', party: 2, name: 'Ola' };

  test('one wish, one key: double tap, lost answer, another try, "sign in first" in between', async () => {
    let answer: () => unknown = () => { throw new ApiError('offline', {}); };
    const engine = fake('live', { 'bookings.create': () => answer() });
    const client = await start(engine);
    client.gate.listen((need) => need.resume());
    const twice = [client.write('bookings.create', booking), client.write('bookings.create', booking)];
    await pass(20);
    await Promise.all(twice);
    assert.equal(engine.count('bookings.create'), 1);
    mock.timers.setTime(START + 3_600_000);
    let refused = false;
    answer = () => {
      if (!refused) {
        refused = true;
        throw new ApiError('not_signed_in', {});
      }
      return { id: 'b1' };
    };
    const again = client.write('bookings.create', booking);
    await pass(40);
    assert.equal((await again).ok, true);
    const other = client.write('bookings.create', booking);
    await pass(20);
    await other;
    const keys = engine.sent.filter(({ method }) => method === 'bookings.create').map(({ onceKey }) => onceKey);
    assert.equal(keys.length, 4);
    assert.ok(keys[0]);
    assert.equal(new Set(keys.slice(0, 3)).size, 1);
    assert.notEqual(keys[3], keys[0], 'after a definite answer it is a new wish');
  });

  test('a write is never repeated by itself, other data is another key', async () => {
    const engine = fake('live', { 'bookings.create': () => { throw new ApiError('server', { ref: null }); } });
    const client = await start(engine);
    void client.write('bookings.create', booking);
    await pass(60_000);
    assert.equal(engine.count('bookings.create'), 1);
    void client.write('bookings.create', { ...booking, party: 3 });
    await pass(20);
    const [one, two] = engine.sent.filter(({ method }) => method === 'bookings.create');
    assert.notEqual(one?.onceKey, two?.onceKey);
  });

  test('demo: a write in one world refreshes an open screen of another in under 100 ms', async () => {
    const rows: { id: string }[] = [];
    const engine = fake('demo', { 'saves.list': () => ({ venues: [...rows], events: [] }), 'bookings.create': () => (rows.push({ id: 'b1' }), { id: 'b1' }) });
    const client = await start(engine);
    client.watch('saves.list', {}, {}, () => {});
    await pass(20);
    void client.write('bookings.create', booking);
    await pass(90);
    assert.equal(client.peek('saves.list', {}).data?.venues.length, 1);
  });
});

describe('the account', () => {
  test('a stranger is asked to sign in, then the action goes on; closed sheet = nothing happened', async () => {
    const engine = fake('live', { 'bookings.create': () => ({ id: 'b1' }) }, null);
    const client = await start(engine);
    let answer: 'cancel' | 'resume' = 'cancel';
    const reasons: unknown[] = [];
    client.gate.listen((need) => {
      reasons.push([need.lack, need.reason]);
      if (answer === 'resume') engine.become('ola');
      need[answer]();
    });
    const args = { venueId: 'v', date: '2026-12-31', time: '19:00', party: 2, name: 'Ola' };
    assert.deepEqual(await client.write('bookings.create', args), { ok: false, error: null });
    assert.equal(engine.count('bookings.create'), 0);
    answer = 'resume';
    const work = client.write('bookings.create', args);
    await pass(20);
    assert.equal((await work).ok, true);
    assert.deepEqual(reasons, [['session', 'booking'], ['session', 'booking']]);
  });

  test('new terms are asked for once; accepting them does not wait for itself', async () => {
    const engine = fake('live', { 'profile.acceptTerms': () => ((engine.at.terms = true), { me: null, now: new Date().toISOString() }), 'saves.set': () => ({ saved: true }) });
    engine.at.terms = false;
    const client = await start(engine);
    client.watch('session.get', {}, {}, () => {});
    await pass(20);
    assert.equal(client.lack(), 'terms');
    const asked: string[] = [];
    client.gate.listen((need) => {
      asked.push(need.lack);
      void client.write('profile.acceptTerms', { version: '1', age16: true, offersConsent: false, locale: 'pl' }).then((done) => (done.ok ? need.resume() : need.cancel()));
    });
    const work = client.write('saves.set', { type: 'venue', id: 'a', saved: true });
    await pass(60);
    assert.equal((await work).ok, true);
    assert.deepEqual(asked, ['terms']);
  });

  test('without a shell to open the sheet the refusal is said, not swallowed', async () => {
    const client = await start(fake('live', {}, null));
    const outcome = await client.write('saves.set', { type: 'venue', id: 'a', saved: true });
    assert.equal(!outcome.ok && outcome.error?.code, 'not_signed_in');
  });

  test('another person: nothing of the last one, also an answer that comes late', async () => {
    const engine = fake('live', { 'points.get': () => ({ balance: 120 }) });
    const notes = memoryNotes();
    const client = await start(engine, notes);
    const seen: unknown[] = [];
    client.watch('points.get', {}, {}, () => seen.push(client.peek('points.get', {}).data));
    await pass(20);
    await pass(4_000);
    assert.match(notes.get(NOTE.snapshot) ?? '', /120/);
    void client.refetch('points.get', {});
    seen.length = 0;
    engine.become(null);
    assert.equal(client.peek('points.get', {}).data, undefined);
    assert.equal(notes.get(NOTE.snapshot), null);
    await pass(50);
    assert.ok(seen.every((value) => value === undefined));
    assert.equal(client.peek('points.get', {}).error?.code, 'not_signed_in');
  });
});

describe('the last visit', () => {
  test('without a connection the phone shows what it remembers, and only to the same person', async () => {
    const notes = memoryNotes();
    const first = fake('live', { 'venues.list': () => list('a') });
    const one = await start(first, notes);
    look(one);
    await pass(20);
    one.setActive(false);

    const later = fake('live', {});
    later.at.down = true;
    const two = await start(later, notes);
    look(two);
    assert.deepEqual(names(two), ['a']);
    assert.equal(two.peek('venues.list', {}).old, true);
    await pass(20);
    assert.deepEqual(names(two), ['a']);

    const stranger = fake('live', {}, 'jan');
    stranger.at.down = true;
    const three = await start(stranger, notes);
    look(three);
    await pass(20);
    assert.equal(three.peek('venues.list', {}).data, undefined);
    assert.equal(three.peek('venues.list', {}).error?.code, 'offline');
  });

  test('the demo leaves no snapshot', async () => {
    const notes = memoryNotes();
    const client = await start(fake('demo', { 'venues.list': () => list('a') }), notes);
    look(client);
    await pass(5_000);
    client.setActive(false);
    assert.equal(notes.get(NOTE.snapshot), null);
  });
});

describe('the clock of a venue', () => {
  test('winter, summer, and back', () => {
    assert.equal(toUtc('2026-12-30', '19:00'), '2026-12-30T18:00:00.000Z');
    assert.equal(toUtc('2026-07-01', '19:00'), '2026-07-01T17:00:00.000Z');
    assert.deepEqual(toVenueTime('2026-07-01T22:30:00.000Z'), { date: '2026-07-02', time: '00:30' });
    assert.equal(venueToday(Date.parse('2026-12-30T23:30:00Z')), '2026-12-31');
    assert.equal(toUtc('2026-07-01', '19:00', 'Europe/London'), '2026-07-01T18:00:00.000Z');
  });
  test('the nights when the clock moves', () => {
    assert.equal(isRealTime('2027-03-28', '02:30'), false);
    assert.equal(toUtc('2027-03-28', '02:30'), '2027-03-28T01:30:00.000Z');
    assert.equal(toUtc('2027-03-28', '03:00'), '2027-03-28T01:00:00.000Z');
    assert.equal(toUtc('2026-10-25', '02:30'), '2026-10-25T00:30:00.000Z');
    assert.equal(toUtc('2026-10-25', '03:00'), '2026-10-25T02:00:00.000Z');
  });
});

describe('a sign-in code on its way', () => {
  test('the sheet goes on after a restart, with the code of its own engine only', async () => {
    const notes = memoryNotes();
    const at = Date.parse('2026-12-30T18:00:00Z');
    assert.equal(codeToType(notes, 'demo', at), null);
    await notes.set(NOTE.code, JSON.stringify({ email: 'ania@example.com', at, shown: '123456' }));
    assert.deepEqual(codeToType(notes, 'demo', at + 60_000), { email: 'ania@example.com', at, shown: '123456', waiting: true });
    assert.equal(codeToType(notes, 'demo', at + CODE_LIFE_MS)?.waiting, false);
    assert.equal(codeToType(notes, 'live', at + 60_000), null);
    await notes.set(NOTE.code, JSON.stringify({ email: 'ania@example.com', at }));
    assert.equal(codeToType(notes, 'demo', at + 60_000), null);
    assert.equal(codeToType(notes, 'live', at + 60_000)?.waiting, true);
  });
});
