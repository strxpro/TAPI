import { deepStrictEqual as equal, ok } from 'node:assert';
import { isRecord } from '../_shared/db.ts';
import type { ExpoMessage } from '../push/expo.ts';
import push, { heldBack, type PushMessage, type PushResult, readMessage, timing, toExpo } from '../push/handler.ts';
import cleanFiles from '../clean-files/handler.ts';
import { argsOf, type Call, inWorld, post, tick, type World } from './world.ts';

const SEND = '/push/send';
const RECEIPTS = '/push/getReceipts';
timing.pause = () => Promise.resolve();

/** Any hour of the day, so the test says the same at night. */
const NEVER_QUIET = { from: '00:00', to: '00:00' };
const message = (n: number, extra: Partial<PushMessage> = {}): PushMessage => ({
  id: `m${n}`, notificationId: `n${n}`, token: `ExponentPushToken[t${n}]`, topic: 'bookings', title: 'Rezerwacja przyjęta',
  body: 'Café Nokturn, 5 sty o 18:30. Do zobaczenia.', link: { to: 'booking', bookingId: `b${n}` }, badge: 2, consent: false,
  quiet: NEVER_QUIET, expiresAt: null, attempt: 1, silent: false, ...extra,
});
const many = (n: number, from = 0) => Array.from({ length: n }, (_, i) => message(from + i));

/** An outbox that gives every batch once. */
function outbox(...batches: unknown[][]) {
  return {
    '/rpc/edge_push_take': () => ({ messages: batches.shift() ?? [] }),
    '/rpc/edge_push_report': () => ({ ok: true }),
    '/rpc/edge_push_tickets': () => ({ tickets: [] }),
  };
}
const sentIn = ({ body }: Call): ExpoMessage[] => (Array.isArray(body) ? body : []);
const reported = (world: World): PushResult[] =>
  world.to('edge_push_report').flatMap((call) => argsOf(call).results as PushResult[]);
const okTickets = (call: Call) => ({ data: sentIn(call).map(({ to }) => ({ status: 'ok', id: `ticket-${to}` })) });
const refuse = (error: string) => ({ status: 'error', message: error, details: { error } });

Deno.test('a message goes out with what the phone needs and nothing is sent twice', async () => {
  await inWorld({ ...outbox([message(1)]), [SEND]: okTickets }, async (world) => {
    const answer = await tick(push);
    equal([answer.status, answer.body], [200, { messages: { sent: 1 }, receipts: {}, stopped: null }]);
    equal(world.to(SEND).length, 1);
    equal(sentIn(world.to(SEND)[0] as Call), [{
      to: 'ExponentPushToken[t1]', title: 'Rezerwacja przyjęta', body: 'Café Nokturn, 5 sty o 18:30. Do zobaczenia.',
      data: { id: 'n1', link: { to: 'booking', bookingId: 'b1' } }, channelId: 'bookings', priority: 'high', sound: 'default',
      collapseId: 'n1', tag: 'n1', badge: 2,
    }]);
    equal(reported(world), [{ id: 'm1', outcome: 'sent', ticket: 'ticket-ExponentPushToken[t1]' }]);
    equal(world.to(SEND)[0]?.headers.get('authorization'), null);
  });
});

Deno.test('nobody but the clock can start it', async () => {
  await inWorld({}, async (world) => {
    equal((await post(push, {}, { authorization: 'Bearer service-key' })).status, 401);
    equal(world.calls.length, 0);
  });
});

Deno.test('1200 messages: three takes, at most 100 in a request, each phone once', async () => {
  const all = many(1200);
  await inWorld({ ...outbox(all.slice(0, 500), all.slice(500, 1000), all.slice(1000)), [SEND]: okTickets }, async (world) => {
    equal((await tick(push)).body, { messages: { sent: 1200 }, receipts: {}, stopped: null });
    const chunks = world.to(SEND).map(sentIn);
    equal([chunks.length, Math.max(...chunks.map((chunk) => chunk.length))], [12, 100]);
    equal(new Set(chunks.flat().map(({ to }) => to)).size, 1200);
    equal(new Set(reported(world).map(({ id }) => id)).size, 1200);
  });
});

Deno.test('each answer of Expo has its own ending', async () => {
  const tickets = [
    { status: 'ok', id: 'T' }, refuse('DeviceNotRegistered'), refuse('MessageRateExceeded'), refuse('MessageTooBig'),
    refuse('InvalidCredentials'), { status: 'error', message: '?' },
  ];
  await inWorld({ ...outbox([...many(5), message(5, { attempt: 5 })]), [SEND]: () => ({ data: tickets }) }, async (world) => {
    await tick(push);
    equal(reported(world), [
      { id: 'm0', outcome: 'sent', ticket: 'T' },
      { id: 'm1', outcome: 'dead', error: 'DeviceNotRegistered' },
      { id: 'm2', outcome: 'retry', afterS: 30, error: 'MessageRateExceeded' },
      { id: 'm3', outcome: 'failed', error: 'MessageTooBig' },
      { id: 'm4', outcome: 'failed', error: 'InvalidCredentials' },
      { id: 'm5', outcome: 'failed', error: 'unknown' },
    ]);
  });
});

Deno.test('Expo is down: everything waits longer each time, the fifth try is the last', async () => {
  const waiting = [1, 2, 3, 4, 5].map((attempt) => message(attempt, { attempt }));
  await inWorld({ ...outbox(waiting, many(1, 9)), [SEND]: () => new Response('<html>', { status: 503 }) }, async (world) => {
    const answer = await tick(push);
    equal(isRecord(answer.body) && answer.body.stopped, 'http 503');
    equal(reported(world).map((one) => (one.outcome === 'retry' ? one.afterS : one.outcome)), [30, 120, 480, 1920, 'failed']);
    equal(world.to('edge_push_take').length, 1, 'does not knock again in the same minute');
    equal(world.to('edge_push_tickets').length, 0);
  });
  await inWorld({ ...outbox(many(1)), [SEND]: () => Response.json({ errors: [{ code: 'TOO_MANY_REQUESTS' }] }, { status: 429, headers: { 'retry-after': '600' } }) }, async (world) => {
    await tick(push);
    equal(reported(world), [{ id: 'm0', outcome: 'retry', afterS: 600, error: 'http 429 TOO_MANY_REQUESTS' }]);
  });
  await inWorld({ ...outbox(many(1)), [SEND]: () => { throw new TypeError('no network'); } }, async (world) => {
    await tick(push);
    equal(reported(world), [{ id: 'm0', outcome: 'retry', afterS: 30, error: 'network: TypeError' }]);
  });
});

Deno.test('one bad message does not stop the other 99', async () => {
  const answer = (call: Call) =>
    sentIn(call).some(({ to }) => to === 'ExponentPushToken[t37]')
      ? Response.json({ errors: [{ code: 'VALIDATION_ERROR' }] }, { status: 400 })
      : okTickets(call);
  await inWorld({ ...outbox(many(100)), [SEND]: answer }, async (world) => {
    equal((await tick(push)).body, { messages: { sent: 99, failed: 1 }, receipts: {}, stopped: null });
    equal(reported(world).find(({ outcome }) => outcome === 'failed'), { id: 'm37', outcome: 'failed', error: 'http 400 VALIDATION_ERROR' });
    ok(world.to(SEND).length < 20);
  });
});

Deno.test('Expo breaks in the middle of the search: what is out is not sent again', async () => {
  let asked = 0;
  const answer = (call: Call) =>
    ++asked === 1 ? new Response('{}', { status: 400 }) : asked === 2 ? okTickets(call) : new Response('{}', { status: 502 });
  await inWorld({ ...outbox(many(10)), [SEND]: answer }, async () => {
    equal((await tick(push)).body, { messages: { sent: 5, retry: 5 }, receipts: {}, stopped: null });
  });
});

Deno.test('a wrong number of tickets is not guessed', async () => {
  await inWorld({ ...outbox(many(3)), [SEND]: () => ({ data: [{ status: 'ok', id: 'T' }] }) }, async (world) => {
    await tick(push);
    equal(reported(world).map(({ outcome }) => outcome), ['retry', 'retry', 'retry']);
  });
});

Deno.test('an unreported message is reported again, and when the database is gone nothing more is sent', async () => {
  let tries = 0;
  const flaky = { '/rpc/edge_push_report': () => (++tries < 3 ? new Response('{}', { status: 500 }) : { ok: true }) };
  await inWorld({ ...outbox(many(1)), ...flaky, [SEND]: okTickets }, async () => equal((await tick(push)).status, 200));
  equal(tries, 3);
  const gone = { '/rpc/edge_push_report': () => new Response('{}', { status: 500 }) };
  await inWorld({ ...outbox(many(500), many(500, 500)), ...gone, [SEND]: okTickets }, async (world) => {
    equal((await tick(push)).status, 500);
    equal(world.to(SEND).length, 5);
  });
});

Deno.test('a broken outbox that repeats itself cannot flood a phone', async () => {
  const again = many(500);
  await inWorld({ ...outbox(again, again), [SEND]: okTickets }, async (world) => {
    equal((await tick(push)).status, 500);
    equal(world.to(SEND).flatMap(sentIn).length, 500);
  });
});

Deno.test('unreadable rows are closed, not sent and not repeated', async () => {
  await inWorld({ ...outbox([{ id: 'x' }, { ...message(1), topic: 'ads' }, { ...message(2), expiresAt: 'soon' }]) }, async (world) => {
    await tick(push);
    equal(reported(world).map(({ id, outcome }) => [id, outcome]), [['x', 'failed'], ['m1', 'failed'], ['m2', 'failed']]);
  });
  equal(readMessage({ ...message(1), consent: 'yes' })?.consent, false);
  equal(readMessage({ ...message(1), badge: -1 })?.badge, null);
});

Deno.test('offers: only with consent, never at night, never late', () => {
  const quiet = { from: '21:00', to: '09:00' };
  const offer = (extra: Partial<PushMessage> = {}) => message(1, { topic: 'offers', consent: true, quiet, ...extra });
  const [day, night] = [new Date('2027-01-05T12:00:00Z'), new Date('2027-01-05T21:15:00Z')];
  equal(heldBack(offer(), day), null);
  equal(heldBack(offer({ consent: false }), day), { id: 'm1', outcome: 'dropped', error: 'consent' });
  equal(heldBack(offer(), night), { id: 'm1', outcome: 'hold', until: '2027-01-06T08:00:00.000Z' });
  equal(heldBack(offer({ expiresAt: '2027-01-06T01:00:00Z' }), night), { id: 'm1', outcome: 'dropped', error: 'expired' });
  equal(heldBack(message(1, { quiet }), night), null, 'a booking may come at night');
  equal(heldBack(message(1, { expiresAt: '2027-01-05T11:59:00Z' }), day), { id: 'm1', outcome: 'dropped', error: 'expired' });
  equal(heldBack(message(1, { token: 'abc' }), day), { id: 'm1', outcome: 'dead', error: 'bad_token' });

  const sent = toExpo(offer({ badge: null }), day);
  equal([sent.channelId, sent.priority, sent.sound, 'badge' in sent], ['offers', 'normal', null, false]);
  equal(sent.expiration, Date.parse('2027-01-05T20:00:00Z') / 1000, 'a phone switched on at night stays silent');
  equal([...toExpo(message(1, { body: 'ż'.repeat(1000) }), day).body].length, 400);
});

Deno.test('news of followed venues, new places and news of TAPI: asked for one by one, silent, never at night', () => {
  const quiet = { from: '21:00', to: '09:00' };
  const [day, night] = [new Date('2027-01-05T12:00:00Z'), new Date('2027-01-05T21:15:00Z')];
  for (const topic of ['follows', 'discover', 'news'] as const) {
    const one = message(1, { topic, quiet });
    equal(heldBack(one, day), null, 'the consent for offers has nothing to do with it');
    equal(heldBack(one, night), { id: 'm1', outcome: 'hold', until: '2027-01-06T08:00:00.000Z' });
    equal([toExpo(one, day).channelId, toExpo(one, day).sound], ['offers', null]);
  }
});

Deno.test('a conversation: the first message rings, the next ones change it without a sound', () => {
  const day = new Date('2027-01-05T12:00:00Z');
  const link = { to: 'talk', talkId: 't1' };
  const chat = (extra: Partial<PushMessage> = {}) => toExpo(message(1, { topic: 'social', title: 'Kasia', link, ...extra }), day);
  const [first, next] = [chat({ body: 'Idziemy?' }), chat({ body: 'Halo', silent: true, badge: 3 })];
  equal([first.sound, first.priority, first.channelId, first.interruptionLevel], ['default', 'high', 'social', undefined]);
  equal([next.sound, next.priority, next.channelId, next.interruptionLevel], [null, 'normal', 'social_quiet', 'passive']);
  equal([next.collapseId, next.tag], [first.collapseId, first.tag], 'it replaces the first one');
  equal([next.body, next.badge, next.data], ['Halo', 3, { id: 'n1', link }], 'a quiet one still says what is new and where it leads');
});

Deno.test('on an iPhone one conversation is one stack, whatever came from it', () => {
  const day = new Date('2027-01-05T12:00:00Z');
  const thread = (n: number, link: PushMessage['link']) => toExpo(message(n, { link }), day).threadId;
  equal(thread(1, { to: 'talk', talkId: 't1' }), thread(2, { to: 'talk', talkId: 't1' }));
  equal(thread(3, { to: 'room', roomId: 'r1' }), 'r1');
  equal('threadId' in toExpo(message(4), day), false, 'a booking is not a conversation');
});

Deno.test('an older database that says nothing about silence rings', () => {
  const { silent: _, ...old } = message(1);
  equal(readMessage(old)?.silent, false);
  equal(readMessage({ ...old, silent: 'yes' })?.silent, false);
  equal(readMessage({ ...old, silent: true })?.silent, true);
});

Deno.test('receipts: delivered, dead phone, not ready yet', async () => {
  const rows = ['a', 'b', 'c', 'd'].map((id) => ({ id, ticket: `T${id}` }));
  await inWorld({
    ...outbox([]),
    '/rpc/edge_push_tickets': () => ({ tickets: rows }),
    [RECEIPTS]: () => ({ data: { Ta: { status: 'ok' }, Tb: refuse('DeviceNotRegistered'), Td: refuse('InvalidCredentials') } }),
  }, async (world) => {
    equal((await tick(push)).body, { messages: {}, receipts: { delivered: 1, dead: 1, failed: 1 }, stopped: null });
    equal(world.to(RECEIPTS)[0]?.body, { ids: ['Ta', 'Tb', 'Tc', 'Td'] });
    equal(reported(world).map(({ id, outcome }) => [id, outcome]), [['a', 'delivered'], ['b', 'dead'], ['d', 'failed']]);
  });
});

Deno.test('the access token of Expo is used when it is set', async () => {
  await inWorld({ ...outbox(many(1)), [SEND]: okTickets }, async (world) => {
    await tick(push);
    equal(world.to(SEND)[0]?.headers.get('authorization'), 'Bearer expo-token');
  }, { EXPO_ACCESS_TOKEN: 'expo-token' });
});

Deno.test('files: deleted from the storage first, forgotten after', async () => {
  const files = [
    { bucket: 'public', path: 'a/1.jpg' }, { bucket: 'private', path: '2.jpg' }, { bucket: 'public', path: '3.jpg' },
    { bucket: 'public', path: '' }, { bucket: 'public', path: '../x' }, { bucket: 'public', path: 'folder/' },
  ];
  await inWorld({ '/rpc/edge_files_take': () => ({ files }), '/storage/v1/object/': () => [], '/rpc/edge_files_done': () => ({ ok: true }) }, async (world) => {
    equal((await tick(cleanFiles)).body, { removed: 3 });
    equal(world.to('/storage/').map(({ method, url, body }) => [method, url.pathname, body]), [
      ['DELETE', '/storage/v1/object/public', { prefixes: ['a/1.jpg', '3.jpg'] }],
      ['DELETE', '/storage/v1/object/private', { prefixes: ['2.jpg'] }],
    ]);
  });
  await inWorld({ '/rpc/edge_files_take': () => ({ files }), '/storage/v1/object/': () => new Response('no', { status: 500 }) }, async (world) => {
    equal((await tick(cleanFiles)).status, 500);
    equal(world.to('edge_files_done').length, 0);
  });
});
