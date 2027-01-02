/**
 * Every answer of `talks.*` in the demo held against the type it has in contract.ts: no key missing, none too many, no wrong
 * value. The checker reads the types from the source, so a change of the contract reaches this test by itself.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contractChecker } from '../../../../tests/backend/swiaty.mjs';
import { METHODS } from '../contract.ts';
import { WEBM, bench } from './testing.ts';
import { DAY, MINUTE, iso } from './time.ts';

test('all conversations answer exactly what the contract promises', async () => {
  const check = contractChecker();
  const b = await bench();
  const wrong = [];
  const called = new Set();
  const call = async (method, args, options) => {
    const value = await b.api.call(method, args, options);
    called.add(method);
    wrong.push(...check(method, value).map((complaint) => `${method}(${JSON.stringify(args ?? {}).slice(0, 80)}) ${complaint}`));
    return value;
  };
  const photoFile = () => new Blob([new Uint8Array(20)], { type: 'image/jpeg' });
  // The checker itself: a value that is not what was promised is noticed.
  assert.equal(check('talks.night', { on: true, from: '25:00', extra: 1 }).length, 3);

  await b.enter('Ania');
  const { items } = await call('talks.list', {});
  for (const { id: talkId } of items) {
    await call('talks.get', { talkId });
    await call('talks.messages', { talkId, limit: 50 });
    await call('talks.sync', { talkId });
    await call('talks.sync', { talkId, readTo: 99, doing: 'typing' });
  }
  await call('talks.stickers');
  await call('talks.night');
  await call('talks.setNight', { from: '22:30' });

  const picture = await b.api.media.upload(photoFile(), 'talk_picture');
  const { id: talkId, code } = await call('talks.create', { name: 'Kontrakt', personIds: ['p-ola', 'p-mati'], picture, sign: 'bike', theme: 'sky' });
  await call('talks.preview', { code });
  const send = (content, more = {}) => call('talks.send', { talkId, content, ...more }, { onceKey: crypto.randomUUID() });
  const words = await send({ type: 'text', text: 'Hej @Hania' }, { mentions: [{ personId: 'p-ola', name: 'Hania' }], effect: 'hearts' });
  const photo = await send({ type: 'photo', photo: await b.api.media.upload(photoFile(), 'talk') }, { replyTo: words.id });
  const voice = await b.api.media.uploadVoice(WEBM, { seconds: 7, wave: Array(48).fill(40) });
  await send({ type: 'voice', voice });
  await send({ type: 'venue', venueId: 'v-siorb' }, { replyTo: photo.id });
  await send({ type: 'plan', planId: 'pl-sobota' });
  const poll = await send({ type: 'poll', topic: 'when', many: true, options: [{ at: iso(b.now() + DAY) }, { text: 'Nigdy' }] });
  const eta = await send({ type: 'eta', arriveAt: iso(b.now() + 20 * MINUTE), venueId: 'v-siorb' });
  await b.api.call('tap.checkIn', { code: (await b.api.demo.stands())[0].code });
  const [place] = await call('talks.stickers');
  await send({ type: 'here', venueId: place.id });
  await send({ type: 'here', point: { lat: 50.05, lng: 19.94 } });
  await send({ type: 'sticker', venueId: place.id });
  await send({ type: 'sticker', key: 'dance' });
  await send({ type: 'draw', venueIds: ['v-siorb', 'v-zarko'] });
  await send({ type: 'draw', personIds: ['p-ola', 'p-first', 'p-mati'] });
  await send({ type: 'event', eventId: 'e-jazz' });
  await send({ type: 'offer', offerId: 'o-hortensja-lemoniada' });
  await send({ type: 'booking', bookingId: 'b-kolacja' });
  await call('talks.forward', { talkId, messageId: words.id, to: ['t-ola'] }, { onceKey: crypto.randomUUID() });
  await call('talks.search', { talkId, text: 'hej' });
  await call('talks.around', { talkId, messageId: photo.id });
  await call('talks.photos', { talkId });
  await call('talks.votePoll', { talkId, messageId: poll.id, optionIds: ['1', '2'] });
  await call('talks.closePoll', { talkId, messageId: poll.id });
  await call('talks.setEta', { talkId, messageId: eta.id, arriveAt: iso(b.now() + 30 * MINUTE) });
  await call('talks.setEta', { talkId, messageId: eta.id, arriveAt: null });
  await call('talks.react', { talkId, messageId: words.id, key: 'clap' });
  await call('talks.edit', { talkId, messageId: words.id, text: 'Hej wszystkim' });
  await call('talks.pin', { talkId, messageId: words.id });
  await call('talks.update', { talkId, name: 'Kontrakt 2', picture: null, theme: 'lemon' });
  await call('talks.setPrefs', { talkId, mute: 'hour', pinned: true, receipts: false, mentionsRing: true });
  await call('talks.addPeople', { talkId, personIds: ['p-kuba'] });
  await call('talks.removePerson', { talkId, personId: 'p-mati' });
  const { code: fresh } = await call('talks.renewCode', { talkId }, { onceKey: crypto.randomUUID() });
  await call('talks.removeMessage', { talkId, messageId: photo.id });
  b.pass(MINUTE);
  await call('talks.sync', { talkId });
  await call('talks.messages', { talkId, limit: 50 });
  await call('talks.openPair', { personId: 'p-kuba' });
  // The rest of „Ja i ekipa”.
  await call('profile.update', { handle: '@Ania.K', phone: '+48 600 100 200', city: 'krakow', birthYear: 1990 });
  await call('profile.checkHandle', { handle: 'hania' });
  await call('profile.counts');
  await call('profile.wish', { kind: 'city', value: 'Zielona Góra', wanted: true });
  await call('profile.wishes');
  await call('admin.wishes.list');
  const { id: collectionId } = await call('collections.save', { name: 'Na randkę', venueIds: ['v-siorb'] }, { onceKey: crypto.randomUUID() });
  await call('collections.put', { collectionId, venueId: 'v-zarko', inside: true });
  await call('collections.get', { collectionId });
  await call('collections.import', { collections: [{ name: 'Z telefonu', venueIds: ['v-zarko', 'nie-ma'] }] });
  await call('collections.list');
  await call('collections.remove', { collectionId });
  await call('friends.badge');
  await call('friends.here');
  await call('friends.comeOver', { personId: 'p-zosia', arriveAt: iso(b.now() + 20 * MINUTE) }, { onceKey: crypto.randomUUID() });
  await call('friends.endHere');
  await call('friends.invited');
  await call('friends.list');
  await call('friends.ranking', { period: 'all' });
  await call('account.devices');
  await call('account.signOutOthers');
  await call('inbox.prefs');
  await b.enter('Bartek');
  await call('talks.join', { code: fresh });
  await call('friends.find', { handle: 'ania.k' });
  await call('friends.ask', { handle: 'ania.k' });
  await call('friends.asks');
  await call('talks.markRead', { talkId });
  await call('talks.list', {});
  await call('talks.leave', { talkId });
  await b.enter('Ania');
  const { toMe: [ask] } = await call('friends.asks');
  await call('friends.answer', { askId: ask.id, accept: true });
  await call('rooms.messages', { roomId: 'r-piatek' });
  await call('inbox.list', {});
  await call('account.export');

  assert.deepEqual(wrong, []);
  assert.deepEqual(Object.keys(METHODS).filter((method) => method.startsWith('talks.') && !called.has(method)), []);
});
