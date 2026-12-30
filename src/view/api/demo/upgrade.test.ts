import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bench } from './testing';
import { DAY, HOUR, iso } from './time';

const settled = () => new Promise((done) => setImmediate(done));

/** Rows exactly as the version before the conversations wrote them. */
test('what was done before the conversations came is still there', async () => {
  const b = await bench();
  await b.enter('Ania');
  await settled();
  const { overlay } = JSON.parse(b.storage.get('demo.state') ?? '') as { overlay: Record<string, Record<string, unknown>> };
  const member = { id: 'r-piatek:p-first', demo: true, roomId: 'r-piatek', personId: 'p-first', owner: false, joinedAt: iso(b.now() - 25 * HOUR), readNo: 11, voteId: 'v-siorb' };
  const row = (no: number, content: object) => ({ id: `mine-${no}`, roomId: 'r-piatek', no, personId: 'p-first', at: iso(b.now()), key: null, content });
  b.storage.set('demo.state', JSON.stringify({
    version: 1,
    overlay: {
      ...overlay, roomMembers: { [member.id]: member }, roomMessages: { 'mine-10': row(10, { type: 'text', text: 'Napisane dawno' }), 'mine-11': row(11, { type: 'removed' }) },
    },
  }));

  // A week of not opening the app: the sample has moved on, the answer to it has not.
  b.pass(5 * DAY);
  await b.restart();
  assert.equal((await b.api.call('session.get')).me?.name, 'Ania');
  const { items } = await b.api.call('talks.messages', { talkId: 'r-piatek' });
  assert.deepEqual(items.slice(0, 2).map(({ id, content }) => [id, content]), [['mine-11', { type: 'removed', by: 'author' }], ['mine-10', { type: 'text', text: 'Napisane dawno' }]]);
  assert.equal(items.length, 11);
  assert.deepEqual(items.map(({ at }) => at), items.map(({ at }) => at).sort().reverse());
  assert.equal((await b.api.call('rooms.get', { roomId: 'r-piatek' })).votes.find(({ venue }) => venue.id === 'v-siorb')?.count, 2);
  assert.equal((await b.api.call('talks.list')).items.length, 5);

  const next = await b.api.call('talks.send', { talkId: 'r-piatek', content: { type: 'text', text: 'Wracam' } });
  assert.equal(next.no, 12);
  await settled();
  assert.equal((JSON.parse(b.storage.get('demo.state') ?? '') as { version: number }).version, 2);
});

test('a state from the future or a broken one starts anew instead of breaking the app', async () => {
  for (const state of ['{"version":9,"overlay":{}}', '{"version":1}', 'nonsense', '{"version":1,"overlay":null}']) {
    const b = await bench();
    b.storage.set('demo.state', state);
    await b.restart();
    assert.equal((await b.api.call('session.get')).me, null, state);
    assert.equal((await b.api.call('venues.list')).items.length, 12, state);
  }
});
