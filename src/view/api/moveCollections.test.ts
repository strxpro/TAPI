import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bench } from './demo/testing';
import { listsOnPhone, moveCollections } from './moveCollections';

describe('lists from the phone move to the account', () => {
  const phone = (start: Record<string, string>) => {
    const kept = new Map(Object.entries(start));
    return { kept, get: (key: string) => kept.get(key) ?? null, set: async (key: string, value: string | null) => void (value === null ? kept.delete(key) : kept.set(key, value)) };
  };
  const LISTS = JSON.stringify([{ id: '1', name: 'Randka', venues: ['v-siorb', 'nie-ma'] }, { id: '2', name: 'Praca', venues: ['v-lomot'] }, null, { name: 7 }]);

  test('once, in the same order, and only then the phone forgets them', async () => {
    const b = await bench();
    await b.enter('Ania');
    const before = (await b.api.call('collections.list')).length;
    const storage = phone({ 'ja.collections.me': LISTS });
    const all = await moveCollections('me', storage, (method, args) => b.api.call(method, args));
    assert.deepEqual(all?.slice(0, 2).map(({ name, venues }) => [name, venues.map(({ id }) => id)]), [['Randka', ['v-siorb']], ['Praca', ['v-lomot']]]);
    assert.equal(all?.length, before + 2);
    assert.equal(storage.kept.size, 0);
    assert.equal(await moveCollections('me', storage, () => assert.fail('nothing to move')), null);
  });

  test('a refusal or a change on the way leaves the copy on the phone', async () => {
    const storage = phone({ 'ja.collections.me': LISTS });
    await assert.rejects(moveCollections('me', storage, () => Promise.reject(new Error('offline'))));
    assert.equal(storage.kept.get('ja.collections.me'), LISTS);
    await moveCollections('me', storage, async () => (storage.kept.set('ja.collections.me', '[]'), []));
    assert.equal(storage.kept.get('ja.collections.me'), '[]');
    assert.deepEqual(listsOnPhone(phone({ 'ja.collections.me': '{' }), 'me'), []);
  });
});
