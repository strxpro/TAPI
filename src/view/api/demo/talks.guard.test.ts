/** What an intruder and an unlucky phone try in a conversation. The database has the same in `supabase/tests/rozmowy-atak.mjs`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Id, TalkMessage } from '../contract';
import { bench, refusal, type Bench } from './testing';
import { DAY, MINUTE, iso } from './time';

const words = (text: string) => ({ type: 'text', text }) as const;
const as = async <T>(b: Bench, name: string, work: () => Promise<T>): Promise<T> => {
  await b.enter(name);
  return work();
};
const said = (messages: TalkMessage[]) => messages.map(({ content }) => (content.type === 'text' ? content.text : content.type));

/** Ania and Bartek, friends of each other. Ania is in. */
async function two(): Promise<{ b: Bench; bartek: Id }> {
  const b = await bench();
  await b.enter('Ania');
  const bartek = await b.enter('Bartek');
  const { code } = await as(b, 'Ania', () => b.api.call('friends.invite'));
  await as(b, 'Bartek', () => b.api.call('friends.accept', { code }));
  await b.enter('Ania');
  return { b, bartek };
}

test('who was asked out of an evening does not come back by a new link, only by the owner', async () => {
  const { b, bartek } = await two();
  const room = await b.api.call('rooms.create', { name: 'Kino', startsAt: iso(b.now() + DAY) });
  await as(b, 'Bartek', () => b.api.call('rooms.join', { code: room.code ?? '' }));
  const after = await as(b, 'Ania', () => b.api.call('rooms.removeMember', { roomId: room.id, personId: bartek }));
  for (const code of [room.code, after.code]) await as(b, 'Bartek', () => refusal(b.api.call('rooms.join', { code: code ?? '' }), 'not_found'));
  await as(b, 'Ania', () => b.api.call('talks.addPeople', { talkId: room.id, personIds: [bartek] }));
  assert.equal((await as(b, 'Bartek', () => b.api.call('rooms.get', { roomId: room.id }))).id, room.id);
});

test('who leaves a moment before being asked out counts as asked out', async () => {
  const { b, bartek } = await two();
  const crew = await b.api.call('talks.create', { name: 'Ekipa', personIds: [bartek] });
  const room = await b.api.call('rooms.create', { name: 'Kino', startsAt: iso(b.now() + DAY) });
  await as(b, 'Bartek', () => b.api.call('rooms.join', { code: room.code ?? '' }));
  for (const talkId of [crew.id, room.id]) await b.api.call('talks.leave', { talkId });
  await b.enter('Ania');
  const [one, again] = [await b.api.call('talks.removePerson', { talkId: crew.id, personId: bartek }), await b.api.call('talks.removePerson', { talkId: crew.id, personId: bartek })];
  assert.deepEqual([one.code !== crew.code, again.code], [true, one.code]);
  const after = await b.api.call('rooms.removeMember', { roomId: room.id, personId: bartek });
  assert.notEqual(after.code, room.code);
  await b.enter('Bartek');
  for (const code of [crew.code, one.code]) await refusal(b.api.call('talks.join', { code: code ?? '' }), 'not_found');
  for (const code of [room.code, after.code]) await refusal(b.api.call('rooms.join', { code: code ?? '' }), 'not_found');
});

test('after coming back the phone starts anew and does not learn what was said meanwhile', async () => {
  const { b, bartek } = await two();
  const { id: talkId } = await b.api.call('talks.create', { name: 'Ekipa', personIds: [bartek] });
  const { cursor } = await as(b, 'Bartek', () => b.api.call('talks.sync', { talkId }));
  await b.enter('Ania');
  await b.api.call('talks.removePerson', { talkId, personId: bartek });
  await b.api.call('talks.send', { talkId, content: words('Bez niego') });
  await b.api.call('talks.addPeople', { talkId, personIds: [bartek] });
  await b.api.call('talks.send', { talkId, content: words('Nowe') });
  const back = await as(b, 'Bartek', () => b.api.call('talks.sync', { talkId, since: cursor }));
  assert.deepEqual([back.fresh, said(back.messages)], [true, ['Nowe', 'info']]);
});

test('a message sent again days later is still one, and gone for who is out', async () => {
  const { b, bartek } = await two();
  const { id: talkId } = await b.api.call('talks.create', { name: 'Ekipa', personIds: [bartek] });
  const send = () => b.api.call('talks.send', { talkId, content: words('Z piwnicy') }, { onceKey: 'klucz' });
  await b.enter('Bartek');
  const first = await send();
  b.pass(3 * DAY);
  assert.deepEqual([(await send()).id, said((await b.api.call('talks.messages', { talkId })).items)], [first.id, ['Z piwnicy', 'info']]);
  await as(b, 'Ania', () => b.api.call('talks.removePerson', { talkId, personId: bartek }));
  await as(b, 'Bartek', () => refusal(send(), 'not_found'));
});

test('an edit takes the old words out of an entry that was read as well', async () => {
  const { b, bartek } = await two();
  const { id: talkId } = await b.api.call('talks.openPair', { personId: bartek });
  const { id: messageId, no } = await b.api.call('talks.send', { talkId, content: words('Klucz jest pod wycieraczką') });
  await as(b, 'Bartek', () => b.api.call('talks.sync', { talkId, readTo: no }));
  await as(b, 'Ania', () => b.api.call('talks.edit', { talkId, messageId, text: 'Zadzwoń' }));
  const { items } = await as(b, 'Bartek', () => b.api.call('inbox.list'));
  assert.deepEqual(items.filter(({ kind }) => kind === 'pair_message').map(({ body, read }) => [body.includes('Zadzwoń'), body.includes('wycieraczką'), read]), [[true, false, true]]);
});

test('„Jestem” does not call somebody who came after the message', async () => {
  const { b, bartek } = await two();
  const { id: talkId } = await b.api.call('talks.create', { name: 'Ekipa', personIds: [] });
  const { id: messageId } = await b.api.call('talks.send', { talkId, content: { type: 'eta', arriveAt: iso(b.now() + 20 * MINUTE) } });
  await b.api.call('talks.addPeople', { talkId, personIds: [bartek] });
  b.pass(MINUTE);
  await b.api.call('talks.setEta', { talkId, messageId, arriveAt: null });
  const { items } = await as(b, 'Bartek', () => b.api.call('inbox.list'));
  assert.deepEqual(items.filter(({ link }) => link?.to === 'talk').map(({ kind }) => kind), ['talk_added']);
});

test('who cannot write any more is not writing', async () => {
  const { b, bartek } = await two();
  const { id: talkId } = await b.api.call('talks.openPair', { personId: bartek });
  await b.api.call('talks.send', { talkId, content: words('Hej') });
  await b.api.call('friends.remove', { personId: bartek });
  await as(b, 'Bartek', () => b.api.call('talks.sync', { talkId, doing: 'typing' }));
  assert.deepEqual((await as(b, 'Ania', () => b.api.call('talks.sync', { talkId }))).doing, []);
});
