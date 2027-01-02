/**
 * The storm of src/view/api/talks.storm.test.ts on the real thing: the migrations, the live engine with its session and
 * its `fetch`, twelve phones in one crew and five hundred messages, written at once. Each phone has its own bad
 * connection: a question gets lost, an answer gets lost, everything is late, for a moment there is nothing at all, and
 * the system kills the app. At the end every phone has to show exactly what the database holds.
 *
 *   npm test -- backend/rozmowy-burza
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_rozmowy_burza` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DataClient } from '../../src/view/api/client.ts';
import { memoryNotes } from '../../src/view/api/storage.ts';
import { Talks } from '../../src/view/api/talks.ts';
import { TALK } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, prepareDatabase, startShim } from './shim.mjs';
import { MIGRATIONS, SUPABASE, liveWorld } from './swiaty.mjs';

const DATABASE = databaseFor('rozmowy-burza');
const NAMES = Array.from({ length: 12 }, (_, n) => `Osoba${n}`);
const MESSAGES = 500;
const REACTIONS = ['heart', 'haha', 'wow', 'fire'];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const chance = (part) => Math.random() < part;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** One phone's way to the server. What it does wrong is counted, so that a quiet run cannot pass for a storm. */
function connection() {
  const way = { bad: false, goneUntil: 0, lostThere: 0, lostBack: 0 };
  const gone = () => way.bad && Date.now() < way.goneUntil;
  way.fetch = async (input, init) => {
    if (way.bad) await wait(Math.random() ** 3 * 250);
    if (gone() || (way.bad && chance(0.05))) {
      way.lostThere++;
      throw new TypeError('the connection broke');
    }
    const response = await fetch(input, init);
    if (way.bad) await wait(Math.random() ** 3 * 250);
    if (gone() || (way.bad && chance(0.07))) {
      way.lostBack++;
      await response.arrayBuffer();
      // Half of the time a machine on the way gives up while the phone itself is fine.
      if (chance(0.5)) return new Response('', { status: 504 });
      throw new TypeError('the connection broke');
    }
    return response;
  };
  return way;
}

const shown = ({ items }) => items.map(({ message }) => message);

test('twelve phones, 500 messages, a bad connection: every phone ends with what the database holds', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 170_000 }, async () => {
  await prepareDatabase(DATABASE, [{ sql: SUPABASE }, ...MIGRATIONS.map((file) => ({ sql: readFileSync(file, 'utf8') }))]);
  const shim = await startShim({ database: DATABASE });
  const phones = [];
  try {
    const ways = NAMES.map(connection);
    const worlds = await Promise.all(ways.map((way) => liveWorld(shim, { probing: false, fetch: way.fetch })));
    const engines = await Promise.all(NAMES.map((name, n) => worlds[n].phone(name)));
    const ids = NAMES.map((name, n) => worlds[n].ids[name]);
    await shim.sql('update public.feature_flags set is_on = true');
    await shim.sql(`update public.profiles set terms_version = private.cfg_text('terms', 'guest'), locale = 'pl'`);
    await shim.sql('insert into public.friends (a, b) select x, y from unnest($1::uuid[]) x, unnest($1::uuid[]) y where x < y on conflict do nothing', [`{${ids.join(',')}}`]);
    // Five minutes of writing in half a minute: the limits are tested in supabase/tests, here they would only make it long.
    await shim.sql(`update public.app_config set value = jsonb_set(value, '{messagesPerMinute}', '1000') where key = 'talk'`);
    const { id: talkId } = await engines[0].call('talks.create', { name: 'Burza', personIds: ids.slice(1) });
    const relax = () => shim.sql('delete from public.rate_counters');

    const notes = NAMES.map(() => memoryNotes());
    const lives = [];
    const begin = async (n) => {
      const client = new DataClient();
      const talks = new Talks(client);
      await client.use(engines[n], notes[n]);
      const line = talks.line(talkId);
      const events = [];
      line.onEvent((event) => events.push(event));
      lives.push({ n, events });
      return { client, talks, line, close: line.show() };
    };
    for (let n = 0; n < NAMES.length; n++) phones.push(await begin(n));
    const kill = async (n) => {
      phones[n].talks.stop();
      phones[n].client.stop();
      phones[n] = await begin(n);
    };

    /** At every moment: no row twice, the order of the numbers. */
    const look = (n) => {
      const { items, status } = phones[n].line.view();
      if (status !== 'ready') return;
      assert.equal(new Set(items.map(({ key }) => key)).size, items.length, `phone ${n} draws a row twice`);
      const sent = items.filter(({ state }) => state === 'sent').map(({ message }) => message.no);
      assert.deepEqual(sent, sent.toSorted((a, b) => a - b), `phone ${n} is out of order`);
    };

    for (const way of ways) way.bad = true;
    const written = NAMES.map(() => new Set());
    for (let count = 0; count < MESSAGES;) {
      const n = count % 25 < 6 ? 3 : Math.floor(Math.random() * NAMES.length);
      const { line } = phones[n];
      const near = line.view().items.filter(({ state, message }) => state === 'sent' && message.content.type === 'text');
      const text = `${n}/${++count}`;
      written[n].add(text);
      line.send({ type: 'text', text }, near.length && chance(0.15) ? { replyTo: pick(near).message } : {});

      const other = Math.floor(Math.random() * NAMES.length);
      const phone = phones[other];
      const rows = phone.line.view().items.filter(({ state, message }) => state === 'sent' && message.content.type === 'text');
      const mine = rows.filter(({ message }) => message.me);
      if (rows.length && chance(0.3)) void phone.line.react(pick(rows).message.id, chance(0.2) ? null : pick(REACTIONS));
      if (mine.length && chance(0.05)) void phone.line.edit(pick(mine).message.id, `${other}/0 poprawka`);
      if (mine.length && chance(0.02)) void phone.line.remove(pick(mine).message.id);
      if (rows.length && chance(0.3)) phone.line.seen(rows.at(-1).message.no);
      if (chance(0.06)) void phone.line.loadOlder();
      if (chance(0.04)) ways[Math.floor(Math.random() * NAMES.length)].goneUntil = Date.now() + 300 + Math.random() * 2_500;
      if (chance(0.01)) await kill(Math.floor(Math.random() * NAMES.length));
      if (chance(0.04)) phone.close = phone.close ? (phone.close(), null) : phone.line.show();
      if (count % 20 === 0) phones.forEach((_, i) => look(i));
      if (count % 60 === 0) await relax();
      await wait(40);
    }

    for (const way of ways) way.bad = false;
    for (const phone of phones) phone.close ??= phone.line.show();
    const until = Date.now() + 60_000;
    while (Date.now() < until && phones.some(({ talks }) => talks.outgoing(talkId).length)) {
      await relax();
      await wait(500);
    }
    // Two rounds of questions after the last message has arrived.
    await wait(5_000);

    const lost = ways.reduce((sum, { lostBack }) => sum + lostBack, 0);
    assert.ok(lost > 50, `only ${lost} answers got lost`);
    const rows = await shim.sql(`select m.id, m.user_id, m.key, m.text, m.removed_at from public.room_messages m where m.room_id = $1 and m.type <> 'info' order by m.no`, [talkId]);
    assert.equal(rows.length, MESSAGES, 'the database has every message once');
    assert.equal(new Set(rows.map(({ key }) => key)).size, MESSAGES);
    NAMES.forEach((_, n) => assert.equal(rows.filter(({ user_id }) => user_id === ids[n]).length, written[n].size, `person ${n}`));

    for (const [n, { line, talks }] of phones.entries()) {
      while (line.view().hasOlder) {
        await line.loadOlder();
        assert.equal(line.view().olderError, null);
      }
      look(n);
      assert.equal(talks.outgoing(talkId).length, 0);
      const truth = [];
      for (let cursor = null, first = true; first || cursor; first = false) {
        const page = await engines[n].call('talks.messages', { talkId, limit: TALK.page, ...(cursor ? { cursor } : {}) });
        truth.unshift(...page.items.toReversed());
        cursor = page.cursor;
      }
      assert.deepEqual(shown(line.view()), truth, `phone ${n} shows something else than the server says`);
      assert.equal(truth.filter(({ content }) => content.type !== 'info').length, MESSAGES);
    }
    for (const { n, events } of lives) {
      for (const type of ['came', 'sent']) {
        const seen = events.filter((event) => event.type === type).map(({ message }) => message.id);
        assert.equal(new Set(seen).size, seen.length, `phone ${n}: „${type}” twice for one message`);
      }
      assert.deepEqual(events.filter(({ type }) => type === 'failed' || type === 'gone'), [], `phone ${n}`);
    }
  } finally {
    for (const { talks, client } of phones) {
      talks.stop();
      client.stop();
    }
    await shim.close();
  }
});
