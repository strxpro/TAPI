/** Me and my people: a nick and requests, lists of places, wishes, devices, thirty days to come back, cards and „I am coming”. */
import { COLLECTION, TALK, WISH } from '../../src/view/config/business.ts';
import { PIN, dateIn, inDays, l10n } from './swiaty.mjs';

const text = (words) => ({ type: 'text', text: words });
const inMinutes = (minutes) => new Date(Date.parse(inDays(0)) + minutes * 60_000).toISOString();
const born = new Date(inDays(0)).getUTCFullYear() - 30;

/** Bartek and Celina are friends, Darek is nobody's. */
export async function meTalk({ ask, no, world }, { v }) {
  const { Bartek, Darek } = world.ids;
  for (const handle of ['Bartek.Z', 'ab', '7up', 'admin', 'admin.7', 'a..b', '@bartek_z']) await ask('Bartek', 'profile.checkHandle', { handle });
  await no('Bartek', 'profile.update', { handle: 'x' });
  await no('Bartek', 'profile.update', { handle: 'admin7' });
  await ask('Bartek', 'profile.update', { handle: ' @Bartek.Z ', phone: '600 100 200', city: 'krakow', birthYear: born });
  await no('Bartek', 'profile.update', { handle: 'bartek.y' });
  await no('Celina', 'profile.update', { handle: 'bartek.z' });
  await ask('Celina', 'profile.checkHandle', { handle: 'BARTEK.Z' });
  await ask('Bartek', 'profile.checkHandle', { handle: 'bartek.z' });
  await no('Bartek', 'profile.update', { city: 'atlantyda' });
  await no('Bartek', 'profile.update', { birthYear: new Date(inDays(0)).getUTCFullYear() - 5, phone: 'zadzwoń' });
  // Given up: nobody else gets it for a while, and the old owner may have it back.
  await ask('Bartek', 'profile.update', { handle: null, phone: null });
  await no('Celina', 'profile.update', { handle: 'bartek.z' });
  await ask('Bartek', 'profile.update', { handle: 'bartek.z', phone: '+48 600 100 200' });
  await ask('Darek', 'profile.update', { handle: 'darek_7' });
  // The surname and „where from”: mine alone, and in the panel only how many.
  await ask('Darek', 'profile.update', { surname: '  Nowak   Zając ', heardFrom: 'tiktok', interests: ['pizza', 'dates', 'trips'] });
  await no('Darek', 'profile.update', { surname: 'x'.repeat(41) });
  await no('Darek', 'profile.update', { heardFrom: 'radio' });
  await no('Darek', 'profile.update', { surname: 7 });
  await ask('Darek', 'profile.update', { surname: ' ' });
  await ask('Darek', 'profile.update', { surname: 'Nowak', heardFrom: null });
  await ask('Bartek', 'profile.update', { heardFrom: 'friend' });
  await ask('Bartek', 'profile.update', { heardFrom: 'sticker', surname: null });
  // A drawn face, a few words and the day of birth. The face stays on for the rest of the evening: the friends and the venue see it.
  const face = 'face:31720110204030592';
  for (const look of ['face:12', 'face:3172011020403059<', 'public/x.webp', 7, '']) await no('Bartek', 'profile.update', { look });
  await no('Bartek', 'profile.update', { avatar: face });
  await ask('Bartek', 'profile.update', { look: 'face:00000000000000000' });
  await ask('Bartek', 'profile.update', { avatar: null });
  await ask('Bartek', 'profile.update', { look: face, about: '  Zawsze przy oknie. ' });
  await no('Bartek', 'profile.update', { about: 'x'.repeat(161) });
  await no('Bartek', 'profile.update', { about: 7 });
  await ask('Celina', 'friends.page', { personId: Bartek });
  await ask('Darek', 'profile.update', { look: face });
  await ask('Darek', 'profile.update', { look: null, about: '' });
  for (const birthday of [`${born}-02-30`, '17.05.1994', '1899-12-31', dateIn(1), `${born + 25}-01-01`, 7]) await no('Darek', 'profile.update', { birthday });
  await ask('Darek', 'profile.update', { birthday: `${born}-05-17` });
  await ask('Darek', 'profile.update', { birthYear: born });
  await ask('Darek', 'profile.update', { birthYear: born + 1 });
  await ask('Darek', 'profile.update', { birthday: `${born}-05-17`, birthYear: born + 1 });
  await ask('Darek', 'profile.update', { birthday: null, birthYear: null });

  await ask('Darek', 'friends.find', { handle: 'nie.ma' });
  await ask('Darek', 'friends.find', { handle: '@Bartek.Z' });
  await ask('Bartek', 'friends.find', { handle: 'bartek.z' });
  await ask('Bartek', 'profile.update', { privacy: { findableByHandle: false } });
  await ask('Darek', 'friends.find', { handle: 'bartek.z' });
  await no('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Bartek', 'profile.update', { privacy: { findableByHandle: true } });
  await no('Darek', 'friends.ask', { handle: 'nie.ma' });
  await no('Darek', 'friends.ask', { handle: 'darek_7' });
  await ask('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Bartek', 'friends.badge');
  const { toMe: [first] } = await ask('Bartek', 'friends.asks');
  await no('Darek', 'friends.answer', { askId: first.id, accept: true });
  await no('Bartek', 'friends.answer', { askId: first.id });
  await ask('Bartek', 'friends.answer', { askId: first.id, accept: false });
  // A refusal says nothing: for Darek it still waits, and Bartek hears nothing more.
  const { mine: [mine] } = await ask('Darek', 'friends.asks');
  await ask('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Bartek', 'friends.asks');
  await ask('Bartek', 'friends.find', { handle: 'darek_7' });
  await ask('Darek', 'friends.cancelAsk', { askId: mine.id });
  await ask('Darek', 'friends.asks');
  // Sent again after a refusal it waits for him, and Bartek still does not see it. He may block him all the same.
  await ask('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Bartek', 'friends.asks');
  await no('Bartek', 'friends.block', { personId: 'nie-ma' });
  await ask('Bartek', 'friends.block', { personId: Darek });
  await no('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Darek', 'friends.asks');
  await ask('Bartek', 'friends.blocked');
  await ask('Bartek', 'friends.unblock', { personId: Darek });
  // He changes his mind the other way: Bartek asks, and Darek's own request is a yes.
  await ask('Bartek', 'friends.ask', { handle: 'darek_7' });
  await ask('Darek', 'inbox.list', {});
  await ask('Darek', 'friends.find', { handle: 'bartek.z' });
  await ask('Darek', 'friends.ask', { handle: 'bartek.z' });
  await ask('Bartek', 'friends.list');
  await ask('Bartek', 'friends.asks');
  await ask('Darek', 'friends.remove', { personId: Bartek });
  await ask('Darek', 'friends.ask', { handle: 'bartek.z' });
  const { toMe: [again] } = await ask('Bartek', 'friends.asks');
  await ask('Bartek', 'friends.answer', { askId: again.id, accept: true });
  await no('Bartek', 'friends.answer', { askId: again.id, accept: true });
  await ask('Bartek', 'friends.remove', { personId: Darek });
  await ask('Bartek', 'friends.invited');
  await ask('Celina', 'friends.ranking', { period: 'all' });

  for (const [kind, value] of [['city', 'Łódź'], ['language', 'de'], ['city', ' łódź ']]) await ask('Bartek', 'profile.wish', { kind, value, wanted: true });
  await ask('Celina', 'profile.wish', { kind: 'city', value: 'lodz', wanted: true });
  await ask('Ania', 'admin.wishes.list');
  await no('Bartek', 'admin.wishes.list');
  await no('Bartek', 'profile.wish', { kind: 'city', value: 'Kraków 30-001', wanted: true });
  await no('Bartek', 'profile.wish', { kind: 'language', value: 'xx', wanted: true });
  await no('Bartek', 'profile.wish', { kind: 'planeta', value: 'Mars' });
  for (const city of ['Gdańsk', 'Wrocław', 'Poznań', 'Bielsko-Biała'].slice(0, WISH.cities - 1)) await ask('Bartek', 'profile.wish', { kind: 'city', value: city, wanted: true });
  await no('Bartek', 'profile.wish', { kind: 'city', value: 'Opole', wanted: true });
  await ask('Bartek', 'profile.wish', { kind: 'city', value: 'LODZ', wanted: false });
  await ask('Bartek', 'profile.wishes');

  await ask('Bartek', 'collections.list');
  const onceKey = crypto.randomUUID();
  const list = await ask('Bartek', 'collections.save', { name: ' Na  randkę ', venueIds: [v, 'nie-ma', v] }, { onceKey });
  await ask('Bartek', 'collections.save', { name: ' Na  randkę ', venueIds: [v, 'nie-ma', v] }, { onceKey });
  await no('Bartek', 'collections.save', { name: ' ' });
  await no('Bartek', 'collections.save', { name: 'Za dużo', venueIds: Array.from({ length: COLLECTION.venues + 1 }, (_, i) => `v${i}`) });
  await no('Bartek', 'collections.save', { collectionId: 'nie-ma', name: 'Nic' });
  await no('Celina', 'collections.save', { collectionId: list.id, name: 'Cudza' });
  await ask('Bartek', 'collections.save', { collectionId: list.id, name: 'We dwoje' });
  await ask('Bartek', 'collections.get', { collectionId: list.id, near: { lat: PIN.lat, lng: PIN.lng } });
  await no('Celina', 'collections.get', { collectionId: list.id });
  await ask('Bartek', 'collections.put', { collectionId: list.id, venueId: v, inside: true });
  await ask('Bartek', 'collections.put', { collectionId: list.id, venueId: v, inside: false });
  await no('Bartek', 'collections.put', { collectionId: list.id, venueId: 'nie-ma', inside: true });
  await no('Bartek', 'collections.put', { collectionId: list.id, venueId: v });
  const phone = [{ name: 'WE DWOJE', venueIds: [v] }, { name: 'Zimą', venueIds: [v, 'nie-ma'] }, { name: '', venueIds: [v] }];
  await ask('Bartek', 'collections.import', { collections: phone });
  await ask('Bartek', 'collections.import', { collections: phone });
  await no('Bartek', 'collections.import', { collections: 'wszystkie' });
  await ask('Bartek', 'collections.remove', { collectionId: list.id });
  await ask('Bartek', 'collections.remove', { collectionId: list.id });
  await ask('Bartek', 'collections.list');
  await ask('Bartek', 'profile.counts');

  await ask('Bartek', 'inbox.setPrefs', { news: true });
  await ask('Bartek', 'account.devices');
  await no('Bartek', 'account.signOutDevice', { deviceId: crypto.randomUUID() });
  await no('Bartek', 'account.signOutDevice', {});
  await ask('Bartek', 'account.signOutOthers');
}

/** Cards, „I am here”, „I am coming”, what goes on to other people, and finding all of it again. */
export async function moreTalk({ ask, no, world }, { v, offerId, eventId }) {
  const { Bartek, Celina, Darek } = world.ids;
  const { id: bookingId } = await ask('Bartek', 'bookings.create', { venueId: v, date: dateIn(3), time: '18:00', party: 2, name: 'Bartek', phone: '+48 600 100 201', note: 'Przy oknie' });
  const { id: talkId } = await ask('Bartek', 'talks.openPair', { personId: Celina });
  const event = await ask('Bartek', 'talks.send', { talkId, content: { type: 'event', eventId } });
  const offer = await ask('Bartek', 'talks.send', { talkId, content: { type: 'offer', offerId } });
  const table = await ask('Bartek', 'talks.send', { talkId, content: { type: 'booking', bookingId } });
  await ask('Celina', 'talks.messages', { talkId, limit: 3 });
  await ask('Celina', 'talks.list', {});
  await ask('Celina', 'inbox.list', {});
  await no('Celina', 'talks.send', { talkId, content: { type: 'booking', bookingId } });
  for (const content of [{ type: 'event', eventId: 'nie-ma' }, { type: 'offer', offerId: 'nie-ma' }, { type: 'booking' }]) await no('Bartek', 'talks.send', { talkId, content });
  await ask('Celina', 'talks.send', { talkId, content: text('Biorę!'), replyTo: offer.id });

  await ask('Celina', 'friends.here');
  const point = { lat: PIN.lat, lng: PIN.lng };
  await ask('Celina', 'talks.send', { talkId, content: { type: 'here', point } });
  const crew = await ask('Bartek', 'talks.create', { name: 'Od kart', personIds: [Celina] });
  await ask('Celina', 'talks.send', { talkId: crew.id, content: { type: 'here', point: { lat: PIN.lat + 0.001, lng: PIN.lng } } });
  await ask('Celina', 'talks.send', { talkId, content: { type: 'here', point } });
  await ask('Celina', 'talks.messages', { talkId: crew.id, limit: 1 });
  await ask('Bartek', 'friends.here');
  await no('Bartek', 'friends.comeOver', { personId: Darek, arriveAt: inMinutes(20) });
  await no('Bartek', 'friends.comeOver', { personId: Celina, arriveAt: 'zaraz' });
  await no('Bartek', 'friends.comeOver', { personId: Celina, arriveAt: inMinutes(TALK.etaMaxMin + 90) });
  const onceKey = crypto.randomUUID();
  await ask('Bartek', 'friends.comeOver', { personId: Celina, arriveAt: inMinutes(20) }, { onceKey });
  await ask('Bartek', 'friends.comeOver', { personId: Celina, arriveAt: inMinutes(20) }, { onceKey });
  await ask('Celina', 'friends.badge');
  await ask('Celina', 'friends.endHere');
  await ask('Bartek', 'friends.here');
  await no('Bartek', 'friends.comeOver', { personId: Celina, arriveAt: inMinutes(20) });

  const words = await ask('Celina', 'talks.send', { talkId, content: text('Święta u babci w Łodzi, wracam w środę') });
  const photo = await ask('Bartek', 'talks.send', { talkId, content: { type: 'photo', photo: await world.photo('Bartek', 'talk'), text: 'Widok z okna' } });
  for (const wanted of ['swieta LODZI', 'widok', 'zgodność', 'nie ma takiego słowa']) await ask('Bartek', 'talks.search', { talkId, text: wanted });
  const { cursor } = await ask('Bartek', 'talks.search', { talkId, text: 'zgodnosc', limit: 1 });
  await ask('Bartek', 'talks.search', { talkId, text: 'zgodnosc', limit: 1, cursor });
  await no('Bartek', 'talks.search', { talkId, text: 'a' });
  await no('Darek', 'talks.search', { talkId, text: 'babci' });
  await ask('Bartek', 'talks.around', { talkId, messageId: words.id });
  await no('Bartek', 'talks.around', { talkId, messageId: 'nie-ma' });
  await no('Darek', 'talks.around', { talkId, messageId: words.id });
  await ask('Celina', 'talks.photos', { talkId });
  await no('Darek', 'talks.photos', { talkId });

  // The card says what is true now, also about a table that is no more. Never who, never why.
  await ask('Bartek', 'bookings.cancel', { bookingId });
  await ask('Celina', 'talks.around', { talkId, messageId: table.id });
  await no('Bartek', 'talks.send', { talkId, content: { type: 'booking', bookingId } });

  const to = [crew.id];
  await ask('Bartek', 'talks.forward', { talkId, messageId: words.id, to });
  const again = crypto.randomUUID();
  await ask('Bartek', 'talks.forward', { talkId, messageId: photo.id, to }, { onceKey: again });
  await ask('Bartek', 'talks.forward', { talkId, messageId: photo.id, to }, { onceKey: again });
  await ask('Celina', 'talks.forward', { talkId, messageId: event.id, to: [crew.id, crew.id] });
  await ask('Celina', 'talks.forward', { talkId, messageId: offer.id, to });
  await no('Celina', 'talks.forward', { talkId, messageId: photo.id, to });
  await no('Bartek', 'talks.forward', { talkId, messageId: table.id, to });
  await no('Bartek', 'talks.forward', { talkId, messageId: words.id, to: [] });
  await no('Bartek', 'talks.forward', { talkId, messageId: words.id, to: 'wszyscy' });
  await no('Bartek', 'talks.forward', { talkId, messageId: words.id, to: Array.from({ length: TALK.forwardTo + 1 }, (_, i) => `t${i}`) });
  await no('Bartek', 'talks.forward', { talkId, messageId: words.id, to: ['nie-ma'] });
  await no('Darek', 'talks.forward', { talkId, messageId: words.id, to });
  await ask('Celina', 'talks.messages', { talkId: crew.id });
  await ask('Celina', 'inbox.list', {});
  await ask('Celina', 'talks.leave', { talkId: crew.id });
  await ask('Bartek', 'talks.leave', { talkId: crew.id });
}

/** Thirty days to change her mind: until then nobody meets her and nothing comes to her. */
export async function awayTalk({ ask, no, world }) {
  const { Celina } = world.ids;
  await no('Celina', 'account.delete', { confirm: true, when: 'kiedyś' });
  const { code } = await ask('Celina', 'friends.invite', {});
  await ask('Celina', 'account.delete', { confirm: true, when: 'later' });
  await ask('Celina', 'account.delete', { confirm: true, when: 'later' });
  await ask('Celina', 'session.get');
  await ask('Bartek', 'friends.list');
  await ask('Bartek', 'friends.ranking', { period: 'all' });
  await no('Darek', 'friends.accept', { code });
  await no('Bartek', 'talks.openPair', { personId: Celina });
  await ask('Celina', 'account.keep');
  await ask('Celina', 'session.get');
  await ask('Bartek', 'friends.list');
  await ask('Bartek', 'talks.openPair', { personId: Celina });
}

/** Once in four weeks, and only to those who asked for it. */
export async function newsTalk({ ask, no }) {
  const letter = { title: l10n('Co nowego w TAPI'), body: l10n('Listy miejsc są teraz na każdym Twoim telefonie.'), link: { to: 'city' }, audience: {}, topic: 'news' };
  await ask('Ania', 'admin.broadcast.estimate', { audience: {}, topic: 'news' });
  await no('Ania', 'admin.broadcast.estimate', { audience: {}, topic: 'plotki' });
  const planned = await ask('Ania', 'admin.broadcast.send', { ...letter, sendAt: inDays(20) });
  await no('Ania', 'admin.broadcast.send', letter);
  await ask('Ania', 'admin.broadcast.cancel', { broadcastId: planned.id });
  await ask('Ania', 'admin.broadcast.send', letter);
  await no('Ania', 'admin.broadcast.send', { ...letter, sendAt: inDays(20) });
}
