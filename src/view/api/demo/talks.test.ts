import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { TALK } from '../../config/business';
import type { Id, Talk, TalkDraft, TalkMessage, TalkSync } from '../contract';
import { SAMPLE_VOICE, sampleVoiceUrl } from './seed/voice';
import { M4A, WEBM, bench, refusal, type Bench } from './testing';
import { DAY, HOUR, MINUTE, iso } from './time';

const say = (text: string): TalkDraft => ({ type: 'text', text });
const wave = Array.from({ length: 48 }, (_, n) => n * 2);
const jpeg = () => new Blob([new Uint8Array(900)], { type: 'image/jpeg' });

/** Four real accounts on one phone. Ania, Bartek and Celina are friends of each other, Darek knows only Ania. No sample friend is with them, so nobody answers by themselves. */
async function friends(): Promise<{ b: Bench; ids: Record<'ania' | 'bartek' | 'celina' | 'darek', Id> }> {
  const b = await bench();
  const ids = { ania: await b.enter('Ania'), bartek: await b.enter('Bartek'), celina: await b.enter('Celina'), darek: await b.enter('Darek') };
  const meet = async (one: string, ...others: string[]) => {
    await b.enter(one);
    const { code } = await b.api.call('friends.invite');
    for (const other of others) {
      await b.enter(other);
      await b.api.call('friends.accept', { code });
    }
  };
  await meet('Ania', 'Bartek', 'Celina', 'Darek');
  await meet('Bartek', 'Celina');
  await b.enter('Ania');
  return { b, ids };
}
const send = (b: Bench, talkId: Id, content: TalkDraft, more: object = {}): Promise<TalkMessage> => b.api.call('talks.send', { talkId, content, ...more });
const texts = ({ messages }: Pick<TalkSync, 'messages'>): (string | null)[] => messages.map(({ content }) => (content.type === 'text' ? content.text : content.type));
/** What is written on the phone. The engine saves a moment after it answers. */
const stored = async (b: Bench): Promise<string> => {
  await new Promise((done) => setImmediate(done));
  return b.storage.get('demo.state') ?? '';
};
const as = async <T>(b: Bench, name: string, work: () => Promise<T>): Promise<T> => {
  await b.enter(name);
  return work();
};
const crewOf = (b: Bench, personIds: Id[], name = 'Bez planu'): Promise<Talk> => b.api.call('talks.create', { name, personIds });

describe('a talk of two', () => {
  test('is one, whoever starts it, and shows up with the first message', async () => {
    const { b, ids } = await friends();
    const mine = await b.api.call('talks.openPair', { personId: ids.bartek });
    assert.deepEqual([mine.kind, mine.name, mine.last, mine.members, mine.can], ['pair', 'Bartek', null, 2, { write: true, add: false, edit: false, removePeople: false }]);
    const listed = async () => (await b.api.call('talks.list')).items.filter(({ id }) => id === mine.id);
    assert.equal((await listed()).length, 0);
    const other = await as(b, 'Bartek', () => b.api.call('talks.openPair', { personId: ids.ania }));
    assert.equal(other.id, mine.id);
    assert.equal((await listed()).length, 0);
    await send(b, mine.id, say('Hej'));
    await b.enter('Ania');
    const [card] = await listed();
    assert.deepEqual([card?.unread, card?.called, card?.last?.text, card?.last?.me, card?.faces.map(({ name }) => name)], [1, false, 'Hej', false, ['Bartek']]);
    await refusal(b.api.call('talks.openPair', { personId: 'nobody' }), 'not_found');
    await b.enter('Bartek');
    await refusal(b.api.call('talks.openPair', { personId: ids.darek }), 'not_found');
  });

  test('closes with the friendship, hides with a block, opens again', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const { id: messageId } = await send(b, id, say('Jesteś?'));
    await b.api.call('friends.remove', { personId: ids.bartek });
    const closed = await b.api.call('talks.get', { talkId: id });
    assert.deepEqual([closed.closed, closed.can.write], ['not_friends', false]);
    assert.deepEqual(await refusal(send(b, id, say('Halo')), 'not_allowed'), { reason: 'state' });
    assert.deepEqual(await refusal(b.api.call('talks.react', { talkId: id, messageId, key: 'heart' }), 'not_allowed'), { reason: 'state' });
    await b.api.call('talks.setPrefs', { talkId: id, mute: 'always' });
    await b.api.call('talks.removeMessage', { talkId: id, messageId });
    await b.api.call('friends.block', { personId: ids.bartek });
    await refusal(b.api.call('talks.get', { talkId: id }), 'not_found');
    await as(b, 'Bartek', () => refusal(b.api.call('talks.sync', { talkId: id }), 'not_found'));
    assert.equal((await b.api.call('talks.list')).items.some((card) => card.id === id), false);
    await b.enter('Ania');
    await b.api.call('friends.unblock', { personId: ids.bartek });
    const { code } = await b.api.call('friends.invite');
    await as(b, 'Bartek', () => b.api.call('friends.accept', { code }));
    assert.equal((await b.api.call('talks.openPair', { personId: ids.ania })).id, id);
    await send(b, id, say('Znowu działa'));
  });

  test('blocking takes the entries that would lead nowhere out of both inboxes', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const crew = await crewOf(b, [ids.bartek, ids.celina]);
    await send(b, id, say('Od Ani'));
    await send(b, crew.id, say('Ania do wszystkich'));
    await as(b, 'Bartek', async () => {
      await b.api.call('talks.markRead', { talkId: crew.id });
      await send(b, id, say('Od Bartka'));
      await send(b, crew.id, say('Bartek do wszystkich'));
    });
    const inbox = async () => (await b.api.call('inbox.list')).items.filter(({ link }) => link.to === 'talk').map(({ kind }) => kind).sort();
    await b.enter('Ania');
    assert.deepEqual(await inbox(), ['crew_message', 'pair_message']);
    await b.api.call('friends.block', { personId: ids.bartek });
    assert.deepEqual(await inbox(), []);
    await b.enter('Bartek');
    assert.equal((await inbox()).includes('pair_message'), false);
    await b.enter('Celina');
    assert.equal((await inbox()).includes('crew_message'), true);
  });

  test('cleared by me stays with the other, and comes back empty with their next message', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const first = await send(b, id, say('Pierwsza'));
    const { cursor } = await b.api.call('talks.sync', { talkId: id });
    await b.api.call('talks.leave', { talkId: id });
    assert.equal((await b.api.call('talks.list')).items.some((card) => card.id === id), false);
    await b.enter('Bartek');
    assert.deepEqual(texts(await b.api.call('talks.sync', { talkId: id })), ['Pierwsza']);
    await send(b, id, say('Jestem'), { replyTo: first.id });
    await b.enter('Ania');
    const again = await b.api.call('talks.sync', { talkId: id, since: cursor });
    assert.deepEqual([again.fresh, texts(again), again.messages[0]?.reply?.type, again.messages[0]?.reply?.text], [true, ['Jestem'], 'text', null]);
  });
});

describe('a crew', () => {
  test('brings friends only, a newcomer sees nothing from before, the owner decides who is out', async () => {
    const { b, ids } = await friends();
    await b.enter('Bartek');
    await refusal(crewOf(b, [ids.celina, ids.darek]), 'not_found');
    const crew = await crewOf(b, [ids.celina, ids.celina]);
    assert.deepEqual([crew.members, crew.people.map(({ owner }) => owner), crew.last?.info, crew.can.removePeople, crew.theme], [2, [true, false], 'created', true, TALK.firstTheme.crew]);
    await send(b, crew.id, say('Tylko my'));
    const wider = await b.api.call('talks.addPeople', { talkId: crew.id, personIds: [ids.ania] });
    assert.deepEqual([wider.members, wider.last?.info], [3, 'added']);
    await b.enter('Ania');
    const added = async () => (await b.api.call('inbox.list')).items.filter(({ kind }) => kind === 'talk_added').map(({ read }) => read);
    assert.deepEqual(await added(), [false]);
    const seen = await b.api.call('talks.sync', { talkId: crew.id, readTo: 99 });
    assert.deepEqual(texts(seen), ['info']);
    assert.deepEqual(await added(), [true]);
    assert.deepEqual(await refusal(b.api.call('talks.removePerson', { talkId: crew.id, personId: ids.celina }), 'not_allowed'), { reason: 'role' });

    // By the link comes also somebody the owner does not know.
    await b.enter('Darek');
    const preview = await b.api.call('talks.preview', { code: crew.code ?? '' });
    assert.deepEqual([preview.host, preview.name, preview.members], ['Bartek', 'Bez planu', 3]);
    await b.api.call('talks.join', { code: ` ${crew.code?.toLowerCase()} ` });
    await b.enter('Bartek');
    const fewer = await b.api.call('talks.removePerson', { talkId: crew.id, personId: ids.darek });
    assert.deepEqual([fewer.members, fewer.last?.info, fewer.code === crew.code], [3, 'removed', false]);
    await b.enter('Darek');
    await refusal(b.api.call('talks.get', { talkId: crew.id }), 'not_found');
    await refusal(b.api.call('talks.join', { code: crew.code ?? '' }), 'not_found');
    // Ania knows Darek, but the owner has shown him the door: neither she nor the new link lets him in.
    await b.enter('Ania');
    assert.equal((await b.api.call('talks.addPeople', { talkId: crew.id, personIds: [ids.darek] })).members, 3);
    await as(b, 'Darek', () => refusal(b.api.call('talks.join', { code: fewer.code ?? '' }), 'not_found'));

    await as(b, 'Bartek', () => b.api.call('talks.leave', { talkId: crew.id }));
    await b.enter('Celina');
    assert.deepEqual((await b.api.call('talks.get', { talkId: crew.id })).people.map(({ id, owner }) => [id === ids.celina, owner]), [[true, true], [false, false]]);
    // Whoever left alone comes back only by the link.
    assert.equal((await b.api.call('talks.addPeople', { talkId: crew.id, personIds: [ids.bartek] })).members, 2);
    await b.api.call('talks.leave', { talkId: crew.id });
    await as(b, 'Ania', () => b.api.call('talks.leave', { talkId: crew.id }));
    await b.enter('Bartek');
    await refusal(b.api.call('talks.preview', { code: crew.code ?? '' }), 'not_found');
  });

  test('changes its look, and five colours in a row leave one line', async () => {
    const { b, ids } = await friends();
    const { id } = await crewOf(b, [ids.bartek]);
    for (const theme of ['mint', 'rose', 'lemon'] as const) await b.api.call('talks.update', { talkId: id, theme });
    await b.api.call('talks.update', { talkId: id, name: 'Nowa nazwa' });
    await b.api.call('talks.update', { talkId: id, name: 'Nowa nazwa', sign: 'cat' });
    const { messages, talk } = await b.api.call('talks.sync', { talkId: id });
    assert.deepEqual(messages.map(({ content }) => (content.type === 'info' ? [content.info, content.text] : null)), [['picture', null], ['renamed', 'Nowa nazwa'], ['theme', null], ['created', null]]);
    assert.deepEqual([talk?.name, talk?.sign, talk?.theme], ['Nowa nazwa', 'cat', 'lemon']);
    const photo = await b.api.media.upload(jpeg(), 'talk_picture');
    const withPicture = await b.api.call('talks.update', { talkId: id, picture: photo });
    assert.deepEqual([withPicture.picture?.ref, withPicture.sign], [photo.ref, null]);
    await as(b, 'Celina', () => refusal(b.api.media.url(photo.ref), 'not_found'));
    await as(b, 'Bartek', () => assert.doesNotReject(b.api.media.url(photo.ref)));
  });
});

describe('messages', () => {
  test('a poll, a meeting time, a draw, a place, a sticker', async () => {
    const { b, ids } = await friends();
    await b.api.call('tap.checkIn', { code: (await b.api.demo.stands()).find(({ venue }) => venue.slug === 'mlask')?.code ?? '' });
    const { id } = await crewOf(b, [ids.bartek, ids.celina]);
    const poll = await send(b, id, { type: 'poll', topic: 'own', question: 'Kto robi zdjęcia?', many: false, options: [{ text: 'Ja' }, { text: 'Nikt' }] });
    assert.ok(poll.content.type === 'poll');
    const [yes, nobody] = poll.content.poll.options.map((option) => option.id);
    await b.enter('Bartek');
    await b.api.call('talks.votePoll', { talkId: id, messageId: poll.id, optionIds: [yes ?? ''] });
    const voted = await b.api.call('talks.votePoll', { talkId: id, messageId: poll.id, optionIds: [nobody ?? ''] });
    assert.ok(voted.content.type === 'poll');
    assert.deepEqual([voted.content.poll.voters, voted.content.poll.options.map(({ votes }) => votes.length), voted.content.poll.canClose], [1, [0, 1], false]);
    assert.deepEqual(await refusal(b.api.call('talks.votePoll', { talkId: id, messageId: poll.id, optionIds: [yes ?? '', nobody ?? ''] }), 'invalid'), { fields: { optionIds: 'too_big' } });
    assert.deepEqual(await refusal(b.api.call('talks.closePoll', { talkId: id, messageId: poll.id }), 'not_allowed'), { reason: 'role' });
    await b.enter('Ania');
    await b.api.call('talks.closePoll', { talkId: id, messageId: poll.id });
    assert.deepEqual(await refusal(b.api.call('talks.votePoll', { talkId: id, messageId: poll.id, optionIds: [] }), 'not_allowed'), { reason: 'state' });

    const eta = await send(b, id, { type: 'eta', arriveAt: iso(b.now() + 20 * MINUTE) });
    const moved = await b.api.call('talks.setEta', { talkId: id, messageId: eta.id, arriveAt: iso(b.now() + 35 * MINUTE) });
    assert.ok(moved.content.type === 'eta' && moved.content.eta.moved && moved.content.eta.arrivedAt === null);
    const there = await b.api.call('talks.setEta', { talkId: id, messageId: eta.id, arriveAt: null });
    assert.ok(there.content.type === 'eta' && there.content.eta.arrivedAt);
    assert.deepEqual(await refusal(b.api.call('talks.setEta', { talkId: id, messageId: eta.id, arriveAt: iso(b.now() + MINUTE) }), 'not_allowed'), { reason: 'state' });
    assert.deepEqual(await refusal(send(b, id, { type: 'eta', arriveAt: iso(b.now() + 5 * HOUR) }), 'invalid'), { fields: { 'content.arriveAt': 'too_far_ahead' } });

    const draw = await send(b, id, { type: 'draw', personIds: [ids.ania, ids.bartek, ids.celina] }, {});
    assert.ok(draw.content.type === 'draw' && draw.content.draw.pool.some((one) => draw.content.type === 'draw' && one.id === draw.content.draw.winner));
    assert.deepEqual(await refusal(send(b, id, { type: 'draw', venueIds: ['v-siorb', 'v-siorb'] }), 'invalid'), { fields: { 'content.venueIds': 'format' } });
    await refusal(send(b, id, { type: 'draw', personIds: [ids.ania, ids.darek] }), 'not_found');

    assert.equal((await send(b, id, { type: 'here', venueId: 'v-mlask' })).content.type, 'here');
    assert.deepEqual(await refusal(send(b, id, { type: 'here', venueId: 'v-siorb' }), 'not_allowed'), { reason: 'needs_tap' });
    const point = await send(b, id, { type: 'here', point: { lat: 50.05, lng: 19.94 } });
    const stickers = await b.api.call('talks.stickers');
    assert.equal(stickers[0]?.id, 'v-mlask');
    await send(b, id, { type: 'sticker', venueId: 'v-mlask' });
    await refusal(send(b, id, { type: 'sticker', venueId: 'v-knotek' }), 'not_found');
    await send(b, id, { type: 'sticker', key: 'coffee' });
    b.pass(TALK.hereKeepHours * HOUR + MINUTE);
    const old = (await b.api.call('talks.messages', { talkId: id })).items.find((message) => message.id === point.id);
    assert.ok(old?.content.type === 'here' && old.content.here.point === null);
    assert.equal((await stored(b)).includes('"lat":50.05,"lng":19.94}'), false);
  });

  test('a photo and a recording open only for those inside, and vanish when taken back', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const photo = await b.api.media.upload(jpeg(), 'talk');
    const sent = await send(b, id, { type: 'photo', photo, text: 'Patrz' });
    const voice = await b.api.media.uploadVoice(WEBM, { seconds: 12, wave });
    assert.match(voice.ref, /^private\/talk\/[\w-]+\.webm$/);
    const said = await send(b, id, { type: 'voice', voice });
    assert.deepEqual(said.content, { type: 'voice', voice });
    assert.deepEqual(await refusal(send(b, id, { type: 'voice', voice }), 'invalid'), { fields: { 'content.voice.ref': 'unknown' } });
    await b.enter('Bartek');
    assert.match(await b.api.media.url(voice.ref), /^data:audio\/webm;base64,/);
    await assert.doesNotReject(b.api.media.url(photo.ref));
    await as(b, 'Celina', () => refusal(b.api.media.url(voice.ref), 'not_found'));
    await b.enter('Ania');
    await b.api.call('talks.removeMessage', { talkId: id, messageId: said.id });
    await b.api.call('talks.removeMessage', { talkId: id, messageId: sent.id });
    await refusal(b.api.media.url(voice.ref), 'not_found');
    await b.api.call('talks.list');
    assert.equal([...b.storage.keys()].some((key) => key.includes('private/talk/')), false);

    for (const [file, about, reason] of [
      [jpeg(), { seconds: 5, wave }, 'format'], [new Blob([M4A, new Uint8Array(TALK.voiceBytes)]), { seconds: 5, wave }, 'too_big'], [M4A, { seconds: 61, wave }, 'format'],
      [M4A, { seconds: 0, wave }, 'format'], [M4A, { seconds: 5, wave: [1] }, 'format'],
    ] as const) assert.deepEqual(await refusal(b.api.media.uploadVoice(file, { seconds: about.seconds, wave: [...about.wave] }), 'invalid'), { fields: { voice: reason } });
  });

  test('is quoted, mentioned, edited for a quarter of an hour, reacted to and taken back with every trace', async () => {
    const { b, ids } = await friends();
    const { id } = await crewOf(b, [ids.bartek, ids.celina]);
    const first = await send(b, id, say('Kto bierze koc? @Bartek @Nikt'), { mentions: [{ personId: ids.bartek, name: 'Bartek' }, { personId: ids.celina, name: 'Celina' }], effect: 'loud' });
    assert.deepEqual([first.mentions, first.effect], [[{ personId: ids.bartek, name: 'Bartek' }], 'loud']);
    await b.enter('Bartek');
    assert.equal((await b.api.call('talks.list')).items[0]?.called, true);
    assert.ok((await b.api.call('inbox.list')).items.some(({ kind, body }) => kind === 'talk_mention' && body.includes('Kto bierze koc?')));
    const answer = await send(b, id, say('Ja'), { replyTo: first.id });
    assert.deepEqual([answer.reply?.text, answer.reply?.author.name], ['Kto bierze koc? @Bartek @Nikt', 'Ania']);
    await b.api.call('talks.react', { talkId: id, messageId: first.id, key: 'heart' });
    const reacted = await b.api.call('talks.react', { talkId: id, messageId: first.id, key: 'fire' });
    assert.deepEqual(reacted.reactions.map(({ key, me }) => [key, me]), [['fire', true]]);
    await refusal(b.api.call('talks.edit', { talkId: id, messageId: first.id, text: 'Cudze' }), 'not_found');
    await b.enter('Ania');
    b.pass(14 * MINUTE);
    const edited = await b.api.call('talks.edit', { talkId: id, messageId: first.id, text: 'Kto bierze dwa koce?' });
    assert.ok(edited.editedAt && edited.mentions.length === 0);
    const { cursor, messages } = await b.api.call('talks.sync', { talkId: id });
    assert.equal(messages[0]?.reply?.text, 'Kto bierze dwa koce?');
    assert.equal((await b.api.call('talks.pin', { talkId: id, messageId: first.id })).pin?.id, first.id);
    const pinned = await b.api.call('talks.sync', { talkId: id, since: cursor });
    assert.equal(pinned.talk?.pin?.id, first.id);
    b.pass(2 * MINUTE);
    assert.equal((await refusal(b.api.call('talks.edit', { talkId: id, messageId: first.id, text: 'Za późno' }), 'conflict')).reason, 'too_late');

    await b.api.call('talks.removeMessage', { talkId: id, messageId: first.id });
    const after = await b.api.call('talks.sync', { talkId: id, since: cursor });
    assert.equal(after.fresh, false);
    assert.deepEqual(after.messages.map(({ content, reply }) => [content.type, reply?.type ?? null, reply?.text ?? null]), [['info', null, null], ['text', 'removed', null], ['removed', null, null]]);
    assert.equal((await b.api.call('talks.sync', { talkId: id, since: pinned.cursor })).talk?.pin, null);
    assert.equal((await stored(b)).includes('Kto bierze'), false);
    for (const work of [b.api.call('talks.react', { talkId: id, messageId: first.id, key: 'heart' }), b.api.call('talks.pin', { talkId: id, messageId: first.id }), send(b, id, say('Hm'), { replyTo: first.id })]) await refusal(work, 'not_found');
    assert.deepEqual(await b.api.call('talks.removeMessage', { talkId: id, messageId: answer.id }), { ok: true });
    assert.equal((await b.api.call('talks.messages', { talkId: id })).items.find((message) => message.id === answer.id)?.content.type, 'text');
  });

  test('a repeated key gives the message as it is now', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const once = () => b.api.call('talks.send', { talkId: id, content: say('Raz') }, { onceKey: 'klucz' });
    const one = await once();
    assert.deepEqual([(await once()).id, one.key], [one.id, 'klucz']);
    await b.api.call('talks.removeMessage', { talkId: id, messageId: one.id });
    assert.equal((await once()).content.type, 'removed');
    assert.equal((await b.api.call('talks.messages', { talkId: id })).items.length, 1);
  });

  test('thirty in a minute and not one more', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const from = b.now();
    for (let n = 0; n < TALK.messagesPerMinute; n++) {
      await send(b, id, say(`${n}`));
      b.pass(1_000);
    }
    assert.deepEqual(await refusal(send(b, id, say('za dużo')), 'limit'), { what: 'messages', max: TALK.messagesPerMinute, retryAt: iso(from + MINUTE) });
    b.pass(30_000);
    await send(b, id, say('znowu wolno'));
  });
});

describe('sync', () => {
  test('carries only what is new, who has read and who is writing', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    await send(b, id, say('Raz'));
    const start = await b.api.call('talks.sync', { talkId: id });
    assert.deepEqual([start.fresh, start.talk?.id, texts(start), start.older], [true, id, ['Raz'], null]);
    const saved = await stored(b);
    const quiet = await b.api.call('talks.sync', { talkId: id, since: start.cursor });
    assert.deepEqual([quiet.fresh, quiet.messages, quiet.talk, quiet.cursor], [false, [], null, start.cursor]);
    assert.equal(await stored(b), saved);

    await b.enter('Bartek');
    const his = await b.api.call('talks.sync', { talkId: id, readTo: 1, doing: 'typing' });
    assert.equal(his.readTo, 0);
    await b.enter('Ania');
    const seen = await b.api.call('talks.sync', { talkId: id, since: start.cursor });
    assert.deepEqual([seen.reads, seen.doing], [[{ personId: ids.bartek, no: 1 }], [{ personId: ids.bartek, what: 'typing' }]]);
    b.pass(TALK.doingSeconds * 1_000 + 1);
    assert.deepEqual((await b.api.call('talks.sync', { talkId: id, since: start.cursor })).doing, []);

    // Off works both ways.
    const hidden = await b.api.call('talks.setPrefs', { talkId: id, receipts: false });
    assert.equal(hidden.receipts, false);
    const off = await b.api.call('talks.sync', { talkId: id, since: start.cursor });
    assert.deepEqual([off.reads, off.talk?.receipts], [[], false]);
    await b.enter('Bartek');
    assert.deepEqual((await b.api.call('talks.sync', { talkId: id })).reads, []);
  });

  test('starts anew for an unknown cursor, after a block and after too many changes', async () => {
    const { b, ids } = await friends();
    const { id } = await crewOf(b, [ids.bartek, ids.celina]);
    await as(b, 'Bartek', () => send(b, id, say('Od Bartka')));
    await b.enter('Ania');
    const { cursor } = await b.api.call('talks.sync', { talkId: id });
    for (const since of ['', 'x', '1.2.3', '....', `${cursor}9`]) assert.equal((await b.api.call('talks.sync', { talkId: id, since })).fresh, !since.startsWith(cursor), since);
    await b.api.call('friends.block', { personId: ids.bartek });
    const blocked = await b.api.call('talks.sync', { talkId: id, since: cursor });
    assert.deepEqual([blocked.fresh, texts(blocked), blocked.reads.map(({ personId }) => personId)], [true, ['info'], [ids.celina]]);
    // The one who is blocked notices nothing.
    await b.enter('Bartek');
    assert.equal((await b.api.call('talks.get', { talkId: id })).people.length, 3);
    const { cursor: his } = await b.api.call('talks.sync', { talkId: id });
    for (let n = 0; n <= TALK.syncMax; n++) {
      await send(b, id, say(`${n}`));
      b.pass(2_100);
    }
    const many = await b.api.call('talks.sync', { talkId: id, since: his });
    assert.deepEqual([many.fresh, many.messages.length], [true, TALK.page]);
    const older = await b.api.call('talks.messages', { talkId: id, cursor: many.older ?? undefined });
    assert.equal(older.items[0]?.no, (many.messages.at(-1)?.no ?? 0) - 1);
    const before = await b.api.call('talks.sync', { talkId: id });
    await b.restart();
    assert.equal((await b.api.call('talks.sync', { talkId: id, since: before.cursor })).fresh, true);
  });
});

describe('notifications of a talk', () => {
  const inbox = async (b: Bench) => (await b.api.call('inbox.list')).items.filter(({ kind }) => ['pair_message', 'crew_message', 'talk_mention', 'room_message'].includes(kind));

  test('one entry that says the newest, none for the one who is looking or has muted it', async () => {
    const { b, ids } = await friends();
    const { id } = await crewOf(b, [ids.bartek]);
    await send(b, id, say('Pierwsza'));
    const second = await send(b, id, say('Druga'));
    await b.enter('Bartek');
    let [entry, ...rest] = await inbox(b);
    assert.deepEqual([entry?.kind, entry?.body.includes('Druga'), entry?.link, rest.length], ['crew_message', true, { to: 'talk', talkId: id }, 0]);
    await as(b, 'Ania', () => b.api.call('talks.edit', { talkId: id, messageId: second.id, text: 'Druga, poprawiona' }));
    await b.enter('Bartek');
    assert.ok((await inbox(b))[0]?.body.includes('Druga, poprawiona'));
    await b.api.call('talks.sync', { talkId: id, readTo: 99 });
    assert.equal((await inbox(b))[0]?.read, true);
    await as(b, 'Ania', () => send(b, id, say('Patrzysz')));
    await b.enter('Bartek');
    assert.equal((await inbox(b))[0]?.read, true);

    b.pass(MINUTE);
    const muted = await b.api.call('talks.setPrefs', { talkId: id, mute: 'morning' });
    assert.deepEqual(muted.muted, { until: '2027-03-06T07:00:00.000Z' });
    const call = { mentions: [{ personId: ids.bartek, name: 'Bartek' }] };
    await as(b, 'Ania', () => send(b, id, say('@Bartek śpisz?'), call));
    await b.enter('Bartek');
    assert.equal((await inbox(b))[0]?.read, true);
    assert.equal((await b.api.call('talks.list')).unread, 1);
    await b.api.call('talks.setPrefs', { talkId: id, mentionsRing: true });
    const third = await as(b, 'Ania', () => send(b, id, say('@Bartek wstawaj'), call));
    await b.enter('Bartek');
    [entry] = await inbox(b);
    assert.deepEqual([entry?.kind, entry?.read], ['talk_mention', false]);
    await as(b, 'Ania', () => b.api.call('talks.removeMessage', { talkId: id, messageId: third.id }));
    await b.enter('Bartek');
    assert.deepEqual(await inbox(b), []);
  });

  test('sounds once until somebody looks in, at night not at all and without using up the sound', async () => {
    const { b, ids } = await friends();
    const { id } = await b.api.call('talks.openPair', { personId: ids.bartek });
    const rings = async () => {
      const { overlay } = JSON.parse(await stored(b)) as { overlay: { notifications: Record<Id, { kind: string; personId: Id; push: boolean } | null> } };
      return Object.values(overlay.notifications).find((row) => row?.kind === 'pair_message' && row.personId === ids.bartek)?.push;
    };
    await send(b, id, say('Raz'));
    assert.equal(await rings(), true);
    await send(b, id, say('Dwa'));
    assert.equal(await rings(), false);
    await as(b, 'Bartek', () => b.api.call('talks.markRead', { talkId: id }));
    b.set('2027-03-05', '23:30');
    await b.enter('Ania');
    await send(b, id, say('W nocy'));
    assert.equal(await rings(), false);
    b.set('2027-03-06', '08:00');
    await send(b, id, say('Rano'));
    assert.equal(await rings(), true);
    await b.enter('Bartek');
    assert.deepEqual(await b.api.call('talks.setNight', { on: false }), { on: false, from: '23:00', to: '08:00' });
    assert.deepEqual(await refusal(b.api.call('talks.setNight', { from: '25:00' }), 'invalid'), { fields: { from: 'format' } });
  });
});

describe('the evening is a talk too', () => {
  test('both sets of methods look at the same messages', async () => {
    const { b, ids } = await friends();
    const room = await b.api.call('rooms.create', { name: 'Kino', startsAt: iso(b.now() + DAY) });
    await b.api.call('rooms.send', { roomId: room.id, content: { type: 'text', text: 'Stare' } });
    const talk = await b.api.call('talks.addPeople', { talkId: room.id, personIds: [ids.bartek] });
    assert.deepEqual([talk.kind, talk.name, talk.members, talk.code], ['evening', 'Kino', 2, room.code]);
    assert.deepEqual(await refusal(b.api.call('talks.update', { talkId: room.id, sign: 'cat' }), 'not_allowed'), { reason: 'state' });
    await b.enter('Bartek');
    assert.deepEqual(await refusal(b.api.call('talks.update', { talkId: room.id, name: 'Teatr' }), 'not_allowed'), { reason: 'role' });
    await b.api.call('talks.update', { talkId: room.id, theme: 'sky' });
    await send(b, room.id, { type: 'eta', arriveAt: iso(b.now() + 20 * MINUTE) });
    await send(b, room.id, { type: 'sticker', key: 'hungry' });
    const old = (await b.api.call('rooms.messages', { roomId: room.id })).items.map(({ content, author }) => [author.name, content.type === 'text' ? content.text : content.type === 'info' ? content.info : content.type]);
    assert.deepEqual(old, [['Bartek', 'Naklejka: Głodno mi'], ['Bartek', 'Będzie o 20:35'], ['Bartek', 'joined'], ['Ania', 'Stare'], ['Ania', 'created']]);
  });
});

describe('what stays and what goes', () => {
  test('an account that is deleted leaves neither words, nor votes, nor its name', async () => {
    const { b, ids } = await friends();
    const { id: pair } = await b.api.call('talks.openPair', { personId: ids.bartek });
    await as(b, 'Bartek', () => send(b, pair, say('Do Ani')));
    await b.enter('Ania');
    const crew = await crewOf(b, [ids.bartek, ids.celina]);
    const poll = await send(b, crew.id, { type: 'poll', topic: 'when', many: true, options: [{ at: iso(b.now() + DAY) }, { at: iso(b.now() + 2 * DAY) }] });
    await send(b, crew.id, { type: 'draw', personIds: [ids.bartek, ids.celina] });
    await send(b, crew.id, say('Hej @Bartek'), { mentions: [{ personId: ids.bartek, name: 'Bartek' }] });
    await b.enter('Bartek');
    await b.api.call('talks.votePoll', { talkId: crew.id, messageId: poll.id, optionIds: ['1', '2'] });
    await b.api.call('talks.react', { talkId: crew.id, messageId: poll.id, key: 'yes' });
    await send(b, crew.id, say('Bartek tu był'));
    const kept = await b.api.call('account.export');
    const { messages, reactions, pollVotes } = kept.data as { messages: unknown[]; reactions: unknown[]; pollVotes: unknown[] };
    assert.ok(JSON.stringify(messages).includes('Bartek tu był'));
    assert.deepEqual([reactions.length, pollVotes.length], [1, 2]);
    // In the copy of whoever asked there is the question, not who answered what.
    const asked = (await as(b, 'Ania', () => b.api.call('account.export'))).data as { messages: { content: object }[] };
    const question = asked.messages.find(({ content }) => 'options' in content);
    assert.ok(question);
    assert.equal(JSON.stringify(question).includes(ids.bartek), false);
    await b.enter('Bartek');
    await b.api.call('account.delete', { confirm: true } as never);
    b.pass(31 * DAY);
    await b.enter('Celina');
    const after = await b.api.call('talks.sync', { talkId: crew.id });
    assert.equal(after.talk?.members, 2);
    const vote = after.messages.find(({ id }) => id === poll.id);
    assert.deepEqual([vote?.reactions, vote?.content.type === 'poll' && vote.content.poll.voters], [[], 0]);
    const state = await stored(b);
    assert.deepEqual([state.includes(ids.bartek), state.includes('Bartek tu był'), state.includes('Do Ani')], [false, false, false]);
    await b.enter('Ania');
    await refusal(b.api.call('talks.get', { talkId: pair }), 'not_found');
  });

  test('messages of a crew go after a year, the crew stays', async () => {
    const { b, ids } = await friends();
    const { id } = await crewOf(b, [ids.bartek]);
    await send(b, id, say('Dawno temu'));
    b.pass((TALK.keepDays + 1) * DAY);
    await b.enter('Ania');
    assert.deepEqual([(await b.api.call('talks.messages', { talkId: id })).items, (await b.api.call('talks.get', { talkId: id })).name], [[], 'Bez planu']);
    assert.equal((await send(b, id, say('Nowe'))).no, 3);
  });

  test('the admin sees a reported message, takes it down and may think again', async () => {
    const { b, ids } = await friends();
    const { id } = await crewOf(b, [ids.bartek, ids.celina]);
    await b.enter('Bartek');
    const photo = await b.api.media.upload(jpeg(), 'talk');
    const bad = await send(b, id, { type: 'photo', photo, text: 'Niemiłe' });
    const report = () => b.api.call('reports.create', { target: 'room_message', targetId: bad.id, reason: 'offensive', message: 'Nie chcę tego widzieć.' });
    await as(b, 'Darek', () => refusal(report(), 'not_found'));
    await as(b, 'Celina', report);
    await b.enter('Ania');
    await b.api.call('talks.leave', { talkId: id });
    const { items } = await b.api.call('admin.queue.list', { kinds: ['report'] });
    const item = items.find((one) => one.kind === 'report' && one.report.text === 'Niemiłe');
    assert.ok(item?.kind === 'report');
    assert.equal(item.report.photo?.ref, photo.ref);
    await assert.doesNotReject(b.api.media.url(photo.ref));
    const { decisionId } = await b.api.call('admin.queue.decide', { itemId: item.id, approve: true, reason: 'offensive', text: 'Takich zdjęć tu nie chcemy.' });
    const now = async () => (await as(b, 'Celina', () => b.api.call('talks.messages', { talkId: id }))).items.find((message) => message.id === bad.id)?.content;
    assert.deepEqual(await now(), { type: 'removed', by: 'tapi' });
    await b.enter('Ania');
    await b.api.call('admin.queue.undo', { decisionId });
    const back = await now();
    assert.ok(back?.type === 'photo' && back.text === 'Niemiłe');
    await assert.doesNotReject(b.api.media.url(photo.ref));
  });
});

describe('the sample', () => {
  test('holds every kind of message, one crew, one evening and two talks of two', async () => {
    const b = await bench();
    await b.enter('Ania');
    const { items, unread } = await b.api.call('talks.list');
    assert.deepEqual(items.map(({ kind }) => kind).sort(), ['crew', 'evening', 'evening', 'pair', 'pair']);
    assert.equal(unread, 3);
    assert.equal(items.find(({ kind }) => kind === 'crew')?.called, true);
    const kinds = new Set<string>();
    for (const { id } of items) {
      const { items: messages } = await b.api.call('talks.messages', { talkId: id });
      for (const { content } of messages) kinds.add(content.type);
      assert.deepEqual(messages.map(({ at }) => at), messages.map(({ at }) => at).sort().reverse(), id);
      assert.ok(messages.every(({ at }) => at <= iso(b.now())));
    }
    assert.deepEqual([...kinds].sort(), ['draw', 'eta', 'here', 'info', 'photo', 'plan', 'poll', 'removed', 'sticker', 'text', 'venue', 'voice']);
    const plan = (await b.api.call('talks.messages', { talkId: 't-ola' })).items.find(({ content }) => content.type === 'plan');
    assert.ok(plan?.content.type === 'plan' && plan.content.plan.shareCode);
    assert.equal((await b.api.call('plans.get', { shareCode: plan.content.plan.shareCode })).mine, false);
  });

  test('the recording plays and its wave is its own', async () => {
    const b = await bench();
    await b.enter('Ania');
    const bytes = Buffer.from((await b.api.media.url(SAMPLE_VOICE.ref)).split(',')[1] ?? '', 'base64');
    assert.deepEqual([bytes.subarray(0, 4).toString(), bytes.readUInt32LE(4), bytes.readUInt32LE(24)], ['RIFF', bytes.length - 8, 8_000]);
    const sound = bytes.subarray(44);
    assert.equal(sound.length / 8_000, SAMPLE_VOICE.seconds);
    const part = sound.length / TALK.waveBars;
    const peaks = Array.from({ length: TALK.waveBars }, (_, n) => sound.subarray(Math.floor(n * part), Math.floor((n + 1) * part)).reduce((most, value) => Math.max(most, Math.abs(value - 128)), 0));
    assert.deepEqual(peaks.map((peak) => Math.round((peak / Math.max(...peaks)) * 100)), SAMPLE_VOICE.wave);
    assert.equal(sampleVoiceUrl('sample/ramen-1'), null);
  });
});
