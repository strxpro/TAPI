import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LETTERS, TEXT } from '../../config/business';
import type { Id } from '../contract';
import { bench, refusal, type Bench } from './testing';
import { DAY, MINUTE } from './time';

/** Ania owns the sample venue Zorzyk; Bartek and Celina are guests. */
const HOME: Id = 'v-zorzyk';
const OTHER: Id = 'v-galgan';
async function people(): Promise<{ b: Bench; as: <T>(name: string, work: () => Promise<T>) => Promise<T> }> {
  const b = await bench();
  for (const name of ['Ania', 'Bartek', 'Celina']) await b.enter(name);
  return { b, as: async (name, work) => { await b.enter(name); return work(); } };
}

const from = async (api: Bench['api'], guest: string, waiting = false) => (await api.call('biz.letters.list', { venueId: HOME, waiting })).items.find((one) => one.guest === guest);

describe('a word with a venue', () => {
  test('there and back: the team reads, answers, the guest hears of it', async () => {
    const { b, as } = await people();
    const { api } = b;
    await as('Bartek', async () => {
      assert.deepEqual(await api.call('letters.get', { venueId: HOME }), { reads: true, closed: false, letters: [], unread: 0 });
      const sent = await api.call('letters.send', { venueId: HOME, text: '  Macie dziś stolik na zewnątrz?  ' });
      assert.deepEqual(sent.letters.map(({ from, text }) => [from, text]), [['guest', 'Macie dziś stolik na zewnątrz?']]);
      await refusal(api.call('biz.letters.list', { venueId: HOME }), 'not_allowed');
    });
    const thread = await as('Ania', async () => {
      const one = await from(api, 'Bartek', true);
      assert.ok(one);
      assert.deepEqual([one.guest, one.waiting, one.unread, one.closed], ['Bartek', true, 1, false]);
      assert.equal(JSON.stringify(one).includes((await b.api.call('session.get')).me?.id ?? '-'), false);
      const waiting = (await api.call('biz.today.get', { venueId: HOME })).letters ?? 0;
      assert.equal((await api.call('biz.letters.list', { venueId: HOME, waiting: true })).items.length, waiting);
      const news = (await api.call('inbox.list', {})).items.find(({ kind }) => kind === 'biz_letter_new');
      assert.deepEqual([news?.link, news?.body], [{ to: 'biz_letters', venueId: HOME }, 'Macie dziś stolik na zewnątrz?']);
      await api.call('biz.letters.seen', { venueId: HOME, threadId: one.id });
      assert.equal((await from(api, 'Bartek'))?.unread, 0);
      await api.call('biz.letters.seen', { venueId: HOME, threadId: one.id, done: true });
      assert.equal((await from(api, 'Bartek'))?.waiting, false, 'needs no answer');
      const answered = await api.call('biz.letters.reply', { venueId: HOME, threadId: one.id, text: 'Tak, dwa.' });
      assert.deepEqual([answered.waiting, answered.letters.length], [false, 2]);
      assert.equal(await from(api, 'Bartek', true), undefined);
      assert.equal((await api.call('biz.today.get', { venueId: HOME })).letters, waiting - 1);
      return one.id;
    });
    await as('Bartek', async () => {
      const mine = await api.call('letters.get', { venueId: HOME });
      assert.deepEqual([mine.unread, mine.letters.at(-1)?.text], [1, 'Tak, dwa.']);
      const news = (await api.call('inbox.list', {})).items.find(({ kind }) => kind === 'letter_reply');
      assert.deepEqual([news?.link, news?.body.endsWith(': Tak, dwa.'), news?.read], [{ to: 'letters', venueId: HOME }, true, false]);
      await api.call('letters.seen', { venueId: HOME });
      assert.equal((await api.call('letters.get', { venueId: HOME })).unread, 0);
      assert.equal((await api.call('inbox.list', {})).items.find(({ kind }) => kind === 'letter_reply')?.read, true);
      assert.ok(JSON.stringify(await api.call('account.export')).includes('Tak, dwa.'));
      await api.call('letters.remove', { venueId: HOME });
      assert.equal((await api.call('letters.get', { venueId: HOME })).letters.length, 0);
    });
    await as('Ania', async () => {
      assert.equal(await from(api, 'Bartek'), undefined);
      await refusal(api.call('biz.letters.reply', { venueId: HOME, threadId: thread, text: 'Halo?' }), 'not_found');
      assert.equal(JSON.stringify((await api.call('inbox.list', {})).items).includes('stolik na zewnątrz'), false);
    });
  });

  test('nobody else gets a word of it', async () => {
    const { b, as } = await people();
    const { api } = b;
    const secret = 'Zapomniałem tabletek, leżą przy oknie';
    const letter = (await as('Bartek', () => api.call('letters.send', { venueId: HOME, text: secret }))).letters[0]?.id ?? '';
    const thread = await as('Ania', async () => {
      const one = await from(api, 'Bartek');
      assert.ok(one);
      // Another venue of mine is no way in, and the admin of TAPI does not read what people write to the others.
      await refusal(api.call('biz.letters.reply', { venueId: 'v-ulep', threadId: one.id, text: 'x' }), 'not_found');
      await refusal(api.call('biz.letters.list', { venueId: 'v-trzask' }), 'not_allowed');
      return one.id;
    });
    await as('Celina', async () => {
      assert.equal((await api.call('letters.get', { venueId: HOME })).letters.length, 0);
      for (const method of ['biz.letters.seen', 'biz.letters.reply', 'biz.letters.close'] as const) await refusal(api.call(method, { venueId: HOME, threadId: thread, text: 'x', closed: true } as never), 'not_allowed');
      for (const targetId of [letter, thread]) await refusal(api.call('reports.create', { target: 'venue_letter', targetId, reason: 'spam' }), 'not_found');
      await api.call('letters.remove', { venueId: HOME });
      const seen = JSON.stringify([await api.call('venues.get', { venueId: HOME }), await api.call('reviews.list', { venueId: HOME }), await api.call('inbox.list', {}), await api.call('account.export')]);
      assert.equal(seen.includes('tabletek'), false);
    });
    await as('Bartek', async () => {
      assert.equal((await api.call('letters.get', { venueId: HOME })).letters.length, 1, 'nobody else can remove it');
      await refusal(api.call('reports.create', { target: 'venue_letter', targetId: letter, reason: 'spam' }), 'not_found');
    });
  });

  test('limits, a closed conversation, a report', async () => {
    const { b, as } = await people();
    const { api } = b;
    await as('Ania', () => refusal(api.call('letters.send', { venueId: HOME, text: 'Do siebie' }), 'not_allowed'));
    let thread = '';
    const last = await as('Bartek', async () => {
      await refusal(api.call('letters.send', { venueId: HOME, text: '   ' }), 'invalid');
      await refusal(api.call('letters.send', { venueId: HOME, text: 'x'.repeat(TEXT.letter + 1) }), 'invalid');
      await refusal(api.call('letters.send', { venueId: 'v-nie-ma', text: 'Halo' }), 'not_found');
      for (let n = 0; n < LETTERS.perVenue; n += 1) await api.call('letters.send', { venueId: HOME, text: `Numer ${n}` });
      await refusal(api.call('letters.send', { venueId: HOME, text: 'Jeszcze' }), 'limit');
      b.pass(DAY + MINUTE);
      return (await api.call('letters.send', { venueId: HOME, text: 'Brzydkie słowo' })).letters.at(-1)?.id ?? '';
    });
    await as('Ania', async () => {
      const one = await from(api, 'Bartek');
      assert.ok(one);
      await api.call('reports.create', { target: 'venue_letter', targetId: last, reason: 'offensive' });
      await api.call('biz.letters.seen', { venueId: HOME, threadId: one.id, done: true });
      const closed = await api.call('biz.letters.close', { venueId: HOME, threadId: one.id, closed: true });
      assert.deepEqual([closed.closed, closed.waiting], [true, false]);
      thread = one.id;
    });
    await as('Bartek', async () => {
      assert.equal((await api.call('letters.get', { venueId: HOME })).closed, true);
      await refusal(api.call('letters.send', { venueId: HOME, text: 'Otwórzcie' }), 'not_allowed');
      await api.call('letters.remove', { venueId: HOME });
      await refusal(api.call('letters.send', { venueId: HOME, text: 'Zacznę od nowa' }), 'not_allowed');
    });
    await as('Ania', () => api.call('biz.letters.close', { venueId: HOME, threadId: thread, closed: false }));
    await as('Bartek', () => api.call('letters.send', { venueId: HOME, text: 'Dzięki, że znowu można' }));
    await as('Ania', async () => {
      const one = await from(api, 'Bartek');
      assert.deepEqual([one?.waiting, one?.unread], [true, 1], 'the first letter after an erased conversation is new');
    });
  });

  test('a sample venue answers once, and says it is one', async () => {
    const { b, as } = await people();
    const { api } = b;
    await as('Celina', async () => {
      await api.call('letters.send', { venueId: OTHER, text: 'Macie dziś stolik na zewnątrz?' });
      assert.equal((await api.call('letters.get', { venueId: OTHER })).letters.length, 1);
      b.pass(MINUTE);
      const answered = await api.call('letters.get', { venueId: OTHER });
      assert.deepEqual([answered.letters.map(({ from }) => from), answered.unread], [['guest', 'venue'], 1]);
      await api.call('letters.send', { venueId: OTHER, text: 'Super, a pies?' });
      b.pass(MINUTE);
      assert.equal((await api.call('letters.get', { venueId: OTHER })).letters.length, 3);
    });
  });
});
