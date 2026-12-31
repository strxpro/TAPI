/** Stories of friends, the time capsule, a friend's page, friends on the map and the groups of a town. */
import { PIN, dateIn } from './swiaty.mjs';

const text = (words) => ({ type: 'text', text: words });
/** A key is a uuid, as the app makes them. */
const KEYS = { moment: crypto.randomUUID(), capsule: crypto.randomUUID(), thing: crypto.randomUUID() };
const NOT_MINE = { ref: 'private/moment/not-mine-not-mine-0001.jpg', width: 1, height: 1, color: '#000000', focal: { x: 0, y: 0 } };

/** Bartek and Celina are friends, Darek is nobody's, Ola runs the venue. */
export async function storiesTalk({ ask, no, world }, { v }) {
  const { Bartek, Celina, Darek } = world.ids;
  await ask('Bartek', 'moments.circles');
  await no('Bartek', 'moments.add', {});
  await no('Bartek', 'moments.add', { theme: 'czerń', text: 'Kto wpada?' });
  await no('Bartek', 'moments.add', { photo: NOT_MINE });
  await no('Bartek', 'moments.add', { theme: 'peach', text: 'Kto wpada?', venueId: 'nie-ma' });
  const words = await ask('Bartek', 'moments.add', { theme: 'peach', text: 'Kto wpada?' }, { onceKey: KEYS.moment });
  await ask('Bartek', 'moments.add', { theme: 'peach', text: 'Kto wpada?' }, { onceKey: KEYS.moment });
  const photo = await ask('Bartek', 'moments.add', { photo: await world.photo('Bartek', 'moment'), text: 'Sernik', venueId: v });
  await no('Bartek', 'moments.add', { theme: 'peach', text: 'Tylko my', hideFrom: 'Celina' });
  await ask('Bartek', 'moments.circles');
  await ask('Celina', 'moments.circles');
  await ask('Celina', 'moments.at', { venueId: v });
  await ask('Darek', 'moments.circles');
  await ask('Darek', 'moments.at', { venueId: v });
  await no('Darek', 'moments.at', { venueId: 'nie-ma' });

  await ask('Celina', 'moments.seen', { momentIds: [words.id, photo.id] });
  await ask('Darek', 'moments.seen', { momentIds: [words.id, 'nie-ma'] });
  await ask('Bartek', 'moments.seenBy', { momentId: photo.id });
  await no('Celina', 'moments.seenBy', { momentId: photo.id });
  await ask('Celina', 'moments.react', { momentId: words.id, key: 'heart' });
  await no('Celina', 'moments.react', { momentId: words.id, key: 'młotek' });
  await ask('Celina', 'moments.react', { momentId: words.id, key: 'wow' });
  await no('Bartek', 'moments.react', { momentId: words.id, key: 'heart' });
  await no('Darek', 'moments.react', { momentId: words.id, key: 'heart' });
  const { talkId } = await ask('Celina', 'moments.reply', { momentId: photo.id, text: 'Zostaw mi kawałek' });
  await no('Celina', 'moments.reply', { momentId: photo.id, text: ' ' });
  await no('Darek', 'moments.reply', { momentId: photo.id, text: 'Ja też chcę' });
  await ask('Bartek', 'talks.messages', { talkId });
  await ask('Bartek', 'inbox.list', {});
  await ask('Bartek', 'moments.seenBy', { momentId: words.id });
  await ask('Celina', 'moments.react', { momentId: words.id, key: null });
  await ask('Bartek', 'talks.messages', { talkId });
  await no('Celina', 'reports.create', { target: 'moment', targetId: 'nie-ma', reason: 'spam' });
  await no('Darek', 'reports.create', { target: 'moment', targetId: photo.id, reason: 'spam' });
  await no('Bartek', 'reports.create', { target: 'moment', targetId: photo.id, reason: 'spam' });

  await ask('Bartek', 'moments.hideFrom', { momentId: words.id, personIds: [Celina] });
  // Darek is no friend, so there is nobody to hide it from.
  await ask('Bartek', 'moments.hideFrom', { momentId: words.id, personIds: [Darek] });
  await no('Bartek', 'moments.hideFrom', { momentId: words.id });
  await no('Celina', 'moments.hideFrom', { momentId: photo.id, personIds: [] });
  await ask('Celina', 'moments.circles');
  await ask('Bartek', 'moments.hideFrom', { momentId: words.id, personIds: [] });
  await ask('Bartek', 'moments.setHidden', { personId: Celina, hidden: true });
  await no('Bartek', 'moments.setHidden', { personId: Darek, hidden: true });
  await no('Bartek', 'moments.setHidden', { personId: Celina });
  await ask('Bartek', 'moments.hidden');
  await ask('Celina', 'moments.circles');
  await no('Celina', 'moments.reply', { momentId: photo.id, text: 'Halo?' });
  await ask('Bartek', 'moments.setHidden', { personId: Celina, hidden: false });
  await ask('Bartek', 'moments.hidden');
  await ask('Celina', 'moments.at', { venueId: v });

  await ask('Bartek', 'moments.remove', { momentId: words.id });
  await ask('Bartek', 'moments.remove', { momentId: words.id });
  await ask('Celina', 'moments.remove', { momentId: photo.id });
  await ask('Bartek', 'talks.messages', { talkId });
  await ask('Celina', 'moments.circles');

  // What a friend's page and the map of friends say: only what this person lets me see.
  await ask('Celina', 'friends.map', {});
  await ask('Bartek', 'talks.send', { talkId, content: { type: 'here', venueId: v } });
  await ask('Celina', 'friends.map', {});
  await ask('Celina', 'friends.page', { personId: Bartek });
  await ask('Bartek', 'talks.send', { talkId, content: { type: 'here', point: PIN } });
  await ask('Celina', 'friends.map', {});
  await ask('Celina', 'friends.page', { personId: Bartek });
  await ask('Bartek', 'friends.endHere');
  await ask('Bartek', 'friends.page', { personId: Bartek });
  await no('Darek', 'friends.page', { personId: Bartek });
  await no('Darek', 'friends.page', { personId: 'nie-ma' });
  await ask('Bartek', 'profile.update', { privacy: { friendsSeePlaces: false } });
  await no('Bartek', 'profile.update', { privacy: { friendsSeePlaces: 'może' } });
  await ask('Celina', 'friends.page', { personId: Bartek });
  await ask('Celina', 'friends.ranking', { period: 'all' });
  await ask('Bartek', 'friends.ranking', { period: 'all' });
  await ask('Bartek', 'profile.update', { privacy: { friendsSeePlaces: true } });
}

/** Three capsules: mine alone, ours for two at a venue, one of a crew. The second one waits for the end of the evening. */
export async function capsuleTalk({ ask, no, world }, { v }) {
  const { Bartek, Celina, Darek } = world.ids;
  await no('Bartek', 'capsules.create', { name: '', opensOn: dateIn(30) });
  await no('Bartek', 'capsules.create', { name: 'Bez dnia' });
  await no('Bartek', 'capsules.create', { name: 'Wczoraj', opensOn: dateIn(-1) });
  await no('Bartek', 'capsules.create', { name: 'Dziś', opensOn: dateIn(0) });
  await no('Bartek', 'capsules.create', { name: 'Za daleko', opensOn: dateIn(5 * 365 + 3) });
  await no('Bartek', 'capsules.create', { name: 'Powrót', onReturn: true });
  await no('Bartek', 'capsules.create', { name: 'Oboje naraz', opensOn: dateIn(30), personId: Celina, talkId: 'nie-ma' });
  await no('Bartek', 'capsules.create', { name: 'Z obcym', opensOn: dateIn(30), personId: Darek });
  const alone = await ask('Bartek', 'capsules.create', { name: 'List do mnie', opensOn: dateIn(30), theme: 'coral' }, { onceKey: KEYS.capsule });
  await ask('Bartek', 'capsules.create', { name: 'List do mnie', opensOn: dateIn(30), theme: 'coral' }, { onceKey: KEYS.capsule });
  await no('Bartek', 'capsules.seal', { capsuleId: alone.id });
  await no('Bartek', 'capsules.put', { capsuleId: alone.id, thing: text('') });
  await no('Bartek', 'capsules.put', { capsuleId: alone.id, thing: { type: 'film' } });
  await ask('Bartek', 'capsules.put', { capsuleId: alone.id, thing: text('Cześć, to ja z zimy') }, { onceKey: KEYS.thing });
  await ask('Bartek', 'capsules.put', { capsuleId: alone.id, thing: text('Cześć, to ja z zimy') }, { onceKey: KEYS.thing });
  await no('Bartek', 'capsules.open', { capsuleId: alone.id });
  await ask('Bartek', 'capsules.takeBack', { capsuleId: alone.id });
  await ask('Bartek', 'capsules.put', { capsuleId: alone.id, thing: text('Drugie podejście') });
  await no('Celina', 'capsules.get', { capsuleId: alone.id });
  await ask('Bartek', 'capsules.seal', { capsuleId: alone.id });
  await ask('Bartek', 'capsules.seal', { capsuleId: alone.id });
  await no('Bartek', 'capsules.put', { capsuleId: alone.id, thing: text('Za późno') });
  await no('Bartek', 'capsules.takeBack', { capsuleId: alone.id });
  await no('Bartek', 'capsules.open', { capsuleId: alone.id });
  await no('Bartek', 'capsules.removeThing', { capsuleId: alone.id, thingId: 'nie-ma' });
  await ask('Bartek', 'capsules.get', { capsuleId: alone.id });

  const ours = await ask('Bartek', 'capsules.create', { name: 'Pierwsza kawa', personId: Celina, onReturn: true, venueId: v });
  const capsuleId = ours.id;
  await ask('Celina', 'inbox.list', {});
  await ask('Celina', 'capsules.list');
  await ask('Celina', 'capsules.put', { capsuleId, thing: { type: 'photo', photo: await world.photo('Celina', 'capsule'), text: 'My' } });
  await no('Celina', 'capsules.put', { capsuleId, thing: { type: 'photo', photo: { ...NOT_MINE, ref: 'private/capsule/not-mine-not-mine-0001.jpg' } } });
  await ask('Bartek', 'capsules.put', { capsuleId, thing: { type: 'voice', voice: await world.voice('Bartek', 7) } });
  await ask('Bartek', 'capsules.put', { capsuleId, thing: text('Tu się poznaliśmy') });
  await no('Celina', 'capsules.seal', { capsuleId });
  await no('Darek', 'capsules.get', { capsuleId });
  await no('Darek', 'capsules.put', { capsuleId, thing: text('Hej') });
  await ask('Celina', 'capsules.get', { capsuleId });
  await ask('Celina', 'friends.page', { personId: Bartek });
  await ask('Bartek', 'capsules.seal', { capsuleId });
  await no('Celina', 'capsules.open', { capsuleId });

  const crew = await ask('Celina', 'talks.create', { name: 'Zima 2027', personIds: [Bartek], sign: 'moon' });
  await no('Darek', 'capsules.create', { name: 'Obca ekipa', opensOn: dateIn(30), talkId: crew.id });
  const all = await ask('Celina', 'capsules.create', { name: 'Zima ekipy', opensOn: dateIn(60), talkId: crew.id, venueId: v });
  await ask('Bartek', 'capsules.put', { capsuleId: all.id, thing: text('Narty') });
  await ask('Celina', 'capsules.leave', { capsuleId: all.id });
  await ask('Celina', 'capsules.leave', { capsuleId: all.id });
  await no('Celina', 'capsules.get', { capsuleId: all.id });
  await ask('Bartek', 'capsules.get', { capsuleId: all.id });
  await ask('Bartek', 'talks.leave', { talkId: crew.id });
  await ask('Bartek', 'capsules.list');
  await ask('Celina', 'talks.leave', { talkId: crew.id });
  await ask('Celina', 'friends.badge');
}

/** The venue is gone, so nobody has to come back to it: the capsule of two opens. */
export async function openingTalk({ ask, no, world }) {
  await world.tick();
  const one = (await ask('Bartek', 'capsules.list')).find(({ name }) => name === 'Pierwsza kawa');
  const capsuleId = one.id;
  await ask('Bartek', 'friends.badge');
  await no('Darek', 'capsules.open', { capsuleId });
  await ask('Bartek', 'capsules.open', { capsuleId });
  await ask('Celina', 'inbox.list', {});
  const { things } = await ask('Celina', 'capsules.open', { capsuleId });
  await no('Celina', 'capsules.removeThing', { capsuleId, thingId: things.find(({ me }) => !me).id });
  await no('Celina', 'reports.create', { target: 'capsule_thing', targetId: things.find(({ me }) => me).id, reason: 'offensive' });
  await ask('Celina', 'reports.create', { target: 'capsule_thing', targetId: things.find(({ me, type }) => !me && type === 'text').id, reason: 'offensive' });
  const { items } = await ask('Ania', 'admin.queue.list', { kinds: ['report'] });
  await ask('Ania', 'admin.queue.reveal', { itemId: items.find(({ report }) => report?.social === 'capsule_thing').id });
  await ask('Bartek', 'capsules.removeThing', { capsuleId, thingId: things.find(({ type }) => type === 'voice').id });
  await ask('Bartek', 'capsules.get', { capsuleId });
  await ask('Bartek', 'account.export');
}

/** Celina leads a group of the town, Darek asks to be let in. */
export async function groupTalk({ ask, no, world }) {
  const { Bartek } = world.ids;
  const group = await ask('Celina', 'talks.create', { name: 'Kawa po pracy', personIds: [Bartek], sign: 'cup', theme: 'peach' });
  const it = { talkId: group.id, topic: 'coffee', about: 'Co czwartek gdzie indziej.', town: 'pl-krakow' };
  // An account from today shows nothing to the whole town.
  await no('Celina', 'groups.publish', it);
  await world.grow('Celina');
  await no('Bartek', 'groups.publish', it);
  await no('Darek', 'groups.publish', it);
  await no('Celina', 'groups.publish', { ...it, topic: 'polityka' });
  await no('Celina', 'groups.publish', { talkId: group.id, topic: 'coffee' });
  await no('Celina', 'groups.publish', { ...it, town: 'pl-atlantyda' });
  await ask('Celina', 'groups.publish', it);
  await ask('Celina', 'groups.publish', { ...it, about: 'Co czwartek inna kawiarnia.' });
  await ask('Celina', 'groups.list', {});
  await ask('Darek', 'groups.list', { town: 'pl-krakow' });
  await ask('Darek', 'groups.list', { town: 'pl-skoczow' });
  await ask('Darek', 'groups.list', { topic: 'coffee', text: 'czwartek kawa' });
  await ask('Darek', 'groups.list', { text: 'szachy' });
  await no('Darek', 'groups.list', { topic: 'polityka' });

  const groupId = group.id;
  await no('Darek', 'groups.ask', { groupId: 'nie-ma' });
  await no('Bartek', 'groups.ask', { groupId });
  await ask('Darek', 'groups.ask', { groupId, text: 'Znam dobre miejsce na Kazimierzu' });
  await ask('Darek', 'groups.ask', { groupId, text: 'Znam dobre miejsce na Kazimierzu' });
  await ask('Darek', 'groups.cancelAsk', { groupId });
  await ask('Darek', 'groups.ask', { groupId, text: 'Jednak bardzo chcę' });
  await ask('Celina', 'friends.badge');
  await ask('Celina', 'inbox.list', {});
  await ask('Bartek', 'groups.asks', {});
  const [first] = await ask('Celina', 'groups.asks', { groupId });
  await no('Bartek', 'groups.answer', { askId: first.id, accept: true });
  await no('Celina', 'groups.answer', { askId: first.id });
  await ask('Celina', 'groups.answer', { askId: first.id, accept: false });
  // A refusal says nothing: for Darek it still waits.
  await ask('Darek', 'groups.list', {});
  await ask('Darek', 'groups.ask', { groupId });
  await ask('Celina', 'groups.asks', {});
  await no('Celina', 'groups.answer', { askId: first.id, accept: true });

  // The second person gets in, and is out of the way when the group is reported.
  await ask('Ola', 'groups.ask', { groupId });
  const [second] = await ask('Celina', 'groups.asks', {});
  await ask('Celina', 'groups.answer', { askId: second.id, accept: true });
  await ask('Ola', 'inbox.list', {});
  await ask('Ola', 'groups.list', {});
  await no('Ola', 'groups.ask', { groupId });
  await ask('Bartek', 'talks.messages', { talkId: groupId });
  await no('Celina', 'reports.create', { target: 'group', targetId: groupId, reason: 'spam' });
  await ask('Darek', 'reports.create', { target: 'group', targetId: groupId, reason: 'spam', text: 'To reklama.' });
  const { items } = await ask('Ania', 'admin.queue.list', { kinds: ['report'] });
  // The sample brings reports of its own: this is about the group of this evening.
  const { id: itemId } = items.find(({ report }) => report?.social === 'group' && report.targetId === groupId);
  await ask('Ania', 'admin.queue.reveal', { itemId });
  const { decisionId } = await ask('Ania', 'admin.queue.decide', { itemId, approve: true, reason: 'spam', text: 'To reklama, a nie grupa.' }, { takenBack: true });
  await ask('Darek', 'groups.list', {});
  await no('Celina', 'groups.publish', it);
  await ask('Ania', 'admin.queue.undo', { decisionId });
  await ask('Darek', 'groups.list', {});
  await ask('Ania', 'admin.queue.decide', { itemId, approve: false, reason: 'other', text: 'Zwykła grupa, zostaje.' });
  await no('Bartek', 'groups.unpublish', { talkId: groupId });
  await ask('Celina', 'groups.unpublish', { talkId: groupId });
  await ask('Celina', 'groups.unpublish', { talkId: groupId });
  await ask('Darek', 'groups.list', {});
  await ask('Ola', 'talks.leave', { talkId: groupId });
  for (const who of ['Bartek', 'Celina']) await ask(who, 'talks.leave', { talkId: groupId });
}
