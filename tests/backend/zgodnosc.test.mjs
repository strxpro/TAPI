/**
 * The demo and the live engine on the same evening: one scenario, two runs, step by step the same answers.
 * Every result is checked against the type it has in contract.ts (no key missing, no key too many), every refusal
 * must carry the same code and the same reason. Random values (ids, codes, moments) are not compared.
 *
 *   npm test -- backend/zgodnosc
 *   TAPI_DIFF=1 npm test -- backend/zgodnosc      also prints values that differ, for a person to judge
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the databases `tapi_zgodnosc` and `tapi_zgodnosc_siec` (TAPI_DB = another
 * name, for two people at once), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import ts from 'typescript';
import { METHODS, isApiError, rpcName } from '../../src/view/api/contract.ts';
import { createEngine } from '../../src/view/api/demo/engine.ts';
import { seed } from '../../src/view/api/demo/seed/index.ts';
import { createLive } from '../../src/view/api/live.ts';
import { LiveAuth } from '../../src/view/api/session.ts';
import { memoryNotes, memoryVault } from '../../src/view/api/storage.ts';
import { TERMS } from '../../src/view/config/business.ts';
import { hasPostgres, prepareDatabase, startShim } from './shim.mjs';

const DATABASE = process.env.TAPI_DB ?? 'tapi_zgodnosc';
const MIGRATIONS = globSync(process.env.TAPI_MIGRATIONS ?? 'supabase/migrations/*.sql').sort();
/** What a Supabase project has before the first migration. */
const SUPABASE = readFileSync('supabase/tests/supabase.sql', 'utf8');

/* ═══════════════════════════════════════════════════ the contract at run time ═══ */

/** `(method, value) → complaints`: the value held against `Methods[method]['result']`, read from the source. */
function contractChecker() {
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

/* ════════════════════════════════════════════════════════ two engines, one shape ═══ */

const address = (name) => `${name.toLowerCase()}@zgodnosc.test`;

/** `empty`: a city without the sample venues, like a fresh database. */
async function demoWorld({ empty = false } = {}) {
  const storage = new Map();
  if (empty) {
    const gone = Object.entries(seed(clock())).map(([table, rows]) => [table, Object.fromEntries(rows.map(({ id }) => [id, null]))]);
    storage.set('demo.state', JSON.stringify({ version: 1, overlay: Object.fromEntries(gone) }));
  }
  const api = await createEngine({
    now: clock,
    storage: { get: (key) => storage.get(key) ?? null, set: (key, value) => void (value === null ? storage.delete(key) : storage.set(key, value)) },
    shrink: async () => ({ dataUrl: 'data:image/jpeg;base64,AAAA', width: 800, height: 1_000, color: '#445566' }),
  });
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
    async photo(name, purpose) {
      return (await this.phone(name)).media.upload(new Blob(['x'], { type: 'image/jpeg' }), purpose);
    },
  };
}

async function liveWorld(shim, { probing = true, fetch: ask = fetch } = {}) {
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
      if (!phones.has(name)) {
        const project = { url: shim.url, key: shim.key };
        const auth = new LiveAuth({ ...project, vault: memoryVault(), notes: memoryNotes() });
        if (name !== null) {
          await auth.sendCode(address(name), 'pl');
          ids[name] = (await auth.verifyCode(address(name), shim.codes.get(address(name)))).personId;
        }
        phones.set(name, createLive({ ...project, auth, fetch: ask }));
      }
      return phones.get(name);
    },
    async makeAdmin(name) {
      await shim.sql('insert into public.app_admins (user_id) values ($1) on conflict do nothing', [ids[name]]);
    },
    /** There is no canvas here to draw the picture again, so the file goes in the way storage-js would send it. */
    async photo(name, purpose) {
      const { auth } = await this.phone(name);
      const bucket = ['room', 'document', 'menu_scan'].includes(purpose) ? 'private' : 'public';
      const path = `${purpose}/${crypto.randomUUID()}.jpg`;
      const answer = await fetch(`${shim.url}/storage/v1/object/${bucket}/${path}`, {
        method: 'POST', body: 'x', headers: { authorization: `Bearer ${await auth.token()}`, 'content-type': 'image/jpeg' },
      });
      assert.equal(answer.status, 200, await answer.text());
      return { ref: `${bucket}/${path}`, width: 800, height: 1_000, color: '#445566', focal: { x: 0.5, y: 0.5 } };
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
const lossy = async (input, init) => {
  const name = String(input).split('/').pop();
  if (!TWICE.has(name)) return fetch(input, init);
  await (await fetch(input, init)).arrayBuffer();
  // The only one where the client itself has to know it was a repeat: afterwards there is nobody to answer to.
  if (name === 'api_account_delete' && (broke = !broke)) throw new TypeError('the connection broke');
  return fetch(input, init);
};
/** Runs a method as this person and takes everything back. Returns only what is not an answer of ours. */
const PROBE = `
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

/* ══════════════════════════════════════════════════════════════ the scenario ═══ */

const l10n = (pl) => ({ pl, en: pl, it: '' });
const NONE = l10n('');
const DAY = 86_400_000;
/** How far ahead of the real one the clock of both worlds runs. */
let ahead = 0;
const clock = () => Date.now() + ahead;
const inDays = (days) => new Date(clock() + days * DAY).toISOString();
const dateIn = (days) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(clock() + days * DAY);
/** The day of taps and results turns at 5:00, so half past midnight still belongs to yesterday. */
const workDay = (days = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(clock() + days * DAY - 5 * 3_600_000);
/** `close` = `open`: around the clock, so the hour of the test does not matter. */
const ALWAYS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, [{ open: '06:00', close: '06:00' }]]));
const PIN = { lat: 50.0612, lng: 19.9371 };
const APPLY = { termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'Prowadzę ten lokal.' };
const OFFER = {
  title: l10n('Ciastko do kawy'), terms: l10n('Jedno na osobę'), reward: { type: 'gift' }, cost: 50, stock: 20, perGuest: 1,
  validFrom: null, validTo: null, window: null,
};
const EVENT = { title: l10n('Wieczór winyli'), about: l10n('Gramy z płyt.'), kind: 'music', endsAt: null, priceGrosze: 0, ticketUrl: null };
const ITEM = {
  name: l10n('Sernik'), note: l10n('Z wiśniami'), priceGrosze: 1_800, discount: null, allergens: ['milk', 'eggs', 'gluten'], diet: ['vegetarian'], available: true, alcohol: false,
};
/** A key is a uuid, as the app makes them. */
const KEYS = { tap: crypto.randomUUID(), coupon: crypto.randomUUID(), message: crypto.randomUUID() };
const PLAN = { get date() { return dateIn(1); }, from: '11:00', to: '18:00', moods: ['foodie'], pace: 'normal', budgetGrosze: null, start: null, seed: 7 };

/**
 * One evening of one venue. `ask(who, method, args)` = it has to work, `no(who, method, args)` = it has to be refused.
 * A chapter that breaks off does not stop the next one.
 */
async function scenario(world) {
  const steps = [];
  const broken = [];
  let chapter = '';
  async function step(who, method, args, options) {
    const api = await world.phone(who);
    const entry = { chapter, who, method, args };
    steps.push(entry);
    try {
      entry.value = await api.call(method, args, options);
      await world.probe?.(who, method, args);
    } catch (error) {
      if (!isApiError(error)) throw error;
      entry.error = { code: error.code, details: error.details };
    }
    return entry;
  }
  const ask = async (who, method, args, options) => {
    const { value, error } = await step(who, method, args, options);
    if (error) throw new Error(`${chapter}: ${who} ${method} was refused: ${JSON.stringify(error)}`);
    return value;
  };
  const no = async (who, method, args) => {
    const { error } = await step(who, method, args);
    if (!error) throw new Error(`${chapter}: ${who} ${method} should have been refused`);
    return error;
  };
  /** The same door tried by somebody it is closed to: every such method, with arguments that worked for the right person. */
  const closed = async (who, code, reason, those) => {
    for (const [method, info] of Object.entries(METHODS)) {
      if (info.edge || !those(info, method)) continue;
      const { error } = await step(who, method, steps.findLast((one) => one.method === method && 'value' in one)?.args);
      if (error?.code !== code || error.details.reason !== reason) broken.push(`${chapter}: ${who ?? 'obcy'} ${method} should have been refused as ${reason ?? code}: ${JSON.stringify(error ?? 'ok')}`);
    }
  };
  const part = async (name, work) => {
    chapter = name;
    await work().catch((error) => broken.push(error.message));
  };

  let v = '';
  let code = '';
  let offer = '';
  let claim = null;

  await part('wejście', async () => {
    await ask(null, 'session.get');
    await no(null, 'saves.list', {});
    for (const [who, consent] of [['Ania', false], ['Ola', false], ['Bartek', true], ['Celina', false], ['Darek', false]]) {
      if (who === 'Bartek') {
        await no(who, 'saves.list', {});
        await no(who, 'profile.acceptTerms', { version: '2020-01-01', name: who, age16: true, offersConsent: false, locale: 'pl' });
        await no(who, 'profile.acceptTerms', { version: TERMS.guest, age16: true, offersConsent: false, locale: 'pl' });
        await no(who, 'profile.acceptTerms', { version: TERMS.guest, name: who, offersConsent: false, locale: 'pl' });
      }
      await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, offersConsent: consent, locale: 'pl' });
      if (who === 'Ania') await world.makeAdmin(who);
    }
    await ask('Bartek', 'session.get');
    await ask('Bartek', 'profile.update', { interests: ['coffee', 'vinyl'], privacy: { friendsSeeVisits: true } });
    await no('Bartek', 'profile.update', { name: '' });
    await no('Bartek', 'profile.update', { avatar: 'public/avatar/not-mine-not-mine-0001.jpg' });
    await ask('Bartek', 'profile.update', { avatar: (await world.photo('Bartek', 'avatar')).ref });
    await ask('Bartek', 'profile.setOffersConsent', { granted: true });
    await ask('Bartek', 'push.register', { token: 'ExponentPushToken[zgodnosc-000001]', platform: 'ios' });
    await ask('Bartek', 'push.unregister', { token: 'ExponentPushToken[zgodnosc-000001]' });
    await ask('Bartek', 'inbox.prefs');
    await ask('Bartek', 'inbox.setPrefs', { points: false });
    await ask('Bartek', 'inbox.list', {});
  });

  await part('nowy lokal', async () => {
    const draft = { name: 'Kawiarnia Zgodność', kind: 'cafe', address: 'ul. Próbna 1', ...PIN };
    await no('Ola', 'biz.venues.create', { ...draft, lat: 40 });
    await no('Ola', 'biz.venues.create', { ...draft, name: '' });
    v = (await ask('Ola', 'biz.venues.create', draft)).id;
    await ask('Ola', 'biz.venue.get', { venueId: v });
    await ask('Ola', 'biz.venues.mine');
    await no('Bartek', 'biz.venue.get', { venueId: v });
    await no('Bartek', 'venues.get', { venueId: v });
    await no('Ola', 'biz.venues.submit', { venueId: v, ...APPLY });
    await ask('Ola', 'biz.today.get', { venueId: v });
    await ask('Ola', 'biz.hours.save', { venueId: v, week: ALWAYS, exceptions: [{ date: dateIn(20), ranges: [], note: l10n('Remont') }] });
    await no('Ola', 'biz.hours.save', { venueId: v, week: { ...ALWAYS, 1: [{ open: '25:00', close: '06:00' }] }, exceptions: [] });
    await ask('Ola', 'biz.venue.update', {
      venueId: v, patch: { tagline: l10n('Kawa i płyty'), about: l10n('Mała kawiarnia.'), phone: '+48 12 100 20 30', priceLevel: 2, moods: ['calm', 'foodie'], links: { instagram: 'https://instagram.com/zgodnosc' } },
    });
    await no('Ola', 'biz.venue.update', { venueId: v, patch: { links: { instagram: 'https://example.com/zgodnosc' } } });
    await no('Ola', 'biz.venue.update', { venueId: v, patch: { name: '' } });
    const one = await ask('Ola', 'biz.photos.add', { venueId: v, photo: await world.photo('Ola', 'venue') });
    const two = await ask('Ola', 'biz.photos.add', { venueId: v, photo: await world.photo('Ola', 'venue') });
    await ask('Ola', 'biz.photos.arrange', { venueId: v, photoIds: [two[1].id, one[0].id] });
    await no('Ola', 'biz.photos.arrange', { venueId: v, photoIds: ['x', 'y', 'z'] });
    await no('Ola', 'biz.venues.submit', { venueId: v, ...APPLY, termsVersion: 'x' });
    await ask('Ola', 'biz.venues.submit', { venueId: v, ...APPLY, document: (await world.photo('Ola', 'document')).ref });
    await no('Ola', 'biz.venues.submit', { venueId: v, ...APPLY });
    await no('Ola', 'admin.queue.list', {});
  });

  await part('decyzja admina', async () => {
    const { items } = await ask('Ania', 'admin.queue.list', { kinds: ['venue'] });
    const mine = items.find((item) => item.venue.id === v);
    await no('Ania', 'admin.queue.decide', { itemId: mine.id, approve: false });
    await ask('Ania', 'admin.queue.reveal', { itemId: mine.id });
    await no('Ania', 'admin.queue.reveal', { itemId: 'nie-ma' });
    const { decisionId } = await ask('Ania', 'admin.queue.decide', { itemId: mine.id, approve: false, reason: 'wrong_data', text: 'Popraw adres.' });
    await ask('Ola', 'biz.venue.get', { venueId: v });
    await ask('Ania', 'admin.queue.undo', { decisionId });
    await ask('Ania', 'admin.queue.decide', { itemId: mine.id, approve: true });
    await no('Ania', 'admin.queue.decide', { itemId: mine.id, approve: true });
    await no('Ania', 'admin.queue.decide', { itemId: 'nie-ma', approve: true });
    await ask('Ania', 'admin.venues.get', { venueId: v });
    await ask('Ola', 'inbox.list', {});
    // A verified venue asks before it changes its name.
    await ask('Ola', 'biz.venue.update', { venueId: v, patch: { name: 'Kawiarnia Zgodność Dwa' } });
    const change = (await ask('Ania', 'admin.queue.list', { kinds: ['venue_change'] })).items.find((item) => item.venue.id === v);
    await ask('Ania', 'admin.queue.decide', { itemId: change.id, approve: true });
    await ask('Ola', 'biz.venue.get', { venueId: v });
    await no('Bartek', 'biz.venues.create', { name: 'Kawiarnia Zgodność Dwa', kind: 'cafe', address: 'ul. Próbna 1', ...PIN });
    await ask('Bartek', 'biz.venues.search', { q: 'zgodnosc' });
    await no('Bartek', 'biz.venues.claim', { venueId: v, ...APPLY });
  });

  await part('menu', async () => {
    await ask('Ola', 'biz.menu.get', { venueId: v });
    const [cakes] = await ask('Ola', 'biz.menu.saveSection', { venueId: v, name: l10n('Ciasta') });
    await no('Ola', 'biz.menu.saveSection', { venueId: v, name: NONE });
    const [{ items: [cake] }] = await ask('Ola', 'biz.menu.saveItem', { venueId: v, sectionId: cakes.id, item: { ...ITEM, photo: await world.photo('Ola', 'menu') } });
    await ask('Ola', 'biz.menu.saveItem', { venueId: v, sectionId: cakes.id, itemId: cake.id, item: { ...ITEM, priceGrosze: 1_500, discount: { regularGrosze: 1_800, lowest30Grosze: 1_800 } } });
    await no('Ola', 'biz.menu.saveItem', { venueId: v, sectionId: cakes.id, item: { ...ITEM, name: l10n('Wino'), alcohol: true, priceGrosze: 900, discount: { regularGrosze: 1_800, lowest30Grosze: 1_800 } } });
    await no('Ola', 'biz.menu.saveItem', { venueId: v, sectionId: cakes.id, item: { ...ITEM, priceGrosze: -1 } });
    await no('Ola', 'biz.menu.saveItem', { venueId: v, sectionId: 'nie-ma', item: ITEM });
    await no('Bartek', 'biz.menu.saveSection', { venueId: v, name: l10n('Moje') });
    const all = await ask('Ola', 'biz.menu.import', {
      venueId: v, draft: { sections: [{ name: l10n('Napoje'), items: [{ name: l10n('Espresso'), note: NONE, priceGrosze: 900, alcohol: false }, { name: l10n('Lampka wina'), note: NONE, priceGrosze: 1_900, alcohol: true }] }] },
    });
    const order = all.map(({ id, items }) => ({ id, itemIds: items.map((item) => item.id) })).reverse();
    await ask('Ola', 'biz.menu.arrange', { venueId: v, sections: order });
    await no('Ola', 'biz.menu.arrange', { venueId: v, sections: order.slice(1) });
    await ask('Ola', 'biz.menu.removeItem', { venueId: v, itemId: order[0].itemIds[0] });
    await ask(null, 'venues.menu', { venueId: v });
    await ask('Ola', 'biz.menu.removeSection', { venueId: v, sectionId: order[0].id });
    await no(null, 'venues.menu', { venueId: 'nie-ma' });
  });

  await part('plan i zespół', async () => {
    await ask('Ola', 'biz.plan.get', { venueId: v });
    await no('Ola', 'biz.bookings.saveSettings', { venueId: v, settings: { enabled: true, slotMin: 15, seats: 10, stayMin: 60, maxParty: 8, leadMin: 0, autoConfirmUpTo: 0, hours: null } });
    await no('Ola', 'biz.stories.publish', { venueId: v, story: { photo: null, text: l10n('Świeży sernik'), action: null, hours: 24 } });
    await ask('Ola', 'biz.plan.startTrial', { venueId: v });
    await no('Ola', 'biz.plan.startTrial', { venueId: v });
    const invoice = { company: 'Próba sp. z o.o.', nip: '5260250274', address: 'ul. Próbna 1, 30-001 Kraków', email: 'faktury@zgodnosc.test' };
    await no('Ola', 'biz.plan.request', { venueId: v, plan: 'pro', period: 'month', invoice: { ...invoice, nip: '123' } });
    const { request } = await ask('Ola', 'biz.plan.request', { venueId: v, plan: 'pro', period: 'month', invoice });
    await no('Ola', 'biz.plan.request', { venueId: v, plan: 'pro', period: 'year', invoice });
    await ask('Ania', 'admin.queue.list', { kinds: ['billing'] });
    await ask('Ola', 'biz.plan.cancelRequest', { venueId: v, requestId: request.id });
    await no('Ola', 'biz.plan.cancelRequest', { venueId: v, requestId: 'nie-ma' });
    const { request: again } = await ask('Ola', 'biz.plan.request', { venueId: v, plan: 'pro', period: 'year', invoice });
    const bill = (await ask('Ania', 'admin.queue.list', { kinds: ['billing'] })).items.find((item) => item.request.id === again.id);
    await ask('Ania', 'admin.queue.decide', { itemId: bill.id, approve: true });
    await ask('Ola', 'biz.plan.get', { venueId: v });

    const invite = await ask('Ola', 'biz.team.invite', { venueId: v, role: 'staff' });
    await ask(null, 'invites.preview', { kind: 'team', code: invite.code });
    await ask('Ola', 'biz.team.cancelInvite', { venueId: v, inviteId: invite.id });
    const { code: join } = await ask('Ola', 'biz.team.invite', { venueId: v, role: 'staff' });
    await ask('Ola', 'biz.team.list', { venueId: v });
    await ask('Darek', 'biz.team.join', { code: join });
    await no('Darek', 'biz.team.join', { code: 'zlykodzlykodzlykod1234' });
    await no('Darek', 'biz.menu.saveSection', { venueId: v, name: l10n('Moje') });
    const { members } = await ask('Ola', 'biz.team.list', { venueId: v });
    const [ola, darek] = ['Ola', 'Darek'].map((who) => members.find(({ person }) => person.name.startsWith(who)));
    await ask('Ola', 'biz.team.setRole', { venueId: v, memberId: darek.id, role: 'owner' });
    await ask('Ola', 'biz.team.setRole', { venueId: v, memberId: darek.id, role: 'staff' });
    await no('Ola', 'biz.team.setRole', { venueId: v, memberId: ola.id, role: 'staff' });
    await no('Ola', 'biz.team.remove', { venueId: v, memberId: ola.id });
    await no('Darek', 'biz.team.remove', { venueId: v, memberId: ola.id });
    await ask('Darek', 'biz.notify.get', { venueId: v });
    await ask('Darek', 'biz.notify.set', { venueId: v, weeklyReport: false });
    await no('Ania', 'biz.notify.get', { venueId: v });
  });

  await part('stojak', async () => {
    const address_ = { name: 'Ola Próba', street: 'ul. Próbna 1', postCode: '30-001', city: 'Kraków', phone: '+48 600 100 200' };
    const order = { venueId: v, quantity: 1, design: { color: 'white', caption: 'Stuknij' }, delivery: 'courier', address: address_ };
    await no('Ola', 'biz.stands.order', { ...order, address: { ...address_, postCode: 'x' } });
    await no('Ola', 'biz.stands.order', { ...order, design: { color: 'white', caption: 'Piwo gratis' } });
    const first = await ask('Ola', 'biz.stands.order', order);
    await no('Ola', 'biz.stands.order', order);
    await ask('Ola', 'biz.stands.cancelOrder', { venueId: v, orderId: first.id });
    await no('Ola', 'biz.stands.cancelOrder', { venueId: v, orderId: 'nie-ma' });
    const { id: orderId } = await ask('Ola', 'biz.stands.order', order);
    await ask('Ania', 'admin.queue.list', { kinds: ['stand_order'] });
    await ask('Ania', 'admin.stands.list', { status: 'requested' });
    await ask('Ania', 'admin.stands.update', { orderId, status: 'accepted', paid: true });
    const { codes } = await ask('Ania', 'admin.stands.update', { orderId, status: 'shipped', tracking: 'PL123' });
    await no('Ania', 'admin.stands.update', { orderId, status: 'requested' });
    await no('Ania', 'admin.stands.update', { orderId: 'nie-ma', paid: true });
    const { stands } = await ask('Ola', 'biz.stands.list', { venueId: v });
    const printed = stands.find(({ type }) => type === 'qr');
    await ask('Ola', 'biz.stands.replaceCode', { venueId: v, standId: printed.id });
    await no('Ola', 'biz.stands.replaceCode', { venueId: v, standId: stands.find(({ type }) => type === 'stand').id });
    code = codes[0];
  });

  await part('oferta, relacja, wydarzenie', async () => {
    const draft = await ask('Ola', 'biz.offers.save', { venueId: v, offer: { ...OFFER, photo: await world.photo('Ola', 'offer') }, publish: false });
    await no('Ola', 'biz.offers.setPaused', { venueId: v, offerId: draft.id, paused: true });
    ({ id: offer } = await ask('Ola', 'biz.offers.save', { venueId: v, offerId: draft.id, offer: { ...OFFER, stock: 10 }, publish: true }));
    await ask('Ola', 'biz.offers.setPaused', { venueId: v, offerId: offer, paused: true });
    await ask('Ola', 'biz.offers.setPaused', { venueId: v, offerId: offer, paused: false });
    await no('Ola', 'biz.offers.save', { venueId: v, offer: { ...OFFER, title: l10n('Piwo gratis') }, publish: true });
    await no('Ola', 'biz.offers.save', { venueId: v, offer: { ...OFFER, title: NONE, cost: 5 }, publish: true });
    await no('Ola', 'biz.offers.save', { venueId: v, offer: { ...OFFER, reward: { type: 'price', regularGrosze: 1_000, priceGrosze: 1_200, lowest30Grosze: 900 } }, publish: true });
    await no('Ola', 'biz.offers.save', { venueId: v, offerId: 'nie-ma', offer: OFFER, publish: true });
    const priced = await ask('Ola', 'biz.offers.save', { venueId: v, offer: { ...OFFER, title: l10n('Kawa taniej'), cost: 100, reward: { type: 'price', regularGrosze: 1_400, priceGrosze: 900, lowest30Grosze: 1_300 }, window: { days: [1, 2, 3, 4, 5, 6, 7], from: '00:00', to: '00:00' } }, publish: true });
    await ask('Ola', 'biz.offers.list', { venueId: v });
    await ask('Ola', 'biz.offers.remove', { venueId: v, offerId: priced.id });
    await ask('Ola', 'biz.offers.remove', { venueId: v, offerId: 'nie-ma' });

    const event = await ask('Ola', 'biz.events.save', { venueId: v, event: { ...EVENT, startsAt: inDays(3), cover: await world.photo('Ola', 'event') } });
    await ask('Ola', 'biz.events.save', { venueId: v, eventId: event.id, event: { ...EVENT, startsAt: inDays(4), endsAt: inDays(4.1), priceGrosze: 2_000, ticketUrl: 'https://bilety.test/winyle' } });
    await no('Ola', 'biz.events.save', { venueId: v, event: { ...EVENT, startsAt: inDays(-3) } });
    await no('Ola', 'biz.events.save', { venueId: v, eventId: 'nie-ma', event: { ...EVENT, startsAt: inDays(3) } });
    await ask('Ola', 'biz.events.list', { venueId: v, when: 'upcoming' });
    await ask('Ola', 'biz.events.list', { venueId: v, when: 'past' });

    const story = await ask('Darek', 'biz.stories.publish', { venueId: v, story: { photo: await world.photo('Darek', 'story'), text: l10n('Świeży sernik'), action: { to: 'offer', id: offer }, hours: 24 } });
    await no('Darek', 'biz.stories.publish', { venueId: v, story: { photo: null, text: NONE, action: null, hours: 24 } });
    await no('Darek', 'biz.stories.publish', { venueId: v, story: { photo: null, text: l10n('Hej'), action: null, hours: 5 } });
    await no('Darek', 'biz.stories.publish', { venueId: v, story: { photo: null, text: l10n('Hej'), action: { to: 'offer', id: 'nie-ma' }, hours: 6 } });
    const second = await ask('Darek', 'biz.stories.publish', { venueId: v, story: { photo: null, text: l10n('Wieczorem gramy'), action: { to: 'event', id: event.id }, hours: 6 } });
    await ask('Darek', 'biz.stories.list', { venueId: v });
    await ask('Bartek', 'stories.list', { venueId: v });
    await ask('Bartek', 'stories.seen', { storyIds: [story.id] });
    await ask(null, 'stories.seen', { storyIds: [story.id] });
    await ask('Bartek', 'stories.list', { venueId: v, near: PIN });
    await ask('Darek', 'biz.stories.remove', { venueId: v, storyId: second.id });
  });

  await part('miasto', async () => {
    for (const who of [null, 'Bartek']) {
      await ask(who, 'venues.list', { q: 'zgodnosc', near: PIN, sort: 'near' });
      await ask(who, 'venues.list', { limit: 5 });
      const { slug } = await ask(who, 'venues.get', { venueId: v, near: PIN });
      await ask(who, 'venues.get', { slug });
      await ask(who, 'venues.pins');
      await ask(who, 'venues.surprise', { near: PIN });
      await ask(who, 'coupons.list', { venueId: v });
      const { items: [event] } = await ask(who, 'events.list', { q: 'winyli' });
      await ask(who, 'events.get', { eventId: event.id, near: PIN });
      await ask(who, 'stories.list', {});
      if (who) for (const [type, id] of [['venue', v], ['event', event.id]]) await ask(who, 'saves.set', { type, id, saved: true });
    }
    await no(null, 'venues.get', { venueId: 'nie-ma' });
    await no(null, 'venues.get', { slug: 'nie-ma' });
    await no(null, 'events.get', { eventId: 'nie-ma' });
    await no(null, 'venues.list', { sort: 'near' });
    await no('Bartek', 'saves.set', { type: 'venue', id: 'nie-ma', saved: true });
    await ask('Bartek', 'saves.list', { near: PIN });
  });

  await part('stuknięcie', async () => {
    await ask(null, 'tap.preview', { code });
    await ask('Bartek', 'tap.preview', { code });
    await no('Bartek', 'tap.preview', { code: 'XXXXXXXX' });
    await no('Bartek', 'reviews.save', { venueId: v, stars: 5, text: 'Świetnie' });
    await no('Bartek', 'coupons.claim', { offerId: offer });
    await no('Bartek', 'tap.checkIn', { code: 'XXXXXXXX' });
    await no('Bartek', 'tap.checkIn', { code, at: { lat: 50.1, lng: 20.1, accuracyM: 20 } });
    await ask('Bartek', 'tap.checkIn', { code, at: { ...PIN, accuracyM: 20 } }, { onceKey: KEYS.tap });
    await ask('Bartek', 'tap.checkIn', { code }, { onceKey: KEYS.tap });
    // Within two minutes the same tap is repeated, not refused.
    await ask('Bartek', 'tap.checkIn', { code });
    await ask('Celina', 'tap.checkIn', { code });
    await ask('Darek', 'tap.checkIn', { code });
    await ask('Bartek', 'tap.preview', { code });
    for (const method of ['points.get', 'tap.fog']) await ask('Bartek', method);
    for (const method of ['points.ledger', 'tap.history']) await ask('Bartek', method, {});
    await ask('Bartek', 'tap.history', { venueId: v });
  });

  await part('kupon', async () => {
    await ask('Bartek', 'coupons.list', { venueId: v, claimable: true });
    await no(null, 'coupons.claim', { offerId: offer });
    await no('Bartek', 'coupons.claim', { offerId: 'nie-ma' });
    const first = await ask('Bartek', 'coupons.claim', { offerId: offer }, { onceKey: KEYS.coupon });
    await ask('Bartek', 'coupons.claim', { offerId: offer });
    await ask('Bartek', 'coupons.cancel', { claimId: first.id });
    await ask('Bartek', 'coupons.cancel', { claimId: first.id });
    claim = await ask('Bartek', 'coupons.claim', { offerId: offer });
    await ask('Bartek', 'coupons.status', { claimId: claim.id });
    await no('Celina', 'coupons.status', { claimId: claim.id });
    await no('Ania', 'biz.redeem.preview', { venueId: v, code: claim.code });
    await ask('Darek', 'biz.redeem.preview', { venueId: v, code: 'ZZZZZZ' });
    await ask('Darek', 'biz.redeem.preview', { venueId: v, code: first.code });
    await ask('Darek', 'biz.redeem.preview', { venueId: v, code: claim.token });
    await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: claim.id });
    await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: claim.id });
    await ask('Darek', 'biz.redeem.confirm', { venueId: v, claimId: 'nie-ma' });
    await ask('Bartek', 'coupons.status', { claimId: claim.id });
    await no('Bartek', 'coupons.cancel', { claimId: claim.id });
    await no('Bartek', 'coupons.claim', { offerId: offer });
    await ask('Bartek', 'coupons.mine', {});
    await ask('Bartek', 'coupons.mine', { status: 'used' });
    await ask('Bartek', 'points.ledger', {});
    await ask('Ola', 'biz.offers.list', { venueId: v });
  });

  await part('rezerwacja', async () => {
    const settings = { enabled: true, slotMin: 15, seats: 10, stayMin: 60, maxParty: 8, leadMin: 0, autoConfirmUpTo: 2, hours: null };
    await ask('Ola', 'biz.bookings.settings', { venueId: v });
    await no('Ola', 'biz.bookings.saveSettings', { venueId: v, settings: { ...settings, seats: 0 } });
    await ask('Ola', 'biz.bookings.saveSettings', { venueId: v, settings });
    await no(null, 'bookings.slots', { venueId: v, date: dateIn(1), party: 99 });
    await no(null, 'bookings.slots', { venueId: 'nie-ma', date: dateIn(1), party: 2 });
    await ask(null, 'bookings.slots', { venueId: v, date: dateIn(20), party: 2 });
    let date = dateIn(0);
    let slots = (await ask('Bartek', 'bookings.slots', { venueId: v, date, party: 6 })).slots;
    if (!slots.length) ({ slots } = await ask('Bartek', 'bookings.slots', { venueId: v, date: (date = dateIn(1)), party: 6 }));
    const time = slots[0].time;
    const asked = { venueId: v, date, time, party: 6, name: 'Bartek', phone: '+48 600 100 201', note: 'Przy oknie' };
    await no('Bartek', 'bookings.create', { ...asked, name: '' });
    await no('Bartek', 'bookings.create', { ...asked, date: dateIn(-1) });
    await no('Bartek', 'bookings.create', { ...asked, date: dateIn(20), time: '12:00' });
    const booking = await ask('Bartek', 'bookings.create', asked);
    await no('Bartek', 'bookings.create', asked);
    await no('Celina', 'bookings.create', { ...asked, name: 'Celina' });
    await no('Celina', 'bookings.get', { bookingId: booking.id });
    await ask('Ola', 'biz.bookings.list', { venueId: v, date });
    await ask('Darek', 'biz.bookings.days', { venueId: v, from: date, to: dateIn(6) });
    await ask('Darek', 'biz.today.get', { venueId: v });
    await no('Darek', 'biz.bookings.setStatus', { venueId: v, bookingId: booking.id, status: 'no_show' });
    await ask('Darek', 'biz.bookings.setStatus', { venueId: v, bookingId: booking.id, status: 'confirmed' });
    await ask('Darek', 'biz.bookings.setNote', { venueId: v, bookingId: booking.id, staffNote: 'Stolik 4' });
    await ask('Bartek', 'bookings.get', { bookingId: booking.id });
    await ask('Bartek', 'inbox.list', {});
    await ask('Darek', 'biz.bookings.setStatus', { venueId: v, bookingId: booking.id, status: 'arrived' });
    await no('Bartek', 'bookings.cancel', { bookingId: booking.id });
    // A small party is confirmed at once and gives the place back.
    const small = await ask('Celina', 'bookings.create', { venueId: v, date: dateIn(2), time: '18:00', party: 2, name: 'Celina' });
    await ask('Celina', 'bookings.cancel', { bookingId: small.id });
    await ask('Celina', 'bookings.cancel', { bookingId: small.id });
    const big = await ask('Celina', 'bookings.create', { venueId: v, date: dateIn(2), time: '18:30', party: 5, name: 'Celina' });
    await ask('Ola', 'biz.bookings.setStatus', { venueId: v, bookingId: big.id, status: 'declined', reason: 'Mamy wesele' });
    await ask('Celina', 'bookings.get', { bookingId: big.id });
    await ask('Celina', 'bookings.mine', { when: 'past' });
    await ask('Bartek', 'bookings.mine', { when: 'upcoming' });
    const door = { venueId: v, date: dateIn(2), time: '19:00', party: 8, name: 'Pan z ulicy', staffNote: 'Dzwonił' };
    await ask('Darek', 'biz.bookings.create', door);
    await no('Darek', 'biz.bookings.create', door);
    await ask('Darek', 'biz.bookings.create', { ...door, overbook: true });
    await no('Darek', 'biz.bookings.setNote', { venueId: v, bookingId: 'nie-ma', staffNote: '' });
    await no('Bartek', 'bookings.get', { bookingId: 'nie-ma' });
  });

  await part('opinia i zgłoszenie', async () => {
    await no('Bartek', 'reviews.save', { venueId: v, stars: 6, text: 'Ojej' });
    const review = await ask('Bartek', 'reviews.save', { venueId: v, stars: 5, text: 'Świetny sernik.' });
    await no('Darek', 'reviews.save', { venueId: v, stars: 5, text: 'Nasz lokal' });
    await ask(null, 'reviews.list', { venueId: v });
    await ask('Ola', 'biz.reviews.list', { venueId: v, unanswered: true });
    await ask('Ola', 'biz.reviews.reply', { venueId: v, reviewId: review.id, text: 'Dziękujemy!' });
    await no('Ola', 'biz.reviews.reply', { venueId: v, reviewId: 'nie-ma', text: 'Hej' });
    await ask('Bartek', 'reviews.list', { venueId: v });
    await ask('Bartek', 'venues.get', { venueId: v });
    const report = { target: 'review', targetId: review.id, reason: 'fake', message: 'To nieprawda' };
    await no(null, 'reports.create', report);
    await ask(null, 'reports.create', { ...report, email: 'obcy@zgodnosc.test' });
    await ask('Celina', 'reports.create', report);
    await no('Celina', 'reports.create', { ...report, targetId: 'nie-ma' });
    const { items } = await ask('Ania', 'admin.queue.list', { kinds: ['report'] });
    const one = items.find((item) => item.report.targetId === review.id);
    await ask('Ania', 'admin.queue.decide', { itemId: one.id, approve: true, reason: 'fake', text: 'Nieprawdziwa opinia' });
    await ask('Bartek', 'reviews.list', { venueId: v });
    await no('Celina', 'reviews.save', { venueId: v, stars: 4, text: '' });
    const second = await ask('Celina', 'reviews.save', { venueId: v, stars: 4, text: 'Miło, ale głośno.' });
    await ask('Celina', 'reviews.remove', { reviewId: second.id });
    await ask('Celina', 'reviews.remove', { reviewId: 'nie-ma' });
  });

  await part('plan dnia', async () => {
    await no(null, 'plans.generate', { ...PLAN, date: '2020-01-01' });
    await no(null, 'plans.generate', { ...PLAN, pace: 'zaraz' });
    await ask(null, 'plans.generate', PLAN);
    const { stops } = await ask('Bartek', 'plans.generate', { ...PLAN, start: PIN });
    const places = stops.map(({ place: { type, id } }) => ({ type, id }));
    const mine = places.length ? places : [{ type: 'venue', id: v }];
    await ask('Bartek', 'plans.swaps', { request: PLAN, stops: mine, index: 0 });
    await no('Bartek', 'plans.swaps', { request: PLAN, stops: mine, index: 9 });
    const stay = (stayMin) => ({ request: PLAN, stops: [{ type: 'venue', id: v, stayMin }] });
    await ask('Bartek', 'plans.fit', { request: PLAN, stops: [{ type: 'venue', id: v }] });
    await ask('Bartek', 'plans.fit', stay(150));
    for (const wrong of [5, 721, 30.5, '30']) await no('Bartek', 'plans.fit', stay(wrong));
    const plan = await ask('Bartek', 'plans.save', { name: 'Środa', request: PLAN, stops: mine.map((stop, i) => (i ? stop : { ...stop, stayMin: 40 })) });
    await no('Bartek', 'plans.save', { name: '', request: PLAN, stops: mine });
    await no('Bartek', 'plans.save', { planId: 'nie-ma', name: 'Środa', request: PLAN, stops: mine });
    await no('Celina', 'plans.get', { planId: plan.id });
    const { shareCode } = await ask('Bartek', 'plans.share', { planId: plan.id, on: true });
    await ask(null, 'plans.get', { shareCode });
    await ask('Bartek', 'plans.share', { planId: plan.id, on: false });
    await no('Celina', 'plans.get', { shareCode });
    await ask('Bartek', 'plans.get', { planId: plan.id });
    await ask('Bartek', 'plans.mine', {});
  });

  await part('znajomi', async () => {
    const { code: invite } = await ask('Bartek', 'friends.invite', {});
    await ask(null, 'invites.preview', { kind: 'friend', code: invite });
    await no('Celina', 'invites.preview', { kind: 'friend', code: 'zlykodzlykodzlykod1234' });
    await no('Bartek', 'friends.accept', { code: invite });
    await no('Celina', 'friends.accept', { code: 'zlykodzlykodzlykod1234' });
    await ask('Celina', 'friends.accept', { code: invite });
    await ask('Celina', 'friends.accept', { code: invite });
    await ask('Celina', 'friends.list');
    await ask('Bartek', 'friends.list');
    for (const period of ['month', 'all']) await ask('Celina', 'friends.ranking', { period });
    await no('Celina', 'friends.ranking', { period: 'kiedyś' });
    await ask('Bartek', 'inbox.list', {});
    await ask('Darek', 'friends.accept', { code: invite });
    await ask('Darek', 'friends.remove', { personId: world.ids.Bartek });
    // Only somebody I know can be blocked: a friend or a person from my evening.
    await no('Bartek', 'friends.block', { personId: world.ids.Darek });
    await ask('Darek', 'friends.accept', { code: invite });
    await ask('Bartek', 'friends.block', { personId: world.ids.Darek });
    await no('Bartek', 'friends.block', { personId: 'nie-ma' });
    await ask('Bartek', 'friends.blocked');
    await no('Darek', 'friends.accept', { code: invite });
    await ask('Bartek', 'friends.unblock', { personId: world.ids.Darek });
    await ask('Bartek', 'friends.invite', { renew: true });
  });

  await part('wieczór', async () => {
    await no('Bartek', 'rooms.create', { name: '', startsAt: inDays(1) });
    await no('Bartek', 'rooms.create', { name: 'Sylwester', startsAt: inDays(200) });
    const room = await ask('Bartek', 'rooms.create', { name: 'Sylwester', startsAt: inDays(1) });
    const roomId = room.id;
    await ask(null, 'invites.preview', { kind: 'room', code: room.code });
    await no('Celina', 'rooms.get', { roomId });
    await no('Celina', 'rooms.join', { code: 'ZLYKOD22' });
    await ask('Celina', 'rooms.join', { code: room.code });
    await ask('Celina', 'rooms.join', { code: room.code });
    await ask('Darek', 'rooms.join', { code: room.code });
    await ask('Bartek', 'rooms.send', { roomId, content: { type: 'text', text: 'To gdzie idziemy?' } }, { onceKey: KEYS.message });
    await ask('Celina', 'rooms.send', { roomId, content: { type: 'venue', venueId: v } });
    const { items: [plan] } = await ask('Bartek', 'plans.mine', {});
    await ask('Bartek', 'rooms.send', { roomId, content: { type: 'plan', planId: plan.id } });
    await no('Bartek', 'rooms.send', { roomId, content: { type: 'text', text: ' ' } });
    await no('Bartek', 'rooms.send', { roomId, content: { type: 'venue', venueId: 'nie-ma' } });
    const bad = await ask('Celina', 'rooms.send', { roomId, content: { type: 'text', text: 'Pomyłka' } });
    await ask('Celina', 'rooms.removeMessage', { roomId, messageId: bad.id });
    await ask('Celina', 'rooms.vote', { roomId, venueId: v });
    await ask('Bartek', 'rooms.vote', { roomId, venueId: v });
    await ask('Bartek', 'rooms.vote', { roomId, venueId: null });
    await no('Bartek', 'rooms.vote', { roomId, venueId: 'nie-ma' });
    const photo = await ask('Celina', 'rooms.addPhoto', { roomId, photo: await world.photo('Celina', 'room') });
    await no('Celina', 'rooms.addPhoto', { roomId, photo: { ref: 'private/room/not-mine-not-mine-0001.jpg', width: 1, height: 1, color: '#000000', focal: { x: 0, y: 0 } } });
    await ask('Bartek', 'rooms.photos', { roomId });
    await ask('Bartek', 'rooms.mine');
    await ask('Bartek', 'rooms.messages', { roomId });
    await ask('Celina', 'rooms.messages', { roomId, limit: 2 });
    await ask('Celina', 'rooms.removePhoto', { roomId, photoId: photo.id });
    await no('Celina', 'rooms.removeMember', { roomId, personId: world.ids.Darek });
    await ask('Bartek', 'rooms.removeMember', { roomId, personId: world.ids.Darek });
    await no('Darek', 'rooms.messages', { roomId });
    await ask('Bartek', 'rooms.leave', { roomId });
    await ask('Celina', 'rooms.get', { roomId });
    await ask('Bartek', 'plans.remove', { planId: plan.id });
  });

  await part('wyniki lokalu', async () => {
    await ask('Darek', 'biz.today.get', { venueId: v });
    await ask('Darek', 'biz.results.get', { venueId: v, from: workDay(-6), to: workDay() });
    await no('Darek', 'biz.results.get', { venueId: v, from: workDay(-300), to: workDay() });
    await no('Darek', 'biz.results.get', { venueId: v, from: workDay(), to: workDay(-3) });
    await ask('Darek', 'biz.hours.setToday', { venueId: v, closed: true });
    await ask('Celina', 'venues.get', { venueId: v });
    await no('Celina', 'coupons.claim', { offerId: offer });
    await ask('Darek', 'biz.hours.setToday', { venueId: v, closed: false });
  });

  await part('admin: lokale', async () => {
    await ask('Ania', 'admin.venues.list', { q: 'zgodnosc' });
    await ask('Ania', 'admin.venues.list', { status: 'verified', plan: 'pro', limit: 3 });
    const made = await ask('Ania', 'admin.venues.create', { name: 'Galeria Bez Szefa', kind: 'culture', address: 'ul. Próbna 9', lat: 50.05, lng: 19.95 });
    await no('Ania', 'admin.venues.create', { name: 'Galeria Bez Szefa', kind: 'culture', address: 'ul. Próbna 9', lat: 50.05, lng: 19.95 });
    await ask('Celina', 'biz.venues.search', { q: 'bez szefa' });
    await ask('Celina', 'biz.venues.claim', { venueId: made.id, ...APPLY });
    await no('Celina', 'biz.venues.claim', { venueId: made.id, ...APPLY });
    await ask('Celina', 'biz.venues.mine');
    await ask('Celina', 'session.get');
    const wish = (await ask('Ania', 'admin.queue.list', { kinds: ['venue_claim'] })).items.find((item) => item.venue.id === made.id);
    await ask('Ania', 'admin.queue.decide', { itemId: wish.id, approve: false, reason: 'no_proof', text: 'Brak dokumentu' });
    await ask('Celina', 'biz.venues.mine');
    await no('Ania', 'admin.venues.setPlan', { venueId: made.id, plan: 'vip', until: null, monthGrosze: 0, note: '' });
    await ask('Ania', 'admin.venues.setPlan', { venueId: made.id, plan: 'vip', until: inDays(30), monthGrosze: 19_900, note: 'Faktura 1' });
    await ask('Ania', 'admin.venues.suspend', { venueId: made.id, reason: 'wrong_data', text: 'Zły adres' });
    await no(null, 'venues.get', { venueId: made.id });
    await ask('Ania', 'admin.venues.restore', { venueId: made.id });
    await no('Ania', 'admin.venues.get', { venueId: 'nie-ma' });
    await no('Ania', 'admin.venues.suspend', { venueId: made.id, reason: 'wrong_data', text: '' });
  });

  await part('admin: ludzie', async () => {
    const personId = world.ids.Celina;
    await ask('Ania', 'admin.people.list', { q: address('Celina') });
    await ask('Ania', 'admin.people.list', { only: 'admins' });
    await ask('Ania', 'admin.people.get', { personId });
    await no('Ania', 'admin.people.get', { personId: 'nie-ma' });
    await no('Ania', 'admin.people.reveal', { personId, reason: '' });
    await ask('Ania', 'admin.people.reveal', { personId, reason: 'Prośba o pomoc' });
    await ask('Ania', 'admin.people.adjustPoints', { personId, points: 500, reason: 'Na próbę' });
    await no('Ania', 'admin.people.adjustPoints', { personId, points: -90_000, reason: 'Na próbę' });
    await ask('Celina', 'points.ledger', {});
    await ask('Ania', 'admin.people.block', { personId, reason: 'spam', text: 'Reklamy w pokojach' });
    await ask('Celina', 'session.get');
    await closed('Celina', 'not_allowed', 'blocked', ({ auth, always }) => auth !== 'public' && !always);
    await ask('Celina', 'inbox.list', {});
    await ask('Ania', 'admin.people.unblock', { personId });
    await ask('Ania', 'admin.people.setAdmin', { personId, isAdmin: true });
    await no('Ania', 'admin.people.block', { personId, reason: 'spam', text: 'Nie wolno' });
    await ask('Ania', 'admin.people.setAdmin', { personId, isAdmin: false });
    await no('Ania', 'admin.people.setAdmin', { personId: world.ids.Ania, isAdmin: false });
  });

  await part('admin: miasto', async () => {
    const event = { ...EVENT, title: l10n('Targ świąteczny'), kind: 'market', startsAt: inDays(5), place: { name: 'Rynek', address: 'Rynek Główny', ...PIN } };
    const made = await ask('Ania', 'admin.events.save', { event });
    await ask('Ania', 'admin.events.save', { eventId: made.id, event: { ...event, about: l10n('Dłużej o targu') } });
    await no('Ania', 'admin.events.save', { event: { ...event, place: { ...event.place, name: '' } } });
    await ask('Bartek', 'saves.set', { type: 'event', id: made.id, saved: true });
    await ask('Ania', 'admin.events.list', { when: 'upcoming' });
    await ask('Ania', 'admin.events.cancel', { eventId: made.id });
    await no('Ania', 'admin.events.cancel', { eventId: 'nie-ma' });
    const spot = { name: l10n('Kopiec'), note: l10n('Widok na miasto'), ...PIN, address: null, priceGrosze: 0, stayMin: 45, moods: ['outdoors'], interests: [], week: null, active: true };
    const place = await ask('Ania', 'admin.spots.save', { spot });
    await ask('Ania', 'admin.spots.save', { spotId: place.id, spot: { ...spot, week: ALWAYS, active: false } });
    await no('Ania', 'admin.spots.save', { spot: { ...spot, stayMin: 1 } });
    await ask('Ania', 'admin.spots.list');
    await ask('Ania', 'admin.spots.remove', { spotId: place.id });
    await ask('Ania', 'admin.flags.list');
    await ask('Ania', 'admin.flags.set', { key: 'planner', on: false });
    await no('Bartek', 'plans.generate', PLAN);
    await ask('Ania', 'admin.flags.set', { key: 'planner', on: true });
    await no('Ania', 'admin.flags.set', { key: 'nie-ma', on: true });
    await ask('Ania', 'admin.business.get');
    await ask('Ania', 'admin.business.setGoal', { mrrGrosze: 300_000, payingVenues: 30 });
    await no('Ania', 'admin.business.setGoal', { mrrGrosze: -1, payingVenues: 30 });
  });

  await part('wysyłka', async () => {
    const letter = { title: l10n('Nowe miejsca'), body: l10n('Zobacz, co nowego w mieście.'), link: { to: 'city' }, audience: {} };
    await ask('Ania', 'admin.broadcast.estimate', { audience: { visitedVenueId: v } });
    await ask('Ania', 'admin.broadcast.estimate', { audience: { locales: ['pl'], interests: ['coffee'] } });
    await no('Ania', 'admin.broadcast.send', { ...letter, body: l10n('Piwo za darmo') });
    await no('Ania', 'admin.broadcast.send', { ...letter, title: NONE });
    await no('Ania', 'admin.broadcast.send', { ...letter, link: { to: 'venue', venueId: 'nie-ma' } });
    const later = await ask('Ania', 'admin.broadcast.send', { ...letter, sendAt: inDays(1) });
    await ask('Ania', 'admin.broadcast.cancel', { broadcastId: later.id });
    await ask('Ania', 'admin.broadcast.send', { ...letter, link: { to: 'venue', venueId: v } });
    await no('Ania', 'admin.broadcast.cancel', { broadcastId: 'nie-ma' });
    await ask('Ania', 'admin.broadcast.list', {});
    await ask('Bartek', 'inbox.list', {});
    await ask('Bartek', 'inbox.markRead', { ids: 'all' });
    await ask('Ania', 'admin.audit.list', { targetId: v });
    await ask('Ania', 'admin.audit.list', { limit: 5 });
  });

  await part('drzwi', async () => {
    await closed(null, 'not_signed_in', undefined, ({ auth }) => auth !== 'public');
    await closed('Bartek', 'not_allowed', 'role', ({ auth }) => auth === 'biz' || auth === 'admin');
    await closed('Darek', 'not_allowed', 'role', ({ auth, owner }) => owner || auth === 'admin');
    // An account without the rules accepted is a stranger with a name.
    await closed('Edek', 'not_allowed', 'terms', ({ auth, always }) => auth !== 'public' && !always);
    const { members } = await ask('Ola', 'biz.team.list', { venueId: v });
    await ask('Ola', 'biz.team.remove', { venueId: v, memberId: members.find(({ person }) => person.name.startsWith('Darek')).id });
    await closed('Darek', 'not_allowed', 'role', ({ auth }) => auth === 'biz');
    await ask('Darek', 'biz.venues.mine');
  });

  await part('koniec', async () => {
    await ask('Celina', 'account.export');
    // Nothing planned, nothing to undo: the answer is simply me.
    await ask('Bartek', 'account.keep');
    const { items: [event] } = await ask('Ola', 'biz.events.list', { venueId: v, when: 'upcoming' });
    await ask('Ola', 'biz.events.cancel', { venueId: v, eventId: event.id });
    await no('Ola', 'account.delete', {});
    await ask('Ola', 'account.delete', { confirm: true });
    await ask('Ola', 'session.get');
    await ask('Ania', 'admin.queue.list', { kinds: ['account_deletion'] });
    await ask('Ola', 'account.keep');
    await no('Ola', 'biz.venues.remove', { venueId: v, confirmName: 'Inna' });
    await ask('Ola', 'biz.venues.remove', { venueId: v, confirmName: 'Kawiarnia Zgodność Dwa' });
    await no('Bartek', 'venues.get', { venueId: v });
    await ask('Bartek', 'tap.history', {});
    await ask('Bartek', 'coupons.mine', {});
    await no('Ania', 'account.delete', { confirm: true });
    await ask('Celina', 'account.delete', { confirm: true });
  });
  return { steps, broken };
}

/* ═════════════════════════════════════════════════════════════ the comparison ═══ */

const name = ({ chapter, who, method }, i) => `${i + 1}. ${chapter}: ${who ?? 'obcy'} ${method}`;
/** What a refusal says besides its code: names of fields, reasons, limits. Moments and ids are only "there" or "not there". */
const refusalOf = ({ code, details }) => ({
  code,
  ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, /At$|^at$|^id$|^ref$/.test(key) ? (value === null ? null : 'given') : value])),
});
/** Values worth a look when they differ; ids, codes, moments and file names replaced by a word. */
function plain(value, key = '') {
  if (Array.isArray(value)) return value.map((one) => plain(one, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, one]) => [k, plain(one, k)]));
  if (typeof value !== 'string') return value;
  if (/id$|ids$|^(ref|avatar|token|code|slug|cursor|key|shareCode|cell|voters)$/i.test(key) || /^\d{4}-\d\d-\d\d(T|$)|^\d\d:\d\d$/.test(value)) return typeof value;
  return value;
}
function differences(a, b, path = '') {
  if (Array.isArray(a) && Array.isArray(b)) return a.length !== b.length ? [`${path}: ${a.length} ↔ ${b.length} items`] : a.flatMap((one, i) => differences(one, b[i], `${path}[${i}]`));
  if (a && b && typeof a === 'object' && typeof b === 'object') return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => differences(a[key], b[key], `${path}.${key}`));
  return a === b ? [] : [`${path}: ${JSON.stringify(a)?.slice(0, 80)} ↔ ${JSON.stringify(b)?.slice(0, 80)}`];
}

/** Where the two runs answer differently: worked or refused, code, reason. */
function apart(one, two) {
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
 * The database with its clock moved: every `now()` in the migrations asks a function that adds `tapi.ahead` seconds.
 * That is the only way to be there at half past midnight in the middle of a working day.
 */
async function clockedDatabase(name) {
  const sql = MIGRATIONS.map((file) => ({ sql: readFileSync(file, 'utf8').replace(/(?<![\w.])now\(\)/g, 'zegar.now()').replaceAll('clock_timestamp()', 'zegar.exact()') }));
  await prepareDatabase(name, [{ sql: SUPABASE }, { sql: `create schema zegar; grant usage on schema zegar to public;
    create function zegar.now() returns timestamptz language sql stable as $$ select pg_catalog.now() + make_interval(secs => ${ahead / 1_000}) $$;
    create function zegar.exact() returns timestamptz language sql volatile as $$ select pg_catalog.clock_timestamp() + make_interval(secs => ${ahead / 1_000}) $$;` }, ...sql]);
}

const ready = await hasPostgres();

const RANDOM = '\\.codes\\[0\\]: |\\.document: ';
/**
 * Where the two may say something else, and why it does no harm: Ania is the admin of the demo from the first second;
 * two entries of one tap have the same moment; the live client always sends a key; the live `last seen` waits for
 * `session.get`; the export tells the same story in the words of its own tables.
 */
const HARMLESS = new RegExp(`${RANDOM}|Ania profile\\.acceptTerms |"(first_)?visit" ↔ "(first_)?visit"|\\.key: null ↔|\\.lastSeenAt: |account\\.export \\.data\\.(messages\\[\\d\\]\\.content\\.venueId|venues|reports\\[0\\]\\.email|phones|consents|applications): `);
/** The moments when days get mixed up: just before and after midnight, before the tapping day turns at 5:00, both clock changes. */
const MOMENTS = process.env.TAPI_CLOCKS === 'all'
  ? ['2026-12-31T22:50:00Z', '2027-01-04T23:30:00Z', '2027-02-01T03:55:00Z', '2027-03-28T00:30:00Z', '2027-03-28T01:10:00Z', '2027-10-31T00:20:00Z', '2027-10-31T01:20:00Z']
  : ['2027-01-04T23:30:00Z'];

describe('the same evening at another hour', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  for (const moment of MOMENTS) {
    test(`${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'short' }).format(new Date(moment))} in Warsaw`, async () => {
      ahead = Date.parse(moment) - Date.now();
      const database = `${DATABASE}_zegar`;
      await clockedDatabase(database);
      const shim = await startShim({ database });
      try {
        const demo = await scenario(await demoWorld({ empty: true }));
        const live = await scenario(await liveWorld(shim, { probing: false }));
        assert.deepEqual({ demo: demo.broken, live: live.broken }, { demo: [], live: [] });
        assert.deepEqual(apart(demo, live), []);
        const wrong = live.steps.flatMap((one, i) => ('value' in one ? differences(plain(demo.steps[i].value), plain(one.value)).map((what) => `${name(one, i)} ${what}`) : []));
        assert.deepEqual(wrong.filter((what) => !HARMLESS.test(what)), []);
      } finally {
        ahead = 0;
        await shim.close();
      }
    });
  }
});

describe('demo and live agree', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  let shim;
  let demo;
  let live;
  let lost;
  let bad;
  let check;
  before(async () => {
    check = contractChecker();
    await prepareDatabase(DATABASE, [{ sql: SUPABASE }, ...MIGRATIONS, { sql: PROBE }]);
    shim = await startShim({ database: DATABASE });
    demo = await scenario(await demoWorld());
    const world = await liveWorld(shim);
    live = await scenario(world);
    Object.assign(live, { crashes: world.crashes, tried: world.tried });
    await prepareDatabase(`${DATABASE}_siec`, [{ sql: SUPABASE }, ...MIGRATIONS]);
    bad = await startShim({ database: `${DATABASE}_siec` });
    lost = await scenario(await liveWorld(bad, { probing: false, fetch: lossy }));
  });
  after(async () => {
    await shim?.close();
    await bad?.close();
  });

  test('every method of the contract has its database function', async () => {
    const wire = (method) => `api_${method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`;
    const known = new Set((await shim.sql("select proname from pg_proc where pronamespace = 'public'::regnamespace")).map(({ proname }) => proname));
    assert.deepEqual(Object.keys(METHODS).filter((method) => !METHODS[method].edge && !known.has(wire(method))), []);
  });

  test('both get to the end of the evening', () => {
    assert.deepEqual({ demo: demo.broken, live: live.broken }, { demo: [], live: [] });
  });

  test('every method worked at least once and refused at least once', () => {
    const missing = (test) => Object.keys(METHODS).filter((method) => !METHODS[method].edge && !live.steps.some((one) => one.method === method && test(one)));
    assert.deepEqual(missing((one) => 'value' in one), []);
    // These take nothing that could be wrong and are open to everybody.
    assert.deepEqual(missing((one) => one.error).filter((method) => METHODS[method].auth !== 'public'), []);
  });

  for (const [who, run] of [['demo', () => demo], ['live', () => live]]) {
    test(`${who}: every result is exactly what the contract promises`, () => {
      const wrong = run().steps.flatMap((one, i) => ('value' in one ? check(one.method, one.value).map((complaint) => `${name(one, i)} ${complaint}`) : []));
      assert.deepEqual(wrong, []);
    });
  }

  test('spoiled arguments are refused, never a crash', () => {
    assert.deepEqual(live.crashes.slice(0, 30), []);
    assert.ok(live.tried.reduce((sum, { refused }) => sum + refused, 0) > 5_000);
    if (process.env.TAPI_DIFF) console.log(live.tried.map(({ method, passed, refused }) => `${method}: ${passed} passed, ${refused} refused`).join('\n'));
  });

  test('step by step: both work or both refuse, for the same reason', () => {
    assert.deepEqual(apart(demo, live), []);
  });

  test('the first answer to every write gets lost: the repeat ends the same evening the same way', () => {
    assert.deepEqual(lost.broken, []);
    assert.deepEqual(apart(live, lost), []);
    // Two things may differ: the log says twice that contact details were shown twice, and news of a decision waits for "undo".
    const fair = new RegExp(`admin\\.audit\\.list |\\.history: |\\.unread: |\\.inbox: |${RANDOM}`);
    const wrong = lost.steps.flatMap((one, i) => ('value' in one && 'value' in live.steps[i] ? differences(plain(live.steps[i].value), plain(one.value)).map((what) => `${name(one, i)} ${what}`) : []));
    assert.deepEqual(wrong.filter((what) => !fair.test(what)), []);
  });

  test('values that differ', { skip: process.env.TAPI_DIFF ? false : 'only with TAPI_DIFF=1' }, () => {
    demo.steps.forEach((one, i) => {
      const other = live.steps[i];
      if (!('value' in one) || !other || !('value' in other)) return;
      const found = differences(plain(one.value), plain(other.value));
      if (found.length) console.log(`${name(one, i)}\n   ${found.slice(0, 8).join('\n   ')}`);
    });
  });
});
