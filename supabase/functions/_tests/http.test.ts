import { deepStrictEqual as equal, match, ok } from 'node:assert';
import { failure, Failure, personOf } from '../_shared/db.ts';
import { tidy } from '../_shared/gemini.ts';
import { forApp, forClock } from '../_shared/http.ts';
import { isQuiet, nextAt } from '../_shared/quiet.ts';
import { secret } from '../_shared/secret.ts';
import { inWorld, post, SECRET } from './world.ts';

const echo = forApp((body) => Promise.resolve(body));

Deno.test('only our own pages get CORS headers', async () => {
  const from = (origin: string) => post(echo, {}, { origin });
  equal((await from('https://tapi.app')).headers.get('access-control-allow-origin'), 'https://tapi.app');
  equal((await from('https://tapi.local')).headers.get('access-control-allow-origin'), 'https://tapi.local');
  for (const other of ['https://evil.test', 'null', 'https://tapi.app.evil.test', '']) {
    equal((await from(other)).headers.get('access-control-allow-origin'), null, other);
  }
  await inWorld({}, async () => {
    equal((await from('http://localhost:4321')).headers.get('access-control-allow-origin'), 'http://localhost:4321');
  }, { ALLOWED_ORIGINS: 'http://localhost:4321, http://localhost:8081' });
  const preflight = await echo(new Request('http://edge.test', { method: 'OPTIONS', headers: { origin: 'https://tapi.app' } }));
  equal([preflight.status, preflight.headers.get('access-control-allow-methods')], [204, 'POST, OPTIONS']);
});

Deno.test('a strange request gets an answer in the shape of the contract', async () => {
  equal((await echo(new Request('http://edge.test'))).status, 405);
  equal((await post(echo, '{')).body, { error: { code: 'invalid', details: { fields: { body: 'format' } } } });
  equal((await post(echo, '[1]')).status, 422);
  equal((await post(echo, { a: 'x'.repeat(40_000) })).body, { error: { code: 'invalid', details: { fields: { body: 'too_big' } } } });
  const realError = console.error;
  const log: unknown[][] = [];
  console.error = (...line) => log.push(line);
  try {
    const answer = await post(forApp(() => Promise.reject(new Error('password=abc'))), {});
    equal(answer.status, 500);
    ok(!JSON.stringify(answer.body).includes('password'));
    const { ref } = (answer.body as { error: { details: { ref: string } } }).error.details;
    match(ref, /^[0-9a-f]{8}$/);
    equal(log[0]?.[0], ref);
  } finally {
    console.error = realError;
  }
});

Deno.test('the clock needs the right, long secret', async () => {
  let ran = 0;
  const job = forClock(() => Promise.resolve(++ran));
  await inWorld({}, async () => {
    equal((await post(job, {})).status, 401);
    equal((await post(job, {}, { 'x-cron-secret': SECRET.slice(1) })).status, 401);
    equal((await post(job, {}, { authorization: `Bearer ${SECRET}` })).status, 401);
    equal(ran, 0);
    equal((await post(job, {}, { 'x-cron-secret': SECRET })).status, 200);
    equal(ran, 1);
  });
  await inWorld({}, async () => equal((await post(job, {}, { 'x-cron-secret': 'short' })).status, 500), { CRON_SECRET: 'short' });
  await inWorld({}, async () => equal((await post(job, {}, { 'x-cron-secret': '' })).status, 500), { CRON_SECRET: '' });
  equal(ran, 1);
});

Deno.test('a secret comes from the environment, otherwise from Vault, and is kept for a while', async () => {
  await inWorld({ '/rpc/get_secret': () => 'from-vault ' }, async (world) => {
    equal(await secret('CRON_SECRET'), SECRET);
    equal(await secret('GEMINI_API_KEY'), 'from-vault');
    equal(await secret('GEMINI_API_KEY'), 'from-vault');
    equal(world.calls.length, 1);
    equal(world.calls[0]?.headers.get('authorization'), 'Bearer service-key');
    equal(world.calls[0]?.body, { secret_name: 'GEMINI_API_KEY' });
  });
  await inWorld({ '/rpc/get_secret': () => new Response('{}', { status: 404 }) }, async () => {
    equal(await secret('GEMINI_API_KEY'), null);
  });
});

Deno.test('new API keys are not sent as a Bearer token', async () => {
  await inWorld({ '/rpc/get_secret': () => null }, async (world) => {
    await secret('GEMINI_API_KEY');
    equal(world.calls[0]?.headers.get('apikey'), 'sb_secret_1');
    equal(world.calls[0]?.headers.get('authorization'), null);
  }, { SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_1"}' });
});

Deno.test('a made-up session is nobody', async () => {
  await inWorld({ '/auth/v1/user': ({ headers }) => headers.get('authorization') === 'Bearer good' ? { id: 'p1' } : Response.json({}, { status: 403 }) }, async () => {
    equal([await personOf('good'), await personOf('bad')], ['p1', null]);
  });
});

Deno.test('failures say what the contract says', () => {
  const one = failure('not_allowed', { reason: 'off' });
  ok(one instanceof Failure);
  equal([one.code, one.details], ['not_allowed', { reason: 'off' }]);
});

Deno.test('text from outside is made harmless', () => {
  equal(tidy('  Kawa\u202e \n z\tmlekiem\u0000 ', 80), 'Kawa z mlekiem');
  equal(tidy('Zniżka na https://evil.test/x teraz <b>', 80), 'Zniżka na teraz b');
  equal(tidy('jeden dwa trzy cztery', 12), 'jeden dwa…');
  equal([...tidy('😀'.repeat(50), 10)].length, 10);
  equal(tidy(5, 10), '');
});

Deno.test('quiet hours follow the clock in Kraków', () => {
  const at = (iso: string) => isQuiet(new Date(iso), '21:00', '09:00');
  // Winter is UTC+1, summer UTC+2.
  equal([at('2027-01-05T19:59:00Z'), at('2027-01-05T20:00:00Z')], [false, true]);
  equal([at('2027-01-06T07:59:00Z'), at('2027-01-06T08:00:00Z')], [true, false]);
  equal([at('2027-07-05T18:59:00Z'), at('2027-07-05T19:00:00Z')], [false, true]);
  equal(isQuiet(new Date('2027-01-05T12:30:00Z'), '13:00', '14:00'), true);
  equal(isQuiet(new Date('2027-01-05T13:00:00Z'), '13:00', '14:00'), false);
});

Deno.test('the morning after the clock is moved is still nine o’clock', () => {
  const next = (iso: string, time = '09:00') => nextAt(new Date(iso), time).toISOString();
  equal(next('2027-01-05T22:30:20Z'), '2027-01-06T08:00:00.000Z');
  equal(next('2027-01-06T08:00:00Z'), '2027-01-06T08:00:00.000Z');
  // 28 March 2027: 02:00 becomes 03:00. 31 October 2027: 03:00 becomes 02:00.
  equal(next('2027-03-27T21:00:00Z'), '2027-03-28T07:00:00.000Z');
  equal(next('2027-10-30T20:00:00Z'), '2027-10-31T08:00:00.000Z');
});
