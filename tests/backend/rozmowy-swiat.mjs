/** Phones on the shim for the tests of conversations (supabase/tests/rozmowy*.mjs): people, friends, files, calls, a gate for races. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { TALK } from '../../src/view/config/business.ts';
import { signToken, startShim } from './shim.mjs';

export const WAVE = Array.from({ length: TALK.waveBars }, (_, i) => (i * 7) % 101);
export const text = (words) => ({ type: 'text', text: words });
export const times = (n, make) => Array.from({ length: n }, (_, i) => () => make(i));
/** `{ ok: 9, limit: 1 }` */
export const codes = (results) => results.reduce((found, one) => {
  const code = one.error?.code ?? 'ok';
  return { ...found, [code]: (found[code] ?? 0) + 1 };
}, {});

export async function world(database) {
  // One shim has 8 connections, two make a real sixteen.
  const shims = [await startShim({ database }), await startShim({ database })];
  const sql = (query, values) => shims[0].sql(query, values);
  const now = () => Math.floor(Date.now() / 1000);
  let turn = 0;
  let passed = 0;

  const token = (who) => signToken({ sub: who, role: 'authenticated', aud: 'authenticated', iat: now(), exp: now() + 600 });
  async function call(who, method, args = {}) {
    const shim = shims[turn++ % shims.length];
    const name = `api_${method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter}`).toLowerCase()}`;
    const response = await fetch(`${shim.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: shim.key, 'content-type': 'application/json', ...(who && { authorization: `Bearer ${token(who)}` }) },
      body: JSON.stringify({ p: args }),
    });
    const body = await response.json();
    if (response.ok) return body;
    // Anything that is not a refusal from the contract, a deadlock (40P01) above all, has to be seen.
    assert.equal(body.code, 'P0001', `${method}: ${JSON.stringify(body)}`);
    return { error: { code: body.message, details: JSON.parse(body.details) } };
  }
  /** It has to work. */
  async function ask(who, method, args) {
    const answer = await call(who, method, args);
    assert.ok(!answer?.error, `${method} ${JSON.stringify(args)?.slice(0, 200)}: ${JSON.stringify(answer?.error)}`);
    return answer;
  }
  /** It has to be refused: the code, or `code: detail` when the reason matters. */
  async function no(who, method, args) {
    const { error } = (await call(who, method, args)) ?? {};
    assert.ok(error, `${method} ${JSON.stringify(args)?.slice(0, 200)} should have been refused`);
    const { reason, what, left, fields } = error.details ?? {};
    return [error.code, reason ?? what ?? left ?? (fields && Object.entries(fields).map(([field, why]) => `${field} ${why}`).join(', '))].filter((part) => part !== undefined).join(': ');
  }

  async function person(name = 'Test Test') {
    const id = randomUUID();
    await sql('insert into auth.users (id, email, raw_user_meta_data) values ($1::uuid, $2, $3::jsonb)', [id, `${id}@test.pl`, JSON.stringify({ full_name: name })]);
    await sql(`update public.profiles set terms_version = private.cfg_text('terms', 'guest'), locale = 'pl' where id = $1::uuid`, [id]);
    return id;
  }
  const people = (...names) => Promise.all(names.map((name) => person(name)));
  /** Everybody knows everybody. */
  const friends = (...ids) => sql(`insert into public.friends (a, b) select x, y from unnest($1::uuid[]) x, unnest($1::uuid[]) y where x < y on conflict do nothing`, [`{${ids.join(',')}}`]);
  async function venue(name) {
    const id = `r-${randomUUID().slice(0, 8)}`;
    await sql(`insert into public.venues (id, name, cat, cat_label, kind, slug, status, public_since, lat, lng, address)
      values ($1, $2, 'kawa', 'Kawa', 'cafe', $1, 'verified', now(), 50.06, 19.94, 'Długa 1')`, [id, name]);
    return id;
  }

  /** The way storage-js sends a file. The answer is the status. */
  async function upload(who, path, type, body = 'x') {
    const response = await fetch(`${shims[0].url}/storage/v1/object/private/${path}`, { method: 'POST', body, headers: { authorization: `Bearer ${token(who)}`, 'content-type': type } });
    await response.arrayBuffer();
    return response.status;
  }
  /** Asks for a signed address and opens it. */
  async function opens(who, ref) {
    const path = ref.replace(/^private\//, '');
    const response = await fetch(`${shims[0].url}/storage/v1/object/sign/private/${path}`, {
      method: 'POST', body: JSON.stringify({ expiresIn: 60 }), headers: { authorization: `Bearer ${token(who)}`, 'content-type': 'application/json' },
    });
    await response.arrayBuffer();
    return response.ok;
  }
  async function photo(who, purpose = 'talk') {
    const path = `${purpose}/${randomUUID()}.jpg`;
    assert.equal(await upload(who, path, 'image/jpeg'), 200);
    return { ref: `private/${path}`, width: 800, height: 1_000, color: '#445566', focal: { x: 0.5, y: 0.5 } };
  }
  async function voice(who, seconds = 12) {
    const path = `talk/${randomUUID()}.m4a`;
    assert.equal(await upload(who, path, 'audio/mp4'), 200);
    return { ref: `private/${path}`, seconds, wave: WAVE };
  }
  const say = (who, talkId, words, more = {}) => ask(who, 'talks.send', { talkId, content: typeof words === 'string' ? text(words) : words, ...more });
  const pair = async (a, b) => (await ask(a, 'talks.openPair', { personId: b })).id;
  const crew = (who, others, name = 'Ekipa') => ask(who, 'talks.create', { name, personIds: others });
  /** Nobody waits a minute here: the counters of one person or of everybody go back to nought. */
  const rest = () => sql('delete from public.rate_counters');

  /**
   * A gate: for a moment nobody can add to `table`, reading and locking rows is allowed. Whoever checks a limit without
   * the right lock checks it here together with the others, and does the same thing twice when the gate opens.
   */
  async function together(table, work) {
    const gate = sql(`do $$ begin lock table public.${table} in share row exclusive mode; perform pg_sleep(0.4); end $$`);
    await new Promise((resolve) => setTimeout(resolve, 60));
    const results = await Promise.all(work.map((one) => one()));
    await gate;
    return results;
  }
  function check(label, got, want) {
    assert.deepEqual(got, want, label);
    passed++;
    console.log(`ok  ${label}`);
  }
  const number = async (query, values) => Number(Object.values((await sql(query, values))[0])[0]);

  return {
    sql, number, call, ask, no, person, people, friends, venue, upload, opens, photo, voice, say, pair, crew, rest, together, check, shims,
    async close() {
      for (const shim of shims) await shim.close();
      console.log(`${passed} sprawdzeń`);
    },
  };
}
