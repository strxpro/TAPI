import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bench, refusal } from './testing';

describe('Google and Apple in the demo', () => {
  test('each leads to one sample account, again and again, and the form gets the name', async () => {
    const b = await bench();
    const { auth } = b.api;
    assert.deepEqual(auth.providers, ['google', 'apple']);
    const steps: string[] = [];
    const first = await auth.signInWith('google', 'pl', () => steps.push('back'));
    assert.deepEqual(steps, ['back']);
    const { me } = await b.api.call('session.get');
    assert.equal(me?.id, first?.personId);
    assert.equal(me?.termsAccepted, false);
    assert.deepEqual([auth.suggestedName(), auth.suggestedSurname()], ['Ola', 'Przykładowa']);
    await auth.signOut();
    await b.restart();
    assert.equal((await b.api.auth.signInWith('google', 'pl'))?.personId, first?.personId);
    await b.api.auth.signOut();
    assert.notEqual((await b.api.auth.signInWith('apple', 'pl'))?.personId, first?.personId);
  });
  test('an account made with Google stands on it: it is taken off only after another way came', async () => {
    const { api } = await bench();
    await api.auth.signInWith('google', 'pl');
    assert.deepEqual((await api.auth.ways()).map((way) => way.removable), [false, false]);
    assert.deepEqual(await refusal(api.auth.disconnect('google'), 'conflict'), { reason: 'last_one', id: null });
    await api.auth.connect('apple', 'pl');
    const left = await api.auth.disconnect('google');
    assert.deepEqual(left.map((way) => way.connected !== null), [false, true]);
    assert.deepEqual(left.map((way) => way.removable), [false, false]);
  });
  test('an account with a code connects both and gives both back', async () => {
    const b = await bench();
    await b.enter('Ola');
    await b.api.auth.connect('google', 'pl');
    const both = await b.api.auth.connect('apple', 'pl');
    assert.ok(both?.every((way) => way.connected && way.removable));
    await b.api.auth.disconnect('google');
    assert.ok((await b.api.auth.disconnect('apple')).every((way) => way.connected === null));
  });
  test('a sample account that is somebody else’s is not taken over', async () => {
    const b = await bench();
    await b.api.auth.signInWith('google', 'pl');
    await b.enter('Jan');
    assert.deepEqual(await refusal(b.api.auth.connect('google', 'pl'), 'conflict'), { reason: 'taken', id: null });
  });
  test('called off, nothing happens', async () => {
    const { api } = await bench();
    const trip = api.auth.signInWith('google', 'pl');
    api.auth.cancelProvider();
    assert.equal(await trip, null);
    assert.equal((await api.call('session.get')).me, null);
    await refusal(api.auth.ways(), 'not_signed_in');
  });
});
