/** The same evening at a closed door: who is out of a crew or an evening, and what still tries to get in. */
import { inDays } from './swiaty.mjs';

const text = (words) => ({ type: 'text', text: words });
const KEY = crypto.randomUUID();

/** Shown the door: neither an old call sent again nor a link, old or new, opens it; an edit reaches the inbox that was read. */
export async function closedDoorTalk({ ask, no, world }) {
  const { Bartek, Celina } = world.ids;
  const { id: talkId, code: old } = await ask('Bartek', 'talks.create', { name: 'Za drzwiami', personIds: [Celina] });
  const draft = { talkId, content: text('Ostatnie słowo') };
  await ask('Celina', 'talks.send', draft, { onceKey: KEY });
  const { cursor } = await ask('Celina', 'talks.sync', { talkId });
  // Gone a moment before being asked out: it still counts as asked out.
  await ask('Celina', 'talks.leave', { talkId });
  await no('Celina', 'talks.send', draft, { onceKey: KEY });
  await ask('Bartek', 'talks.removePerson', { talkId, personId: Celina });
  await no('Celina', 'talks.join', { code: old });
  await no('Celina', 'talks.join', { code: (await ask('Bartek', 'talks.get', { talkId })).code });
  await ask('Bartek', 'talks.addPeople', { talkId, personIds: [Celina] });
  await ask('Bartek', 'talks.messages', { talkId });
  // The place in the reading from before does not count any more.
  await ask('Celina', 'talks.sync', { talkId, since: cursor });
  const said = await ask('Bartek', 'talks.send', { talkId, content: text('Klucz jest pod wycieraczką') });
  await ask('Celina', 'talks.sync', { talkId, readTo: said.no });
  await ask('Bartek', 'talks.edit', { talkId, messageId: said.id, text: 'Zadzwoń' });
  await ask('Celina', 'inbox.list', {});

  const evening = await ask('Bartek', 'rooms.create', { name: 'Za drzwiami', startsAt: inDays(1) });
  await ask('Celina', 'rooms.join', { code: evening.code });
  await ask('Bartek', 'rooms.removeMember', { roomId: evening.id, personId: Celina });
  await no('Celina', 'rooms.join', { code: (await ask('Bartek', 'rooms.get', { roomId: evening.id })).code });
  await ask('Bartek', 'talks.addPeople', { talkId: evening.id, personIds: [Celina] });
  await ask('Celina', 'rooms.get', { roomId: evening.id });
  for (const id of [talkId, evening.id]) for (const who of ['Celina', 'Bartek']) await ask(who, 'talks.leave', { talkId: id });
}
