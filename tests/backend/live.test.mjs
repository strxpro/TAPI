/**
 * The live engine end to end: sign-in, tokens, lost answers, refusals. On a real PostgreSQL behind the shim, with
 * a handful of small functions instead of the real migrations. Without a PostgreSQL (TAPI_PG_PORT) it is skipped.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createLive } from '../../src/view/api/live.ts';
import { LiveAuth } from '../../src/view/api/session.ts';
import { memoryNotes, memoryVault } from '../../src/view/api/storage.ts';
import { databaseFor, hasPostgres, prepareDatabase, startShim } from './shim.mjs';

const SQL = `
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade, user_agent text);
create table public.done (key text primary key, result jsonb);
create table public.attempts (n int);
create function public.uid() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '') $$;
create function public.api_session_get(p jsonb) returns jsonb language sql security definer as $$ select jsonb_build_object('me', public.uid(), 'now', now()) $$;
create function public.api_bookings_create(p jsonb) returns jsonb language plpgsql security definer as $$
declare r jsonb;
begin
  if (p->>'party')::int > 8 then raise exception using errcode = 'P0001', message = 'full', detail = '{"left":3}'; end if;
  select result into r from public.done where key = p->>'onceKey';
  if found then return r; end if;
  r := jsonb_build_object('id', gen_random_uuid());
  insert into public.done values (p->>'onceKey', r);
  return r;
end $$;
create function public.api_tap_check_in(p jsonb) returns jsonb language sql security definer as $$
  insert into public.attempts values (1);
  select '{"error":{"code":"not_found","details":{}}}'::jsonb $$;
create function public.api_saves_set(p jsonb) returns jsonb language sql security definer as $$ select '{"saved":true}'::jsonb $$;
revoke execute on all functions in schema public from public;
grant usage on schema public to anon, authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function public.api_session_get(jsonb) to anon;`;

const ready = await hasPostgres();
const code = (error) => error.code;
const booking = { venueId: 'v', date: '2026-12-31', time: '19:00', party: 2, name: 'Ola' };

describe('the live engine', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  let shim;
  const phone = (vault = memoryVault(), url = shim.url) => {
    const project = { url, key: shim.key };
    const auth = new LiveAuth({ ...project, vault, notes: memoryNotes() });
    return { auth, vault, api: createLive({ ...project, auth }) };
  };
  async function signIn(email, one = phone()) {
    await one.auth.sendCode(email, 'pl');
    await one.auth.verifyCode(email, shim.codes.get(email));
    return one;
  }
  const requests = (match) => shim.log.filter(({ path }) => path.includes(match)).length;

  before(async () => {
    await prepareDatabase(databaseFor('live'), [{ sql: SQL }]);
    shim = await startShim({ database: databaseFor('live') });
  });
  after(() => shim?.close());

  test('a stranger reads what is public and is told to sign in for the rest', async () => {
    const { api } = phone();
    assert.equal((await api.call('session.get')).me, null);
    await assert.rejects(api.call('bookings.create', booking), (error) => code(error) === 'not_signed_in');
    assert.equal(requests('bookings_create'), 0, 'known without asking');
  });

  test('e-mail, six digits, a session in the vault that survives a restart, sign-out', async () => {
    const one = phone();
    await one.auth.sendCode(' Ola@Example.test ', 'pl');
    await assert.rejects(one.auth.sendCode('ola@example.test', 'pl'), (error) => code(error) === 'limit' && error.details.retryAt !== null);
    const right = shim.codes.get('ola@example.test');
    await assert.rejects(one.auth.verifyCode('ola@example.test', right === '000000' ? '000001' : '000000'), (error) => code(error) === 'invalid');
    const { personId } = await one.auth.verifyCode('ola@example.test', right);
    assert.ok(one.vault.value?.includes(personId));
    const again = phone(memoryVault(one.vault.value));
    assert.equal((await again.api.call('session.get')).me, personId);
    await again.auth.signOut();
    assert.equal(again.vault.value, null);
    assert.equal((await again.api.call('session.get')).me, null);
  });

  test('done, but the answer got lost: the repeat carries the same key and gets the first result', async () => {
    const { api } = await signIn('jan@example.test');
    shim.fail({ match: 'api_bookings_create', drop: 'after' });
    const { id } = await api.call('bookings.create', booking, { onceKey: 'k-1' });
    const rows = await shim.sql("select result->>'id' as id from public.done where key = 'k-1'");
    assert.deepEqual(rows.map((row) => row.id), [id]);
    assert.equal(requests('bookings_create'), 2);
  });

  test('refusals: raised, returned by a counted method, and a broken server', async () => {
    const { api } = await signIn('ewa@example.test');
    await assert.rejects(api.call('bookings.create', { ...booking, party: 9 }), (error) => code(error) === 'full' && error.details.left === 3);
    await assert.rejects(api.call('tap.checkIn', { code: 'XXXXXXXX' }), (error) => code(error) === 'not_found');
    assert.equal((await shim.sql('select count(*)::int as n from public.attempts'))[0].n, '1');
    shim.fail({ match: 'api_saves_set', status: 500 });
    await assert.rejects(api.call('saves.set', { type: 'venue', id: 'v', saved: true }), (error) => code(error) === 'server' && error.details.ref !== null);
  });

  test('an old token is renewed once for many calls; without a network nobody is signed out', async () => {
    shim.settings.tokenSeconds = 1;
    const one = await signIn('iga@example.test');
    shim.settings.tokenSeconds = 3600;
    const before = requests('auth/v1/token');
    await Promise.all([1, 2, 3].map(() => one.api.call('session.get')));
    assert.equal(requests('auth/v1/token') - before, 1);
    const cellar = phone(memoryVault(one.vault.value.replaceAll(shim.url, 'http://127.0.0.1:9')), 'http://127.0.0.1:9');
    await assert.rejects(cellar.api.call('session.get'), (error) => code(error) === 'offline');
    assert.notEqual(cellar.auth.person(), null);
  });
});
