/**
 * „Kto i co”: the questions of the account, the counters of use and the groups the admin sees. The same steps on the demo and
 * on the database have to give the same answers, and the rules are also written down here as such.
 *
 *   npm test -- backend/kto-i-co-zgodnosc
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_kto_i_co_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { CROWD, GOES_WITH, HEARD_FROM, TERMS, USAGE } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { apart, clock, clockedDatabase, contractChecker, demoWorld, differences, liveWorld, name, plain } from './swiaty.mjs';

const DATABASE = databaseFor('kto-i-co-zgodnosc');
const GUESTS = ['Ola', 'Ela', 'Basia', 'Gosia', 'Zosia', 'Kuba', 'Marek'];

async function story(world) {
  const steps = [];
  async function step(who, method, args = {}) {
    if (steps.length % 50 === 49) await world.rest();
    const api = await world.phone(who);
    const entry = { chapter: 'kto i co', who, method, args };
    steps.push(entry);
    try {
      entry.value = await api.call(method, args);
    } catch (error) {
      if (!isApiError(error)) throw error;
      entry.error = { code: error.code, details: error.details };
    }
    return entry;
  }
  const ask = async (who, method, args) => {
    const { value, error } = await step(who, method, args);
    assert.ok(!error, `${who} ${method} was refused: ${JSON.stringify(error)}`);
    return value;
  };
  const no = async (who, method, args, why) => {
    const { error } = await step(who, method, args);
    const { reason, fields } = error?.details ?? {};
    const said = [error?.code, reason ?? (fields && Object.entries(fields).map(([field, wrong]) => `${field} ${wrong}`).join(', '))].filter(Boolean).join(': ');
    assert.equal(said, why, `${who} ${method} ${JSON.stringify(args)?.slice(0, 160)}`);
  };
  const year = new Date(clock()).getFullYear();

  await ask('Ania', 'profile.acceptTerms', { version: TERMS.guest, name: 'Ania Próba', birthYear: year - 50, offersConsent: false, locale: 'pl' });
  await world.makeAdmin('Ania');
  assert.deepEqual((await ask('Ania', 'admin.crowd.get')).heardFrom, { people: null, groups: [] }, 'nobody has said anything');
  for (const [n, who] of GUESTS.entries()) {
    await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, birthYear: year - (n < 5 ? 20 : 30), offersConsent: false, locale: 'pl' });
    await ask(who, 'profile.update', { heardFrom: n < 5 ? 'sticker' : 'friend', goesWith: GOES_WITH[n < 6 ? 1 : 0], home: n < 5 ? 'pl-skoczow' : 'pl-krakow', interests: n < 5 ? ['pizza', 'coffee'] : ['coffee'] });
  }
  const mine = await ask('Ola', 'profile.update', { home: 'pl-krakow', goesWith: 'work' });
  assert.deepEqual([mine.home.id, mine.home.name.it, mine.goesWith, mine.town], ['pl-krakow', 'Cracovia', 'work', null], 'where somebody lives is not the town on the screen');
  await ask('Ola', 'profile.update', { home: 'pl-skoczow', goesWith: 'partner' });
  await no('Ola', 'profile.update', { goesWith: 'dog' }, 'invalid: goesWith unknown');
  await no('Ola', 'profile.update', { home: 'pl-nigdzie' }, 'invalid: home unknown');

  const seen = await ask('Ania', 'admin.crowd.get');
  assert.deepEqual(seen.heardFrom, { people: 5, groups: [{ key: 'sticker', people: 5 }, { key: 'friend', people: null }] }, 'two people are too few to count out loud');
  assert.deepEqual(seen.ages, { people: 5, groups: [{ key: '18-24', people: 5 }, { key: '25-34', people: null }, { key: '45+', people: null }] });
  assert.deepEqual(seen.likes, { people: 7, groups: [{ key: 'coffee', people: 7 }, { key: 'pizza', people: 5 }] });
  assert.deepEqual(seen.goesWith, { people: 6, groups: [{ key: 'partner', people: 6 }, { key: 'friends', people: null }] });
  assert.deepEqual([seen.homes.people, seen.homes.few, seen.homes.groups.map(({ town, people }) => [town.id, town.name.pl, people])], [5, 1, [['pl-skoczow', 'Skoczów', 5]]]);
  await no('Ola', 'admin.crowd.get', {}, 'not_allowed: role');

  await ask(null, 'usage.add', { town: 'pl-krakow', lines: [{ at: 'map', act: 'open', n: 4 }, { at: 'map', act: 'open', n: 3 }, { at: 'map', act: 'done', n: 2 }, { at: 'hi', act: 'open', n: 9 }] });
  await ask('Ola', 'usage.add', { lines: [{ at: 'city', act: 'open', n: 30 }, { at: 'city', act: 'left', n: 5 }, { at: 'talk', act: 'open', n: 1 }, { at: 'guide1', act: 'open', n: 3 }] });
  await no(null, 'usage.add', { lines: [] }, 'invalid: lines required');
  await no(null, 'usage.add', { lines: [{ at: 'v-zorzyk', act: 'open', n: 1 }] }, 'invalid: lines unknown');
  await no(null, 'usage.add', { lines: [{ at: 'map', act: 'open', n: USAGE.most + 1 }] }, 'invalid: lines unknown');
  await no(null, 'usage.add', { lines: Array.from({ length: USAGE.lines + 1 }, () => ({ at: 'map', act: 'open', n: 1 })) }, 'invalid: lines too_long');
  assert.deepEqual((await ask('Ania', 'admin.crowd.get')).use, {
    screens: [{ screen: 'city', opened: 30, done: 0, left: 5 }, { screen: 'map', opened: 7, done: null, left: 0 }, { screen: 'talk', opened: null, done: 0, left: 0 }],
    steps: [{ step: 'hi', opened: 9 }, { step: 'guide1', opened: null }],
  });
  for (const at of [...USAGE.screens, ...USAGE.steps]) for (const act of USAGE.acts) await ask(null, 'usage.add', { lines: [{ at, act, n: 1 }] });
  return { steps };
}

test('who and what: the demo and the database answer the same', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 120_000 }, async () => {
  let shim;
  try {
    const demo = await story(await demoWorld({ empty: true }));
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    const live = await story(await liveWorld(shim, { probing: false }));
    // The first guest of the demo runs its panel from the start.
    assert.deepEqual(apart(demo, live), []);
    const wrong = live.steps.flatMap((one, i) => ('value' in one && one.method !== 'profile.acceptTerms' ? differences(plain(demo.steps[i].value), plain(one.value)).map((what) => `${name(one, i)} ${what}`) : []));
    assert.deepEqual(wrong, []);
    const check = contractChecker();
    for (const run of [demo, live]) assert.deepEqual(run.steps.flatMap((one, i) => ('value' in one ? check(one.method, one.value).map((complaint) => `${name(one, i)} ${complaint}`) : [])), []);
    // The words written down twice.
    const [{ screens, steps, ages }] = await shim.sql("select array_to_string(private.usage_words('screens'), ',') as screens, array_to_string(private.usage_words('steps'), ',') as steps, pg_get_functiondef('public.api_admin_crowd_get(jsonb)'::regprocedure) as ages");
    assert.deepEqual([screens, steps], [USAGE.screens.join(), USAGE.steps.join()]);
    for (const [, band] of CROWD.ages) assert.ok(ages.includes(`'${band}'`), band);
    const checks = await shim.sql("select pg_get_constraintdef(oid) as said from pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c'");
    for (const words of [GOES_WITH, HEARD_FROM]) assert.ok(checks.some(({ said }) => words.every((word) => said.includes(`'${word}'`))), words.join());
  } finally {
    await shim?.close();
  }
});
