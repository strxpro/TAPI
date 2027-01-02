/**
 * A stand-in for Supabase on top of a plain PostgreSQL, so the LIVE client can be tested end to end
 * without Supabase and without the network. It answers the addresses the app uses and nothing more:
 *
 *   POST /rest/v1/rpc/<function>       like PostgREST: role and claims of the caller, one transaction
 *   POST /auth/v1/otp · verify · token · logout, GET /auth/v1/user      like GoTrue, codes are not mailed
 *   /storage/v1/object/…               files in memory, their rows in storage.objects under the database's own policies
 *   POST /functions/v1/<name>          whatever the test puts in `functions`
 *
 * In a test:
 *   import { prepareDatabase, startShim } from './shim.mjs';
 *   await prepareDatabase('tapi_mine', ['stub.sql', …migrations]);      // once, resets YOUR database
 *   const shim = await startShim({ database: 'tapi_mine' });
 *   shim.url, shim.key          → for createLive
 *   shim.codes.get('a@b.pl')    → the six digits "from the e-mail"
 *   await shim.sql('select …', [args])                                  // as the superuser
 *   shim.fail({ match: 'api_bookings_create', drop: 'after' })          // done, but the answer gets lost
 *   await shim.close()
 *
 * By hand, for the app in a browser:
 *   node tests/backend/shim.mjs --db tapi_mine --port 54321 [--reset file.sql …]
 *
 * The storage needs supabase/tests/supabase.sql before the migrations. What it does NOT check: gateway limits,
 * real mail, realtime.
 */
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';

const SERVER = {
  host: process.env.TAPI_PG_HOST ?? '127.0.0.1',
  port: Number(process.env.TAPI_PG_PORT ?? 55432),
  user: process.env.TAPI_PG_USER ?? 'postgres',
};
/** The database one test file resets: its own, also when all files run at once under another name (TAPI_DB). */
export const databaseFor = (file) => `${process.env.TAPI_DB ?? 'tapi'}_${file.replace(/\W/g, '_')}`;
const SECRET = 'shim-secret-that-is-only-for-tests';
const KEY = 'sb_publishable_shim';
const SERVICE_KEY = 'sb_secret_shim';

/* ════════════════════════════════════════════════════════════ PostgreSQL by hand ═══ */

export class PgError extends Error {
  constructor(fields) {
    super(fields.M);
    Object.assign(this, { code: fields.C, detail: fields.D ?? null, hint: fields.H ?? null, where: fields.W ?? null });
  }
}

const int32 = (value) => {
  const buffer = Buffer.alloc(4);
  buffer.writeInt32BE(value);
  return buffer;
};
const int16 = (value) => {
  const buffer = Buffer.alloc(2);
  buffer.writeInt16BE(value);
  return buffer;
};
const cstring = (text) => Buffer.from(`${text}\0`);
const packet = (type, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([type ? Buffer.from(type) : Buffer.alloc(0), int32(body.length + 4), body]);
};

/** One connection, one question at a time. Speaks only what `trust` authentication needs. Every value is text. */
class Connection {
  #socket;
  #left = Buffer.alloc(0);
  #current = null;
  #queue = Promise.resolve();
  dead = false;

  static async open(database) {
    const connection = new Connection();
    await connection.#start(database);
    return connection;
  }

  #start(database) {
    return new Promise((resolve, reject) => {
      const socket = connect(SERVER.port, SERVER.host);
      this.#socket = socket;
      socket.setNoDelay(true);
      this.#current = { rows: [], fields: [], error: null, resolve, reject };
      socket.on('connect', () => socket.write(packet('', int32(196608), cstring('user'), cstring(SERVER.user), cstring('database'), cstring(database), Buffer.from([0]))));
      socket.on('data', (chunk) => this.#read(chunk));
      const lost = (error) => {
        this.dead = true;
        this.#current?.reject(error ?? new Error('PostgreSQL closed the connection'));
        this.#current = null;
      };
      socket.on('error', lost);
      socket.on('close', () => lost());
    });
  }

  #read(chunk) {
    this.#left = Buffer.concat([this.#left, chunk]);
    while (this.#left.length >= 5) {
      const size = this.#left.readInt32BE(1);
      if (this.#left.length < size + 1) return;
      const type = String.fromCharCode(this.#left[0]);
      const body = this.#left.subarray(5, size + 1);
      this.#left = this.#left.subarray(size + 1);
      this.#message(type, body);
    }
  }

  #message(type, body) {
    const now = this.#current;
    if (!now) return;
    if (type === 'R' && body.readInt32BE(0) !== 0) now.error = new Error('PostgreSQL wants a password; the shim only knows "trust"');
    else if (type === 'T') {
      now.fields = [];
      let at = 2;
      for (let i = 0; i < body.readInt16BE(0); i++) {
        const end = body.indexOf(0, at);
        now.fields.push(body.toString('utf8', at, end));
        at = end + 19;
      }
    } else if (type === 'D') {
      const row = {};
      let at = 2;
      for (const field of now.fields) {
        const size = body.readInt32BE(at);
        at += 4;
        row[field] = size < 0 ? null : body.toString('utf8', at, at + size);
        at += Math.max(0, size);
      }
      now.rows.push(row);
    } else if (type === 'E') {
      const fields = {};
      for (const part of body.toString('utf8').split('\0')) if (part) fields[part[0]] = part.slice(1);
      now.error ??= new PgError(fields);
    } else if (type === 'Z') {
      this.#current = null;
      if (now.error) now.reject(now.error);
      else now.resolve(now.rows);
    }
  }

  #send(data) {
    const work = this.#queue.then(
      () =>
        new Promise((resolve, reject) => {
          if (this.dead) return reject(new Error('PostgreSQL connection is closed'));
          this.#current = { rows: [], fields: [], error: null, resolve, reject };
          this.#socket.write(data);
        }),
    );
    this.#queue = work.catch(() => {});
    return work;
  }

  /** Many statements in one text, no values. */
  script(sql) {
    return this.#send(packet('Q', cstring(sql)));
  }
  /** One statement with values `$1, $2…`. Rows are objects of texts and nulls. */
  query(sql, values = []) {
    const texts = values.map((value) => (value === null || value === undefined ? null : Buffer.from(typeof value === 'object' ? JSON.stringify(value) : String(value))));
    return this.#send(
      Buffer.concat([
        packet('P', cstring(''), cstring(sql), int16(0)),
        packet('B', cstring(''), cstring(''), int16(0), int16(texts.length), ...texts.flatMap((text) => (text ? [int32(text.length), text] : [int32(-1)])), int16(0)),
        packet('D', Buffer.from('P'), cstring('')),
        packet('E', cstring(''), int32(0)),
        packet('S'),
      ]),
    );
  }
  close() {
    if (!this.dead) this.#socket.end(packet('X'));
    this.dead = true;
  }
}

class Pool {
  #idle = [];
  #waiting = [];
  #open = 0;
  constructor(database, size = 8) {
    Object.assign(this, { database, size });
  }
  async use(work) {
    const connection = await this.#take();
    try {
      return await work(connection);
    } finally {
      if (connection.dead) this.#open--;
      else if (this.#waiting.length) this.#waiting.shift()(connection);
      else this.#idle.push(connection);
    }
  }
  async #take() {
    const free = this.#idle.pop();
    if (free) return free;
    if (this.#open >= this.size) return new Promise((resolve) => this.#waiting.push(resolve));
    this.#open++;
    try {
      return await Connection.open(this.database);
    } catch (error) {
      this.#open--;
      throw error;
    }
  }
  close() {
    for (const connection of this.#idle.splice(0)) connection.close();
  }
}

/** Is there a PostgreSQL to test on? Tests skip themselves when not, and say so. */
export async function hasPostgres() {
  try {
    (await Connection.open('postgres')).close();
    return true;
  } catch {
    return false;
  }
}

/**
 * Makes the database (when missing) and fills it from scratch with these files, in order. The database itself is
 * never dropped, only what is in it, so nothing else on the server is touched.
 * Roles belong to the whole server: a `create role` for one that exists is skipped.
 */
export async function prepareDatabase(name, files) {
  if (!/^tapi_[a-z0-9_]+$/.test(name)) throw new Error(`${name}: the shim only resets databases called tapi_…`);
  const server = await Connection.open('postgres');
  try {
    const [known] = await server.query('select 1 as yes from pg_database where datname = $1', [name]);
    if (!known) await server.script(`create database ${name}`);
  } finally {
    server.close();
  }
  const db = await Connection.open(name);
  try {
    const schemas = await db.query("select nspname from pg_namespace where nspname !~ '^pg_' and nspname <> 'information_schema'");
    for (const { nspname } of schemas) await db.script(`drop schema "${nspname}" cascade`);
    await db.script('create schema public; grant usage, create on schema public to public;');
    for (const file of files) {
      const text = typeof file === 'string' ? await readFile(file, 'utf8') : file.sql;
      const safe = text.includes('to_regrole(') ? text : text.replace(/create role (\w+)([^;]*);/gi, (_, role, rest) => `do $role$ begin create role ${role}${rest}; exception when duplicate_object then null; end $role$;`);
      await db.script(safe).catch((error) => {
        error.message = `${typeof file === 'string' ? file : 'sql'}: ${error.message}${error.where ? ` (${error.where})` : ''}`;
        throw error;
      });
    }
  } finally {
    db.close();
  }
}

/* ═══════════════════════════════════════════════════════════════════════ tokens ═══ */

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const signature = (text) => createHmac('sha256', SECRET).update(text).digest('base64url');
export function signToken(claims) {
  const text = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  return `${text}.${signature(text)}`;
}
/** Claims, `null` for a token that is not ours. */
function readToken(token) {
  const [head, body, sign] = token.split('.');
  const expected = Buffer.from(signature(`${head}.${body}`));
  const given = Buffer.from(sign ?? '');
  if (!body || expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return JSON.parse(Buffer.from(body, 'base64url').toString());
}

/* ═══════════════════════════════════════════════════════════════════════ server ═══ */

const HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': '*',
  'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, prefer, x-upsert, cache-control',
  'access-control-expose-headers': '*',
  'access-control-max-age': '600',
};

/** Thrown to answer at once. */
class Answer extends Error {
  constructor(status, body, headers = {}) {
    super(`HTTP ${status}`);
    Object.assign(this, { status, body, headers });
  }
}
const authError = (status, code, msg) => new Answer(status, { code: status, error_code: code, msg });
const restError = (status, code, message, details = null, hint = null) => new Answer(status, { code, message, details, hint });

/** The status PostgREST gives to an error of the database. */
function statusOf(code, signedIn) {
  if (code === '42501') return signedIn ? 403 : 401;
  if (code === 'P0001') return 400;
  if (code === '23505' || code === '23503') return 409;
  if (code === '57014' || code.startsWith('XX') || code.startsWith('53') || code.startsWith('08')) return 500;
  return 400;
}

/**
 * @param {object} options
 * @param {string}  options.database
 * @param {number}  [options.port]          0 = any free one
 * @param {number}  [options.tokenSeconds]  life of an access token (3600)
 * @param {number}  [options.resendSeconds] between two codes to one address (60)
 * @param {number}  [options.codeSeconds]   life of a code (3600)
 * @param {number}  [options.reuseSeconds]  how long a used refresh token still answers (10)
 * @param {Record<string, (body: any, caller: {personId: string|null, token: string|null}) => any>} [options.functions]
 */
export async function startShim({ database, port = 0, tokenSeconds = 3600, resendSeconds = 60, codeSeconds = 3600, reuseSeconds = 10, functions = {} }) {
  const pool = new Pool(database);
  const settings = { tokenSeconds, resendSeconds, codeSeconds, reuseSeconds };
  /** address → code, sentAt */
  const mail = new Map();
  const codes = new Map();
  /** refresh token → { session, usedAt, next } */
  const refreshes = new Map();
  const banned = new Set();
  const files = new Map();
  const signedUrls = new Map();
  const log = [];
  let faults = [];
  let stopped = false;

  const run = (sql, values) => pool.use((db) => db.query(sql, values));

  async function person(email) {
    const [known] = await run('select id from auth.users where email = $1', [email]);
    if (known) return known.id;
    const [made] = await run('insert into auth.users (id, email) values ($1, $2) returning id', [randomUUID(), email]);
    return made.id;
  }

  /** Sessions live in the database, as on the real server: `account.devices` reads and ends them there. */
  const alive = async (id) => (await run('select id from auth.sessions where id = $1', [id])).length > 0;
  const end = (id) => run('delete from auth.sessions where id = $1', [id]);
  async function begin(personId, email, request) {
    const session = { id: randomUUID(), personId, email };
    await run('insert into auth.sessions (id, user_id, user_agent) values ($1, $2, $3)', [session.id, personId, request.headers['user-agent'] ?? '']);
    return open(session);
  }

  function open(session) {
    const now = Math.floor(Date.now() / 1000);
    const refresh = randomBytes(9).toString('base64url');
    refreshes.set(refresh, { session, usedAt: null, next: null });
    const { personId, email, id } = session;
    return {
      access_token: signToken({ aud: 'authenticated', role: 'authenticated', sub: personId, email, session_id: id, iat: now, exp: now + settings.tokenSeconds }),
      token_type: 'bearer',
      expires_in: settings.tokenSeconds,
      expires_at: now + settings.tokenSeconds,
      refresh_token: refresh,
      user: { id: personId, aud: 'authenticated', role: 'authenticated', email, app_metadata: { provider: 'email' }, user_metadata: {} },
    };
  }

  /** Who is asking. A key instead of a token = a stranger. */
  function caller(request) {
    const [, token = ''] = /^Bearer (.+)$/i.exec(request.headers.authorization ?? '') ?? [];
    if (request.headers.apikey === SERVICE_KEY && !token) return { role: 'service_role', claims: { role: 'service_role' }, personId: null, token: null };
    if (!token || token === KEY) return { role: 'anon', claims: { role: 'anon' }, personId: null, token: null };
    const claims = readToken(token);
    if (!claims) throw restError(401, 'PGRST301', 'JWSError JWSInvalidSignature');
    if (claims.exp * 1000 <= Date.now()) throw restError(401, 'PGRST303', 'JWT expired');
    return { role: claims.role, claims, personId: claims.sub, token };
  }

  /* ─── /rest/v1/rpc ─── */

  const become = (db, { role, claims, personId }) =>
    db.query(
      `select set_config('role', $1, true), set_config('request.jwt.claims', $2, true), set_config('request.jwt.claim.sub', $3, true),
              set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claim.email', $4, true), set_config('statement_timeout', '8s', true),
              set_config('search_path', 'public, extensions', true)`,
      [role, JSON.stringify(claims), personId ?? '', claims.email ?? ''],
    );

  async function rpc(name, args, who) {
    const { personId } = who;
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw restError(404, 'PGRST202', `Could not find the function public.${name}`);
    return pool.use(async (db) => {
      const names = Object.keys(args);
      const [known] = await db.query(
        `select p.proargnames is not null and $2::text[] <@ p.proargnames as fits, p.provolatile = 'v' as writes
           from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1 order by 1 desc limit 1`,
        [name, `{${names.map((n) => JSON.stringify(n)).join(',')}}`],
      );
      if (known?.fits !== 't') throw restError(404, 'PGRST202', `Could not find the function public.${name}(${names.join(', ')}) in the schema cache`);
      await db.script('begin');
      try {
        await become(db, who);
        const rows = await db.query(
          `select to_jsonb(public."${name}"(${names.map((n, i) => `"${n.replaceAll('"', '')}" => $${i + 1}`).join(', ')}))::text as answer`,
          names.map((n) => (typeof args[n] === 'object' && args[n] !== null ? JSON.stringify(args[n]) : args[n])),
        );
        await db.script('commit');
        return rows[0]?.answer ?? 'null';
      } catch (error) {
        if (!db.dead) await db.script('rollback').catch(() => {});
        if (error instanceof PgError) throw restError(statusOf(error.code, personId !== null), error.code, error.message, error.detail, error.hint);
        throw error;
      }
    });
  }

  /* ─── /auth/v1 ─── */

  const auth = {
    async otp({ email }) {
      if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email)) throw authError(400, 'validation_failed', 'Unable to validate email address: invalid format');
      const address = email.toLowerCase();
      const before = mail.get(address);
      const wait = before ? Math.ceil(settings.resendSeconds - (Date.now() - before.at) / 1000) : 0;
      if (wait > 0) throw authError(429, 'over_email_send_rate_limit', `For security purposes, you can only request this after ${wait} seconds.`);
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      mail.set(address, { code, at: Date.now() });
      codes.set(address, code);
      return {};
    },
    async verify({ type, email, token }, _, request) {
      const address = String(email).toLowerCase();
      const sent = mail.get(address);
      const good = (type === 'email' || type === 'email_change') && sent?.code === token && Date.now() - sent.at < settings.codeSeconds * 1000
        && (sent.personId ?? null) === null === (type === 'email');
      if (!good) throw authError(403, 'otp_expired', 'Token has expired or is invalid');
      // A code works once, but the address still waits for its minute.
      mail.set(address, { code: null, at: sent.at });
      if (type === 'email_change') await run('update auth.users set email = $1 where id = $2', [address, sent.personId]);
      const personId = await person(address);
      if (banned.has(personId)) throw authError(403, 'user_banned', 'User is banned');
      return begin(personId, address, request);
    },
    async token({ refresh_token: given }, query) {
      if (query.get('grant_type') !== 'refresh_token') throw authError(400, 'validation_failed', 'unsupported grant type');
      const known = refreshes.get(given);
      if (!known) throw authError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      if (!(await alive(known.session.id))) throw authError(400, 'session_not_found', 'Session from session_id claim in JWT does not exist');
      if (banned.has(known.session.personId)) throw authError(403, 'user_banned', 'User is banned');
      if (known.usedAt !== null) {
        if (Date.now() - known.usedAt < settings.reuseSeconds * 1000) return open(known.session);
        await end(known.session.id);
        throw authError(400, 'refresh_token_already_used', 'Invalid Refresh Token: Already Used');
      }
      known.usedAt = Date.now();
      return open(known.session);
    },
    /** A new address gets the code; nothing changes until it comes back (`double_confirm_changes = false`). */
    async change(personId, { email }) {
      const address = String(email).toLowerCase();
      const [mine] = await run('select email from auth.users where id = $1', [personId]);
      if (address === mine.email) return { id: personId, email: address };
      if ((await run('select id from auth.users where email = $1', [address])).length) throw authError(422, 'email_exists', 'A user with this email address has already been registered');
      await auth.otp({ email: address });
      mail.get(address).personId = personId;
      return { id: personId, email: mine.email, new_email: address };
    },
    async logout(_, __, request) {
      const { claims } = caller(request);
      await end(claims.session_id);
      return null;
    },
  };

  /* ─── /storage/v1 ─── */

  const storageError = (status, error, message) => new Answer(status >= 500 ? status : 400, { statusCode: String(status), error, message });
  const noFile = () => storageError(404, 'not_found', 'Object not found');

  /** One question to storage.objects with the rights of the caller, so the policies of the migrations decide. */
  const asPerson = (who, sql, values) =>
    pool.use(async (db) => {
      await db.script('begin');
      try {
        await become(db, who);
        const rows = await db.query(sql, values);
        await db.script('commit');
        return rows;
      } catch (error) {
        if (!db.dead) await db.script('rollback').catch(() => {});
        if (error.code === '42501') throw storageError(403, 'Unauthorized', 'new row violates row-level security policy');
        if (error.code === '23505') throw storageError(409, 'Duplicate', 'The resource already exists');
        throw error;
      }
    });

  async function storage(request, path, body) {
    const who = caller(request);
    // Only `sign` and `list` are addresses of their own for POST; "public" is then the name of the bucket.
    const upload = /^object\/(?!sign\/|list\/)([\w-]+)\/(.+)$/.exec(path);
    if (request.method === 'POST' && upload) {
      const [, bucket, name] = upload;
      const [limits] = await run('select file_size_limit as size, allowed_mime_types::text as types from storage.buckets where id = $1', [bucket]);
      if (!limits) throw storageError(404, 'Bucket not found', 'Bucket not found');
      const { data, type } = filePart(request.headers['content-type'] ?? '', body);
      if (limits.size && data.length > Number(limits.size)) throw storageError(413, 'Payload too large', 'The object exceeded the maximum allowed size');
      if (limits.types && !limits.types.slice(1, -1).split(',').includes(type)) throw storageError(415, 'invalid_mime_type', `mime type ${type} is not supported`);
      const upsert = request.headers['x-upsert'] === 'true' ? 'on conflict (bucket_id, name) do update set updated_at = now()' : '';
      await asPerson(who, `insert into storage.objects (bucket_id, name, owner, owner_id) values ($1, $2, $3::uuid, $3::uuid::text) ${upsert}`, [bucket, name, who.personId]);
      files.set(`${bucket}/${name}`, { data, type, owner: who.personId });
      return { Id: randomUUID(), Key: `${bucket}/${name}` };
    }
    const list = /^object\/list\/([\w-]+)$/.exec(path);
    if (request.method === 'POST' && list) {
      const { prefix = '' } = JSON.parse(body.toString());
      return asPerson(who, "select split_part(name, '/', -1) as name from storage.objects where bucket_id = $1 and array_to_string(storage.foldername(name), '/') = $2 order by name", [list[1], prefix]);
    }
    if (request.method === 'DELETE' && /^object\/[\w-]+$/.test(path)) {
      const bucket = path.slice('object/'.length);
      const { prefixes } = JSON.parse(body.toString());
      if (who.role !== 'service_role') return [];
      for (const name of prefixes) {
        await pool.use((db) => db.script(`begin; set local storage.allow_delete_query = 'true'; delete from storage.objects where bucket_id = ${quote(bucket)} and name = ${quote(name)}; commit;`));
        files.delete(`${bucket}/${name}`);
      }
      return prefixes.map((name) => ({ bucket_id: bucket, name }));
    }
    const sign = /^object\/sign\/([\w-]+)\/(.+)$/.exec(path);
    const visible = ([, bucket, name]) => asPerson(who, 'select 1 as yes from storage.objects where bucket_id = $1 and name = $2', [bucket, name]);
    if (sign && request.method === 'POST') {
      const key = `${sign[1]}/${sign[2]}`;
      if (!files.has(key) || !(await visible(sign)).length) throw noFile();
      const token = randomBytes(12).toString('hex');
      signedUrls.set(token, key);
      return { signedURL: `/object/sign/${key}?token=${token}` };
    }
    if (request.method !== 'GET') throw noFile();
    const direct = /^object\/(?:authenticated\/)?(private)\/(.+)$/.exec(path);
    const open = /^object\/public\/(public\/.+)$/.exec(path)?.[1]
      ?? (sign && signedUrls.get(new URL(request.url, 'http://x').searchParams.get('token')))
      ?? (direct && (await visible(direct)).length ? `${direct[1]}/${direct[2]}` : null);
    const file = open && files.get(open);
    if (!file) throw noFile();
    throw new Answer(200, file.data, { 'content-type': file.type });
  }

  /* ─── the way in ─── */

  async function handle(request, url, body) {
    const path = url.pathname;
    const json = () => {
      try {
        return body.length ? JSON.parse(body.toString()) : {};
      } catch {
        throw restError(400, 'PGRST102', 'Empty or invalid json');
      }
    };
    if (path.startsWith('/storage/v1/')) return storage(request, decodeURIComponent(path.slice('/storage/v1/'.length)), body);
    if (request.headers.apikey !== KEY && request.headers.apikey !== SERVICE_KEY) throw new Answer(401, { message: 'No API key found in request' });
    if (path.startsWith('/rest/v1/rpc/') && request.method === 'POST') {
      const answer = await rpc(path.slice('/rest/v1/rpc/'.length), json(), caller(request));
      throw new Answer(200, Buffer.from(answer), { 'content-type': 'application/json; charset=utf-8' });
    }
    if (path.startsWith('/auth/v1/')) {
      const name = path.slice('/auth/v1/'.length);
      if (name === 'health') return { name: 'GoTrue' };
      if (name === 'user' && (request.method === 'GET' || request.method === 'PUT')) {
        const { personId, claims } = caller(request);
        if (!personId || !(await alive(claims.session_id))) throw authError(403, 'session_not_found', 'Session from session_id claim in JWT does not exist');
        return request.method === 'GET' ? { id: personId, email: claims.email } : auth.change(personId, json());
      }
      if (name !== 'change' && Object.hasOwn(auth, name) && request.method === 'POST') return auth[name](json(), url.searchParams, request);
    }
    if (path.startsWith('/functions/v1/')) {
      const run = functions[path.slice('/functions/v1/'.length)];
      if (run) return run(json(), caller(request));
    }
    throw new Answer(404, { message: `the shim does not know ${request.method} ${path}` });
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://shim');
    const ref = randomUUID();
    const reply = (status, body, headers = {}) => {
      const raw = Buffer.isBuffer(body) ? body : Buffer.from(body === null || body === undefined ? '' : JSON.stringify(body));
      response.writeHead(status, { ...HEADERS, 'content-type': 'application/json', 'sb-request-id': ref, ...headers });
      response.end(raw);
    };
    if (request.method === 'OPTIONS') return reply(204, null);
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const entry = { method: request.method, path: url.pathname, signedIn: /^Bearer ey/.test(request.headers.authorization ?? ''), status: 0, body: body.length < 100_000 ? body.toString() : '' };
    log.push(entry);
    const fault = faults.find((one) => one.times > 0 && url.pathname.includes(one.match));
    if (fault) fault.times--;
    if (fault?.delayMs) await new Promise((resolve) => setTimeout(resolve, fault.delayMs));
    if (fault?.drop === 'before') return request.socket.destroy();
    if (fault?.status) {
      entry.status = fault.status;
      return reply(fault.status, fault.body ?? { message: 'broken on purpose' });
    }
    let answer;
    try {
      answer = new Answer(200, await handle(request, url, body));
    } catch (error) {
      answer = error instanceof Answer ? error : new Answer(500, { code: 'XX000', message: String(error?.message ?? error) });
      if (!(error instanceof Answer) && !stopped) console.error('shim:', error);
    }
    entry.status = answer.status;
    if (fault?.drop === 'after') return request.socket.destroy();
    reply(answer.status, answer.body, answer.headers);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    key: KEY,
    serviceKey: SERVICE_KEY,
    /** address → the last code */
    codes,
    /** Every request so far: `{ method, path, status, signedIn, body }`. */
    log,
    files,
    settings,
    /** As the superuser. */
    sql: run,
    /** `{ match, drop: 'before'|'after', status, body, delayMs, times = 1 }`: the next requests to a matching address go wrong. */
    fail: (fault) => faults.push({ times: 1, ...fault }),
    heal: () => (faults = []),
    ban: (personId) => banned.add(personId),
    /** Everybody's sessions end on the server, as after "sign out everywhere". */
    endSessions: () => run('delete from auth.sessions'),
    async close() {
      stopped = true;
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      pool.close();
    },
  };
}

const quote = (text) => `'${String(text).replaceAll("'", "''")}'`;

/** The file inside a multipart form, the way storage-js sends it. */
function filePart(type, body) {
  const boundary = /boundary=(.+)$/.exec(type)?.[1];
  if (!boundary) return { data: body, type };
  const mark = Buffer.from(`--${boundary}`);
  for (let at = body.indexOf(mark); at >= 0; ) {
    const next = body.indexOf(mark, at + mark.length);
    if (next < 0) break;
    const part = body.subarray(at + mark.length + 2, next - 2);
    const split = part.indexOf('\r\n\r\n');
    const head = part.toString('utf8', 0, split);
    if (/filename=/.test(head)) return { data: part.subarray(split + 4), type: /content-type: (.+)/i.exec(head)?.[1]?.trim() ?? 'application/octet-stream' };
    at = next;
  }
  throw new Answer(400, { statusCode: '400', error: 'invalid', message: 'no file in the form' });
}

/** Short and steady names for tests that need many addresses. */
export const emailFor = (name) => `${createHash('sha1').update(name).digest('hex').slice(0, 8)}@example.test`;

/* ═════════════════════════════════════════════════════════════════ by hand ═══ */

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--db')) {
  const args = process.argv.slice(2);
  const value = (name) => args[args.indexOf(name) + 1];
  const database = value('--db');
  if (args.includes('--reset')) await prepareDatabase(database, args.slice(args.indexOf('--reset') + 1).filter((file) => file.endsWith('.sql')));
  const shim = await startShim({ database, port: args.includes('--port') ? Number(value('--port')) : 54321 });
  console.log(`EXPO_PUBLIC_SUPABASE_URL=${shim.url}\nEXPO_PUBLIC_SUPABASE_KEY=${shim.key}`);
  // There is no mail, so the codes are printed here.
  const { set } = shim.codes;
  shim.codes.set = (email, code) => (console.log(`${email}: ${code}`), set.call(shim.codes, email, code));
}
