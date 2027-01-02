/**
 * Two worlds with one shape for the tests that hold the demo against the database: the demo engine and the live
 * client on the shim, people who hold phones, a clock both follow, a checker of results against contract.ts.
 */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { METHODS, rpcName } from '../../src/view/api/contract.ts';
import { createEngine } from '../../src/view/api/demo/engine.ts';
import { seed } from '../../src/view/api/demo/seed/index.ts';
import { PACKS } from '../../src/view/api/demo/seed/packs.ts';
import { createLive } from '../../src/view/api/live.ts';
import { LiveAuth } from '../../src/view/api/session.ts';
import { memoryNotes, memoryVault } from '../../src/view/api/storage.ts';
import { LOGO, TALK, TERMS } from '../../src/view/config/business.ts';
import { prepareDatabase } from './shim.mjs';

export const MIGRATIONS = globSync(process.env.TAPI_MIGRATIONS ?? 'supabase/migrations/*.sql').sort();
/** What a Supabase project has before the first migration. */
export const SUPABASE = readFileSync('supabase/tests/supabase.sql', 'utf8');

/* ═══════════════════════════════════════════════════ the contract at run time ═══ */

/** `(method, value) → complaints`: the value held against `Methods[method]['result']`, read from the source. */
export function contractChecker() {
  const file = resolve('src/view/api/contract.ts');
  const program = ts.createProgram([file], { strict: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, noEmit: true, lib: ['lib.es2022.d.ts'], types: [] });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  const methods = checker.getTypeAtLocation(source.statements.find((one) => ts.isInterfaceDeclaration(one) && one.name.text === 'Methods'));
  const results = new Map(methods.getProperties().map((method) => {
    const type = checker.getTypeOfSymbolAtLocation(method, source);
    return [method.name, checker.getTypeOfSymbolAtLocation(type.getProperty('result'), source)];
  }));
  const FORMS = {
    Iso: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    DateKey: /^\d{4}-\d\d-\d\d$/,
    HHmm: /^([01]\d|2[0-3]):[0-5]\d$/,
  };
  const F = ts.TypeFlags;
  const kind = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

  function check(value, type, path) {
    if (type.flags & (F.Any | F.Unknown)) return [];
    if (type.isUnion()) {
      let best = null;
      for (const one of type.types) {
        const wrong = check(value, one, path);
        if (!wrong.length) return [];
        // The branch the value was meant to be: an object among objects, with the fewest complaints.
        const near = Boolean(one.flags & F.Object) === (kind(value) === 'object') ? 0 : 1_000;
        if (!best || wrong.length + near < best.score) best = { wrong, score: wrong.length + near };
      }
      return best.wrong;
    }
    const bad = () => [`${path}: ${JSON.stringify(value)?.slice(0, 60)} is not ${checker.typeToString(type)}`];
    if (type.flags & F.Null) return value === null ? [] : bad();
    if (type.flags & (F.StringLiteral | F.NumberLiteral)) return value === type.value ? [] : bad();
    if (type.flags & F.BooleanLiteral) return String(value) === type.intrinsicName ? [] : bad();
    if (type.flags & F.String) return typeof value === 'string' ? [] : bad();
    if (type.flags & F.Number) return typeof value === 'number' ? [] : bad();
    if (type.flags & F.Boolean) return typeof value === 'boolean' ? [] : bad();
    if (checker.isArrayType(type)) return Array.isArray(value) ? value.flatMap((one, i) => check(one, checker.getTypeArguments(type)[0], `${path}[${i}]`)) : bad();
    if (checker.isTupleType(type)) {
      const parts = checker.getTypeArguments(type);
      return Array.isArray(value) && value.length === parts.length ? value.flatMap((one, n) => check(one, parts[n], `${path}[${n}]`)) : bad();
    }
    if (kind(value) !== 'object') return bad();
    const wrong = [];
    const names = new Set();
    for (const property of checker.getPropertiesOfType(type)) {
      names.add(property.name);
      if (!(property.name in value)) {
        if (!(property.flags & ts.SymbolFlags.Optional)) wrong.push(`${path}.${property.name}: missing`);
        continue;
      }
      const inside = value[property.name];
      wrong.push(...check(inside, checker.getTypeOfSymbolAtLocation(property, source), `${path}.${property.name}`));
      const written = property.valueDeclaration?.type?.getText() ?? '';
      for (const [name, form] of Object.entries(FORMS)) {
        if (typeof inside === 'string' && new RegExp(`^${name}\\b`).test(written) && !form.test(inside)) wrong.push(`${path}.${property.name}: "${inside}" is not ${name}`);
      }
    }
    if (!checker.getIndexInfosOfType(type).length) for (const name of Object.keys(value)) if (!names.has(name)) wrong.push(`${path}.${name}: not in the contract`);
    return wrong;
  }
  return (method, value) => [...new Set(check(value, results.get(method), 'result'))];
}

/* ═══════════════════════════════════════════════════ the clock and small things ═══ */

export const l10n = (pl) => ({ pl, en: pl, it: '' });
export const NONE = l10n('');
export const DAY = 86_400_000;
/** How far ahead of the real one the clock of both worlds runs. */
let ahead = 0;
export const setAhead = (ms) => (ahead = ms);
export const clock = () => Date.now() + ahead;
export const inDays = (days) => new Date(clock() + days * DAY).toISOString();
export const dateIn = (days) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(clock() + days * DAY);
/** The day of taps and results turns at 5:00, so half past midnight still belongs to yesterday. */
export const workDay = (days = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(clock() + days * DAY - 5 * 3_600_000);
/** `close` = `open`: around the clock, from the hour a day of TAPI begins, so the hour of the test does not matter: closing today leaves nothing of yesterday open. */
export const ALWAYS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, [{ open: '05:00', close: '05:00' }]]));
export const PIN = { lat: 50.0612, lng: 19.9371 };
export const GUEST_TERMS = TERMS.guest;
export const APPLY = { termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'Prowadzę ten lokal.' };
/* ════════════════════════════════════════════════════════ two engines, one shape ═══ */

/** The beginning of an m4a: what a file says about itself is not enough, the client reads the first bytes. */
const M4A = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0]);
const WAVE = Array.from({ length: TALK.waveBars }, (_, i) => (i * 7) % 101);

/** What the phone makes of a photograph: the sign of a venue is always a small square. */
const sizeOf = (purpose) => (purpose === 'logo' ? { width: LOGO.px, height: LOGO.px } : { width: 800, height: 1_000 });

export const address = (name) => `${name.toLowerCase()}@zgodnosc.test`;

/** `empty`: a city without the sample venues, like a fresh database. The sights of the planner are real and stand in both. */
export async function demoWorld({ empty = false } = {}) {
  const storage = new Map();
  if (empty) {
    // The sample photos of four sights are only in the demo.
    const more = await Promise.all(Object.values(PACKS).map(({ read }) => read()));
    const gone = Object.entries(seed(clock(), more)).map(([table, rows]) => [table, Object.fromEntries(rows.map((row) => [row.id, table === 'spots' ? { ...row, cover: null } : null]))]);
    storage.set('demo.state', JSON.stringify({ version: 1, overlay: Object.fromEntries(gone), packs: Object.keys(PACKS) }));
  }
  const options = {
    now: clock,
    storage: { get: (key) => storage.get(key) ?? null, set: (key, value) => void (value === null ? storage.delete(key) : storage.set(key, value)) },
    shrink: async (_, purpose) => ({ dataUrl: 'data:image/jpeg;base64,AAAA', ...sizeOf(purpose), color: '#445566' }),
  };
  // The first person of the evening runs the sample: is the admin and has venues.
  globalThis.__tapiSample = true;
  let api = await createEngine(options);
  const ids = {};
  let inside = null;
  return {
    ids,
    /** The phone in this person's hand; `null` = a stranger's. */
    async phone(name) {
      if (inside !== name) await api.auth.signOut();
      if (name !== null && inside !== name) {
        const { shownCode } = await api.auth.sendCode(address(name), 'pl');
        ids[name] = (await api.auth.verifyCode(address(name), shownCode)).personId;
      }
      inside = name;
      return api;
    },
    async makeAdmin() {},
    async rest() {},
    /** What happens by itself, happens here before the next call. */
    async tick() {},
    /** The seconds in which the admin can take a decision back are over. */
    async undoIsOver() {
      const state = JSON.parse(storage.get('demo.state'));
      for (const row of Object.values(state.overlay.decisions ?? {})) if (row && !row.settled) row.undoUntil = new Date(clock()).toISOString();
      storage.set('demo.state', JSON.stringify(state));
      api = await createEngine(options);
    },
    /** The account is a month old. What takes a week cannot take it in a test, so the saved state is changed and read again. */
    async grow(name) {
      const state = JSON.parse(storage.get('demo.state'));
      state.overlay.people[ids[name]].createdAt = new Date(clock() - 30 * DAY).toISOString();
      storage.set('demo.state', JSON.stringify(state));
      api = await createEngine(options);
    },
    async photo(name, purpose) {
      return (await this.phone(name)).media.upload(new Blob(['x'], { type: 'image/jpeg' }), purpose);
    },
    async voice(name, seconds) {
      return (await this.phone(name)).media.uploadVoice(new Blob([M4A], { type: 'audio/mp4' }), { seconds, wave: WAVE });
    },
  };
}

export async function liveWorld(shim, { probing = true, fetch: ask = fetch } = {}) {
  const phones = new Map();
  const ids = {};
  const probed = new Set();
  const crashes = [];
  const tried = [];
  return {
    ids,
    crashes,
    tried,
    /** The same call with every argument spoiled in turn, each undone at once: a refusal is fine, a crash is not. */
    async probe(name, method, args) {
      if (!probing || probed.has(method) || METHODS[method].edge) return;
      probed.add(method);
      const answers = await shim.sql('select state, message, p from public.probe($1, $2, $3)', [name === null ? '' : ids[name], method, JSON.stringify(spoiled(args ?? {}))]);
      const count = answers.pop();
      tried.push({ method, passed: Number(count.message), refused: Number(count.p) });
      crashes.push(...answers.map(({ state, message, p }) => `${method} ${p.slice(0, 160)}: ${state} ${message}`));
    },
    async phone(name) {
      if (!phones.has(name)) phones.set(name, await this.newPhone(name));
      return phones.get(name);
    },
    /** From now on this is the phone of that person: the one before was signed out. */
    keep: (name, phone) => void phones.set(name, phone),
    /** One more phone with the same account on it. */
    async newPhone(name) {
      const project = { url: shim.url, key: shim.key };
      const auth = new LiveAuth({ ...project, vault: memoryVault(), notes: memoryNotes() });
      if (name !== null) {
        await auth.sendCode(address(name), 'pl');
        ids[name] = (await auth.verifyCode(address(name), shim.codes.get(address(name)))).personId;
      }
      return createLive({ ...project, auth, fetch: ask });
    },
    /** An hour later: a person needs an evening for what the scenario does in a second. */
    async rest() {
      await shim.sql("delete from public.rate_counters where bucket in ('writes', 'codes')");
    },
    async tick() {
      await shim.sql('select private.tick()');
    },
    async undoIsOver() {
      const now = new Date(clock()).toISOString();
      await shim.sql('update public.notifications n set at = $1::timestamptz, visible_at = $1::timestamptz from public.queue_items q where q.id = n.decision_id and n.visible_at > $1::timestamptz', [now]);
      await shim.sql('update public.queue_items set undo_until = $1::timestamptz where undo_until > $1::timestamptz', [now]);
    },
    async grow(name) {
      await shim.sql("update public.profiles set created_at = created_at - interval '30 days' where id = $1", [ids[name]]);
    },
    async makeAdmin(name) {
      await shim.sql('insert into public.app_admins (user_id) values ($1) on conflict do nothing', [ids[name]]);
    },
    /** There is no canvas here to draw the picture again, so the file goes in the way storage-js would send it. */
    async photo(name, purpose) {
      const { auth } = await this.phone(name);
      const bucket = ['room', 'document', 'menu_scan', 'talk', 'talk_picture', 'moment', 'capsule'].includes(purpose) ? 'private' : 'public';
      const path = `${purpose}/${crypto.randomUUID()}.jpg`;
      const answer = await fetch(`${shim.url}/storage/v1/object/${bucket}/${path}`, {
        method: 'POST', body: 'x', headers: { authorization: `Bearer ${await auth.token()}`, 'content-type': 'image/jpeg' },
      });
      assert.equal(answer.status, 200, await answer.text());
      return { ref: `${bucket}/${path}`, ...sizeOf(purpose), color: '#445566', focal: { x: 0.5, y: 0.5 } };
    },
    async voice(name, seconds) {
      return (await this.phone(name)).media.uploadVoice(new Blob([M4A], { type: 'audio/mp4' }), { seconds, wave: WAVE });
    },
  };
}

const RUBBISH = [null, '', ' ', 'x', 'y'.repeat(6_000), '\u202e<b>', '00000000-0000-4000-8000-000000000000', '2026-02-30', '99:99', '%_\\', -1, 0, 1.5, 1e15, true, [], [null], [1, 'x', {}], {}, { x: null }];
/** Every argument, also inside objects and lists, replaced by everything it should not be, and left out. */
function spoiled(args) {
  const out = [];
  const walk = (value, put) => {
    for (const one of RUBBISH) out.push(put(one));
    if (Array.isArray(value)) value.slice(0, 2).forEach((one, i) => walk(one, (x) => put(value.map((y, j) => (i === j ? x : y)))));
    else if (value && typeof value === 'object') {
      for (const [key, one] of Object.entries(value)) {
        walk(one, (x) => put({ ...value, [key]: x }));
        const { [key]: _, ...rest } = value;
        out.push(put(rest));
      }
    }
  };
  walk(args, (x) => x);
  return out;
}
/** A network that loses the first answer to every write: it was done, nobody knows, the app sends the same again. */
const TWICE = new Set(Object.keys(METHODS).filter((method) => METHODS[method].kind === 'write').map((method) => rpcName(method)));
let broke = false;
export const lossy = async (input, init) => {
  const name = String(input).split('/').pop();
  if (!TWICE.has(name)) return fetch(input, init);
  await (await fetch(input, init)).arrayBuffer();
  // The only one where the client itself has to know it was a repeat: afterwards there is nobody to answer to.
  if (name === 'api_account_delete' && (broke = !broke)) throw new TypeError('the connection broke');
  return fetch(input, init);
};
/** Runs a method as this person and takes everything back. Returns only what is not an answer of ours. */
export const PROBE = `
create function public.probe(who text, method text, payloads text) returns table (state text, message text, p text) language plpgsql as $f$
declare one jsonb; r jsonb; passed integer := 0; refused integer := 0;
begin
  perform set_config('request.jwt.claim.sub', who, true), set_config('request.jwt.claim.role', case when who = '' then 'anon' else 'authenticated' end, true),
    set_config('request.jwt.claims', case when who = '' then '{}' else json_build_object('sub', who, 'role', 'authenticated')::text end, true);
  for one in select value from jsonb_array_elements(payloads::jsonb) loop
    begin
      perform set_config('tapi.bad', '', true);
      execute format('select public.%I($1)', private.rpc_name(method)) into r using one;
      raise exception using errcode = 'TAPIO';
    exception when others then
      if sqlstate not in ('P0001', 'TAPIO') then
        state := sqlstate; message := sqlerrm; p := one::text; return next;
      elsif sqlstate = 'TAPIO' then
        passed := passed + 1;
      else
        refused := refused + 1;
      end if;
    end;
  end loop;
  state := 'count'; message := passed::text; p := refused::text; return next;
end $f$;`;

/* ═════════════════════════════════════════════════════════════ the comparison ═══ */

export const name = ({ chapter, who, method }, i) => `${i + 1}. ${chapter}: ${who ?? 'obcy'} ${method}`;
/** What a refusal says besides its code: names of fields, reasons, limits. Moments and ids are only "there" or "not there". */
const refusalOf = ({ code, details }) => ({
  code,
  ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, /At$|^at$|^id$|^ref$/.test(key) ? (value === null ? null : 'given') : value])),
});
/** Values worth a look when they differ; ids, codes, moments and file names replaced by a word. */
export function plain(value, key = '') {
  // The two of a pair have no order: there is no owner, and both came in at the same moment.
  if (value?.kind === 'pair' && value.people) value = { ...value, people: value.people.toSorted((a, b) => (a.person ?? a).name.localeCompare((b.person ?? b).name)) };
  if (Array.isArray(value)) return value.map((one) => plain(one, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, one]) => [k, plain(one, k)]));
  if (typeof value !== 'string') return value;
  if (/id$|ids$|^(ref|avatar|token|code|slug|cursor|key|shareCode|cell|voters|winner)$/i.test(key) || /^\d{4}-\d\d-\d\d(T|$)|^\d\d:\d\d$/.test(value)) return typeof value;
  return value;
}
export function differences(a, b, path = '') {
  if (Array.isArray(a) && Array.isArray(b)) return a.length !== b.length ? [`${path}: ${a.length} ↔ ${b.length} items`] : a.flatMap((one, i) => differences(one, b[i], `${path}[${i}]`));
  if (a && b && typeof a === 'object' && typeof b === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => differences(a[key], b[key], `${path}.${key}`));
  return a === b ? [] : [`${path}: ${JSON.stringify(a)?.slice(0, 80)} ↔ ${JSON.stringify(b)?.slice(0, 80)}`];
}

/** Where the two runs answer differently: worked or refused, code, reason. */
export function apart(one, two) {
  const wrong = [];
  for (let i = 0; i < Math.max(one.steps.length, two.steps.length); i++) {
    const [a, b] = [one.steps[i], two.steps[i]];
    if (a?.method !== b?.method || a.who !== b.who) {
      wrong.push(`${i + 1}: the runs part here (${a?.method} ↔ ${b?.method})`);
      break;
    }
    const [x, y] = [a, b].map(({ error }) => (error ? JSON.stringify(refusalOf(error), Object.keys(refusalOf(error)).concat(Object.keys(error.details.fields ?? {})).sort()) : 'ok'));
    if (x !== y) wrong.push(`${name(a, i)}: ${x} ↔ ${y}`);
  }
  return wrong;
}

/**
 * The database with its clock moved: every `now()` in the migrations asks a function that adds what `zegar.ahead` says.
 * That is the only way to be there at half past midnight in the middle of a working day.
 */
export async function clockedDatabase(name) {
  const sql = MIGRATIONS.map((file) => ({ sql: readFileSync(file, 'utf8').replace(/(?<![\w.])now\(\)/g, 'zegar.now()').replaceAll('clock_timestamp()', 'zegar.exact()') }));
  await prepareDatabase(name, [{ sql: SUPABASE }, { sql: `create schema zegar; grant usage on schema zegar to public;
    create table zegar.ahead (by interval not null); insert into zegar.ahead values (make_interval(secs => ${ahead / 1_000})); grant select on zegar.ahead to public;
    create function zegar.now() returns timestamptz language sql stable as $$ select pg_catalog.now() + (select a.by from zegar.ahead a) $$;
    create function zegar.exact() returns timestamptz language sql volatile as $$ select pg_catalog.clock_timestamp() + (select a.by from zegar.ahead a) $$;` }, ...sql]);
}
/** Both worlds jump to this moment. */
export async function jump(shim, moment) {
  setAhead(moment - Date.now());
  await shim.sql('update zegar.ahead set by = make_interval(secs => $1::double precision)', [String(ahead / 1_000)]);
}
