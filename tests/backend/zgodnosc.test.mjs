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
import { after, before, describe, test } from 'node:test';
import { BUILDING } from '../../src/view/api/building.ts';
import { METHODS } from '../../src/view/api/contract.ts';
import { hasPostgres, prepareDatabase, startShim } from './shim.mjs';
import { MIGRATIONS, PROBE, SUPABASE, apart, clockedDatabase, contractChecker, demoWorld, differences, liveWorld, lossy, name, plain, setAhead } from './swiaty.mjs';
import { scenario } from './wieczor.mjs';

const DATABASE = process.env.TAPI_DB ?? 'tapi_zgodnosc';

const ready = await hasPostgres();

const RANDOM = '\\.stickerCode: |\\.codes\\[0\\]: |\\.document: |\\.content\\.file: ';
const NUMBERS = '"Będzie o |(talks|friends)\\..*(\\.no|\\.readTo): \\d+ ↔ \\d+$';
/**
 * Where the two may say something else, and why it does no harm: Ania is the admin of the demo from the first second;
 * two entries of one tap have the same moment; the live client always sends a key; the live `last seen` waits for
 * `session.get`; the export tells the same story in the words of its own tables, and the demo forgets a review together
 * with its venue; messages are numbered through all conversations in the database and inside each one in the demo; news of
 * a decision waits for "undo", so its place in the inbox depends on how fast the run was; „Będzie o…” carries the minute
 * of its run.
 */
const HARMLESS = new RegExp(`${RANDOM}|Ania profile\\.acceptTerms |"(first_)?visit" ↔ "(first_)?visit"|\\.key: null ↔|\\.lastSeenAt: |account\\.export \\.data\\.(rooms\\[\\d+\\]\\.room|messages\\[\\d+\\]\\.(room|content\\..*)|venues|reports\\[0\\]\\.email|phones|consents|applications|reactions|reviews|pollVotes(\\[\\d+\\]\\..*)?|stories\\[\\d+\\]\\.photo|inbox\\[\\d+\\]\\.(title|body)): |${NUMBERS}`);
/** The moments when days get mixed up: just before and after midnight, before the tapping day turns at 5:00, both clock changes. */
const MOMENTS = process.env.TAPI_CLOCKS === 'all'
  ? ['2026-12-31T22:50:00Z', '2027-01-04T23:30:00Z', '2027-02-01T03:55:00Z', '2027-03-28T00:30:00Z', '2027-03-28T01:10:00Z', '2027-10-31T00:20:00Z', '2027-10-31T01:20:00Z']
  : ['2027-01-04T23:30:00Z'];

/** Compared on evenings of their own: `firma-zgodnosc`, `wyglad-zgodnosc` and `miasto-zgodnosc`. */
const ELSEWHERE = new Set([
  'venues.cards', 'venues.viewed', 'biz.photos.setLook', 'biz.results.setBill', 'biz.redeem.recent', 'biz.stickers.order', 'biz.plan.setRenewal',
  'biz.invoices.list', 'biz.invoices.data', 'biz.invoices.saveData',
]);

describe('the same evening at another hour', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  for (const moment of MOMENTS) {
    test(`${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'short' }).format(new Date(moment))} in Warsaw`, async () => {
      setAhead(Date.parse(moment) - Date.now());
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
        setAhead(0);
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
    // Free tables change every quarter of an hour, and all three evenings have to fit in the same one.
    const quarter = 15 * 60_000;
    const left = quarter - (Date.now() % quarter);
    if (left < 60_000) await new Promise((resolve) => setTimeout(resolve, left + 1_000));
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

  test('every method of the contract has its database function, except those written down as under construction', async () => {
    const wire = (method) => `api_${method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`;
    const known = new Set((await shim.sql("select proname from pg_proc where pronamespace = 'public'::regnamespace")).map(({ proname }) => proname));
    assert.deepEqual(Object.keys(METHODS).filter((method) => !METHODS[method].edge && !known.has(wire(method))).sort(), [...BUILDING].sort());
  });

  test('both get to the end of the evening', () => {
    assert.deepEqual({ demo: demo.broken, live: live.broken }, { demo: [], live: [] });
  });

  test('every method worked at least once and refused at least once', () => {
    const missing = (test) => Object.keys(METHODS).filter((method) => !METHODS[method].edge && !BUILDING.has(method) && !ELSEWHERE.has(method) && !live.steps.some((one) => one.method === method && test(one)));
    // The demo lives on one phone. Signing out another one is tried on real two in `telefon.test.mjs`.
    assert.deepEqual(missing((one) => 'value' in one).filter((method) => method !== 'account.signOutDevice'), []);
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
    const fair = new RegExp(`admin\\.audit\\.list |inbox\\.list \\.items(: |\\[)|account\\.export \\.data\\.inbox\\[\\d+\\]\\.(title|body|read): |stories\\[\\d+\\]\\.photo: |\\.history: |\\.unread: |\\.inbox: |${NUMBERS}|${RANDOM}`);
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
