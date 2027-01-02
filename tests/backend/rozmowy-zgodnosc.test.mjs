/**
 * Conversations over a few days, on the demo and on the database: the same steps at the same moments have to give the
 * same answers. What a single evening (wieczor-rozmowy.mjs) cannot show is here: things that end by themselves, limits
 * that pass, the exact edges, switches turned off, people and whole conversations that disappear.
 *
 *   npm test -- backend/rozmowy-zgodnosc
 *   TAPI_DIFF=1 …      also prints every step
 *
 * Needs a PostgreSQL (TAPI_PG_PORT), resets the database `tapi_rozmowy_zgodnosc` (TAPI_DB = another word for `tapi`), skips itself without a server.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isApiError } from '../../src/view/api/contract.ts';
import { TALK, TERMS } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, startShim } from './shim.mjs';
import { apart, clock, clockedDatabase, contractChecker, demoWorld, differences, jump, liveWorld, name, plain, setAhead } from './swiaty.mjs';

const DATABASE = databaseFor('rozmowy-zgodnosc');
/** A Tuesday in Warsaw, 17:00. */
const START = Date.parse('2027-01-05T16:00:00Z');
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const text = (words) => ({ type: 'text', text: words });
const poll = (more = {}) => ({ type: 'poll', topic: 'own', question: 'Kto prowadzi?', many: false, options: [{ text: 'Ja' }, { text: 'Ty' }], ...more });
const inMs = (ms) => new Date(clock() + ms).toISOString();
const warsaw = (at) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', timeStyle: 'short' }).format(new Date(at));

/** `later(ms)` moves the clock of the world. */
async function days(world, later) {
  const steps = [];
  let chapter = '';
  let writes = 0;
  async function step(who, method, args = {}, options) {
    // A minute of the scenario holds more calls than a minute of a person.
    if (++writes % 60 === 0) await world.rest();
    const api = await world.phone(who);
    const entry = { chapter, who, method, args };
    steps.push(entry);
    try {
      entry.value = await api.call(method, args, options);
    } catch (error) {
      if (!isApiError(error)) throw error;
      entry.error = { code: error.code, details: error.details };
    }
    return entry;
  }
  const ask = async (who, method, args, options) => {
    const { value, error } = await step(who, method, args, options);
    assert.ok(!error, `${chapter}: ${who} ${method} was refused: ${JSON.stringify(error)}`);
    return value;
  };
  /** `why` = the code, or `code: reason`. */
  const no = async (who, method, args, why) => {
    const { error } = await step(who, method, args);
    const { reason, what, fields } = error?.details ?? {};
    const said = [error?.code, reason ?? what ?? (fields && Object.entries(fields).map(([field, wrong]) => `${field} ${wrong}`).join(', '))].filter(Boolean).join(': ');
    assert.equal(said, why, `${chapter}: ${who} ${method} ${JSON.stringify(args)?.slice(0, 160)}`);
  };
  const say = (who, talkId, words, more = {}) => ask(who, 'talks.send', { talkId, content: typeof words === 'string' ? text(words) : words, ...more });
  const part = async (title, work) => {
    chapter = title;
    await world.rest();
    await work();
  };
  const befriend = async (a, b) => {
    const { code } = await ask(a, 'friends.invite', {});
    await ask(b, 'friends.accept', { code });
  };
  const friends = ['Bartek', 'Celina', 'Darek'];

  let pair = '';
  let crew = '';

  await part('wejście', async () => {
    for (const who of ['Ania', ...friends]) {
      await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, offersConsent: false, locale: 'pl' });
      if (who === 'Ania') await world.makeAdmin(who);
    }
    await befriend('Bartek', 'Celina');
    await befriend('Bartek', 'Darek');
    await befriend('Celina', 'Darek');
  });
  const { Bartek, Celina, Darek } = world.ids;

  await part('kwadrans na poprawkę', async () => {
    pair = (await ask('Bartek', 'talks.openPair', { personId: Celina })).id;
    const said = await say('Bartek', pair, 'Kawa o piątej?');
    await later((TALK.editMin - 1) * MINUTE);
    await ask('Bartek', 'talks.edit', { talkId: pair, messageId: said.id, text: 'Kawa o szóstej?' });
    await later(2 * MINUTE);
    await no('Bartek', 'talks.edit', { talkId: pair, messageId: said.id, text: 'Kawa o siódmej?' }, 'conflict: too_late');
    await ask('Celina', 'talks.react', { talkId: pair, messageId: said.id, key: 'yes' });
    await ask('Bartek', 'talks.removeMessage', { talkId: pair, messageId: said.id });
    // Gone for good: nobody does anything with it any more, and asking again changes nothing.
    await ask('Bartek', 'talks.removeMessage', { talkId: pair, messageId: said.id });
    await no('Bartek', 'talks.edit', { talkId: pair, messageId: said.id, text: 'Jednak' }, 'not_found');
    await no('Celina', 'talks.react', { talkId: pair, messageId: said.id, key: 'heart' }, 'not_found');
    await no('Celina', 'talks.pin', { talkId: pair, messageId: said.id }, 'not_found');
    await no('Celina', 'talks.send', { talkId: pair, content: text('Co było?'), replyTo: said.id }, 'not_found');
    // Somebody else's: nothing happens and nobody is told why.
    const hers = await say('Celina', pair, 'Moje słowa');
    await ask('Bartek', 'talks.removeMessage', { talkId: pair, messageId: hers.id });
    await ask('Bartek', 'talks.messages', { talkId: pair });
  });

  await part('linia rozmowy to nie wiadomość', async () => {
    crew = (await ask('Bartek', 'talks.create', { name: 'Ekipa', personIds: [Celina, Darek] })).id;
    await ask('Celina', 'talks.update', { talkId: crew, theme: 'sky' });
    const { items } = await ask('Celina', 'talks.messages', { talkId: crew });
    const line = items.find(({ content }) => content.type === 'info');
    await no('Celina', 'talks.react', { talkId: crew, messageId: line.id, key: 'heart' }, 'not_found');
    await no('Celina', 'talks.pin', { talkId: crew, messageId: line.id }, 'not_found');
    await no('Celina', 'talks.send', { talkId: crew, content: text('Ładnie'), replyTo: line.id }, 'not_found');
    await ask('Celina', 'talks.removeMessage', { talkId: crew, messageId: line.id });
    await ask('Celina', 'talks.messages', { talkId: crew });
  });

  await part('za dużo naraz', async () => {
    await later(2 * MINUTE);
    for (let n = 1; n <= TALK.messagesPerMinute; n++) await say('Bartek', crew, `nr ${n}`);
    await no('Bartek', 'talks.send', { talkId: crew, content: text('o jedną za dużo') }, 'limit: messages');
    // One limit for one conversation and one person.
    await say('Bartek', pair, 'Tu jeszcze mogę');
    await say('Celina', crew, 'Ja też');
    await later(61 * SECOND);
    await say('Bartek', crew, 'Już mogę');
  });

  await part('sto zmian i sto jeden', async () => {
    const from = await ask('Celina', 'talks.sync', { talkId: crew });
    let left = TALK.syncMax;
    while (left > 0) {
      await later(61 * SECOND);
      for (const who of friends) for (let n = 0; n < Math.min(12, left); n++) await say(who, crew, `${who} ${left--}`);
    }
    const all = await ask('Celina', 'talks.sync', { talkId: crew, since: from.cursor });
    assert.deepEqual([all.fresh, all.messages.length, all.older], [false, TALK.syncMax, null]);
    await say('Darek', crew, 'sto pierwsza');
    const anew = await ask('Celina', 'talks.sync', { talkId: crew, since: from.cursor });
    assert.deepEqual([anew.fresh, anew.messages.length, anew.older !== null], [true, TALK.page, true]);
    // The history goes on exactly where the last page ends.
    const page = await ask('Celina', 'talks.messages', { talkId: crew, cursor: anew.older, limit: 5 });
    const nos = [...anew.messages, ...page.items].map(({ no }) => no);
    assert.deepEqual(nos, nos.toSorted((a, b) => b - a));
    assert.equal(new Set(nos).size, nos.length);
    // Nothing new: an empty answer, also a second time.
    const quiet = await ask('Celina', 'talks.sync', { talkId: crew, since: anew.cursor });
    assert.deepEqual([quiet.fresh, quiet.messages, quiet.talk, quiet.older], [false, [], null, null]);
  });

  await part('zmiana przy starej wiadomości', async () => {
    const { items } = await ask('Darek', 'talks.messages', { talkId: crew, limit: 40 });
    const old = items.at(-1);
    const { cursor } = await ask('Celina', 'talks.sync', { talkId: crew });
    await ask('Darek', 'talks.react', { talkId: crew, messageId: old.id, key: 'fire' });
    const answer = await say('Darek', crew, 'O tym mówię', { replyTo: old.id });
    const sync = await ask('Celina', 'talks.sync', { talkId: crew, since: cursor });
    assert.deepEqual(sync.messages.map(({ id }) => id).sort(), [old.id, answer.id].sort());
    // The original goes, and so does what the answer quotes.
    await ask(old.author.name.split(' ')[0], 'talks.removeMessage', { talkId: crew, messageId: old.id });
    const after = await ask('Celina', 'talks.sync', { talkId: crew, since: sync.cursor });
    assert.deepEqual(after.messages.find(({ id }) => id === answer.id)?.reply?.text, null);
  });

  await part('cisza, która mija', async () => {
    await ask('Celina', 'talks.markRead', { talkId: crew });
    await ask('Celina', 'talks.setPrefs', { talkId: crew, mute: 'hour' });
    await later(HOUR - MINUTE);
    await say('Bartek', crew, 'W ciszy');
    assert.equal((await ask('Celina', 'talks.list', {})).items.find(({ id }) => id === crew).muted !== null, true);
    await ask('Celina', 'inbox.list', {});
    // Called by name it rings only when she wants that.
    const mentions = [{ personId: Celina, name: 'Celina' }];
    await say('Bartek', crew, '@Celina jesteś?', { mentions });
    await ask('Celina', 'inbox.list', {});
    await ask('Celina', 'talks.setPrefs', { talkId: crew, mentionsRing: true });
    await say('Bartek', crew, '@Celina halo', { mentions });
    await ask('Celina', 'inbox.list', {});
    await ask('Celina', 'talks.list', {});
    await later(2 * MINUTE);
    assert.equal((await ask('Celina', 'talks.get', { talkId: crew })).muted, null);
    await say('Bartek', crew, 'Już słychać');
    await ask('Celina', 'inbox.list', {});
    const { muted } = await ask('Celina', 'talks.setPrefs', { talkId: crew, mute: 'morning' });
    assert.equal(warsaw(muted.until), TALK.morning);
    await later(DAY);
    assert.equal((await ask('Celina', 'talks.get', { talkId: crew })).muted, null);
  });

  await part('kto patrzy i kto pisze', async () => {
    await ask('Celina', 'talks.markRead', { talkId: pair });
    await ask('Celina', 'talks.sync', { talkId: pair, doing: 'typing' });
    const there = await ask('Bartek', 'talks.sync', { talkId: pair });
    assert.deepEqual(there.doing.map(({ what }) => what), ['typing']);
    // She has it on the screen: nothing comes to the inbox.
    await say('Bartek', pair, 'Widzę, że piszesz');
    const newest = async () => (await ask('Celina', 'inbox.list', {})).items[0].body;
    assert.ok(!(await newest()).includes('Widzę, że piszesz'));
    await later((TALK.doingSeconds + 1) * SECOND);
    assert.deepEqual((await ask('Bartek', 'talks.sync', { talkId: pair, since: there.cursor })).doing, []);
    await later(TALK.presentSeconds * SECOND);
    await say('Bartek', pair, 'Zniknęłaś');
    assert.ok((await newest()).includes('Zniknęłaś'));
    // Reading one of them leaves the other unread, and going back does nothing.
    const { messages: [last, first] } = await ask('Celina', 'talks.sync', { talkId: pair });
    await ask('Celina', 'talks.sync', { talkId: pair, readTo: first.no });
    await ask('Celina', 'talks.list', {});
    await ask('Celina', 'talks.sync', { talkId: pair, readTo: last.no });
    await ask('Celina', 'talks.sync', { talkId: pair, readTo: 0 });
    await ask('Celina', 'talks.sync', { talkId: pair, readTo: 1e12 });
    await ask('Celina', 'talks.list', {});
    await ask('Celina', 'inbox.list', {});
    // Without receipts nobody learns anything, in both directions.
    await ask('Celina', 'talks.setPrefs', { talkId: pair, receipts: false });
    for (const who of ['Bartek', 'Celina']) assert.deepEqual((await ask(who, 'talks.sync', { talkId: pair })).reads, []);
    await ask('Celina', 'talks.setPrefs', { talkId: pair, receipts: true });
  });

  await part('będę o i jestem tu', async () => {
    for (const [ms, why] of [[TALK.etaMaxMin * MINUTE + 5 * MINUTE, 'too_far_ahead'], [-TALK.etaMaxMin * MINUTE - 5 * MINUTE, 'in_past']]) {
      await no('Bartek', 'talks.send', { talkId: crew, content: { type: 'eta', arriveAt: inMs(ms) } }, `invalid: content.arriveAt ${why}`);
    }
    const eta = await say('Bartek', crew, { type: 'eta', arriveAt: inMs(20 * MINUTE) });
    await no('Bartek', 'talks.setEta', { talkId: crew, messageId: eta.id, arriveAt: inMs(TALK.etaMaxMin * MINUTE + 5 * MINUTE) }, 'invalid: arriveAt too_far_ahead');
    await later(30 * MINUTE);
    await ask('Bartek', 'talks.setEta', { talkId: crew, messageId: eta.id, arriveAt: inMs(10 * MINUTE) });
    await ask('Bartek', 'talks.setEta', { talkId: crew, messageId: eta.id, arriveAt: null });
    await ask('Celina', 'inbox.list', {});
    await no('Celina', 'talks.setEta', { talkId: crew, messageId: eta.id, arriveAt: null }, 'not_found');
    const here = await say('Bartek', crew, { type: 'here', point: { lat: 50.06, lng: 19.94 } });
    await later((TALK.hereKeepHours * 60 - 1) * MINUTE);
    const point = async () => (await ask('Celina', 'talks.messages', { talkId: crew, limit: 3 })).items.find(({ id }) => id === here.id).content.here.point;
    assert.ok(await point());
    await later(2 * MINUTE);
    assert.equal(await point(), null);
  });

  await part('ankieta', async () => {
    const at = inMs(DAY);
    for (const [more, why] of [
      [{ options: Array.from({ length: TALK.pollOptions[1] + 1 }, (_, n) => ({ text: `Odpowiedź ${n}` })) }, 'content.options too_big'],
      [{ topic: 'when', options: [{ at }, { at }] }, 'content.options format'],
      [{ options: [{ text: 'Ja' }, { text: 'x'.repeat(300) }] }, 'content.options too_big'],
      [{ topic: 'inny' }, 'content.topic unknown'],
      [{ many: null }, 'content.many unknown'],
      [{ question: undefined }, 'content.question required'],
    ]) await step('Bartek', 'talks.send', { talkId: crew, content: poll(more) }).then(({ error }) => assert.equal(error?.code, 'invalid', why));
    const asked = await say('Celina', crew, poll({ many: true, options: [{ text: 'Ja' }, { text: 'Ty' }, { text: 'Nikt' }] }));
    const [a, b, c] = asked.content.poll.options.map(({ id }) => id);
    for (const [who, optionIds] of [['Bartek', [a, b]], ['Darek', [b]], ['Bartek', [b, c]], ['Celina', [c]], ['Darek', [b, b]], ['Darek', []]]) await ask(who, 'talks.votePoll', { talkId: crew, messageId: asked.id, optionIds });
    const { items } = await ask('Darek', 'talks.messages', { talkId: crew, limit: 1 });
    assert.equal(items[0].content.poll.voters, 2);
    await ask('Celina', 'talks.pin', { talkId: crew, messageId: asked.id });
    await ask('Celina', 'talks.closePoll', { talkId: crew, messageId: asked.id });
    // The pin shows the poll as it stands now.
    assert.ok((await ask('Darek', 'talks.get', { talkId: crew })).pin.content.poll.closedAt);
    await ask('Celina', 'talks.removeMessage', { talkId: crew, messageId: asked.id });
    assert.equal((await ask('Darek', 'talks.get', { talkId: crew })).pin, null);
    await no('Darek', 'talks.votePoll', { talkId: crew, messageId: asked.id, optionIds: [a] }, 'not_found');
  });

  await part('przypięte', async () => {
    const ids = [];
    for (let n = 0; n < TALK.pinnedPerPerson + 1; n++) ids.push((await ask('Celina', 'talks.create', { name: `Grupa ${n}`, personIds: [] })).id);
    for (const talkId of ids.slice(0, -1)) await ask('Celina', 'talks.setPrefs', { talkId, pinned: true });
    await no('Celina', 'talks.setPrefs', { talkId: ids.at(-1), pinned: true }, 'limit: talks');
    await ask('Celina', 'talks.setPrefs', { talkId: ids[0], pinned: true });
    await ask('Celina', 'talks.setPrefs', { talkId: ids[0], pinned: false });
    await ask('Celina', 'talks.setPrefs', { talkId: ids.at(-1), pinned: true });
    // Pages of the list, pinned first.
    const first = await ask('Celina', 'talks.list', { limit: 4 });
    const second = await ask('Celina', 'talks.list', { limit: 4, cursor: first.cursor });
    const seen = [...first.items, ...second.items];
    assert.equal(new Set(seen.map(({ id }) => id)).size, seen.length);
    assert.deepEqual(seen.map(({ pinned }) => pinned), seen.map((_, n) => n < TALK.pinnedPerPerson));
    // The last one out closes the door: the link leads nowhere.
    const { code } = await ask('Celina', 'talks.get', { talkId: ids[0] });
    await ask('Darek', 'talks.preview', { code });
    for (const talkId of ids) await ask('Celina', 'talks.leave', { talkId });
    await no('Darek', 'talks.preview', { code }, 'not_found');
    await no('Darek', 'talks.join', { code }, 'not_found');
    await no('Celina', 'talks.get', { talkId: ids[0] }, 'not_found');
    await ask('Celina', 'talks.leave', { talkId: ids[0] });
  });

  await part('wieczór przed i po', async () => {
    const room = await ask('Bartek', 'rooms.create', { name: 'Sylwester', startsAt: inMs(DAY) });
    const talkId = room.id;
    await ask('Bartek', 'talks.addPeople', { talkId, personIds: [Celina] });
    await ask('Celina', 'inbox.list', {});
    await say('Celina', talkId, 'Będę!');
    await ask('Bartek', 'rooms.send', { roomId: talkId, content: text('Super') });
    const before = await ask('Bartek', 'talks.get', { talkId });
    assert.ok(before.code && before.can.add);
    await ask('Bartek', 'talks.renewCode', { talkId });
    await later(3 * DAY);
    const after = await ask('Bartek', 'talks.get', { talkId });
    assert.deepEqual([after.code, after.can], [null, { write: true, add: false, edit: true, removePeople: true }]);
    await no('Bartek', 'talks.addPeople', { talkId, personIds: [Darek] }, 'expired');
    await no('Bartek', 'talks.renewCode', { talkId }, 'not_allowed: state');
    await no('Darek', 'rooms.join', { code: before.code }, 'not_found');
    await say('Celina', talkId, 'Było super');
    await ask('Celina', 'talks.update', { talkId, theme: 'lemon' });
    await ask('Bartek', 'talks.update', { talkId, name: 'Po Sylwestrze' });
    await ask('Celina', 'talks.messages', { talkId });
    await ask('Bartek', 'talks.leave', { talkId });
    assert.ok((await ask('Celina', 'talks.get', { talkId })).people[0].owner);
    await ask('Celina', 'talks.leave', { talkId });
  });

  await part('wyłączniki', async () => {
    const mine = await say('Bartek', crew, 'Zaraz to zabiorę');
    const { code } = await ask('Bartek', 'talks.get', { talkId: crew });
    await ask('Ania', 'admin.flags.set', { key: 'rooms', on: false });
    await no('Bartek', 'talks.send', { talkId: crew, content: text('Halo') }, 'not_allowed: off');
    await no('Bartek', 'talks.create', { name: 'Nowa', personIds: [] }, 'not_allowed: off');
    await no('Ania', 'talks.join', { code }, 'not_allowed: off');
    await no('Bartek', 'talks.react', { talkId: crew, messageId: mine.id, key: 'heart' }, 'not_allowed: off');
    await no('Bartek', 'talks.addPeople', { talkId: crew, personIds: [Celina] }, 'not_allowed: off');
    await no('Bartek', 'talks.update', { talkId: crew, theme: 'rose' }, 'not_allowed: off');
    // Reading, taking back my own words and my own switches work always.
    for (const [method, args] of [['talks.list', {}], ['talks.get', { talkId: crew }], ['talks.messages', { talkId: crew, limit: 3 }], ['talks.sync', { talkId: crew }], ['talks.markRead', { talkId: crew }],
      ['talks.setPrefs', { talkId: crew, mute: null }], ['talks.removeMessage', { talkId: crew, messageId: mine.id }]]) await ask('Bartek', method, args);
    await say('Bartek', pair, 'We dwoje działa');
    await ask('Ania', 'admin.flags.set', { key: 'rooms', on: true });
    await ask('Ania', 'admin.flags.set', { key: 'friends', on: false });
    await no('Bartek', 'talks.send', { talkId: pair, content: text('Halo') }, 'not_allowed: off');
    await no('Bartek', 'talks.openPair', { personId: Celina }, 'not_allowed: off');
    await ask('Bartek', 'talks.messages', { talkId: pair, limit: 3 });
    await ask('Ania', 'admin.flags.set', { key: 'friends', on: true });
    const [photo, voice, picture] = [await world.photo('Bartek', 'talk'), await world.voice('Bartek', 5), await world.photo('Bartek', 'talk_picture')];
    await ask('Ania', 'admin.flags.set', { key: 'room_photos', on: false });
    await no('Bartek', 'talks.send', { talkId: pair, content: { type: 'photo', photo } }, 'not_allowed: off');
    await no('Bartek', 'talks.send', { talkId: pair, content: { type: 'voice', voice } }, 'not_allowed: off');
    await no('Bartek', 'talks.update', { talkId: crew, picture }, 'not_allowed: off');
    await ask('Ania', 'admin.flags.set', { key: 'room_photos', on: true });
    await say('Bartek', pair, { type: 'photo', photo });
    await say('Bartek', pair, { type: 'voice', voice });
  });

  await part('komplet', async () => {
    const crowd = Array.from({ length: TALK.crewMembers }, (_, n) => `Gość${n + 1}`);
    for (const who of crowd) await ask(who, 'profile.acceptTerms', { version: TERMS.guest, name: `${who} Próba`, age16: true, offersConsent: false, locale: 'pl' });
    const { id: talkId, code } = await ask('Bartek', 'talks.create', { name: 'Komplet', personIds: [Celina] });
    const last = crowd.pop();
    for (const who of crowd.slice(1)) await ask(who, 'talks.join', { code });
    assert.equal((await ask('Bartek', 'talks.get', { talkId })).people.length, TALK.crewMembers);
    await no(last, 'talks.join', { code }, 'full');
    await no('Bartek', 'talks.addPeople', { talkId, personIds: [Darek] }, 'full');
    // Who is inside already is not one more.
    await ask(crowd[1], 'talks.join', { code });
    await ask('Bartek', 'talks.addPeople', { talkId, personIds: [Celina] });
    await no(crowd[1], 'talks.removePerson', { talkId, personId: Celina }, 'not_allowed: role');
    await no(crowd[1], 'talks.renewCode', { talkId }, 'not_allowed: role');
    await ask(crowd[1], 'talks.leave', { talkId });
    await ask(last, 'talks.join', { code });
    await ask('Celina', 'talks.sync', { talkId });
    await ask('Celina', 'talks.leave', { talkId });
  });

  await part('zgłoszenie', async () => {
    const bad = await say('Darek', crew, 'Coś przykrego');
    await ask('Celina', 'reports.create', { target: 'room_message', targetId: bad.id, reason: 'offensive' });
    await no('Ania', 'reports.create', { target: 'room_message', targetId: bad.id, reason: 'offensive' }, 'not_found');
    await ask('Ania', 'admin.queue.list', {});
  });

  await part('już nie znajomi, a potem znowu', async () => {
    await ask('Celina', 'friends.remove', { personId: Bartek });
    const closed = await ask('Bartek', 'talks.get', { talkId: pair });
    assert.deepEqual([closed.closed, closed.can.write], ['not_friends', false]);
    const { messages: [last] } = await ask('Bartek', 'talks.sync', { talkId: pair });
    for (const [method, args] of [
      ['talks.send', { content: text('Halo') }], ['talks.react', { messageId: last.id, key: 'heart' }], ['talks.edit', { messageId: last.id, text: 'x' }], ['talks.pin', { messageId: last.id }],
      ['talks.update', { theme: 'sky' }],
    ]) await no('Bartek', method, { talkId: pair, ...args }, 'not_allowed: state');
    await no('Bartek', 'talks.openPair', { personId: Celina }, 'not_found');
    await ask('Bartek', 'talks.setPrefs', { talkId: pair, pinned: true });
    await befriend('Bartek', 'Celina');
    assert.equal((await ask('Celina', 'talks.openPair', { personId: Bartek })).id, pair, 'one conversation for ever');
    await say('Celina', pair, 'Zgoda');
    await ask('Bartek', 'talks.messages', { talkId: pair, limit: 3 });
  });

  await part('konto znika', async () => {
    const own = (await ask('Darek', 'talks.openPair', { personId: Bartek })).id;
    await say('Darek', own, 'Kończę z tym');
    const mine = await say('Bartek', own, 'Szkoda');
    await say('Darek', crew, { type: 'draw', personIds: [Bartek, Celina, Darek] });
    const asked = await say('Bartek', crew, poll());
    await ask('Darek', 'talks.votePoll', { talkId: crew, messageId: asked.id, optionIds: [asked.content.poll.options[0].id] });
    await ask('Darek', 'talks.react', { talkId: crew, messageId: asked.id, key: 'wow' });
    const said = await say('Bartek', crew, '@Darek zostań', { mentions: [{ personId: Darek, name: 'Darek' }] });
    const { cursor } = await ask('Celina', 'talks.sync', { talkId: crew });
    await ask('Darek', 'account.delete', { confirm: true });
    await no('Bartek', 'talks.get', { talkId: own }, 'not_found');
    await no('Bartek', 'talks.react', { talkId: own, messageId: mine.id, key: 'sad' }, 'not_found');
    await ask('Bartek', 'talks.list', {});
    await ask('Bartek', 'inbox.list', {});
    const left = await ask('Celina', 'talks.get', { talkId: crew });
    assert.deepEqual(left.people.map(({ id }) => id).sort(), [Bartek, Celina].sort());
    const { items } = await ask('Celina', 'talks.messages', { talkId: crew, limit: 100 });
    assert.ok(!items.some(({ author, reactions, mentions }) => author.id === Darek || [...reactions, ...mentions].some(({ personId }) => personId === Darek)));
    assert.deepEqual(items.find(({ id }) => id === asked.id).content.poll.voters, 0);
    assert.equal(items.find(({ id }) => id === said.id).content.text, '@Darek zostań');
    await ask('Celina', 'talks.sync', { talkId: crew, since: cursor });
  });

  return { steps };
}

/**
 * What may differ: a number of a message grows, but with holes that only the database makes; a place in a list means nothing
 * to the reader; the engine for the database adds a key by itself when a call has none; the admin of the demo is one from the start.
 */
const FAIR = /(\.no|\.readTo): \d+ ↔ \d+$|\.key: null ↔|\.older: "| Ania profile\./;

test('a few days of talking: the demo and the database answer the same', { skip: (await hasPostgres()) ? false : 'no PostgreSQL to test on', timeout: 170_000 }, async () => {
  setAhead(START - Date.now());
  let shim;
  try {
    const demo = await days(await demoWorld({ empty: true }), async (ms) => setAhead(clock() + ms - Date.now()));
    setAhead(START - Date.now());
    await clockedDatabase(DATABASE);
    shim = await startShim({ database: DATABASE });
    const live = await days(await liveWorld(shim, { probing: false }), (ms) => jump(shim, clock() + ms));
    if (process.env.TAPI_DIFF) console.log(live.steps.map((one, i) => `${name(one, i)} ${one.error ? JSON.stringify(one.error) : 'ok'}`).join('\n'));
    assert.deepEqual(apart(demo, live), []);
    const wrong = live.steps.flatMap((one, i) => ('value' in one ? differences(plain(demo.steps[i].value), plain(one.value)).map((what) => `${name(one, i)} ${what}`) : []));
    assert.deepEqual(wrong.filter((what) => !FAIR.test(what)), []);
    const check = contractChecker();
    for (const run of [demo, live]) assert.deepEqual(run.steps.flatMap((one, i) => ('value' in one && one.method.startsWith('talks.') ? check(one.method, one.value).map((complaint) => `${name(one, i)} ${complaint}`) : [])), []);
  } finally {
    setAhead(0);
    await shim?.close();
  }
});
