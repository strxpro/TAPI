/** The same evening in words: two friends, a crew and the evening itself, every `talks.*` method wanted and unwanted. */
import { TALK } from '../../src/view/config/business.ts';
import { PIN, inDays } from './swiaty.mjs';

const inMinutes = (minutes) => new Date(Date.parse(inDays(0)) + minutes * 60_000).toISOString();
const text = (words) => ({ type: 'text', text: words });
const KEYS = { talk: crypto.randomUUID(), crew: crypto.randomUUID() };

/** Bartek and Celina are friends, Darek is nobody's; `v` is an open venue, `planId` a plan of Bartek. */
export async function pairTalk({ ask, no, world }, { v, planId }) {
  const { Bartek, Celina, Darek } = world.ids;
  await no('Bartek', 'talks.openPair', { personId: Darek });
  await no('Bartek', 'talks.openPair', { personId: Bartek });
  const pair = await ask('Bartek', 'talks.openPair', { personId: Celina });
  const talkId = pair.id;
  await ask('Celina', 'talks.openPair', { personId: Bartek });
  // An empty pair waits outside the list until somebody writes.
  await ask('Bartek', 'talks.list', {});
  await no('Darek', 'talks.get', { talkId });
  await no('Darek', 'talks.messages', { talkId });
  await no('Darek', 'talks.sync', { talkId });
  await no('Darek', 'talks.send', { talkId, content: text('Halo') });

  const start = await ask('Celina', 'talks.sync', { talkId });
  const hello = await ask('Bartek', 'talks.send', { talkId, content: text('Hej, kawa o piątej?'), effect: 'loud' }, { onceKey: KEYS.talk });
  await ask('Bartek', 'talks.send', { talkId, content: text('Hej, kawa o piątej?'), effect: 'loud' }, { onceKey: KEYS.talk });
  for (const content of [text(' '), text('a'.repeat(3_000)), { type: 'nic' }, { type: 'venue', venueId: 'nie-ma' }, { type: 'plan', planId: 'nie-ma' }]) await no('Bartek', 'talks.send', { talkId, content });
  await no('Bartek', 'talks.send', { talkId, content: text('Hej'), effect: 'bum' });
  await no('Bartek', 'talks.send', { talkId, content: text('Hej'), replyTo: 'nie-ma' });
  await ask('Celina', 'talks.list', {});
  await ask('Celina', 'inbox.list', {});
  const seen = await ask('Celina', 'talks.sync', { talkId, since: start.cursor, readTo: hello.no, doing: 'typing' });
  await ask('Celina', 'talks.sync', { talkId, since: seen.cursor, readTo: hello.no, doing: 'typing' });
  await no('Celina', 'talks.sync', { talkId, doing: 'śpiewa' });
  await no('Celina', 'talks.sync', { talkId, readTo: -1 });
  await ask('Celina', 'talks.sync', { talkId, since: 'nie wiem co to' });
  const before = await ask('Bartek', 'talks.sync', { talkId, readTo: hello.no });
  await ask('Celina', 'talks.list', {});

  const reply = await ask('Celina', 'talks.send', { talkId, content: text('Pasuje'), replyTo: hello.id });
  await ask('Bartek', 'talks.react', { talkId, messageId: reply.id, key: 'heart' });
  await ask('Bartek', 'talks.react', { talkId, messageId: reply.id, key: 'fire' });
  await ask('Celina', 'talks.react', { talkId, messageId: reply.id, key: 'yes' });
  await ask('Celina', 'talks.react', { talkId, messageId: reply.id, key: null });
  await no('Bartek', 'talks.react', { talkId, messageId: reply.id, key: 'młotek' });
  await no('Bartek', 'talks.react', { talkId, messageId: 'nie-ma', key: 'heart' });
  await ask('Bartek', 'talks.edit', { talkId, messageId: hello.id, text: 'Hej, kawa o szóstej?' });
  await no('Bartek', 'talks.edit', { talkId, messageId: reply.id, text: 'To nie moje' });
  await no('Bartek', 'talks.edit', { talkId, messageId: hello.id, text: '' });
  await ask('Bartek', 'talks.sync', { talkId, since: before.cursor });

  const photo = await ask('Bartek', 'talks.send', { talkId, content: { type: 'photo', photo: await world.photo('Bartek', 'talk'), text: 'Nasz stolik' } });
  await ask('Bartek', 'talks.edit', { talkId, messageId: photo.id, text: '' });
  await no('Celina', 'talks.send', { talkId, content: { type: 'photo', photo: { ref: 'private/talk/not-mine-not-mine-0001.jpg', width: 1, height: 1, color: '#000000', focal: { x: 0, y: 0 } } } });
  const voice = await ask('Celina', 'talks.send', { talkId, content: { type: 'voice', voice: await world.voice('Celina', 12) } });
  await no('Bartek', 'talks.send', { talkId, content: { type: 'voice', voice: { ...voice.content.voice } } });
  await no('Celina', 'talks.edit', { talkId, messageId: voice.id, text: 'Głosówki się nie da' });
  await ask('Celina', 'talks.send', { talkId, content: { type: 'venue', venueId: v } });
  await ask('Bartek', 'talks.send', { talkId, content: { type: 'plan', planId } });
  await no('Celina', 'talks.send', { talkId, content: { type: 'plan', planId } });

  await no('Celina', 'talks.send', { talkId, content: { type: 'eta', arriveAt: inMinutes(TALK.etaMaxMin + 60) } });
  const eta = await ask('Celina', 'talks.send', { talkId, content: { type: 'eta', arriveAt: inMinutes(15), venueId: v } });
  await ask('Celina', 'talks.setEta', { talkId, messageId: eta.id, arriveAt: inMinutes(25) });
  await no('Bartek', 'talks.setEta', { talkId, messageId: eta.id, arriveAt: null });
  await ask('Celina', 'talks.setEta', { talkId, messageId: eta.id, arriveAt: null });
  await ask('Celina', 'talks.setEta', { talkId, messageId: eta.id, arriveAt: null });
  await no('Celina', 'talks.setEta', { talkId, messageId: eta.id, arriveAt: inMinutes(5) });
  await ask('Celina', 'talks.send', { talkId, content: { type: 'here', point: { lat: PIN.lat, lng: PIN.lng } } });
  await no('Celina', 'talks.send', { talkId, content: { type: 'here', point: { lat: 200, lng: 0 } } });
  // „Jestem tu” at a venue has to be true: Bartek has just put the phone to its stand, Ola never has.
  await ask('Bartek', 'talks.send', { talkId, content: { type: 'here', venueId: v } });
  const alone = await ask('Ola', 'talks.create', { name: 'Sama', personIds: [] });
  await no('Ola', 'talks.send', { talkId: alone.id, content: { type: 'here', venueId: v } });
  await ask('Ola', 'talks.leave', { talkId: alone.id });

  await ask('Bartek', 'talks.send', { talkId, content: { type: 'sticker', key: 'coming' } });
  await no('Bartek', 'talks.send', { talkId, content: { type: 'sticker', key: 'piwko' } });
  const [place] = await ask('Bartek', 'talks.stickers');
  if (place) await ask('Bartek', 'talks.send', { talkId, content: { type: 'sticker', venueId: place.id } });
  await no('Darek', 'talks.openPair', { personId: Celina });

  await ask('Bartek', 'talks.pin', { talkId, messageId: reply.id });
  await ask('Bartek', 'talks.pin', { talkId, messageId: reply.id });
  await ask('Celina', 'talks.removeMessage', { talkId, messageId: reply.id });
  await ask('Bartek', 'talks.get', { talkId });
  await no('Bartek', 'talks.pin', { talkId, messageId: reply.id });
  await ask('Bartek', 'talks.pin', { talkId, messageId: null });

  await ask('Bartek', 'talks.update', { talkId, theme: 'rose' });
  await ask('Bartek', 'talks.update', { talkId, theme: 'mint' });
  await no('Bartek', 'talks.update', { talkId, name: 'My' });
  await no('Bartek', 'talks.addPeople', { talkId, personIds: [Darek] });
  await no('Bartek', 'talks.removePerson', { talkId, personId: Celina });
  await no('Bartek', 'talks.renewCode', { talkId });
  for (const prefs of [{ mute: 'hour' }, { mute: 'always', pinned: true }, { receipts: false, mentionsRing: true }, { mute: null, receipts: true }]) await ask('Celina', 'talks.setPrefs', { talkId, ...prefs });
  await no('Celina', 'talks.setPrefs', { talkId, mute: 'rok' });

  const first = await ask('Celina', 'talks.messages', { talkId, limit: 5 });
  await ask('Celina', 'talks.messages', { talkId, limit: 5, cursor: first.cursor });
  await no('Celina', 'talks.messages', { talkId, cursor: 'byle co' });
  await ask('Celina', 'talks.markRead', { talkId });
  await no('Darek', 'talks.markRead', { talkId });
  await ask('Celina', 'inbox.list', {});
  await ask('Bartek', 'talks.leave', { talkId });
  await ask('Bartek', 'talks.list', {});
  await ask('Celina', 'talks.send', { talkId, content: text('Jesteś?') });
  await ask('Bartek', 'talks.list', {});
  await ask('Bartek', 'talks.messages', { talkId });
}

export async function crewTalk({ ask, no, world }, { v }) {
  const { Bartek, Celina, Darek } = world.ids;
  await no('Bartek', 'talks.create', { name: '', personIds: [Celina] });
  await no('Bartek', 'talks.create', { name: 'Kawosze', personIds: [Darek] });
  await no('Bartek', 'talks.create', { name: 'Kawosze', personIds: [Celina], sign: 'piwo' });
  const crew = await ask('Bartek', 'talks.create', { name: 'Kawosze', personIds: [Celina], sign: 'cup', theme: 'peach' }, { onceKey: KEYS.crew });
  await ask('Bartek', 'talks.create', { name: 'Kawosze', personIds: [Celina], sign: 'cup', theme: 'peach' }, { onceKey: KEYS.crew });
  const talkId = crew.id;
  await ask('Celina', 'inbox.list', {});
  await ask(null, 'talks.preview', { code: crew.code });
  await no(null, 'talks.preview', { code: 'ZLYKOD22' });
  await no('Darek', 'talks.join', { code: 'ZLYKOD22' });
  await no('Darek', 'talks.get', { talkId });
  await ask('Darek', 'talks.join', { code: crew.code });
  await ask('Darek', 'talks.join', { code: crew.code });
  // Whoever came later does not see what was said before.
  await ask('Darek', 'talks.messages', { talkId });

  const start = await ask('Celina', 'talks.sync', { talkId });
  const names = [{ personId: Celina, name: 'Celina' }, { personId: Darek, name: 'Darek Próba' }];
  const words = await ask('Bartek', 'talks.send', { talkId, content: text('@Celina i @Darek Próba, w piątek?'), mentions: names });
  await ask('Celina', 'talks.list', {});
  await ask('Celina', 'inbox.list', {});
  await ask('Bartek', 'talks.edit', { talkId, messageId: words.id, text: '@Celina, w piątek?', mentions: names });
  await ask('Celina', 'talks.sync', { talkId, since: start.cursor });

  const where = await ask('Bartek', 'talks.send', { talkId, content: { type: 'poll', topic: 'where', many: false, options: [{ venueId: v }, { text: 'U mnie' }] } });
  await ask('Bartek', 'talks.send', { talkId, content: { type: 'poll', topic: 'when', many: true, options: [{ at: inMinutes(600) }, { at: inMinutes(660) }] } });
  const own = await ask('Celina', 'talks.send', { talkId, content: { type: 'poll', topic: 'own', question: 'Kto prowadzi?', many: true, options: [{ text: 'Ja' }, { text: 'Ty' }, { text: 'Nikt' }] } });
  for (const poll of [{ topic: 'own', question: '', many: true, options: [{ text: 'Ja' }, { text: 'Ty' }] }, { topic: 'where', many: false, options: [{ venueId: v }] }, { topic: 'where', many: false, options: [{ text: 'A' }, { text: 'A' }] },
    { topic: 'when', many: false, options: [{ venueId: v }, { text: 'U mnie' }] }]) await no('Celina', 'talks.send', { talkId, content: { type: 'poll', ...poll } });
  const [a, b] = where.content.poll.options;
  await ask('Celina', 'talks.votePoll', { talkId, messageId: where.id, optionIds: [a.id] });
  await ask('Celina', 'talks.votePoll', { talkId, messageId: where.id, optionIds: [b.id] });
  await ask('Darek', 'talks.votePoll', { talkId, messageId: where.id, optionIds: [b.id] });
  await no('Darek', 'talks.votePoll', { talkId, messageId: where.id, optionIds: [a.id, b.id] });
  await no('Darek', 'talks.votePoll', { talkId, messageId: where.id, optionIds: ['nie-ma'] });
  await ask('Bartek', 'talks.votePoll', { talkId, messageId: own.id, optionIds: own.content.poll.options.map(({ id }) => id) });
  await no('Darek', 'talks.closePoll', { talkId, messageId: own.id });
  await ask('Bartek', 'talks.closePoll', { talkId, messageId: own.id });
  await ask('Bartek', 'talks.closePoll', { talkId, messageId: own.id });
  await no('Bartek', 'talks.votePoll', { talkId, messageId: own.id, optionIds: [] });
  await ask('Celina', 'talks.votePoll', { talkId, messageId: where.id, optionIds: [] });
  await no('Celina', 'talks.closePoll', { talkId, messageId: words.id });

  const [one, two] = [await ask('Celina', 'talks.send', { talkId, content: { type: 'draw', personIds: [Bartek, Celina, Darek] } }), await ask('Celina', 'talks.messages', { talkId, limit: 1 })];
  if (one.content.draw.winner !== two.items[0].content.draw.winner) throw new Error('wynik losowania się zmienił');
  await no('Celina', 'talks.send', { talkId, content: { type: 'draw', personIds: [Bartek] } });
  await no('Celina', 'talks.send', { talkId, content: { type: 'draw', personIds: [Bartek, world.ids.Ania] } });
  await no('Celina', 'talks.send', { talkId, content: { type: 'draw', venueIds: [v, v] } });

  await ask('Celina', 'talks.update', { talkId, name: 'Kawosze i spółka', sign: 'star' });
  await ask('Celina', 'talks.update', { talkId, picture: await world.photo('Celina', 'talk_picture') });
  await no('Celina', 'talks.update', { talkId, name: '' });
  await no('Celina', 'talks.update', { talkId, theme: 'czerń' });
  await ask('Darek', 'talks.update', { talkId, picture: null });
  await ask('Darek', 'talks.pin', { talkId, messageId: where.id });
  await ask('Celina', 'talks.send', { talkId, content: text('Darek, a Ty?'), replyTo: words.id });

  await no('Celina', 'talks.removePerson', { talkId, personId: Darek });
  await no('Bartek', 'talks.removePerson', { talkId, personId: Bartek });
  await ask('Bartek', 'talks.removePerson', { talkId, personId: Darek });
  await ask('Bartek', 'talks.removePerson', { talkId, personId: Darek });
  await no('Darek', 'talks.messages', { talkId });
  await no('Darek', 'talks.send', { talkId, content: text('Halo?') });
  await no('Darek', 'talks.join', { code: crew.code });
  // The new link does not let back in somebody the owner asked out.
  await no('Darek', 'talks.join', { code: (await ask('Bartek', 'talks.get', { talkId })).code });
  await no('Bartek', 'talks.addPeople', { talkId, personIds: [Darek] });
  await ask('Bartek', 'talks.addPeople', { talkId, personIds: [Celina] });
  await ask('Bartek', 'talks.renewCode', { talkId });
  await no('Celina', 'talks.renewCode', { talkId });
  await ask('Bartek', 'talks.messages', { talkId });
  await ask('Bartek', 'talks.leave', { talkId });
  // The one who has been here longest takes over; who left comes back only by the link.
  await ask('Celina', 'talks.get', { talkId });
  await ask('Celina', 'talks.addPeople', { talkId, personIds: [Bartek] });
  const { code } = await ask('Celina', 'talks.get', { talkId });
  await ask('Bartek', 'talks.join', { code });
  await ask('Bartek', 'talks.messages', { talkId });
  await ask('Celina', 'talks.sync', { talkId });

  await ask('Celina', 'talks.night');
  await ask('Celina', 'talks.setNight', { on: false, from: '23:30' });
  await no('Celina', 'talks.setNight', { from: '25:00' });
}

/** The evening is a conversation too; its old screen shows newer messages as a line of text. */
export async function eveningTalk({ ask, no, world }, { roomId }) {
  const { Darek } = world.ids;
  await ask('Bartek', 'talks.get', { talkId: roomId });
  await ask('Celina', 'talks.list', {});
  await ask('Bartek', 'talks.send', { talkId: roomId, content: { type: 'sticker', key: 'dance' } });
  await ask('Celina', 'talks.send', { talkId: roomId, content: { type: 'eta', arriveAt: inMinutes(20) } });
  await ask('Bartek', 'talks.send', { talkId: roomId, content: { type: 'draw', personIds: [world.ids.Bartek, world.ids.Celina] } });
  await ask('Bartek', 'talks.update', { talkId: roomId, name: 'Sylwester u nas', theme: 'coral' });
  await no('Celina', 'talks.update', { talkId: roomId, name: 'Moje' });
  await no('Bartek', 'talks.update', { talkId: roomId, sign: 'moon' });
  await no('Bartek', 'talks.addPeople', { talkId: roomId, personIds: [Darek] });
  await ask('Celina', 'talks.messages', { talkId: roomId });
  await ask('Celina', 'rooms.get', { roomId });
  await ask('Celina', 'inbox.list', {});
}

/** Blocked: the pair is gone for both, the common crew stays without the other's words. */
export async function blockedTalk({ ask, no, world }) {
  const { Bartek, Darek } = world.ids;
  const { code } = await ask('Bartek', 'friends.invite', {});
  await ask('Darek', 'friends.accept', { code });
  const { id: talkId } = await ask('Darek', 'talks.openPair', { personId: Bartek });
  await ask('Darek', 'talks.send', { talkId, content: text('Cześć') });
  const crew = await ask('Bartek', 'talks.create', { name: 'Trójka', personIds: [Darek] });
  await ask('Bartek', 'talks.addPeople', { talkId: crew.id, personIds: [world.ids.Celina] });
  await ask('Darek', 'talks.send', { talkId: crew.id, content: text('Ja też') });
  await ask('Bartek', 'talks.list', {});
  await ask('Bartek', 'friends.remove', { personId: Darek });
  await ask('Darek', 'talks.get', { talkId });
  await no('Darek', 'talks.send', { talkId, content: text('Halo') });
  await ask('Bartek', 'friends.block', { personId: Darek });
  await ask('Bartek', 'inbox.list', {});
  await ask('Darek', 'inbox.list', {});
  for (const who of ['Bartek', 'Darek']) {
    await no(who, 'talks.get', { talkId });
    await ask(who, 'talks.list', {});
    await ask(who, 'talks.messages', { talkId: crew.id });
    await ask(who, 'talks.sync', { talkId: crew.id });
  }
  await no('Darek', 'talks.openPair', { personId: Bartek });
  await ask('Bartek', 'friends.unblock', { personId: Darek });
  await ask('Bartek', 'talks.messages', { talkId: crew.id });
  for (const id of [talkId, crew.id]) await ask('Bartek', 'talks.leave', { talkId: id });
}
