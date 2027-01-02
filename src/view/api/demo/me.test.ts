/** Me, my friends and what goes between conversations: the rules, in the demo. That the database has the same: tests/backend/zgodnosc.test.mjs. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { FRIENDS, HANDLE, TALK, TERMS } from '../../config/business';
import { SAMPLE_OWNER } from '../../config/login';
import type { Id, TalkDraft } from '../contract';
import { canForward } from '../talk';
import { deviceOf } from '../device';
import { bench, refusal, type Bench } from './testing';
import { DAY, HOUR, MINUTE, iso } from './time';

const once = () => ({ onceKey: crypto.randomUUID() });
const send = (b: Bench, talkId: Id, content: TalkDraft) => b.api.call('talks.send', { talkId, content }, once());
const befriend = async (b: Bench, a: string, c: string): Promise<[Id, Id]> => {
  const first = await b.enter(a);
  const { code } = await b.api.call('friends.invite', {}, once());
  const second = await b.enter(c);
  await b.api.call('friends.accept', { code }, once());
  return [first, second];
};
/** Two who know nobody from the sample data. */
const pair = async (b: Bench) => {
  await b.enter('Ania');
  return befriend(b, 'Igor', 'Wera');
};

describe('a new account', () => {
  const home = globalThis as { __tapiSample?: boolean };
  test('starts from nothing, and the history waits in the sample account', async () => {
    const b = await bench();
    home.__tapiSample = false;
    try {
      await b.enter('Klaudia');
      const session = await b.api.call('session.get');
      assert.deepEqual([session.hasVenues, session.me?.isAdmin], [false, false]);
      assert.equal((await b.api.call('points.get')).balance, 0);
      assert.deepEqual(await b.api.call('friends.list'), []);
      assert.deepEqual([(await b.api.call('saves.list', {})).venues.length, (await b.api.call('plans.mine', {})).items.length, (await b.api.call('inbox.list')).items.length], [0, 0, 0]);

      await b.api.auth.signOut();
      const { shownCode } = await b.api.auth.sendCode(SAMPLE_OWNER, 'pl');
      await b.api.auth.verifyCode(SAMPLE_OWNER, shownCode ?? '');
      await b.api.call('profile.acceptTerms', { version: TERMS.guest, name: 'Ola', age16: true, offersConsent: false, locale: 'pl' });
      const sample = await b.api.call('session.get');
      assert.deepEqual([sample.hasVenues, sample.me?.isAdmin], [true, true]);
      assert.ok((await b.api.call('points.get')).balance > 0);
    } finally {
      home.__tapiSample = true;
    }
  });

  test('finds somebody from the sample by the nick, and that person says yes after a moment', async () => {
    const b = await bench();
    home.__tapiSample = false;
    try {
      await b.enter('Klaudia');
      assert.equal((await b.api.call('friends.find', { handle: 'tytus' }))?.state, 'stranger');
      assert.equal((await b.api.call('friends.ask', { handle: 'tytus' })).state, 'asked');
      b.pass(20_000);
      assert.deepEqual((await b.api.call('friends.list')).map(({ name }) => name), ['Tytus Parasol']);
      assert.equal((await b.api.call('inbox.list')).items[0]?.kind, 'friend_joined');
    } finally {
      home.__tapiSample = true;
    }
  });
});

describe('the nick', () => {
  test('one person, one nick: taken, held after a change, not too often', async () => {
    const b = await bench();
    await b.enter('Ania');
    const check = async (handle: string) => (await b.api.call('profile.checkHandle', { handle })).state;
    assert.deepEqual([await check('@Ania.K'), await check('a'), await check('9ania'), await check('admin7'), await check('ola..k')], ['free', 'format', 'format', 'taken', 'format']);
    assert.equal((await b.api.call('profile.update', { handle: '@Ania.K' })).handle, 'ania.k');
    assert.equal(await check('ania.k'), 'mine');
    await b.enter('Igor');
    assert.equal(await check('ANIA.K'), 'taken');
    assert.deepEqual(await refusal(b.api.call('profile.update', { handle: 'ania.k' }), 'conflict'), { reason: 'taken', id: null });

    await b.enter('Ania');
    assert.deepEqual(await refusal(b.api.call('profile.update', { handle: 'anka' }), 'too_soon'), { nextAt: iso(b.now() + HANDLE.changeDays * DAY) });
    assert.equal((await b.api.call('profile.update', { handle: null })).handle, null);
    assert.equal((await b.api.call('profile.update', { handle: 'ania.k' })).handle, 'ania.k', 'mine comes back at once');
    b.pass(HANDLE.changeDays * DAY);
    assert.equal((await b.api.call('profile.update', { handle: 'anka' })).handle, 'anka');
    await b.enter('Igor');
    assert.equal(await check('ania.k'), 'taken', 'nobody pretends to be its last owner');
    b.pass(HANDLE.holdDays * DAY);
    assert.equal(await check('ania.k'), 'free');
  });

  test('finds only the exact one, and only somebody who wants to be found', async () => {
    const b = await bench();
    await b.enter('Ania');
    const igor = await b.enter('Igor');
    await b.api.call('profile.update', { handle: 'igor' });
    await b.enter('Wera');
    const find = (handle: string) => b.api.call('friends.find', { handle });
    assert.deepEqual([await find('igo'), await find('igor2')], [null, null]);
    assert.deepEqual(await find(' @Igor'), { person: { id: igor, name: 'Igor', avatar: null }, handle: 'igor', state: 'stranger' });
    await b.enter('Igor');
    await b.api.call('profile.update', { privacy: { findableByHandle: false } });
    assert.equal((await find('igor'))?.state, 'me');
    await b.enter('Wera');
    assert.equal(await find('igor'), null);
    for (let n = 4; n < FRIENDS.findsPerHour; n++) await find('nikt');
    assert.equal((await refusal(find('nikt'), 'limit')).what, 'lookups');
  });

  test('a request needs a yes; a no is never told and does not ring twice', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.enter('Igor');
    await b.api.call('profile.update', { handle: 'igor' });
    const wera = await b.enter('Wera');
    assert.equal((await b.api.call('friends.ask', { handle: 'igor' })).state, 'asked');
    const [mine] = (await b.api.call('friends.asks')).mine;
    await b.api.call('friends.cancelAsk', { askId: mine?.id ?? '' });
    assert.equal((await b.api.call('friends.asks')).mine.length, 0);
    assert.equal((await b.api.call('friends.ask', { handle: 'igor' })).state, 'asked');

    await b.enter('Igor');
    assert.equal((await b.api.call('inbox.list')).items.filter(({ kind }) => kind === 'friend_ask').length, 1);
    assert.equal((await b.api.call('friends.badge')).asks, 1);
    const { toMe: [ask] } = await b.api.call('friends.asks');
    assert.deepEqual([ask?.person.name, ask?.person.id], ['Wera', wera]);
    assert.deepEqual(await b.api.call('friends.answer', { askId: ask?.id ?? '', accept: false }), { friend: null });
    assert.equal((await b.api.call('friends.badge')).asks, 0);

    await b.enter('Wera');
    assert.equal((await b.api.call('friends.find', { handle: 'igor' }))?.state, 'asked', 'looks as if it still waited');
    assert.equal((await b.api.call('friends.asks')).mine.length, 1);
    assert.equal((await b.api.call('inbox.list')).items.length, 0);
    b.pass(FRIENDS.askDays * DAY);
    assert.equal((await b.api.call('friends.find', { handle: 'igor' }))?.state, 'stranger');
    await b.api.call('friends.ask', { handle: 'igor' });
    await b.enter('Igor');
    const again = (await b.api.call('friends.asks')).toMe[0];
    assert.equal((await b.api.call('friends.answer', { askId: again?.id ?? '', accept: true })).friend?.id, wera);
    await b.enter('Wera');
    assert.deepEqual((await b.api.call('friends.list')).map(({ handle }) => handle), ['igor']);
    assert.equal((await b.api.call('friends.invited')).length, 0, 'found by a nick, not invited');
  });
});

test('people who came by my link, and the ranking with places and a title', async () => {
  const b = await bench();
  const [, wera] = await pair(b);
  const [stand] = await b.api.demo.stands();
  await b.api.call('tap.checkIn', { code: stand?.code ?? '' });
  assert.ok((await b.api.call('inbox.list')).items.some(({ kind }) => kind === 'quarter_uncovered'));
  await b.enter('Igor');
  assert.deepEqual((await b.api.call('friends.invited')).map(({ person, visited }) => [person.id, visited]), [[wera, true]]);
  const { rows } = await b.api.call('friends.ranking', { period: 'month' });
  assert.deepEqual(rows.map(({ places, level }) => [places, level]), [[1, 1], [0, 1]]);
});

describe('„Jestem tu”', () => {
  test('friends see it until I go, in one place at a time, and may come over', async () => {
    const b = await bench();
    const [igor, wera] = await pair(b);
    const [one, two] = await b.api.demo.stands();
    await b.api.call('tap.checkIn', { code: one?.code ?? '' });
    const { id: talkId } = await b.api.call('talks.openPair', { personId: igor });
    await send(b, talkId, { type: 'here', venueId: one?.venue.id ?? '' });
    assert.equal((await b.api.call('friends.here')).mine?.venue?.id, one?.venue.id);

    await b.enter('Igor');
    const { friends: [here] } = await b.api.call('friends.here');
    assert.deepEqual([here?.person.id, here?.venue?.id, here?.until], [wera, one?.venue.id, iso(b.now() + TALK.hereShownHours * HOUR)]);
    const { message } = await b.api.call('friends.comeOver', { personId: wera, arriveAt: iso(b.now() + 20 * MINUTE) }, once());
    assert.deepEqual([message.content.type, message.reply?.id], ['eta', here?.messageId]);

    await b.enter('Wera');
    await b.api.call('tap.checkIn', { code: two?.code ?? '' });
    const { id: crew } = await b.api.call('talks.create', { name: 'My', personIds: [igor] }, once());
    await send(b, crew, { type: 'here', venueId: two?.venue.id ?? '' });
    const { mine } = await b.api.call('friends.here');
    assert.deepEqual([mine?.talkId, mine?.venue?.id], [crew, two?.venue.id]);
    await b.api.call('friends.endHere');
    assert.equal((await b.api.call('friends.here')).mine, null);
    await b.enter('Igor');
    assert.deepEqual((await b.api.call('friends.here')).friends, []);
    assert.deepEqual(await refusal(b.api.call('friends.comeOver', { personId: wera, arriveAt: iso(b.now()) }, once()), 'expired'), { at: null });
  });

  test('stops by itself after a few hours', async () => {
    const b = await bench();
    const [igor] = await pair(b);
    const { id: talkId } = await b.api.call('talks.openPair', { personId: igor });
    await send(b, talkId, { type: 'here', point: { lat: 50.05, lng: 19.94 } });
    b.pass(TALK.hereShownHours * HOUR);
    assert.equal((await b.api.call('friends.here')).mine, null);
  });
});

describe('conversations', () => {
  test('words are found without accents and capitals, and read in their place', async () => {
    const b = await bench();
    const [igor] = await pair(b);
    const { id: talkId } = await b.api.call('talks.openPair', { personId: igor });
    const said = [];
    for (let n = 0; n < 19; n++) said.push(await send(b, talkId, { type: 'text', text: n === 10 ? 'Żółta ŁÓDŹ na Wiśle' : `linia ${n}` }));
    b.pass(MINUTE);
    const found = await b.api.call('talks.search', { talkId, text: ' lodz  zolta' });
    assert.deepEqual(found.items.map(({ id }) => id), [said[10]?.id]);
    assert.equal((await refusal(b.api.call('talks.search', { talkId, text: 'l' }), 'invalid')).fields.text, 'too_short');
    const around = await b.api.call('talks.around', { talkId, messageId: said[18]?.id ?? '' });
    assert.deepEqual([around.length, around.at(-1)?.id], [TALK.around + 1, said[18]?.id]);
    await b.enter('Ania');
    await refusal(b.api.call('talks.search', { talkId, text: 'lodz' }), 'not_found');
  });

  test('a card says what is true now, and shows a booking without its number to the others', async () => {
    const b = await bench();
    await b.enter('Ania');
    const booking = await send(b, 't-ola', { type: 'booking', bookingId: 'b-kolacja' });
    assert.equal(booking.content.type === 'booking' && booking.content.booking.id, 'b-kolacja');
    assert.equal(canForward(booking), false);
    const { cursor } = await b.api.call('talks.sync', { talkId: 't-ola' });
    await b.api.call('bookings.cancel', { bookingId: 'b-kolacja' });
    const { messages } = await b.api.call('talks.sync', { talkId: 't-ola', since: cursor });
    assert.deepEqual(messages.map(({ id, content }) => [id, content.type === 'booking' && content.booking.state]), [[booking.id, 'off']]);
    await refusal(send(b, 't-ola', { type: 'booking', bookingId: 'b-kolacja' }), 'not_found');
    const event = await send(b, 't-ola', { type: 'event', eventId: 'e-jazz' });
    assert.equal(event.content.type === 'event' && event.content.event.gone, false);
    await refusal(send(b, 't-ola', { type: 'offer', offerId: 'nie-ma' }), 'not_found');
  });

  test('passing on: words and cards, my own photo, never somebody else’s, and never whose it was', async () => {
    const b = await bench();
    await b.enter('Ania');
    const words = await send(b, 't-ola', { type: 'text', text: 'O siódmej przy oknie' });
    const forward = (messageId: Id, to: Id[], talkId = 't-ola') => b.api.call('talks.forward', { talkId, messageId, to }, once());
    assert.deepEqual(await forward(words.id, ['t-ekipa', 't-zosia', 't-ekipa']), { talkIds: ['t-ekipa', 't-zosia'] });
    const last = (await b.api.call('talks.messages', { talkId: 't-ekipa', limit: 1 })).items[0];
    assert.deepEqual([last?.content, last?.forwarded, last?.me, last?.reply], [{ type: 'text', text: 'O siódmej przy oknie' }, true, true, null]);
    assert.deepEqual(await refusal(forward('t-ola-4', ['t-zosia']), 'not_allowed'), { reason: 'state' }, 'a photo of Ola');
    const photo = await b.api.media.upload(new Blob(['x'], { type: 'image/jpeg' }), 'talk');
    const mine = await send(b, 't-ola', { type: 'photo', photo });
    await forward(mine.id, ['t-zosia']);
    await b.api.call('talks.removeMessage', { talkId: 't-ola', messageId: mine.id });
    const [there] = (await b.api.call('talks.photos', { talkId: 't-zosia' })).items;
    await assert.doesNotReject(b.api.media.url(there?.photo.ref ?? ''), 'their copy stays');
    await refusal(forward(words.id, []), 'invalid');
    await refusal(forward(words.id, ['t-ekipa', 'cudza']), 'not_found');
  });
});

describe('the profile', () => {
  test('the year of birth decides who may start', async () => {
    const b = await bench();
    await b.api.auth.sendCode('mlody@example.com', 'pl').then(({ shownCode }) => b.api.auth.verifyCode('mlody@example.com', shownCode ?? ''));
    const accept = (more: { birthYear?: number; age16?: true }) => b.api.call('profile.acceptTerms', { version: TERMS.guest, name: 'Młody', offersConsent: false, locale: 'pl', ...more });
    assert.equal((await refusal(accept({}), 'invalid')).fields.birthYear, 'required');
    assert.deepEqual(await refusal(accept({ birthYear: 2012, age16: true }), 'not_allowed'), { reason: 'age' });
    assert.equal((await refusal(accept({ birthYear: 2011 }), 'invalid')).fields.age16, 'required');
    assert.equal((await b.api.call('session.get')).me?.birthYear, null, 'nothing is kept after a refusal');
    assert.equal((await accept({ birthYear: 2011, age16: true })).me?.birthYear, 2011);
    assert.equal((await refusal(b.api.call('profile.update', { birthYear: 2015 }), 'invalid')).fields.birthYear, 'too_big');
    assert.equal((await b.api.call('profile.update', { birthYear: null })).birthYear, null);
  });

  test('the surname and „where from” are mine alone; the panel gets a number', async () => {
    const b = await bench();
    // Whoever comes first runs the panel of the demo.
    await b.enter('Ania');
    await b.api.auth.signOut();
    await b.api.auth.sendCode('nowa@example.com', 'pl').then(({ shownCode }) => b.api.auth.verifyCode('nowa@example.com', shownCode ?? ''));
    assert.equal((await b.api.call('profile.checkHandle', { handle: 'nowa.osoba' })).state, 'free', 'a nick is chosen before the terms');
    assert.deepEqual(await refusal(b.api.call('profile.update', { surname: 'Nowak' }), 'not_allowed'), { reason: 'terms' });
    await b.api.call('profile.acceptTerms', { version: TERMS.guest, name: 'Nowa', birthYear: 1990, offersConsent: false, locale: 'pl' });
    const me = await b.api.call('profile.update', { surname: '  Nowak   Zając ', heardFrom: 'tiktok', interests: ['pizza', 'sights'], handle: 'nowa.osoba' });
    assert.deepEqual([me.surname, me.heardFrom, me.interests], ['Nowak Zając', 'tiktok', ['pizza', 'sights']]);
    assert.equal((await refusal(b.api.call('profile.update', { heardFrom: 'radio' as never }), 'invalid')).fields.heardFrom, 'unknown');
    assert.equal((await refusal(b.api.call('profile.update', { surname: 'x'.repeat(41) }), 'invalid')).fields.surname, 'too_long');
    const taken = JSON.stringify((await b.api.call('account.export')).data);
    assert.ok(taken.includes('Nowak Zając') && taken.includes('tiktok'));
    await b.api.auth.signOut();
    await b.enter('Ania');
    const found = await b.api.call('friends.find', { handle: 'nowa.osoba' });
    assert.ok(!JSON.stringify(found).includes('Nowak'));
    const people = async () => (await b.api.call('admin.business.get')).heardFrom?.find(({ from }) => from === 'tiktok')?.people ?? 0;
    assert.equal(await people(), 1);
    assert.ok(!JSON.stringify([await b.api.call('admin.people.list', {}), await b.api.call('admin.people.get', { personId: me.id }), await b.api.call('admin.business.get')]).includes('Nowak'));
    await b.api.auth.signOut();
    await b.api.auth.sendCode('nowa@example.com', 'pl').then(({ shownCode }) => b.api.auth.verifyCode('nowa@example.com', shownCode ?? ''));
    assert.deepEqual([(await b.api.call('profile.update', { surname: null, heardFrom: null })).surname, (await b.api.call('session.get')).me?.heardFrom], [null, null]);
  });

  test('a drawn face: worn at once, kept for later under a photograph, and only by its pattern', async () => {
    const b = await bench();
    const [ania, igor] = await pair(b).then(async () => [(await b.api.call('friends.list'))[0]?.id ?? '', (await b.api.call('session.get')).me?.id ?? '']);
    const face = 'face:31720110204030592';
    const me = await b.api.call('profile.update', { look: face, about: '  Zawsze przy oknie. ' });
    assert.deepEqual([me.look, me.avatar, me.about], [face, face, 'Zawsze przy oknie.']);
    assert.equal((await refusal(b.api.call('profile.update', { look: 'face:12' }), 'invalid')).fields.look, 'format');
    assert.equal((await refusal(b.api.call('profile.update', { avatar: 'face:00000000000000000' }), 'invalid')).fields.avatar, 'unknown');
    assert.equal((await refusal(b.api.call('profile.update', { about: 'x'.repeat(161) }), 'invalid')).fields.about, 'too_long');
    const { ref } = await b.api.media.upload(new File([new Uint8Array(9)], 'ja.webp', { type: 'image/webp' }), 'avatar');
    const photo = await b.api.call('profile.update', { avatar: ref });
    assert.deepEqual([photo.avatar, photo.look], [ref, face]);
    assert.equal((await b.api.call('profile.update', { look: null })).avatar, ref, 'the photograph stays');
    await b.api.call('profile.update', { look: face });
    const none = await b.api.call('profile.update', { look: null });
    assert.deepEqual([none.avatar, none.look], [null, null]);
    await b.api.call('profile.update', { look: face });

    await b.enter('Igor');
    assert.equal((await b.api.call('session.get')).me?.id, ania);
    const page = await b.api.call('friends.page', { personId: igor });
    assert.deepEqual([page.person.avatar, page.about], [face, 'Zawsze przy oknie.']);
  });

  test('the day of birth and its year never disagree', async () => {
    const b = await bench();
    await b.enter('Ania');
    const set = async (change: { birthday?: string | null; birthYear?: number | null }) => {
      const { birthday, birthYear } = await b.api.call('profile.update', change);
      return [birthday, birthYear];
    };
    assert.deepEqual(await set({ birthday: '1994-05-17' }), ['1994-05-17', 1994]);
    assert.deepEqual(await set({ birthYear: 1994 }), ['1994-05-17', 1994]);
    assert.deepEqual(await set({ birthYear: 1993 }), [null, 1993]);
    assert.deepEqual(await set({ birthday: '1994-05-17', birthYear: 1993 }), ['1994-05-17', 1994]);
    for (const [birthday, why] of [['1994-02-30', 'format'], ['17.05.1994', 'format'], ['1899-12-31', 'format'], ['2999-01-01', 'format'], ['2015-01-01', 'too_big']] as const) {
      assert.equal((await refusal(b.api.call('profile.update', { birthday }), 'invalid')).fields.birthday, why, birthday);
    }
    assert.deepEqual(await set({ birthday: null }), [null, 1994]);
  });

  test('the venue sees the face of a guest who booked, as long as it keeps the phone', async () => {
    const b = await bench();
    await b.enter('Ania');
    const faces = async () => (await b.api.call('biz.bookings.list', { venueId: 'v-zorzyk', date: '2027-03-05' })).bookings.map(({ source, avatar }) => `${source}:${avatar === null ? 'letter' : typeof avatar}`);
    for (const one of await faces()) assert.ok(['app:string', 'app:letter', 'manual:letter'].includes(one), one);
  });

  test('lists of places: from the phone once, without doubles and without places that are gone', async () => {
    const b = await bench();
    await b.enter('Ania');
    const phone = { collections: [{ name: 'Na randkę', venueIds: ['v-siorb', 'v-siorb', 'nie-ma'] }, { name: '', venueIds: [] }] };
    const [list] = await b.api.call('collections.import', phone);
    assert.deepEqual(list?.venues.map(({ id }) => id), ['v-siorb']);
    await b.api.call('collections.put', { collectionId: list?.id ?? '', venueId: 'v-zarko', inside: true });
    const after = await b.api.call('collections.import', phone);
    assert.deepEqual(after.map(({ venues }) => venues.map(({ id }) => id)), [['v-siorb', 'v-zarko']]);
    assert.equal((await b.api.call('profile.counts')).collections, 1);
    await b.enter('Igor');
    await refusal(b.api.call('collections.get', { collectionId: list?.id ?? '' }), 'not_found');
  });

  test('a wish counts once for one person, however it is written', async () => {
    const b = await bench();
    await b.enter('Igor');
    await b.api.call('profile.wish', { kind: 'city', value: 'Łódź', wanted: true });
    await b.api.call('profile.wish', { kind: 'city', value: 'lodz', wanted: true });
    await b.api.call('profile.wish', { kind: 'language', value: 'uk', wanted: true });
    assert.equal((await b.api.call('profile.wishes')).length, 2);
    assert.equal((await refusal(b.api.call('profile.wish', { kind: 'city', value: 'https://x', wanted: true }), 'invalid')).fields.value, 'format');
    assert.deepEqual((await b.api.call('admin.wishes.list')).filter(({ kind, value }) => kind === 'city' && value.startsWith('Ł')).map(({ value, people }) => [value, people]), [['Łódź', 1]]);
  });

  test('thirty days to come back: asleep, and then as before or gone', async () => {
    const b = await bench();
    const [, wera] = await pair(b);
    assert.equal((await b.api.call('account.delete', { confirm: true, when: 'later' })).status, 'scheduled');
    assert.equal((await b.api.call('session.get')).me?.deletion?.why, 'chosen');
    await b.enter('Igor');
    assert.equal((await b.api.call('friends.list')).length, 0);
    await refusal(b.api.call('talks.openPair', { personId: wera }), 'not_found');
    await b.enter('Wera');
    assert.equal((await b.api.call('account.keep')).deletion, null);
    await b.enter('Igor');
    assert.equal((await b.api.call('friends.list')).length, 1);
    await b.enter('Wera');
    await b.api.call('account.delete', { confirm: true, when: 'later' });
    assert.deepEqual(await b.api.call('account.delete', { confirm: true }), { status: 'deleted' }, 'the wait can be cut short');
    assert.equal((await b.api.call('session.get')).me, null);
  });

  test('news reaches only those who switched them on, once in a while', async () => {
    const b = await bench('2027-03-05', '12:00');
    await b.enter('Ania');
    const news = { title: { pl: 'Nowe', en: '', it: '' }, body: { pl: 'Mapa ekipy już jest.', en: '', it: '' }, link: { to: 'city' as const }, audience: {}, topic: 'news' as const };
    assert.equal((await b.api.call('admin.broadcast.estimate', { audience: {}, topic: 'news' })).people, 0);
    await b.enter('Igor');
    assert.equal((await b.api.call('inbox.prefs')).news, false);
    await b.api.call('inbox.setPrefs', { news: true });
    await b.enter('Ania');
    const sent = await b.api.call('admin.broadcast.send', news, once());
    assert.deepEqual([sent.topic, sent.people], ['news', 1]);
    assert.equal((await refusal(b.api.call('admin.broadcast.send', news, once()), 'limit')).what, 'broadcasts');
    await b.enter('Igor');
    assert.deepEqual((await b.api.call('inbox.list')).items.map(({ kind, title }) => [kind, title]), [['news', 'Nowe']]);
  });

  test('what the browser says becomes a kind of a device and nothing more', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
    assert.deepEqual(deviceOf(iphone), { type: 'iphone', app: true });
    assert.deepEqual(deviceOf(`${iphone} Version/19.0 Safari/604.1`), { type: 'iphone', app: false });
    assert.deepEqual(deviceOf(`${iphone} Instagram 300.0`), { type: 'iphone', app: false });
    assert.deepEqual(deviceOf('Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0 Mobile Safari/537.36'), { type: 'android', app: true });
    assert.deepEqual(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36'), { type: 'computer', app: false });
    assert.deepEqual(deviceOf(''), { type: 'other', app: false });
  });
});
