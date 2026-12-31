import { deepStrictEqual as equal, ok } from 'node:assert';
import google from '../venues-google/handler.ts';
import { argsOf, inWorld, pgError, post } from './world.ts';

const KEYS = { GOOGLE_CARD_KEY: 'card-key', GOOGLE_PLACES_KEY: 'finder-key' };
const ID = 'ChIJ_test-place_0001';
const ask = { name: 'Zamkowa', address: 'ul. Zamkowa 5', town: 'Skoczów', lat: 49.802, lng: 18.7893, nearM: 200 };
type Answers = Parameters<typeof inWorld>[0];
const world = (extra: Answers = {}): Answers => ({
  '/rpc/edge_google_begin': () => ({ placeId: null, ask }),
  '/rpc/edge_google_found': () => ({ ok: true }),
  '/auth/v1/user': () => ({ id: 'p1' }),
  'places.googleapis.com': () => ({ places: [{ id: ID }] }),
  ...extra,
});

Deno.test('a known place: no question to Google at all', async () => {
  await inWorld(world({ '/rpc/edge_google_begin': () => ({ placeId: ID, ask: null }) }), async (w) => {
    const answer = await post(google, { venueId: 'zamkowa' }, { 'x-real-ip': '203.0.113.7' });
    equal([answer.status, answer.body], [200, { placeId: ID, key: 'card-key' }]);
    equal(w.to('googleapis').length, 0);
    // Without an account the address counts, as the gateway saw it.
    equal([w.to('edge_google_begin')[0]?.headers.get('x-guest-address'), argsOf(w.to('edge_google_begin')[0])], ['203.0.113.7', { venueId: 'zamkowa' }]);
  }, KEYS);
});

Deno.test('a new place: one question, only about the number, only around our pin, and only the number is kept', async () => {
  await inWorld(world(), async (w) => {
    equal((await post(google, { venueId: 'zamkowa' }, { authorization: 'Bearer person' })).body, { placeId: ID, key: 'card-key' });
    const [call, ...more] = w.to('googleapis');
    equal([more.length, call?.headers.get('x-goog-fieldmask'), call?.headers.get('x-goog-api-key')], [0, 'places.id', 'finder-key']);
    const { textQuery, pageSize, locationRestriction: { rectangle: { low, high } } } = call?.body as { textQuery: string; pageSize: number; locationRestriction: { rectangle: Record<'low' | 'high', { latitude: number; longitude: number }> } };
    equal([textQuery, pageSize], ['Zamkowa, ul. Zamkowa 5, Skoczów', 1]);
    ok(low.latitude < ask.lat && ask.lat < high.latitude && low.longitude < ask.lng && ask.lng < high.longitude);
    ok((high.latitude - low.latitude) * 111_320 < 401 && (high.longitude - low.longitude) * 111_320 * Math.cos(0.869) < 402);
    equal(argsOf(w.to('edge_google_found')[0]), { venueId: 'zamkowa', placeId: ID });
    equal(argsOf(w.to('edge_google_begin')[0]), { venueId: 'zamkowa', personId: 'p1' });
  }, KEYS);
});

Deno.test('the phone cannot bring its own key, place or person', async () => {
  await inWorld(world(), async (w) => {
    const evil = { venueId: 'zamkowa', placeId: 'ChIJ_neighbour_0001', key: 'stolen', personId: 'p2', perDay: 9999, ask: { name: 'Sąsiad' } };
    equal((await post(google, evil)).body, { placeId: ID, key: 'card-key' });
    ok(!JSON.stringify(w.calls.map(({ body, headers }) => [body, [...headers]])).match(/neighbour|stolen|p2|Sąsiad|9999/));
  }, KEYS);
  for (const venueId of [undefined, null, '', 7, {}, ['zamkowa'], 'x'.repeat(81)]) {
    await inWorld(world(), async (w) => {
      equal((await post(google, { venueId })).status, 422);
      equal(w.calls.length, 0);
    }, KEYS);
  }
});

Deno.test('switched off, used up or unknown: Google hears nothing', async () => {
  const cases: [string, Answers, Record<string, string>, number][] = [
    ['no keys', {}, {}, 403],
    ['one key', {}, { GOOGLE_CARD_KEY: 'card-key' }, 403],
    ['switch', { '/rpc/edge_google_begin': () => pgError('not_allowed', { reason: 'off' }) }, KEYS, 403],
    ['limit', { '/rpc/edge_google_begin': () => pgError('limit', { what: 'requests', max: 20, retryAt: null }) }, KEYS, 429],
    ['no such venue', { '/rpc/edge_google_begin': () => pgError('not_found', {}) }, KEYS, 404],
  ];
  for (const [name, answers, keys, status] of cases) {
    await inWorld(world(answers), async (w) => {
      equal((await post(google, { venueId: 'zamkowa' })).status, status, name);
      equal(w.to('googleapis').length, 0, name);
    }, keys);
  }
});

Deno.test('Google does not know the place, or answers strangely: nothing made up and nothing strange kept', async () => {
  for (const places of [[], undefined, [{ id: '../../etc' }], [{ id: 7 }], 'x']) {
    await inWorld(world({ 'places.googleapis.com': () => ({ places }) }), async (w) => {
      equal((await post(google, { venueId: 'zamkowa' })).body, null);
      equal(argsOf(w.to('edge_google_found')[0]), { venueId: 'zamkowa', placeId: null });
    }, KEYS);
  }
  const down: (() => unknown)[] = [() => Response.json({ error: { message: 'API key finder-key expired' } }, { status: 403 }), () => new Response('<html>', { status: 200 }), () => { throw new DOMException('late', 'TimeoutError'); }];
  for (const answer of down) {
    await inWorld(world({ 'places.googleapis.com': answer }), async (w) => {
      const { status, body } = await post(google, { venueId: 'zamkowa' });
      equal(status, 500);
      ok(!JSON.stringify(body).includes('key'), 'the words of Google stay in the log');
      equal(w.to('edge_google_found').length, 0);
    }, KEYS);
  }
});
