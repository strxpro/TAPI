import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CAPSULE, GROUP, MOMENT, REACTIONS } from '../../config/business';
import type { Id, NewPhoto, ReactionKey } from '../contract';
import { VENUES } from './seed/venues';
import { M4A, bench, refusal, type Bench } from './testing';
import { DAY, HOUR, MINUTE } from './time';

type Who = 'ania' | 'bartek' | 'celina' | 'darek' | 'ewa';
const codeOf = (key: string): string => VENUES.find((venue) => venue.key === key)?.code ?? '';
const jpeg = () => new Blob([new Uint8Array(900)], { type: 'image/jpeg' });
const shot = (b: Bench, purpose: 'moment' | 'capsule'): Promise<NewPhoto> => b.api.media.upload(jpeg(), purpose);

/** Ania owns the sample. Bartek, Celina and Darek know each other from her; Ewa knows nobody. */
async function people(): Promise<{ b: Bench; ids: Record<Who, Id>; as: <T>(who: Who, work: () => Promise<T>) => Promise<T> }> {
  const b = await bench();
  const name = (who: Who) => `${who[0]?.toUpperCase()}${who.slice(1)}`;
  const ids = {} as Record<Who, Id>;
  for (const who of ['ania', 'bartek', 'celina', 'darek', 'ewa'] as const) ids[who] = await b.enter(name(who));
  const as = async <T>(who: Who, work: () => Promise<T>): Promise<T> => {
    await b.enter(name(who));
    return work();
  };
  const meet = async (one: Who, ...others: Who[]) => {
    const { code } = await as(one, () => b.api.call('friends.invite'));
    for (const other of others) await as(other, () => b.api.call('friends.accept', { code }));
  };
  await meet('ania', 'bartek', 'darek');
  await meet('bartek', 'celina', 'darek');
  await meet('celina', 'darek');
  return { b, ids, as };
}
const stored = async (b: Bench): Promise<string> => {
  await new Promise((done) => setImmediate(done));
  return b.storage.get('demo.state') ?? '';
};
const crew = async (b: Bench, personIds: Id[], name = 'Bez planu') => (await b.api.call('talks.create', { name, personIds })).id;
const seen = async (b: Bench, personId: Id) => (await b.api.call('friends.page', { personId })).moments;

describe('stories of friends', () => {
  test('a colour with words or a photo, for a day, for friends alone', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const photo = await as('bartek', () => shot(b, 'moment'));
    const first = await api.call('moments.add', { theme: 'mint', text: '  Kto na lody?  ', venueId: 'v-galgan' });
    b.pass(MINUTE);
    const second = await api.call('moments.add', { photo, text: 'Patrzcie' });
    assert.deepEqual([first.text, first.theme, first.venue?.id, first.views, second.photo?.ref], ['Kto na lody?', 'mint', 'v-galgan', 0, photo.ref]);
    assert.equal(Date.parse(first.until) - Date.parse(first.at), MOMENT.hours * HOUR);
    const mine = await api.call('moments.circles');
    assert.deepEqual([mine.mine?.moments.length, mine.left], [2, MOMENT.perDay - 2]);

    await as('celina', async () => {
      const { circles } = await api.call('moments.circles');
      assert.deepEqual(circles.map(({ of, ring }) => [of, of === 'friend' ? ring.person.id : '', ring.allSeen]), [['friend', ids.bartek, false]]);
      assert.deepEqual((await api.call('moments.at', { venueId: 'v-galgan' })).friends.map((ring) => [ring.person.id, ring.moments.map(({ id }) => id)]), [[ids.bartek, [first.id]]]);
      await assert.doesNotReject(api.media.url(photo.ref));
      await api.call('moments.seen', { momentIds: [first.id, second.id, 'nothing'] });
      assert.equal((await api.call('moments.circles')).circles[0]?.ring.allSeen, true);
      await refusal(api.call('moments.seenBy', { momentId: first.id }), 'not_found');
      await refusal(api.call('moments.hideFrom', { momentId: first.id, personIds: [] }), 'not_found');
      await api.call('moments.remove', { momentId: first.id });
    });
    assert.deepEqual((await as('bartek', () => api.call('moments.seenBy', { momentId: first.id }))).people.map(({ person }) => person.id), [ids.celina], 'nobody else can take it down');
    await as('ewa', async () => {
      assert.equal(JSON.stringify([await api.call('moments.circles'), await api.call('moments.at', { venueId: 'v-galgan' })]).includes(first.id), false);
      await refusal(api.media.url(photo.ref), 'not_found');
      await refusal(api.call('moments.reply', { momentId: first.id, text: 'Hej' }), 'not_found');
      await refusal(api.call('moments.react', { momentId: first.id, key: 'heart' }), 'not_found');
      await refusal(api.call('reports.create', { target: 'moment', targetId: first.id, reason: 'spam' }), 'not_found');
      await api.call('moments.seen', { momentIds: [first.id] });
    });
    assert.equal((await as('bartek', () => api.call('moments.seenBy', { momentId: first.id }))).people.length, 1);

    b.pass(MOMENT.hours * HOUR);
    await as('celina', async () => {
      assert.deepEqual(await seen(b, ids.bartek), []);
      await refusal(api.media.url(photo.ref), 'not_found');
    });
    assert.equal((await as('bartek', () => api.call('moments.circles'))).mine, null);
    assert.equal((await stored(b)).includes('Kto na lody'), false, 'after a day nothing is kept');
  });

  test('what does not make a story', async () => {
    const { b, as } = await people();
    const { api } = b;
    await as('bartek', async () => {
      const photo = await shot(b, 'moment');
      assert.deepEqual(await refusal(api.call('moments.add', { theme: 'mint' }), 'invalid'), { fields: { text: 'required' } });
      assert.deepEqual(await refusal(api.call('moments.add', { photo, theme: 'mint' }), 'invalid'), { fields: { theme: 'format' } });
      await refusal(api.call('moments.add', { theme: 'black' as never, text: 'x' }), 'invalid');
      await refusal(api.call('moments.add', { theme: 'mint', text: 'x', venueId: 'v-nowhere' }), 'not_found');
      await refusal(api.call('moments.add', { photo: await shot(b, 'capsule') }), 'invalid');
      for (let n = 0; n < MOMENT.perDay; n++) await api.call('moments.add', { theme: 'sky', text: `Nr ${n}` });
      const last = (await api.call('moments.circles')).mine?.moments.at(-1)?.id ?? '';
      await api.call('moments.remove', { momentId: last });
      assert.equal((await refusal(api.call('moments.add', { theme: 'sky', text: 'Za dużo' }), 'limit')).what, 'moments', 'taking one away gives nothing back');
    });
    const photo = await as('celina', () => shot(b, 'moment'));
    await as('bartek', async () => {
      await refusal(api.media.url(photo.ref), 'not_found');
      await assert.rejects(api.call('moments.add', { photo }), 'a photo of somebody else');
    });
  });

  test('hidden from one person: this one, or always, and they are never told', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const one = await as('bartek', () => api.call('moments.add', { theme: 'rose', text: 'Niespodzianka dla Celiny', hideFrom: [ids.celina, ids.ewa] }));
    assert.deepEqual((await api.call('moments.seenBy', { momentId: one.id })).hiddenFrom.map(({ id }) => id), [ids.celina], 'a stranger is not on the list');
    await as('celina', async () => {
      assert.deepEqual(await seen(b, ids.bartek), []);
      await refusal(api.call('moments.reply', { momentId: one.id, text: 'Widzę' }), 'not_found');
    });
    assert.equal((await as('darek', () => seen(b, ids.bartek))).length, 1);
    await as('bartek', async () => {
      await api.call('moments.hideFrom', { momentId: one.id, personIds: [] });
      await api.call('moments.setHidden', { personId: ids.darek, hidden: true });
      await refusal(api.call('moments.setHidden', { personId: ids.ewa, hidden: true }), 'not_found');
      assert.deepEqual((await api.call('moments.hidden')).map(({ id }) => id), [ids.darek]);
    });
    assert.equal((await as('celina', () => seen(b, ids.bartek))).length, 1);
    await as('darek', async () => {
      assert.deepEqual(await seen(b, ids.bartek), []);
      assert.equal(JSON.stringify((await api.call('account.export')).data).includes('Niespodzianka'), false);
    });
    await as('bartek', () => api.call('friends.block', { personId: ids.celina }));
    await as('celina', () => refusal(api.call('friends.page', { personId: ids.bartek }), 'not_found'));
  });

  test('an answer and a reaction go into the conversation, and lose the picture with the story', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const one = await as('bartek', () => api.call('moments.add', { theme: 'peach', text: 'Pierogi gotowe' }));
    const { talkId, messageId } = await as('celina', async () => {
      const sent = await api.call('moments.reply', { momentId: one.id, text: 'Już biegnę' });
      await refusal(api.call('moments.react', { momentId: one.id, key: 'applause' as never }), 'invalid');
      return sent;
    });
    const keys = Object.keys(REACTIONS) as ReactionKey[];
    await as('celina', async () => {
      const row = await api.call('moments.react', { momentId: one.id, key: keys[0] ?? null });
      assert.equal(row.reaction, keys[0]);
      await api.call('moments.react', { momentId: one.id, key: keys[1] ?? null });
    });
    const told = await as('bartek', () => api.call('talks.messages', { talkId }));
    const quoted = told.items.filter(({ content }) => content.type === 'moment');
    assert.equal(quoted.length, 2, 'a changed reaction is still one message');
    const answer = quoted.find(({ id }) => id === messageId)?.content;
    assert.ok(answer?.type === 'moment' && answer.text === 'Już biegnę' && answer.moment.mine && !answer.moment.gone && answer.moment.text === 'Pierogi gotowe');
    assert.deepEqual((await api.call('moments.seenBy', { momentId: one.id })).people.map(({ person, reaction }) => [person.id, reaction]), [[ids.celina, keys[1]]]);
    await as('celina', () => api.call('moments.react', { momentId: one.id, key: null }));
    assert.equal((await as('bartek', () => api.call('talks.messages', { talkId }))).items.filter(({ content }) => content.type === 'moment').length, 1);
    await api.call('moments.remove', { momentId: one.id });
    const left = (await as('celina', () => api.call('talks.messages', { talkId }))).items.find(({ id }) => id === messageId)?.content;
    assert.ok(left?.type === 'moment' && left.moment.gone && left.moment.text === null && left.text === 'Już biegnę');
  });

  test('a reported one waits for the admin, unseen by everybody else', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const photo = await as('bartek', () => shot(b, 'moment'));
    const one = await api.call('moments.add', { photo, text: 'Coś brzydkiego' });
    await as('celina', () => api.call('reports.create', { target: 'moment', targetId: one.id, reason: 'offensive' }));
    b.pass(MOMENT.hours * HOUR + MINUTE);
    await as('celina', async () => {
      assert.deepEqual(await seen(b, ids.bartek), []);
      await refusal(api.media.url(photo.ref), 'not_found');
    });
    await as('ania', async () => {
      const item = (await api.call('admin.queue.list', { kinds: ['report'] })).items.find((row) => JSON.stringify(row).includes('Coś brzydkiego'));
      assert.ok(item);
      await assert.doesNotReject(api.media.url(photo.ref));
      await api.call('admin.queue.decide', { itemId: item.id, approve: true, reason: 'offensive', text: 'Tego tu nie pokazujemy.' });
    });
    b.pass(DAY);
    await as('celina', () => api.call('moments.circles'));
    await as('ania', () => refusal(api.media.url(photo.ref), 'not_found'));
  });
});

describe('time capsules', () => {
  const SECRET = 'Tajne przez poufne';
  /** Everything a person can ask for about a capsule. */
  const everything = async (b: Bench, capsuleId: Id, others: Id[]): Promise<string> =>
    JSON.stringify([
      await b.api.call('capsules.get', { capsuleId }), await b.api.call('capsules.list'), await b.api.call('account.export'), await b.api.call('inbox.list', {}),
      await b.api.call('talks.list'), ...(await Promise.all(others.map((personId) => b.api.call('friends.page', { personId })))),
    ]);

  test('nobody looks inside before the day, the authors as little as anybody', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const talkId = await as('bartek', () => crew(b, [ids.celina, ids.darek]));
    const made = await api.call('capsules.create', { name: 'Za rok', talkId, opensOn: '2028-03-05' });
    assert.deepEqual([made.kind, made.state, made.mine, made.people.length, made.things], ['crew', 'filling', true, 3, null]);
    const capsuleId = made.id;
    const photo = await shot(b, 'capsule');
    const voice = await api.media.uploadVoice(M4A, { seconds: 3, wave: Array<number>(48).fill(5) });
    const full = await api.call('capsules.put', { capsuleId, thing: { type: 'photo', photo, text: SECRET } });
    b.pass(MINUTE);
    await api.call('capsules.put', { capsuleId, thing: { type: 'voice', voice } });
    b.pass(MINUTE);
    await api.call('capsules.put', { capsuleId, thing: { type: 'text', text: SECRET } });
    assert.deepEqual([full.things, full.people.map(({ me, added }) => [me, added])], [null, [[true, true], [false, false], [false, false]]]);
    const closed = async () => {
      assert.equal((await everything(b, capsuleId, [ids.bartek, ids.celina])).includes(SECRET), false);
      for (const ref of [photo.ref, voice.ref]) await refusal(api.media.url(ref), 'not_found');
      await refusal(api.call('reports.create', { target: 'capsule_thing', targetId: capsuleId, reason: 'spam' }), 'not_found');
    };
    await closed();
    await as('celina', async () => {
      await closed();
      await refusal(api.call('capsules.seal', { capsuleId }), 'not_allowed');
    });
    await as('bartek', () => api.call('capsules.seal', { capsuleId }));
    for (const who of ['bartek', 'celina'] as const) {
      await as(who, async () => {
        await closed();
        assert.equal((await refusal(api.call('capsules.open', { capsuleId }), 'too_soon')).nextAt, made.opensAt);
        assert.equal((await refusal(api.call('capsules.put', { capsuleId, thing: { type: 'text', text: 'Jeszcze' } }), 'not_allowed')).reason, 'state');
        await refusal(api.call('capsules.takeBack', { capsuleId }), 'not_allowed');
        await refusal(api.call('capsules.removeThing', { capsuleId, thingId: 'x' }), 'not_allowed');
      });
    }
    // The same key repeated answers from memory: that answer carries nothing either.
    await as('ewa', async () => {
      for (const method of ['capsules.get', 'capsules.open', 'capsules.seal', 'capsules.takeBack'] as const) await refusal(api.call(method, { capsuleId }), 'not_found');
      await refusal(api.call('capsules.put', { capsuleId, thing: { type: 'text', text: 'Włam' } }), 'not_found');
      await refusal(api.media.url(photo.ref), 'not_found');
    });

    b.set('2028-03-05', '08:59');
    await as('celina', async () => {
      assert.equal((await api.call('capsules.get', { capsuleId })).state, 'ready');
      assert.equal((await api.call('inbox.list', {})).items.some(({ kind }) => kind === 'capsule_ready'), false);
      b.set('2028-03-05', '09:01');
      assert.equal((await api.call('inbox.list', {})).items.some(({ kind }) => kind === 'capsule_ready'), true);
      assert.equal((await api.call('friends.badge')).capsules, 1);
      const open = await api.call('capsules.open', { capsuleId });
      assert.deepEqual(open.things?.map(({ type, me }) => [type, me]), [['photo', false], ['voice', false], ['text', false]]);
      await assert.doesNotReject(api.media.url(photo.ref));
      const id = open.things?.[2]?.id ?? '';
      await refusal(api.call('capsules.removeThing', { capsuleId, thingId: id }), 'not_found');
      await api.call('reports.create', { target: 'capsule_thing', targetId: id, reason: 'offensive' });
    });
    await as('ewa', () => refusal(api.media.url(photo.ref), 'not_found'));
    await as('bartek', async () => {
      assert.equal((await api.call('inbox.list', {})).items.some(({ kind }) => kind === 'capsule_opened'), true);
      const { things } = await api.call('capsules.get', { capsuleId });
      assert.equal((await api.call('capsules.removeThing', { capsuleId, thingId: things?.[0]?.id ?? '' })).things?.length, 2);
      await refusal(api.media.url(photo.ref), 'not_found');
    });
  });

  test('one that opens on coming back: a tap on a later day, and only for whoever came', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const { id: capsuleId } = await as('bartek', () => api.call('capsules.create', { name: 'Nasze miejsce', personId: ids.celina, venueId: 'v-siorb', onReturn: true }));
    await api.call('capsules.put', { capsuleId, thing: { type: 'text', text: SECRET } });
    await api.call('capsules.seal', { capsuleId });
    const tap = () => api.call('tap.checkIn', { code: codeOf('siorb') });
    await tap();
    assert.equal((await refusal(api.call('capsules.open', { capsuleId }), 'not_allowed')).reason, 'needs_tap', 'the same evening is not coming back');
    b.pass(DAY);
    await tap();
    assert.equal((await api.call('capsules.list')).find(({ id }) => id === capsuleId)?.state, 'ready');
    assert.equal((await as('celina', () => api.call('capsules.get', { capsuleId }))).state, 'sealed');
    await refusal(api.call('capsules.open', { capsuleId }), 'not_allowed');
    await as('bartek', () => api.call('capsules.open', { capsuleId }));
    assert.equal((await as('celina', () => api.call('capsules.get', { capsuleId }))).things?.length, 1);
  });

  test('closes by itself, at most five years ahead, and an empty one is gone', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    await as('bartek', async () => {
      assert.deepEqual(await refusal(api.call('capsules.create', { name: 'x', opensOn: '2033-03-05' }), 'invalid'), { fields: { opensOn: 'too_far_ahead' } });
      assert.deepEqual(await refusal(api.call('capsules.create', { name: 'x', opensOn: '2027-03-05' }), 'invalid'), { fields: { opensOn: 'in_past' } });
      assert.deepEqual(await refusal(api.call('capsules.create', { name: 'x', onReturn: true }), 'invalid'), { fields: { venueId: 'required' } });
      await refusal(api.call('capsules.create', { name: 'x', opensOn: '2027-05-01', personId: ids.ewa }), 'not_found');
      const empty = await api.call('capsules.create', { name: 'Pusta', opensOn: '2027-05-01' });
      await refusal(api.call('capsules.seal', { capsuleId: empty.id }), 'not_allowed');
      const full = await api.call('capsules.create', { name: 'Pełna', opensOn: '2027-05-01' });
      for (let n = 0; n < CAPSULE.texts; n++) await api.call('capsules.put', { capsuleId: full.id, thing: { type: 'text', text: `${n}` } });
      assert.equal((await refusal(api.call('capsules.put', { capsuleId: full.id, thing: { type: 'text', text: 'Ponad' } }), 'limit')).what, 'capsule_things');
      b.pass(CAPSULE.fillDays * DAY + MINUTE);
      assert.deepEqual((await api.call('capsules.list')).map(({ id, state, sealedAt }) => [id, state, sealedAt]), [[full.id, 'sealed', full.closesAt]]);
    });
  });

  test('leaving takes out what is mine, and an account that is gone leaves nothing', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const { id: capsuleId } = await as('bartek', () => api.call('capsules.create', { name: 'We dwoje', personId: ids.celina, opensOn: '2027-05-01' }));
    await api.call('capsules.put', { capsuleId, thing: { type: 'text', text: 'Od Bartka' } });
    await as('celina', () => api.call('capsules.put', { capsuleId, thing: { type: 'text', text: 'Od Celiny' } }));
    await as('bartek', async () => {
      await api.call('capsules.seal', { capsuleId });
      const file = JSON.stringify((await api.call('account.export')).data);
      assert.ok(file.includes('We dwoje') && !file.includes('Od Bartka') && !file.includes('Od Celiny'));
      await api.call('moments.add', { theme: 'sand', text: 'Znikam' });
      await api.call('account.delete', { confirm: true });
    });
    assert.equal(/Od Bartka|Znikam/.test(await stored(b)), false);
    await as('celina', async () => {
      const left = await api.call('capsules.get', { capsuleId });
      assert.deepEqual([left.people.length, left.mine, left.state], [1, true, 'sealed']);
      await api.call('capsules.leave', { capsuleId });
      await refusal(api.call('capsules.get', { capsuleId }), 'not_found');
    });
    assert.equal((await stored(b)).includes('Od Celiny'), false);
  });

  test('whoever leaves the crew leaves its capsules', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const talkId = await as('bartek', () => crew(b, [ids.celina, ids.darek]));
    const { id: capsuleId } = await api.call('capsules.create', { name: 'Ekipa', talkId, opensOn: '2027-05-01' });
    await as('darek', async () => {
      await api.call('capsules.put', { capsuleId, thing: { type: 'text', text: 'Mój ślad' } });
      await api.call('talks.leave', { talkId });
      await refusal(api.call('capsules.get', { capsuleId }), 'not_found');
    });
    assert.equal((await stored(b)).includes('Mój ślad'), false);
    assert.equal((await as('celina', () => api.call('capsules.get', { capsuleId }))).people.length, 2);
  });
});

describe('open groups', () => {
  test('stand in the town, let in whoever the lead lets in, and say nothing of a refusal', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const talkId = await as('bartek', () => crew(b, [ids.celina, ids.darek], 'Szachy w parku'));
    assert.ok((await refusal(api.call('groups.publish', { talkId, topic: 'games', town: 'pl-krakow' }), 'too_soon')).nextAt, 'a new account waits');
    b.pass(GROUP.accountDays * DAY + MINUTE);
    const open = await api.call('groups.publish', { talkId, topic: 'games', about: 'Niedziele o jedenastej', town: 'pl-krakow' });
    assert.deepEqual([open.my, open.members, open.town.id, open.asks], ['lead', 3, 'pl-krakow', 0]);
    await as('celina', () => refusal(api.call('groups.publish', { talkId, topic: 'games', town: 'pl-krakow' }), 'not_allowed'));

    await as('ewa', async () => {
      const found = await api.call('groups.list', { town: 'pl-krakow', topic: 'games', text: 'szachy' });
      assert.deepEqual(found.items.map(({ id, my, asks }) => [id, my, asks]), [[talkId, 'none', null]]);
      assert.equal(JSON.stringify(found).includes(ids.bartek), false, 'who is in it is not told');
      assert.deepEqual((await api.call('groups.list', { town: 'pl-skoczow', text: 'szachy' })).items, []);
      await refusal(api.call('talks.get', { talkId }), 'not_found');
      assert.equal((await api.call('groups.ask', { groupId: talkId, text: 'Gram białymi' })).my, 'asked');
      await api.call('groups.ask', { groupId: talkId });
      assert.deepEqual(await api.call('groups.asks', {}), []);
      await refusal(api.call('groups.answer', { askId: 'x', accept: true }), 'not_found');
    });
    const askId = await as('bartek', async () => {
      const asks = (await api.call('groups.asks', { groupId: talkId })).filter(({ person }) => person.id === ids.ewa);
      assert.deepEqual(asks.map(({ text }) => text), ['Gram białymi']);
      assert.ok(((await api.call('friends.badge')).groupAsks ?? 0) >= 1);
      return asks[0]?.id ?? '';
    });
    await as('celina', () => refusal(api.call('groups.answer', { askId, accept: true }), 'not_found'));
    await as('bartek', () => api.call('groups.answer', { askId, accept: false }));
    await as('ewa', async () => {
      assert.equal((await api.call('groups.list', { text: 'szachy' })).items[0]?.my, 'asked', 'a refusal is not told');
      await api.call('groups.cancelAsk', { groupId: talkId });
      await api.call('groups.ask', { groupId: talkId });
    });
    assert.equal((await as('bartek', () => api.call('groups.asks', { groupId: talkId }))).some(({ person }) => person.id === ids.ewa), false, 'and cannot be asked away');
  });

  test('coming in, being shown the door, and a report that takes it off the town', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const talkId = await as('bartek', () => crew(b, [ids.celina, ids.darek], 'Szachy w parku'));
    b.pass(GROUP.accountDays * DAY + MINUTE);
    await as('bartek', () => api.call('talks.send', { talkId, content: { type: 'text', text: 'Tylko dla swoich' } }));
    await api.call('groups.publish', { talkId, topic: 'games', town: 'pl-krakow' });
    await as('ewa', () => api.call('groups.ask', { groupId: talkId }));
    const ask = async () => (await api.call('groups.asks', { groupId: talkId })).find(({ person }) => person.id === ids.ewa)?.id ?? '';
    await as('bartek', async () => api.call('groups.answer', { askId: await ask(), accept: true }));
    await as('ewa', async () => {
      assert.equal(JSON.stringify(await api.call('talks.messages', { talkId })).includes('Tylko dla swoich'), false, 'what was said before is not for them');
      assert.equal((await refusal(api.call('groups.ask', { groupId: talkId }), 'conflict')).reason, 'already_member');
    });
    await as('bartek', () => api.call('talks.removePerson', { talkId, personId: ids.ewa }));
    await as('ewa', async () => {
      assert.deepEqual((await api.call('groups.list', { text: 'szachy' })).items, []);
      await refusal(api.call('groups.ask', { groupId: talkId }), 'not_found');
    });
    await as('ania', async () => {
      await api.call('reports.create', { target: 'group', targetId: talkId, reason: 'spam' });
      const item = (await api.call('admin.queue.list', { kinds: ['report'] })).items.find((row) => JSON.stringify(row).includes('Szachy w parku'));
      assert.ok(item);
      await api.call('admin.queue.decide', { itemId: item.id, approve: true, reason: 'other', text: 'To ogłoszenie, nie grupa.' });
      b.pass(DAY);
      assert.deepEqual((await api.call('groups.list', { text: 'szachy' })).items, []);
    });
    await as('bartek', async () => {
      assert.equal((await api.call('talks.get', { talkId })).name, 'Szachy w parku', 'the crew stays with its people');
      assert.equal((await refusal(api.call('groups.publish', { talkId, topic: 'games', town: 'pl-krakow' }), 'not_allowed')).reason, 'blocked');
    });
  });

  test('a block ends the request, and a group closes with its crew', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    const talkId = await as('bartek', () => crew(b, [ids.celina], 'Szachy w parku'));
    b.pass(GROUP.accountDays * DAY + MINUTE);
    await as('bartek', () => api.call('groups.publish', { talkId, topic: 'games', town: 'pl-krakow' }));
    await as('ewa', () => api.call('groups.ask', { groupId: talkId, text: 'Zaczepka' }));
    await as('bartek', async () => {
      await api.call('friends.block', { personId: ids.ewa });
      assert.equal((await api.call('groups.asks', {})).some(({ person }) => person.id === ids.ewa), false);
    });
    await as('ewa', async () => assert.deepEqual((await api.call('groups.list', { text: 'szachy' })).items, []));
    assert.equal((await stored(b)).includes('Zaczepka'), false);
    await as('bartek', async () => {
      await api.call('groups.unpublish', { talkId });
      assert.equal((await api.call('groups.list', {})).mine.find(({ id }) => id === talkId)?.open, null);
    });
    await as('ania', async () => assert.deepEqual((await api.call('groups.list', { text: 'szachy' })).items, []));
  });
});

describe('the page of a friend and friends on the map', () => {
  test('show what the friend lets be seen, and a place only when it was given', async () => {
    const { b, ids, as } = await people();
    const { api } = b;
    await as('ewa', () => refusal(api.call('friends.page', { personId: ids.bartek }), 'not_found'));
    const talkId = await as('celina', async () => (await api.call('talks.openPair', { personId: ids.bartek })).id);
    assert.deepEqual(await api.call('friends.map', {}), []);
    await as('bartek', async () => {
      await api.call('tap.checkIn', { code: codeOf('siorb') });
      await api.call('profile.update', { privacy: { friendsSeePlaces: false, inFriendsRanking: false } } as never);
    });
    await as('celina', async () => {
      const page = await api.call('friends.page', { personId: ids.bartek });
      assert.deepEqual([page.me, page.here, page.places, page.ranking, page.talkId], [false, null, null, null, talkId], 'a tap alone tells nobody');
      assert.deepEqual(await api.call('friends.map', {}), []);
    });
    await as('bartek', () => api.call('talks.send', { talkId, content: { type: 'here', venueId: 'v-siorb' } }));
    await as('celina', async () => {
      const pins = await api.call('friends.map', { town: 'pl-krakow' });
      assert.deepEqual(pins.map(({ venue, people: there }) => [venue.id, there.map(({ person }) => person.id)]), [['v-siorb', [ids.bartek]]]);
      assert.equal((await api.call('friends.page', { personId: ids.bartek })).here?.venue?.id, 'v-siorb');
      assert.deepEqual(await api.call('friends.map', { town: 'pl-skoczow' }), []);
    });
    await as('darek', async () => assert.deepEqual(await api.call('friends.map', {}), [], 'told to one conversation, not to all'));
    // A pin dropped in the street is for the conversation alone: the map never shows it.
    await as('bartek', async () => {
      await api.call('friends.endHere');
      await api.call('talks.send', { talkId, content: { type: 'here', point: { lat: 50.0612, lng: 19.9372 } } });
    });
    await as('celina', async () => {
      assert.deepEqual(await api.call('friends.map', {}), []);
      assert.equal((await api.call('friends.page', { personId: ids.bartek })).here, null);
    });
    const mine = await as('bartek', () => api.call('friends.page', { personId: ids.bartek }));
    assert.deepEqual([mine.me, mine.places, mine.talkId], [true, null, null]);
  });
});

test('the sample: a story less than a day old on every day, a capsule to open, groups to join', async () => {
  for (const [date, time] of [['2027-03-05', '20:15'], ['2027-11-30', '03:10'], ['2028-02-29', '12:00']] as const) {
    const b = await bench(date, time);
    await b.enter('Ania');
    const { api } = b;
    const { circles } = await api.call('moments.circles');
    assert.equal(circles.filter(({ of }) => of === 'friend').length, 4);
    const capsules = await api.call('capsules.list');
    assert.deepEqual([...new Set(capsules.map(({ state }) => state))], ['ready', 'filling', 'sealed', 'opened']);
    assert.equal(JSON.stringify(capsules).includes('biegać'), false);
    assert.equal((await api.call('capsules.open', { capsuleId: 'cp-kolejka' })).things?.length, 4);
    b.pass(12 * DAY);
    assert.equal((await api.call('capsules.get', { capsuleId: 'cp-ola' })).state, 'ready', 'a day given is a day kept');
    assert.ok((await api.call('groups.list', { town: 'pl-krakow' })).items.length >= 4);
    await api.call('groups.ask', { groupId: 'gr-kawa' });
    b.pass(2 * MINUTE);
    assert.ok((await api.call('talks.list')).items.some(({ id }) => id === 'gr-kawa'));
  }
});

test('a story of mine is looked at by the sample friends, one after another', async () => {
  const b = await bench();
  await b.enter('Ania');
  const { id } = await b.api.call('moments.add', { theme: 'lemon', text: 'Kto na kawę?' });
  assert.equal((await b.api.call('moments.seenBy', { momentId: id })).people.length, 0);
  b.pass(10 * MINUTE);
  const { people: there } = await b.api.call('moments.seenBy', { momentId: id });
  assert.equal(there.length, 4);
  assert.equal(there.filter(({ reaction }) => reaction !== null).length, 1);
});
